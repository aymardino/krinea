"""The history of decisions (D-73): every change is kept with what it replaced, and undoing a
decision puts back the one it replaced with its own date, time spent and person."""
import io

from sqlalchemy import select

from krinea_api import db as dbmod
from krinea_api import models
from tests.conftest import register

RIS = "\n".join(f"TY  - JOUR\nTI  - Solar mini-grid study number {i}\nPY  - 2020\nER  -\n" for i in range(3))


def _review(client, client2) -> tuple[str, list[int]]:
    register(client, "history-owner@example.org", "Owner")
    register(client2, "history-reviewer@example.org", "Reviewer")
    rid = client.post("/reviews", json={"title": "History", "criteria": {"exclusion_reasons": ["Wrong population"]}}).json()["id"]
    r = client.post(f"/reviews/{rid}/invitations", json={"email": "history-reviewer@example.org", "role": "reviewer"})
    token = r.json()["accept_url"].rsplit("/", 1)[1]
    assert client2.post("/reviews/invitations/accept", json={"token": token}).status_code == 200
    r = client.post(f"/reviews/{rid}/imports", data={"source_db": "Scopus"},
                    files={"files": ("s.ris", io.BytesIO(RIS.encode()), "application/x-research-info-systems")})
    assert r.status_code == 201, r.text
    items = client.get(f"/reviews/{rid}/records?stage=ta&view=all&limit=50").json()["items"]
    return rid, [it["id"] for it in items]


def _row(record_id: int, reviewer: str) -> models.Decision | None:
    with dbmod.session_factory()() as db:
        return db.scalar(select(models.Decision).where(models.Decision.record_id == record_id,
                                                       models.Decision.stage == "ta",
                                                       models.Decision.reviewer == reviewer))


def _events(record_id: int) -> list[models.DecisionEvent]:
    with dbmod.session_factory()() as db:
        return list(db.scalars(select(models.DecisionEvent).where(models.DecisionEvent.record_id == record_id)
                               .order_by(models.DecisionEvent.id)))


def _decide(client, rid, rec, decision, **kw):
    r = client.post(f"/reviews/{rid}/records/{rec}/decision", json={"stage": "ta", "decision": decision, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def _undo(client, rid, rec, consensus=False):
    return client.post(f"/reviews/{rid}/records/{rec}/decision/undo?stage=ta" + ("&consensus=true" if consensus else ""))


def test_undo_puts_back_the_decision_replaced_with_its_date_and_time(client, client2):
    rid, (a, b, c) = _review(client, client2)
    me = client.get("/auth/me").json()["id"]

    _decide(client, rid, a, "exclude", reason="Wrong population", note="no village", seconds=40)
    first = _row(a, me)
    _decide(client, rid, a, "include", seconds=3)                  # the mistake
    assert _row(a, me).decision == "include"
    r = _undo(client, rid, a)
    assert r.status_code == 200, r.text
    assert r.json()["my_decision"]["decision"] == "exclude"
    back = _row(a, me)
    assert (back.decision, back.reason, back.note, back.seconds) == ("exclude", "Wrong population", "no village", 40)
    assert back.decided_at == first.decided_at and back.user_id == me
    assert [e.action for e in _events(a)] == ["set", "set", "undo"]
    undo = _events(a)[-1]
    assert undo.undoes == _events(a)[1].id and undo.before_decision == "include" and undo.decision == "exclude"

    # Only the last change, once: a second undo has nothing to take back.
    assert _undo(client, rid, a).status_code == 409

    # A first decision undone is cleared, and the clearing is kept too.
    _decide(client, rid, b, "maybe")
    assert _undo(client, rid, b).status_code == 200
    assert _row(b, me) is None
    assert [(e.action, e.decision, e.before_decision) for e in _events(b)] == [("set", "maybe", None), ("undo", None, "maybe")]

    # A decision cleared from the views of one's decisions leaves its trace.
    _decide(client, rid, c, "include")
    assert client.delete(f"/reviews/{rid}/records/{c}/decision?stage=ta").status_code == 200
    assert [(e.action, e.decision, e.before_decision) for e in _events(c)] == [("set", "include", None), ("clear", None, "include")]
    assert _undo(client, rid, c).status_code == 200 and _row(c, me).decision == "include"


def test_undo_is_refused_when_the_decision_changed_since_or_is_not_yours(client, client2):
    rid, (a, b, _c) = _review(client, client2)
    # Nothing recorded yet.
    assert _undo(client, rid, a).status_code == 409

    # A consensus decision replaced by another admin's is not undone by someone else; the
    # admin who recorded it puts the consensus it replaced back.
    _decide(client, rid, b, "exclude", reason="Wrong population", as_consensus=True)
    first = _row(b, "consensus")
    _decide(client, rid, b, "include", as_consensus=True)
    assert _undo(client2, rid, b, consensus=True).status_code == 403          # a reviewer
    assert _undo(client2, rid, b).status_code == 409                          # not their decision
    r = _undo(client, rid, b, consensus=True)
    assert r.status_code == 200, r.text
    back = _row(b, "consensus")
    assert (back.decision, back.reason, back.decided_at) == ("exclude", "Wrong population", first.decided_at)

    # Bulk decisions are kept one per record and can be undone one by one.
    r = client2.post(f"/reviews/{rid}/records/decisions/bulk", json={"record_ids": [a], "stage": "ta", "decision": "maybe"})
    assert r.status_code == 200
    assert [e.action for e in _events(a)] == ["bulk"]
    assert _undo(client2, rid, a).status_code == 200
