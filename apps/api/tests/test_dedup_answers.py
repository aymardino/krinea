"""The answers given on the duplicates hold when the detection runs again, and can be taken back;
the overview knows what is left to compare and to check."""
import io

from tests.conftest import register
from tests.test_dedup_choice import PUBMED, SCOPUS, _import, _records

RUN = {"auto_threshold": 95, "review_threshold": 85}


def _review(client, email):
    register(client, email, "Owner")
    rid = client.post("/reviews", json={"title": "Mini-grid costs"}).json()["id"]
    _import(client, rid, "scopus.ris", SCOPUS, "Scopus")
    _import(client, rid, "pubmed.ris", PUBMED, "PubMed")
    recs = {(r["source_db"], r["year"]): r["id"] for r in _records(client, rid)}
    return rid, recs


def _state(client, rid):
    s = client.get(f"/reviews/{rid}").json()["counts"]["dedup"]
    return s["pairs"], s["different"], s["not_compared"], bool(s["last_run"])


def test_a_pair_merged_by_hand_stays_merged_with_the_record_chosen(client):
    rid, recs = _review(client, "answers-merge@example.org")
    assert _state(client, rid) == (0, 0, 4, False)
    client.post(f"/reviews/{rid}/dedup/run", json=RUN)
    assert _state(client, rid) == (1, 0, 0, True)
    pair = client.get(f"/reviews/{rid}/dedup/candidates").json()[0]
    chosen = recs[("PubMed", "2021")]
    assert pair["suggested_keep"] != chosen
    r = client.post(f"/reviews/{rid}/dedup/candidates/{pair['id']}/merge", params={"keep": chosen}).json()
    assert r == {"ok": True, "status": "merged", "undoable": True}
    assert _state(client, rid) == (0, 0, 0, True)

    client.post(f"/reviews/{rid}/dedup/run", json=RUN)
    left = {r["id"] for r in _records(client, rid)}
    assert chosen in left and recs[("Scopus", "2021")] not in left and len(left) == 2
    assert _state(client, rid) == (0, 0, 0, True)
    # A file imported afterwards has not been compared yet.
    _import(client, rid, "later.ris", SCOPUS.replace("10.1016", "10.2016"), "Embase")
    assert _state(client, rid)[2] == 2


def test_an_answer_can_be_taken_back(client):
    rid, recs = _review(client, "answers-undo@example.org")
    client.post(f"/reviews/{rid}/dedup/run", json=RUN)
    before = {r["id"]: r for r in _records(client, rid)}
    pair = client.get(f"/reviews/{rid}/dedup/candidates").json()[0]
    url = f"/reviews/{rid}/dedup/candidates/{pair['id']}"
    for action, there in (("merge", 2), ("ignore", 3)):
        assert client.post(f"{url}/{action}").status_code == 200
        assert len(_records(client, rid)) == there and _state(client, rid)[0] == 0
        assert client.post(f"{url}/reopen").json()["status"] == "pending"
        assert {r["id"]: r for r in _records(client, rid)} == before and _state(client, rid)[:2] == (1, 0)
    # The pairs answered "different" have their own list, to change one's mind later.
    client.post(f"{url}/ignore")
    assert [c["id"] for c in client.get(f"/reviews/{rid}/dedup/candidates?status=ignored").json()] == [pair["id"]]
    assert _state(client, rid)[:2] == (0, 1)
    assert client.post(f"{url}/forget").status_code == 400


def test_a_record_already_decided_is_the_one_kept(client):
    """Detection run after screening began: the most complete record is kept, unless its double
    already has a decision; under an order of databases, the order wins and the studies whose
    decision was set aside are counted."""
    rid, recs = _review(client, "answers-decided@example.org")
    poorer = recs[("PubMed", "2020")]
    assert client.post(f"/reviews/{rid}/records/{poorer}/decision", json={"stage": "ta", "decision": "include"}).status_code == 200

    def run():
        job = client.post(f"/reviews/{rid}/dedup/run", json=RUN).json()
        return job["result"]
    assert run()["undecided"] == 0
    kept = {r["id"]: r for r in _records(client, rid)}
    assert poorer in kept and recs[("Scopus", "2020")] not in kept
    assert client.get(f"/reviews/{rid}").json()["counts"]["stages"]["ta"]["include"] == 1

    client.patch(f"/reviews/{rid}", json={"settings": {"keeper_rule": "database", "source_priority": ["Scopus"]}})
    assert run()["undecided"] == 1
    assert poorer not in {r["id"] for r in _records(client, rid)}


def test_the_summary_says_what_each_stage_still_needs(client, client2, pdf_bytes):
    rid, recs = _review(client, "needs-owner@example.org")
    client.patch(f"/reviews/{rid}", json={"settings": {"reviewers_per_record": 1}})
    r = client.post(f"/reviews/{rid}/invitations", json={"email": "needs-second@example.org", "role": "reviewer"})
    register(client2, "needs-second@example.org", "Second")
    assert client2.post("/reviews/invitations/accept", json={"token": r.json()["accept_url"].rsplit("/", 1)[1]}).status_code == 200

    def counts(c=client):
        return c.get(f"/reviews/{rid}").json()["counts"]
    first, second, third, fourth = sorted(recs.values())
    for rec, decision in ((first, "include"), (second, "include"), (third, "maybe")):
        assert client.post(f"/reviews/{rid}/records/{rec}/decision", json={"stage": "ta", "decision": decision}).status_code == 200
    # One decision is enough here: the second reader has one record left that needs a decision,
    # though three more could still be read.
    needed = counts(client2)["stages"]["ta"]
    assert (needed["my_needed"], needed["my_left"]) == (1, 4)
    assert counts()["stages"]["ta"]["my_needed"] == 1

    assert (counts()["pdfs"]["missing"], counts()["stages"]["ft"]["my_needed"]) == (2, 2)
    r = client.post(f"/reviews/{rid}/records/{first}/pdf", files={"file": ("one.pdf", io.BytesIO(pdf_bytes), "application/pdf")})
    assert r.status_code in (200, 201), r.text
    assert counts()["pdfs"]["missing"] == 1
    assert client.post(f"/reviews/{rid}/records/{second}/pdf/not-retrieved").status_code == 200
    client.post(f"/reviews/{rid}/records/{first}/decision", json={"stage": "ft", "decision": "include"})
    c = counts()
    assert (c["pdfs"]["missing"], c["stages"]["ft"]["my_needed"]) == (0, 0)
    assert (c["extraction"]["todo"], c["extraction"]["to_verify"]) == (1, 0)
