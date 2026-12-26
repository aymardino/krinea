"""The extraction of a study between the AI and the people: what is typed is saved without
verifying anything, verified values stay until a person says otherwise, a draft of the AI that ends
late takes nothing away, replaced values can be brought back, and a failure says what it is."""
import io
import json
from pathlib import Path

import pytest

import krinea_api
from krinea_api import models
from krinea_api.db import session_factory
from krinea_api.services import extractions, jobs
from krinea_core import extraction_schema, llm
from tests.conftest import register

KEY = "AQ.secret-test-key-1234567890"
RIS = "\n".join(f"TY  - JOUR\nAU  - Author {i}\nTI  - Solar mini-grid study number {i}\nPY  - 2020\nER  - \n" for i in range(1, 8))
FORM = [{"name": "country", "label": "Country", "kind": "text", "required": True},
        {"name": "design", "label": "Design", "kind": "enum", "options": ["trial", "cohort"]},
        {"name": "sample", "label": "Sample", "kind": "number"}]
ANSWER = {"country": {"value": "Kenya", "quote": "villages in Kenya"}, "design": {"value": "cohort", "quote": "a cohort"},
          "sample": {"value": "120", "quote": "120 villages"}}


class ProviderError(Exception):
    def __init__(self, code: int, message: str):
        super().__init__(message)
        self.code = code


@pytest.fixture
def study(client, pdf_bytes):
    """A review with its form, a key, and seven studies included at full text, each with its PDF."""
    def make(email: str, n: int = 7) -> tuple[str, list[int]]:
        register(client, email, "Alice")
        rid = client.post("/reviews", json={"title": "Extraction"}).json()["id"]
        client.patch(f"/reviews/{rid}", json={"extraction_schema": FORM})
        client.put("/auth/keys/gemini", json={"key": KEY})
        client.post(f"/reviews/{rid}/imports", files={"files": ("s.ris", io.BytesIO(RIS.encode()), "text/plain")})
        ids = [r["id"] for r in client.get(f"/reviews/{rid}/records?stage=ta&view=all").json()["items"]][:n]
        for i in ids:
            for stage in ("ta", "ft"):
                client.post(f"/reviews/{rid}/records/{i}/decision", json={"stage": stage, "decision": "include"})
            assert client.post(f"/reviews/{rid}/records/{i}/pdf", files={"file": ("p.pdf", pdf_bytes, "application/pdf")}).status_code == 200
        return rid, ids
    return make


def answers(monkeypatch, *replies, before=None):
    """The provider answers `replies` in turn, the last one for good; `before` runs during a call."""
    left = list(replies)

    def call(prompt, provider, key, model=None, **kw):
        if before:
            before()
        reply = left.pop(0) if len(left) > 1 else left[0]
        if isinstance(reply, Exception):
            raise reply
        return reply, llm.Usage(10, 5)
    monkeypatch.setattr(llm, "call_json", call)


def run(client, rid, ids, **more):
    r = client.post(f"/reviews/{rid}/extraction/run", json={"record_ids": ids, **more})
    assert r.status_code == 200 and r.json()["status"] == "done", r.text
    return r.json()["result"]


def test_what_is_typed_is_a_draft_until_it_is_verified(client, study):
    rid, [a] = study("ex-typed@example.org", 1)
    url = f"/reviews/{rid}/extraction/{a}"
    assert client.get(url).json()["code"] == "extraction_missing"
    ex = client.patch(url, json={"values": {"country": "Kenya", "not_a_field": "x"}}).json()
    assert (ex["status"], ex["values"], ex["edited_by"], ex["typed"]) == ("draft", {"country": "Kenya"}, "Alice", ["country"])
    assert ex["checks"] == {} and ex["verified_at"] is None            # a person typed it: no quote asked for
    # Field by field: what another field holds is not touched.
    ex = client.patch(url, json={"values": {"sample": "120"}}).json()
    assert ex["values"] == {"country": "Kenya", "sample": "120"} and ex["version"] == 2
    assert client.get(f"/reviews/{rid}/export/extractions.csv").text.count("\n") == 1      # verified ones only
    ex = client.put(url, json={"values": ex["values"], "version": ex["version"]}).json()
    assert (ex["status"], ex["verified_by"], ex["version"]) == ("verified", "Alice", 3)
    assert client.get(f"/reviews/{rid}/extraction").json()[0]["verified_by"] == "Alice"


