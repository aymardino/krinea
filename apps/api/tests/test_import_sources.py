"""What an import tells and lets one correct: a file that gave nothing leaves nothing and says
why, the database of a file can be named afterwards, and deleting an import announces what goes
with it."""
import io

from krinea_api import models
from krinea_api.db import session_factory
from tests.conftest import register

ALPHA = ("Alpha one: solar mini-grids in rural Kenya", "10.1000/a1")
SHARED = ("Shared study of village electricity tariffs", "10.1000/s")
BETA = ("Beta one: diesel generators and household demand", "10.1000/b1")


def _ris(*studies, source="") -> bytes:
    named = f"DB  - {source}\n" if source else ""
    return "\n".join(f"TY  - JOUR\nTI  - {title}\nPY  - 2020\nDO  - {doi}\n{named}ER  -\n" for title, doi in studies).encode()


def _upload(client, rid, name, data, source=""):
    r = client.post(f"/reviews/{rid}/imports", data={"source_db": source},
                    files={"files": (name, io.BytesIO(data), "application/octet-stream")})
    assert r.status_code == 201, r.text
    return r.json()[0]


def _review(client, email, title="Imports"):
    register(client, email, "Owner")
    return client.post("/reviews", json={"title": title}).json()["id"]


def _imports(client, rid):
    return {i["filename"]: i for i in client.get(f"/reviews/{rid}/imports").json()}


def _titles(client, rid, **params):
    rows = client.get(f"/reviews/{rid}/records", params={"stage": "ta", "view": "all", **params}).json()["items"]
    return {r["title"].split(":")[0].split(" of ")[0]: r for r in rows}


def test_a_file_that_gives_nothing_says_why_and_leaves_nothing(client):
    rid = _review(client, "import-fails@example.org")
    wrong = [
        ("notes.docx", b"PK\x03\x04\x14\x00\x06\x00 a document, not an export", "import_empty"),
        ("empty.ris", b"", "import_empty"),
        ("search.xlsx", b"this is not a workbook", "import_unreadable"),
        ("untitled.ris", b"TY  - JOUR\nAU  - Doe, J.\nPY  - 2020\nER  -\n", "import_no_titles"),
        ("table.csv", b"study,year\nAlpha,2020\n", "import_no_column"),
    ]
    for name, data, code in wrong:
        out = _upload(client, rid, name, data, "Scopus")
        assert (out["filename"], out.get("code")) == (name, code), out
        assert out["error"] and "id" not in out
    assert out["params"] == {"columns": "study, year"}
    assert client.get(f"/reviews/{rid}/imports").json() == []
    assert [x["kind"] for x in client.get(f"/reviews/{rid}/activity").json()["items"]] == ["review_created"]
    # The next file is read as usual, in the same request too.
    r = client.post(f"/reviews/{rid}/imports", data={"source_db": ""}, files=[
        ("files", ("table.csv", io.BytesIO(b"study,year\nAlpha,2020\n"), "text/csv")),
        ("files", ("a.ris", io.BytesIO(_ris(ALPHA)), "text/plain"))]).json()
    assert [x.get("code") for x in r] == ["import_no_column", None] and r[1]["n_records"] == 1


