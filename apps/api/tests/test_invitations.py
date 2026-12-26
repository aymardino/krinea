"""Invitations: the link given to the person who invites, sent again, expired or used; what an
account sees of the invitations sent to its address; a member who leaves."""
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from krinea_api import db as dbmod
from krinea_api import models
from krinea_api.main import app
from krinea_api.services import email as email_service
from tests.conftest import register
from tests.test_auth import last_link


@pytest.fixture
def rid(client):
    register(client, "inviter@example.org", "Awa Diallo")
    return client.post("/reviews", json={"title": "Mini-grids"}).json()["id"]


def _token(inv: dict) -> str:
    return inv["accept_url"].rsplit("/", 1)[1]


def _confirm(client, email: str) -> None:
    client.post("/auth/magic-link", json={"email": email})
    r = client.post("/auth/magic-link/verify", json={"token": last_link(email).split("token=")[1]})
    assert r.status_code == 200, r.text


def test_the_link_is_given_once_in_every_environment(client, rid, monkeypatch):
    from krinea_api.config import get_settings
    monkeypatch.setattr(get_settings(), "debug", False)
    monkeypatch.setattr(email_service, "send", lambda to, subject, text: None)
    r = client.post(f"/reviews/{rid}/invitations", json={"email": "Paul@example.org", "role": "reviewer"})
    assert r.status_code == 201 and r.json()["accept_url"].startswith("http://web.test/invite/")
    assert r.json()["email_sent"] is True
    row, = client.get(f"/reviews/{rid}/invitations").json()
    assert row["email"] == "paul@example.org" and row["accept_url"] is None


def test_an_email_that_fails_leaves_the_link_to_send_by_hand(client, client2, rid, monkeypatch):
    def refuse(*_a):
        raise email_service.EmailError("down")
    monkeypatch.setattr(email_service, "send", refuse)
    r = client.post(f"/reviews/{rid}/invitations", json={"email": "hand@example.org"})
    assert r.status_code == 201 and r.json()["email_sent"] is False
    register(client2, "hand@example.org")
    assert client2.post("/reviews/invitations/accept", json={"token": _token(r.json())}).json()["my_role"] == "reviewer"


def test_the_email_says_the_role_in_the_language_of_the_reader(client, client2, rid):
    client.post(f"/reviews/{rid}/invitations", json={"email": "new-fr@example.org", "role": "reviewer", "locale": "fr"})
    sent = email_service.OUTBOX[-1]
    assert "Awa Diallo vous invite" in sent["subject"] and "Votre rôle : relecteur" in sent["text"]
    assert "http://web.test/fr/invite/" in sent["text"] and "reviewer" not in sent["text"]
    # An address that has an account is written to in the language of the account
    register(client2, "reads-english@example.org")
    client.post(f"/reviews/{rid}/invitations", json={"email": "reads-english@example.org", "role": "viewer", "locale": "fr"})
    assert "Your role: viewer" in email_service.OUTBOX[-1]["text"]


def test_inviting_again_or_sending_again_replaces_the_link(client, client2, rid):
    first = client.post(f"/reviews/{rid}/invitations", json={"email": "again@example.org", "role": "viewer"}).json()
    second = client.post(f"/reviews/{rid}/invitations", json={"email": "again@example.org", "role": "reviewer"}).json()
    assert second["id"] == first["id"] and second["role"] == "reviewer"
    assert len(client.get(f"/reviews/{rid}/invitations").json()) == 1
    third = client.post(f"/reviews/{rid}/invitations/{first['id']}/resend", json={"locale": "en"}).json()
    assert third["email_sent"] is True and email_service.OUTBOX[-1]["to"] == "again@example.org"
    register(client2, "again@example.org")
    for old in (first, second):
        r = client2.post("/reviews/invitations/accept", json={"token": _token(old)})
        assert r.status_code == 400 and r.json()["code"] == "invitation_invalid"
    assert client2.post("/reviews/invitations/accept", json={"token": _token(third)}).status_code == 200
    r = client.post(f"/reviews/{rid}/invitations/{first['id']}/resend")
    assert r.status_code == 404 and r.json()["code"] == "invitation_gone"


