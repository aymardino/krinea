"""The language of the reasons and of the form a review starts with, and putting those of an
existing review in French."""
import json
from pathlib import Path

import krinea_api
from krinea_api import db as dbmod
from krinea_api import models
from krinea_core import extraction_schema, screening
from tests.conftest import register

RIS = b"".join(b"TY  - JOUR\nTI  - Study number %d\nPY  - 2020\nER  - \n\n" % i for i in range(3))


def test_a_review_starts_in_the_language_of_its_creator(client):
    register(client, "langue@example.org")
    fr = client.post("/reviews", json={"title": "En français", "locale": "fr", "required_reviewers": 2}).json()
    assert fr["criteria"]["exclusion_reasons"] == screening.DEFAULT_EXCLUSION_REASONS_FR
    assert [f["label"] for f in fr["extraction_schema"]][:2] == ["Auteurs", "Année"]
    assert [f["name"] for f in fr["extraction_schema"]] == [f["name"] for f in extraction_schema.DEFAULT_SCHEMA]
    assert fr["settings"]["required_reviewers"] == 2
    # A list of reasons emptied comes back in the language of the review
    again = client.patch(f"/reviews/{fr['id']}", json={"criteria": {"exclusion_reasons": []}}).json()
    assert again["criteria"]["exclusion_reasons"] == screening.DEFAULT_EXCLUSION_REASONS_FR
    en = client.post("/reviews", json={"title": "In English"}).json()
    assert en["criteria"]["exclusion_reasons"] == screening.DEFAULT_EXCLUSION_REASONS
    assert en["settings"]["required_reviewers"] == 1
    # Without a language, that of the account
    client.patch("/auth/me", json={"locale": "fr"})
    assert client.post("/reviews", json={"title": "Compte"}).json()["criteria"]["exclusion_reasons"][-1] == "Autre"
    assert client.get("/reviews/templates/extraction", params={"locale": "fr"}).json()["default"][0]["label"] == "Auteurs"


def test_an_existing_review_is_put_in_french(client):
    register(client, "convert@example.org")
    rid = client.post("/reviews", json={"title": "Old one"}).json()["id"]
    client.post(f"/reviews/{rid}/imports", files={"files": ("a.ris", RIS, "text/plain")})
    form = [dict(f) for f in extraction_schema.DEFAULT_SCHEMA]
    form[0]["label"] = "First author"                       # changed by the team: stays
    form.append({"name": "arms", "label": "Arms", "kind": "number", "options": [], "hint": "",
                 "when": {"field": "study_design", "values": ["experimental", "other"]}})
    reasons = ["Wrong outcome", "Not about villages", "Other"]
    client.patch(f"/reviews/{rid}", json={"extraction_schema": form, "criteria": {"exclusion_reasons": reasons, "inclusion": "Villages"}})
    ids = [r["id"] for r in client.get(f"/reviews/{rid}/records", params={"stage": "ta", "view": "all"}).json()["items"]]
    for i, reason in zip(ids, reasons):
        client.post(f"/reviews/{rid}/records/{i}/decision", json={"stage": "ta", "decision": "exclude", "reason": reason})
    with dbmod.session_factory()() as db:
        before = {d.record_id: (d.reviewer, d.decision, d.decided_at) for d in db.query(models.Decision).filter_by(review_id=rid)}
        db.add(models.Extraction(review_id=rid, record_id=ids[0], values={"study_design": "review", "authors": "review"},
                                 ai_values={"study_design": "a letter"}))
        db.commit()

    r = client.post(f"/reviews/{rid}/default-texts", json={"locale": "fr"})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["criteria"]["exclusion_reasons"] == ["Critère de jugement non éligible", "Not about villages", "Autre"]
    assert out["criteria"]["inclusion"] == "Villages"
    by = {f["name"]: f for f in out["extraction_schema"]}
    assert by["authors"]["label"] == "First author" and by["year"]["label"] == "Année"
    assert by["study_design"]["options"][0] == "expérimentale"
    assert by["arms"]["when"] == {"field": "study_design", "values": ["expérimentale", "autre"]}
    with dbmod.session_factory()() as db:
        rows = {d.record_id: d for d in db.query(models.Decision).filter_by(review_id=rid)}
        assert [rows[i].reason for i in ids] == ["Critère de jugement non éligible", "Not about villages", "Autre"]
        assert {i: (d.reviewer, d.decision, d.decided_at) for i, d in rows.items()} == before
        assert db.query(models.DecisionEvent).filter_by(review_id=rid, reason="Wrong outcome").count() == 1    # the history stays
        ex = db.query(models.Extraction).filter_by(review_id=rid).one()
        assert ex.values == {"study_design": "revue", "authors": "review"} and ex.ai_values == {"study_design": "a letter"}
    # ...and back
    back = client.post(f"/reviews/{rid}/default-texts", json={"locale": "en"}).json()
    assert back["criteria"]["exclusion_reasons"] == reasons
    assert client.post(f"/reviews/{rid}/default-texts", json={"locale": "de"}).status_code == 422


def test_only_those_in_charge_change_the_language(client, client2):
    register(client, "charge@example.org")
    rid = client.post("/reviews", json={"title": "Mine"}).json()["id"]
    url = client.post(f"/reviews/{rid}/invitations", json={"email": "reader@example.org"}).json()["accept_url"]
    register(client2, "reader@example.org")
    client2.post("/reviews/invitations/accept", json={"token": url.rsplit("/", 1)[1]})
    assert client2.post(f"/reviews/{rid}/default-texts", json={"locale": "fr"}).status_code == 403


def test_the_interface_knows_the_same_words():
    """The web app shows the default words of an older review in the reader's language, from its
    own copy of them (lib/default-texts.json)."""
    path = Path(krinea_api.__file__).parents[2] / "web" / "src" / "lib" / "default-texts.json"
    web = json.loads(path.read_text(encoding="utf-8"))
    for lang in ("en", "fr"):
        assert web["reasons"][lang] == screening.default_reasons(lang)
        assert web["fields"][lang] == {f["name"]: {"label": f["label"], "hint": f["hint"], "options": f["options"]}
                                       for f in extraction_schema.default_schema(lang)}
