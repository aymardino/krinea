"""Every code a refusal carries has a sentence in both languages of the interface."""
import json
import re
from pathlib import Path

import krinea_api

API = Path(krinea_api.__file__).parent
MESSAGES = API.parents[1] / "web" / "messages"


def _codes() -> set[str]:
    found: set[str] = set()
    for f in API.rglob("*.py"):
        text = f.read_text(encoding="utf-8")
        found |= set(re.findall(r'Refusal\(\s*[\w.]+,\s*"([a-z_]+)"', text))
        found |= set(re.findall(r'ImportFailure\(\s*"([a-z_]+)"', text))
        found |= set(re.findall(r'"code": "([a-z_]+)"', text))
    return found


def test_each_code_is_translated():
    codes = _codes()
    assert {"bad_credentials", "not_signed_in", "ai_key_needed", "email_failed"} <= codes
    for lang in ("en", "fr"):
        sentences = json.loads((MESSAGES / f"{lang}.json").read_text(encoding="utf-8"))["apiErrors"]
        assert codes <= set(sentences), f"{lang}: {sorted(codes - set(sentences))}"


def test_a_refusal_keeps_its_english_detail(client):
    r = client.get("/auth/me")
    assert r.status_code == 401
    assert r.json() == {"detail": "Not signed in", "code": "not_signed_in"}
