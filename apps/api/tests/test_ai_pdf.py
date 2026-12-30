"""What of a PDF goes to an AI provider: the file, or its text (D-86)."""
import pytest

from krinea_api.services import ai, storage
from krinea_core import llm


class ProviderError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.status_code = code


def _ask(monkeypatch, provider, data, first_error=None):
    calls = []

    def answer(prompt, provider, key, model=None, **kw):
        calls.append((prompt, "pdf" in kw))
        if first_error and len(calls) == 1:
            raise first_error
        return {"decision": "include"}, llm.Usage(1, 1)

    monkeypatch.setattr(llm, "call_json", answer)
    ai.ask_about_pdf(lambda attached: "file" if attached else "text", data, provider, "k", "m", "screening", 1024)
    return calls


def test_claude_and_gemini_get_the_file_and_deepseek_the_text(monkeypatch, pdf_bytes):
    for provider in ("claude", "gemini"):
        assert _ask(monkeypatch, provider, pdf_bytes) == [("file", True)]
    assert _ask(monkeypatch, "deepseek", pdf_bytes) == [("text", False)]


def test_a_large_pdf_goes_as_text(monkeypatch, pdf_bytes):
    monkeypatch.setattr(storage, "MAX_AI_PDF_BYTES", len(pdf_bytes) - 1)
    assert _ask(monkeypatch, "claude", pdf_bytes) == [("text", False)]
    monkeypatch.undo()
    monkeypatch.setattr(storage, "MAX_AI_PDF_PAGES", 0)
    assert _ask(monkeypatch, "claude", pdf_bytes) == [("text", False)]


def test_a_file_the_provider_turns_down_goes_as_text(monkeypatch, pdf_bytes):
    refused = ProviderError(400, "The PDF specified was not valid.")
    assert _ask(monkeypatch, "claude", pdf_bytes, refused) == [("file", True), ("text", False)]
    for other in (ProviderError(401, "invalid x-api-key"), ProviderError(429, "rate_limit_error"),
                  ProviderError(400, "Your credit balance is too low"), llm.LLMError("declined", "refused")):
        with pytest.raises(type(other)):                     # the text would fail the same way
            _ask(monkeypatch, "claude", pdf_bytes, other)


def test_a_model_name_pasted_with_invisible_characters_is_cleaned():
    for typed in (" claude-sonnet-5-6", "claude-sonnet-5-6\u00a0", "claude\u2011sonnet\u20115\u20116", "\u200bclaude-sonnet-5-6"):
        assert ai.model_name(typed) == "claude-sonnet-5-6"
    assert ai.model_name("  ") == ai.model_name(None) == ""