def test_a_correction_leaves_the_verified_values_until_it_is_verified(client, study):
    rid, [a] = study("ex-pending@example.org", 1)
    url = f"/reviews/{rid}/extraction/{a}"
    client.put(url, json={"values": {"country": "Kenya", "sample": "120"}})
    ex = client.patch(url, json={"values": {"country": "Uganda"}}).json()
    assert (ex["status"], ex["values"]["country"], ex["pending"]) == ("verified", "Kenya", {"country": "Uganda"})
    assert "Uganda" not in client.get(f"/reviews/{rid}/export/extractions.csv").text
    assert client.patch(url, json={"values": {"country": "Kenya"}}).json()["pending"] == {}    # back to what it was
    client.patch(url, json={"values": {"country": "Uganda"}})
    ex = client.delete(f"{url}/pending").json()
    assert (ex["pending"], ex["values"]["country"], ex["versions"]) == ({}, "Kenya", [])
    # Verified again: the former values can be brought back as they were, with who verified them.
    client.patch(url, json={"values": {"country": "Uganda"}})
    ex = client.put(url, json={"values": {"country": "Uganda", "sample": "120"}}).json()
    assert ex["values"]["country"] == "Uganda" and [v["status"] for v in ex["versions"]] == ["verified"]
    ex = client.post(f"{url}/restore", json={"version_id": ex["versions"][0]["id"], "version": ex["version"]}).json()
    assert (ex["status"], ex["values"]["country"], ex["pending"], ex["verified_by"]) == ("verified", "Kenya", {}, "Alice")
    assert len(ex["versions"]) == 1                                                        # and those it replaced


def test_a_form_read_before_a_change_is_not_verified_over_it(client, study, monkeypatch):
    rid, [a] = study("ex-version@example.org", 1)
    url = f"/reviews/{rid}/extraction/{a}"
    answers(monkeypatch, ANSWER)
    run(client, rid, [a])
    version = client.get(url).json()["version"]
    client.patch(url, json={"values": {"country": "Mali"}})
    r = client.put(url, json={"values": {"country": "Kenya"}, "version": version})
    assert r.status_code == 409 and r.json()["code"] == "extraction_changed"
    assert client.get(url).json()["status"] == "draft"


def test_the_ai_replaces_the_work_of_a_person_only_when_told_to(client, study, monkeypatch):
    rid, [a, b, c] = study("ex-replace@example.org", 3)
    answers(monkeypatch, ANSWER)
    client.put(f"/reviews/{rid}/extraction/{a}", json={"values": {"country": "Uganda"}})
    client.patch(f"/reviews/{rid}/extraction/{b}", json={"values": {"country": "Mali"}})
    r = client.post(f"/reviews/{rid}/extraction/run", json={"record_ids": [a, b]})
    assert (r.status_code, r.json()["code"], r.json()["params"]) == (409, "extraction_replaces", {"n": 2})
    assert run(client, rid, [a, b, c])["ok"] == 1                       # the study nobody had touched
    assert client.get(f"/reviews/{rid}/extraction/{a}").json()["values"] == {"country": "Uganda"}
    assert run(client, rid, [c])["ok"] == 1                             # an untouched draft can be redone
    assert client.get(f"/reviews/{rid}/extraction/{c}").json()["versions"] == []
    assert run(client, rid, [a, b], replace=True)["ok"] == 2
    ex = client.get(f"/reviews/{rid}/extraction/{a}").json()
    assert (ex["status"], ex["values"]["country"], ex["typed"], ex["verified_by"]) == ("draft", "Kenya", [], "")
    ex = client.post(f"/reviews/{rid}/extraction/{a}/restore", json={"version_id": ex["versions"][0]["id"]}).json()
    assert (ex["status"], ex["values"], ex["verified_by"]) == ("verified", {"country": "Uganda"}, "Alice")
    # An AI draft nobody corrected is not kept: it can be asked for again.
    assert ex["versions"] == []


def test_a_draft_that_ends_late_takes_nothing_away(client, study, monkeypatch):
    """While the provider answers, a person types in one study and verifies another."""
    rid, [a, b] = study("ex-late@example.org", 2)
    todo = [lambda: client.patch(f"/reviews/{rid}/extraction/{a}", json={"values": {"country": "Mali"}}),
            lambda: client.put(f"/reviews/{rid}/extraction/{b}", json={"values": {"country": "Togo"}})]
    answers(monkeypatch, ANSWER, before=lambda: todo.pop(0)())
    res = run(client, rid, [a, b])
    assert (res["ok"], res["settled"], res["failed"]) == (1, 1, 0)
    ex = client.get(f"/reviews/{rid}/extraction/{a}").json()
    assert (ex["values"], ex["typed"]) == ({"country": "Mali", "design": "cohort", "sample": "120"}, ["country"])
    assert ex["ai_values"]["country"] == "Kenya"
    ex = client.get(f"/reviews/{rid}/extraction/{b}").json()
    assert (ex["status"], ex["values"]) == ("verified", {"country": "Togo"})