def test_the_database_of_a_file_can_be_named_afterwards(client):
    rid = _review(client, "import-names@example.org")
    _upload(client, rid, "a.ris", _ris(ALPHA, SHARED))
    _upload(client, rid, "b.ris", _ris(BETA, SHARED), "PubMd")
    a, b = _imports(client, rid)["a.ris"], _imports(client, rid)["b.ris"]
    assert (a["databases"], a["n_unnamed"]) == ([], 2) and (b["databases"], b["n_unnamed"]) == (["PubMd"], 0)
    client.patch(f"/reviews/{rid}", json={"settings": {"keeper_rule": "database", "source_priority": ["PubMd"]}})
    client.post(f"/reviews/{rid}/dedup/run", json={"auto_threshold": 95, "review_threshold": 85})

    # The kept copy counts for its own file: the unnamed duplicate stays unnamed.
    prisma = client.get(f"/reviews/{rid}/prisma").json()
    assert prisma["by_source"] == {"(unspecified)": 2, "PubMd": 2} and prisma["n_unnamed"] == 2
    assert client.get(f"/reviews/{rid}/prisma?lang=fr").json()["by_source"] == {"Base non précisée": 2, "PubMd": 2}

    url = f"/reviews/{rid}/imports"
    assert client.patch(f"{url}/{a['id']}", json={"source_db": " ; "}).json()["code"] == "source_needed"
    assert client.patch(f"{url}/{a['id']}", json={"source_db": " Scopus "}).json() == {"id": a["id"], "source_db": "Scopus"}
    assert client.patch(f"{url}/{b['id']}", json={"source_db": "PubMed"}).status_code == 200
    prisma = client.get(f"/reviews/{rid}/prisma").json()
    assert prisma["by_source"] == {"PubMed": 2, "Scopus": 2} and prisma["n_unnamed"] == 0
    # The record kept lists its database, then the one of its duplicate; the order follows.
    assert _titles(client, rid)["Shared study"]["source_db"] == "PubMed; Scopus"
    assert client.get(f"/reviews/{rid}").json()["settings"]["source_priority"] == ["PubMed"]
    assert {k: v["databases"] for k, v in _imports(client, rid).items()} == {"a.ris": ["Scopus"], "b.ris": ["PubMed"]}
    assert "import_renamed" in {x["kind"] for x in client.get(f"/reviews/{rid}/activity").json()["items"]}
    # Undone, the merge gives each copy its own database back.
    client.post(f"/reviews/{rid}/dedup/restore-all")
    assert sorted(r["source_db"] for r in client.get(f"/reviews/{rid}/records", params={"stage": "ta", "view": "all"}).json()["items"]) \
        == ["PubMed", "PubMed", "Scopus", "Scopus"]


def test_a_name_typed_replaces_the_one_of_the_file(client):
    rid = _review(client, "import-typed@example.org")
    _upload(client, rid, "a.ris", _ris(ALPHA, source="CAB Abstracts"))
    _upload(client, rid, "b.ris", _ris(BETA, source="CAB Abstracts"), "Ovid")
    got = {k: v["databases"] for k, v in _imports(client, rid).items()}
    assert got == {"a.ris": ["CAB Abstracts"], "b.ris": ["Ovid"]}


def test_deleting_an_import_says_what_goes_with_it(client, client2):
    rid = _review(client, "import-contents@example.org")
    _upload(client, rid, "a.ris", _ris(ALPHA, SHARED), "Scopus")
    _upload(client, rid, "b.ris", _ris(BETA, SHARED), "PubMed")
    client.post(f"/reviews/{rid}/dedup/run", json={"auto_threshold": 95, "review_threshold": 85})
    r = client.post(f"/reviews/{rid}/invitations", json={"email": "import-second@example.org", "role": "reviewer"})
    register(client2, "import-second@example.org", "Second")
    assert client2.post("/reviews/invitations/accept", json={"token": r.json()["accept_url"].rsplit("/", 1)[1]}).status_code == 200
    ids = _titles(client, rid)
    for c, title, decision in ((client, "Alpha one", "include"), (client, "Shared study", "exclude"), (client2, "Alpha one", "exclude")):
        assert c.post(f"/reviews/{rid}/records/{ids[title]['id']}/decision", json={"stage": "ta", "decision": decision}).status_code == 200
    r = client.post(f"/reviews/{rid}/records/{ids['Alpha one']['id']}/decision",
                    json={"stage": "ta", "decision": "include", "as_consensus": True})
    assert r.status_code == 200, r.text

    a, b = _imports(client, rid)["a.ris"], _imports(client, rid)["b.ris"]
    said = client.get(f"/reviews/{rid}/imports/{a['id']}/contents").json()
    assert said == {"records": 2, "decisions": 4, "reviewers": [{"name": "Owner", "n": 2}, {"name": "Second", "n": 1}],
                    "consensus": 1, "pdfs": 0, "extractions": 0, "returning": 1}
    assert client.get(f"/reviews/{rid}/imports/{b['id']}/contents").json()["decisions"] == 0
    assert client2.get(f"/reviews/{rid}/imports/{a['id']}/contents").status_code == 403
    # And that is what goes.
    with session_factory()() as db:
        before = db.query(models.Decision).filter_by(review_id=rid).count()
    assert client.delete(f"/reviews/{rid}/imports/{a['id']}").json() == {"deleted": 2}
    with session_factory()() as db:
        assert before - db.query(models.Decision).filter_by(review_id=rid).count() == 4
    assert set(_titles(client, rid)) == {"Beta one", "Shared study"}
