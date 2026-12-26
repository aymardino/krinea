"""Blind screening: nothing a reviewer reads tells them what a colleague decided, and an admin
reads it once they have decided themselves, or once the record has all its decisions."""
import datetime as dt

from krinea_api import models
from krinea_api.db import session_factory
from tests.conftest import register
from tests.test_dedup_choice import SCOPUS, _import, _records


def _team(client, client2, prefix: str, **settings) -> tuple[str, list[int]]:
    register(client, f"{prefix}-owner@example.org", "Owner")
    register(client2, f"{prefix}-second@example.org", "Second")
    rid = client.post("/reviews", json={"title": "Blind"}).json()["id"]
    client.patch(f"/reviews/{rid}", json={"settings": {"required_reviewers": 2, **settings}})
    token = client.post(f"/reviews/{rid}/invitations", json={"email": f"{prefix}-second@example.org", "role": "reviewer"}).json()
    client2.post("/reviews/invitations/accept", json={"token": token["accept_url"].rsplit("/", 1)[-1]})
    _import(client, rid, "scopus.ris", SCOPUS, "Scopus")
    return rid, [r["id"] for r in _records(client, rid)]


def _decide(who, rid, rec_id, decision, **more):
    r = who.post(f"/reviews/{rid}/records/{rec_id}/decision", json={"stage": "ta", "decision": decision, **more})
    assert r.status_code == 200, r.text
    return r.json()


def _views(who, rid) -> dict[str, list[int]]:
    return {v: [i["id"] for i in who.get(f"/reviews/{rid}/records", params={"view": v}).json()["items"]]
            for v in ("todo", "include", "maybe", "exclude", "conflict", "pending")}


def test_an_admin_sees_the_votes_after_their_own(client, client2):
    rid, ids = _team(client, client2, "after")
    a = ids[0]
    _decide(client2, rid, a, "exclude", reason="Wrong population", note="Children only")
    before = client.get(f"/reviews/{rid}/records/{a}").json()
    assert before["decisions"] == [] and before["hidden_decisions"] == 1 and before["ta_status"] == "pending"
    after = _decide(client, rid, a, "include")
    assert after["ta_status"] == "conflict" and after["hidden_decisions"] == 0
    assert [(d["decision"], d["note"]) for d in after["decisions"]] == [("include", ""), ("exclude", "Children only")]


def test_an_admin_sees_the_votes_of_a_record_that_has_them_all(client, client2):
    rid, ids = _team(client, client2, "all", required_reviewers=1)
    _decide(client2, rid, ids[0], "include")
    seen = client.get(f"/reviews/{rid}/records/{ids[0]}").json()
    assert seen["ta_status"] == "include" and len(seen["decisions"]) == 1 and seen["hidden_decisions"] == 0


def test_without_the_blind_mode_everybody_sees_every_vote(client, client2):
    rid, ids = _team(client, client2, "open", blind=False)
    _decide(client, rid, ids[0], "include")
    seen = client2.get(f"/reviews/{rid}/records/{ids[0]}").json()
    assert len(seen["decisions"]) == 1 and seen["hidden_decisions"] == 0
    assert _decide(client2, rid, ids[0], "exclude")["ta_status"] == "conflict"
    assert _views(client2, rid)["conflict"] == [ids[0]]


def test_nothing_tells_a_blind_reviewer_that_a_colleague_disagrees(client, client2):
    rid, ids = _team(client, client2, "own")
    a = ids[0]
    _decide(client, rid, a, "include")
    agreed = _decide(client2, rid, a, "include")
    _decide(client2, rid, a, "exclude")
    disagreed = client2.get(f"/reviews/{rid}/records/{a}").json()
    # Whatever the colleague decided, the answer is the same but for their own decision.
    assert agreed["ta_status"] == "include" and disagreed["ta_status"] == "exclude"
    assert len(disagreed["decisions"]) == 1 and disagreed["hidden_decisions"] == 1
    assert _views(client2, rid) == {"todo": ids[1:], "include": [], "maybe": [], "exclude": [a], "conflict": [], "pending": ids[1:]}
    stage = client2.get(f"/reviews/{rid}/summary").json()["stages"]["ta"]
    assert stage["conflict"] == 0 and stage["pending"] == len(ids)
    assert _views(client, rid)["conflict"] == [a]
    assert client.get(f"/reviews/{rid}/summary").json()["stages"]["ta"]["conflict"] == 1
    # Nor do the PRISMA counts, their file, or the note above the diagram.
    prisma = client2.get(f"/reviews/{rid}/prisma").json()
    assert prisma["ta_conflict"] == 0 and prisma["ta_pending"] == len(ids)
    assert "ta_conflict,1" not in client2.get(f"/reviews/{rid}/export/prisma.csv").text
    assert "conflict to settle" not in client2.get(f"/reviews/{rid}/prisma.svg").text
    assert client.get(f"/reviews/{rid}/prisma").json()["ta_conflict"] == 1
    assert "ta_conflict,1" in client.get(f"/reviews/{rid}/export/prisma.csv").text
    assert "conflict to settle" in client.get(f"/reviews/{rid}/prisma.svg").text


def test_what_a_consensus_has_settled_is_nobody_s_to_screen(client, client2):
    rid, ids = _team(client, client2, "settled")
    a = ids[0]
    _decide(client, rid, a, "maybe")
    left = client2.get(f"/reviews/{rid}/summary").json()["stages"]["ta"]["my_left"]
    _decide(client, rid, a, "include", as_consensus=True)
    assert a not in _views(client2, rid)["todo"]
    assert client2.get(f"/reviews/{rid}/summary").json()["stages"]["ta"]["my_left"] == left - 1
    # Taken back, it is theirs again.
    client.delete(f"/reviews/{rid}/records/{a}/decision", params={"stage": "ta", "consensus": True})
    assert a in _views(client2, rid)["todo"]


def test_a_decision_sent_again_is_kept_once(client, client2):
    rid, ids = _team(client, client2, "again")
    a = ids[0]
    _decide(client, rid, a, "include")
    _decide(client, rid, a, "exclude", reason="Wrong outcome")
    _decide(client, rid, a, "exclude", reason="Wrong outcome")      # its first answer was lost
    undone = client.post(f"/reviews/{rid}/records/{a}/decision/undo", params={"stage": "ta"}).json()
    assert undone["my_decision"]["decision"] == "include"


def test_the_records_decided_last_come_first(client, client2):
    rid, ids = _team(client, client2, "recent")
    order = [ids[0], ids[1]]
    for rec_id in order:
        _decide(client, rid, rec_id, "include")
    with session_factory()() as db:                                 # a clear order, whatever the clock
        for n, rec_id in enumerate(order):
            d = db.query(models.Decision).filter(models.Decision.record_id == rec_id).one()
            d.decided_at = dt.datetime(2026, 1, 1) + dt.timedelta(minutes=n)
        db.commit()
    page = client.get(f"/reviews/{rid}/records", params={"view": "all", "sort": "recent"}).json()
    assert [i["id"] for i in page["items"]][:2] == order[::-1]
    assert len(page["items"]) == len(ids)