def test_a_failure_is_classified_and_takes_no_value_away(client, study, monkeypatch):
    rid, [a, b] = study("ex-fail@example.org", 2)
    answers(monkeypatch, ProviderError(429, f"429 RESOURCE_EXHAUSTED: quota per day exceeded ({KEY})"))
    res = run(client, rid, [a, b])
    assert (res["failed"], res["stopped"], res["error_kind"], res["done"]) == (1, True, "quota", 1)
    assert [e["record_id"] for e in client.get(f"/reviews/{rid}/extraction").json()] == [a]    # b was not tried
    ex = client.get(f"/reviews/{rid}/extraction/{a}").json()
    assert (ex["status"], ex["failure"]["kind"], ex["failure"]["provider"]) == ("failed", "quota", "gemini")
    assert KEY not in json.dumps(ex) and "[key]" in ex["failure"]["detail"]
    assert ex["checks"] == {} and ex["flags"] == {}                      # nothing typed: nothing to reproach
    # Filled in by hand from there: a draft like any other.
    assert client.patch(f"/reviews/{rid}/extraction/{a}", json={"values": {"country": "Kenya"}}).json()["failure"] is None
    # A new failure on a study that has values leaves them, and its status.
    client.put(f"/reviews/{rid}/extraction/{a}", json={"values": {"country": "Kenya"}})
    run(client, rid, [a], replace=True)
    ex = client.get(f"/reviews/{rid}/extraction/{a}").json()
    assert (ex["status"], ex["values"], ex["failure"]["kind"]) == ("verified", {"country": "Kenya"}, "quota")


def test_each_kind_of_failure(client, study, monkeypatch):
    rid, ids = study("ex-kinds@example.org", 6)
    monkeypatch.setattr(jobs.time, "sleep", lambda s: None)

    def kind(i):
        return client.get(f"/reviews/{rid}/extraction/{ids[i]}").json()["failure"]["kind"]

    for i, (error, expected) in enumerate([(ProviderError(401, "invalid x-api-key"), "key"),
                                           (ProviderError(404, "models/x is not found"), "model"),
                                           (ProviderError(503, "The model is overloaded"), "network"),
                                           (llm.LLMError("did not return valid JSON"), "output")]):
        answers(monkeypatch, error)
        run(client, rid, [ids[i]])
        assert kind(i) == expected
    import pymupdf
    blank = pymupdf.open()
    blank.new_page()
    client.post(f"/reviews/{rid}/records/{ids[4]}/pdf", files={"file": ("scan.pdf", blank.tobytes(), "application/pdf")})
    client.delete(f"/reviews/{rid}/records/{ids[5]}/pdf")
    called = []
    answers(monkeypatch, ANSWER, before=lambda: called.append(1))
    assert run(client, rid, ids[4:])["stopped"] is False                 # the paper of a study says nothing of the next
    assert (kind(4), kind(5), called) == ("scan", "nopdf", [])


def test_failures_stored_before_kinds_were_kept():
    def kind(error):
        return extractions.failure_of(models.Extraction(status="failed", error=error, model="m"), None, "gemini")["kind"]
    assert kind("429 RESOURCE_EXHAUSTED: quota exceeded for metric generate_content_requests") == "quota"
    assert kind("ValueError: No PDF on file for this record") == "nopdf"
    assert kind("ValueError: Extracted text too short — the PDF may be scanned (needs OCR)") == "scan"
    assert kind("AIUnavailable: No gemini API key: add yours in Settings") == "nokey"
    assert kind("ServerError: 503 UNAVAILABLE. The model is overloaded.") == "network"
    assert extractions.failure_of(models.Extraction(status="draft", error=""), None, "gemini") is None


def test_an_answer_with_holes_names_the_fields_left(client, study, monkeypatch):
    rid, [a] = study("ex-holes@example.org", 1)
    answers(monkeypatch, {"country": ANSWER["country"]})
    run(client, rid, [a])
    ex = client.get(f"/reviews/{rid}/extraction/{a}").json()
    assert ex["status"] == "draft"
    assert (ex["failure"]["kind"], ex["failure"]["fields"], ex["failure"]["of"]) == ("incomplete", ["design", "sample"], 3)


def test_deleting_an_import_takes_the_work_with_it(client, study):
    rid, [a] = study("ex-delete@example.org", 1)
    client.put(f"/reviews/{rid}/extraction/{a}", json={"values": {"country": "Kenya"}})
    client.put(f"/reviews/{rid}/extraction/{a}", json={"values": {"country": "Mali"}})
    imp = client.get(f"/reviews/{rid}/imports").json()[0]["id"]
    assert client.delete(f"/reviews/{rid}/imports/{imp}").status_code == 200
    db = session_factory()()
    try:
        assert db.get(models.ExtractionWork, a) is None
        assert db.query(models.ExtractionVersion).filter_by(record_id=a).count() == 0
    finally:
        db.close()


def test_checks_and_failures_have_their_sentence_in_both_languages():
    messages = Path(krinea_api.__file__).parents[2] / "web" / "messages"
    for lang in ("en", "fr"):
        t = json.loads((messages / f"{lang}.json").read_text(encoding="utf-8"))["review"]["extraction"]
        assert set(extraction_schema.CHECK_MESSAGES) <= set(t["checks"]), lang
        assert set(extractions.KINDS) <= set(t["failure"]) and set(extractions.KINDS) <= set(t["failureShort"]), lang
