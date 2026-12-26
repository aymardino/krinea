"""The list of reviews says what waits for the person, with the figures of the review itself."""
from tests.conftest import register

RIS = b"".join(b"TY  - JOUR\nTI  - %s\nPY  - 2020\nER  - \n\n" % t for t in
               (b"Wind farms", b"Solar mini-grids", b"Hydropower", b"Biogas", b"Geothermal heat"))


def _row(client, rid):
    return next(r for r in client.get("/reviews").json() if r["id"] == rid)


def test_what_waits_for_each_person(client, client2):
    register(client, "chief@example.org")
    rid = client.post("/reviews", json={"title": "Waiting", "required_reviewers": 2}).json()["id"]
    empty = client.post("/reviews", json={"title": "Empty"}).json()["id"]
    client.post(f"/reviews/{rid}/imports", files={"files": ("a.ris", RIS, "text/plain")})
    url = client.post(f"/reviews/{rid}/invitations", json={"email": "second@example.org"}).json()["accept_url"]
    register(client2, "second@example.org")
    client2.post("/reviews/invitations/accept", json={"token": url.rsplit("/", 1)[1]})
    ids = [r["id"] for r in client.get(f"/reviews/{rid}/records", params={"stage": "ta", "view": "all"}).json()["items"]]

    def decide(who, i, decision, stage="ta"):
        r = who.post(f"/reviews/{rid}/records/{ids[i]}/decision", json={"stage": stage, "decision": decision})
        assert r.status_code == 200, r.text
    for i, (mine, theirs) in enumerate([("include", "include"), ("include", "include"), ("include", "exclude"), ("exclude", "exclude")]):
        decide(client, i, mine)
        decide(client2, i, theirs)
    decide(client, 0, "include", "ft")

    row, s = _row(client, rid), client.get(f"/reviews/{rid}/summary").json()["stages"]
    assert (row["left_ta"], row["left_ft"], row["conflicts"]) == (1, 1, 1)
    assert (row["left_ta"], row["left_ft"]) == (s["ta"]["my_left"], s["ft"]["my_left"])
    assert row["conflicts"] == s["ta"]["conflict"] + s["ft"]["conflict"] and row["progress"] == 0.8
    # A reviewer does not settle conflicts: they are not counted for them
    theirs = _row(client2, rid)
    assert (theirs["left_ta"], theirs["left_ft"], theirs["conflicts"]) == (1, 2, 0)
    assert (_row(client, empty)["left_ta"], _row(client, empty)["progress"]) == (0, 0.0)

    # A full text that could not be found waits for nobody (D-46), and a viewer has nothing to do
    client.patch(f"/reviews/{rid}/records/{ids[1]}", json={"pdf_status": "not_retrieved"})
    assert _row(client2, rid)["left_ft"] == client2.get(f"/reviews/{rid}/summary").json()["stages"]["ft"]["my_left"]
    uid = next(m["user_id"] for m in client.get(f"/reviews/{rid}/members").json() if m["email"] == "second@example.org")
    client.patch(f"/reviews/{rid}/members/{uid}", json={"role": "viewer"})
    theirs = _row(client2, rid)
    assert (theirs["left_ta"], theirs["left_ft"], theirs["conflicts"]) == (0, 0, 0)