def test_expired_used_and_already_in(client, client2, rid):
    inv = client.post(f"/reviews/{rid}/invitations", json={"email": "late@example.org"}).json()
    url = f"/reviews/invitations/{_token(inv)}/preview"
    seen = client2.get(url).json()
    assert (seen["inviter"], seen["review_id"]) == ("Awa Diallo", None)
    with dbmod.session_factory()() as db:
        db.get(models.Invitation, inv["id"]).expires_at = models.now() - dt.timedelta(days=1)
        db.commit()
    r = client2.get(url)
    assert r.status_code == 400 and r.json() == {**r.json(), "code": "invitation_expired", "params": {"days": 14}}
    inv = client.post(f"/reviews/{rid}/invitations/{inv['id']}/resend").json()
    url = f"/reviews/invitations/{_token(inv)}/preview"
    register(client2, "late@example.org")
    assert client2.post("/reviews/invitations/accept", json={"token": _token(inv)}).status_code == 200
    # The link of the e-mail opens the review to its member, and says so to anyone else
    assert client2.get(url).json()["review_id"] == rid
    assert client2.post("/reviews/invitations/accept", json={"token": _token(inv)}).json()["id"] == rid
    with TestClient(app) as stranger:
        assert stranger.get(url).json()["code"] == "invitation_used"


def test_invitations_waiting_for_an_account(client, client2, rid):
    inv = client.post(f"/reviews/{rid}/invitations", json={"email": "waiting@example.org"}).json()
    register(client2, "waiting@example.org")
    # Anybody can register an address: its invitations are counted, not shown, until it is proven
    assert client2.get("/reviews/invitations/mine").json() == {"items": [], "unproven": 1}
    assert client2.post(f"/reviews/invitations/{inv['id']}/accept").status_code == 404
    _confirm(client2, "waiting@example.org")
    mine = client2.get("/reviews/invitations/mine").json()
    assert [(i["review_title"], i["inviter"], i["role"]) for i in mine["items"]] == [("Mini-grids", "Awa Diallo", "reviewer")]
    # Not anyone's to accept, even signed in
    with TestClient(app) as stranger:
        register(stranger, "stranger@example.org")
        _confirm(stranger, "stranger@example.org")
        assert stranger.post(f"/reviews/invitations/{inv['id']}/accept").status_code == 404
    assert client2.post(f"/reviews/invitations/{inv['id']}/accept").json()["id"] == rid
    assert client2.get("/reviews/invitations/mine").json() == {"items": [], "unproven": 0}


def test_a_member_removed_keeps_their_decisions_counted(client, client2, rid):
    ris = b"TY  - JOUR\nTI  - One\nPY  - 2020\nER  - \n"
    client.post(f"/reviews/{rid}/imports", files={"files": ("a.ris", ris, "text/plain")})
    inv = client.post(f"/reviews/{rid}/invitations", json={"email": "leaver@example.org"}).json()
    uid = register(client2, "leaver@example.org", "Théo Marchand")["id"]
    client2.post("/reviews/invitations/accept", json={"token": _token(inv)})
    rec = client.get(f"/reviews/{rid}/records", params={"stage": "ta", "view": "all"}).json()["items"][0]["id"]
    assert client2.post(f"/reviews/{rid}/records/{rec}/decision", json={"stage": "ta", "decision": "include"}).status_code == 200
    assert client.patch(f"/reviews/{rid}/members/{uid}", json={"role": "admin"}).status_code == 200
    assert client.delete(f"/reviews/{rid}/members/{uid}").status_code == 200
    assert client2.get(f"/reviews/{rid}").json()["code"] == "not_a_member"
    assert client.get(f"/reviews/{rid}/summary").json()["stages"]["ta"]["include"] == 1
    log = {i["kind"]: i["detail"] for i in client.get(f"/reviews/{rid}/activity").json()["items"]}
    assert log["member_removed"] == {"name": "Théo Marchand"}
    assert log["role_changed"] == {"name": "Théo Marchand", "role": "admin"}
