"""An answer about one record (a decision made, a PDF added) reads the decisions of that record
only: it must say what reading the whole review says of it."""
from krinea_api import models
from krinea_api.db import session_factory
from krinea_api.services import screening as scr
from tests.conftest import register
from tests.test_dedup_choice import PUBMED, SCOPUS, _import, _records


def _said_of(c: dict, rec_id: int) -> dict:
    """What a computed review says of one record, as `record_out` reads it."""
    return {"ta": c["ta_status"].get(rec_id, "pending"), "ft": c["ft_status"].get(rec_id, "pending"),
            "decisions": {stage: {who: (d.decision, d.reason, d.note) for who, d in c["decisions"][stage].get(rec_id, {}).items()}
                          for stage in scr.STAGES}}


def test_one_record_is_computed_as_in_the_whole_review(client, client2):
    register(client, "one-owner@example.org", "Owner")
    register(client2, "one-second@example.org", "Second")
    rid = client.post("/reviews", json={"title": "One record", "settings": {"required_reviewers": 2}}).json()["id"]
    client.patch(f"/reviews/{rid}", json={"settings": {"required_reviewers": 2}})
    token = client.post(f"/reviews/{rid}/invitations", json={"email": "one-second@example.org", "role": "reviewer"}).json()
    client2.post("/reviews/invitations/accept", json={"token": token["accept_url"].rsplit("/", 1)[-1]})
    _import(client, rid, "scopus.ris", SCOPUS, "Scopus")
    _import(client, rid, "pubmed.ris", PUBMED, "PubMed")
    client.post(f"/reviews/{rid}/dedup/run", json={"auto_threshold": 95, "review_threshold": 85})
    a, b = [r["id"] for r in _records(client, rid)][:2]

    def decide(who, rec_id, stage, decision, **more):
        r = who.post(f"/reviews/{rid}/records/{rec_id}/decision", json={"stage": stage, "decision": decision, **more})
        assert r.status_code == 200, r.text
        return r.json()

    def check():
        with session_factory()() as db:
            review = db.get(models.Review, rid)
            whole = scr.compute(db, review)
            records = db.query(models.Record).filter(models.Record.review_id == rid).all()
            assert any(r.is_duplicate for r in records) and len(records) >= 3
            for rec in records:
                assert _said_of(scr.compute(db, review, only=rec), rec.id) == _said_of(whole, rec.id)
            return whole

    check()                                                     # no decision yet
    decide(client, a, "ta", "include")
    answer = decide(client2, a, "ta", "include")
    assert answer["ta_status"] == "include" and answer["ft_status"] == "pending"
    decide(client, b, "ta", "exclude", reason="Wrong population")
    assert decide(client2, b, "ta", "include")["ta_status"] == "include"        # blind: her own decision
    assert client.get(f"/reviews/{rid}/records/{b}").json()["ta_status"] == "conflict"
    whole = check()
    assert whole["ft_pool"] == [a]
    decide(client, a, "ft", "exclude", reason="No outcome")
    answer = decide(client2, a, "ft", "exclude", reason="No outcome")
    assert (answer["ta_status"], answer["ft_status"]) == ("include", "exclude")
    assert decide(client, b, "ta", "exclude", as_consensus=True)["ta_status"] == "exclude"
    check()

    # The answers that return one record say what the list says of it.
    listed = {r["id"]: r for r in _records(client, rid)}
    for rec_id in (a, b):
        one = client.get(f"/reviews/{rid}/records/{rec_id}").json()
        assert {k: one[k] for k in ("ta_status", "ft_status", "my_decision", "decisions")} \
            == {k: listed[rec_id][k] for k in ("ta_status", "ft_status", "my_decision", "decisions")}
    undone = client.delete(f"/reviews/{rid}/records/{a}/decision?stage=ft").json()
    assert (undone["ta_status"], undone["ft_status"]) == ("include", "pending")
    check()
