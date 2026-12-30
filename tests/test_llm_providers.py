"""Provider calls and what their failures mean (krinea_core.llm), with no network and no key:
the Gemini call goes through a fake google-genai client, and the errors are shaped like the
SDKs' own (an HTTP status in `code` or `status_code`, the provider's message)."""
from types import SimpleNamespace

import pytest

from krinea_core import llm


class ProviderError(Exception):
    def __init__(self, message, code=None, status_code=None):
        super().__init__(message)
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code


@pytest.mark.parametrize("error, kind", [
    # Gemini, as its API answers made-up keys (old "AIza" and new "AQ." formats)
    (ProviderError("400 INVALID_ARGUMENT. {'message': 'API key not valid. Please pass a valid API key.', "
                   "'reason': 'API_KEY_INVALID'}", code=400), "key"),
    (ProviderError("401 UNAUTHENTICATED. {'message': 'API key not valid. Please pass a valid API key.', "
                   "'reason': 'ACCESS_TOKEN_TYPE_UNSUPPORTED'}", code=401), "key"),
    (ProviderError("404 NOT_FOUND. models/gemini-2.5-flash is not found for API version v1beta", code=404), "model"),
    (ProviderError("403 PERMISSION_DENIED. This model is no longer available to new users.", code=403), "model"),
    (ProviderError("403 PERMISSION_DENIED. Generative Language API has not been used in project 1", code=403), "key"),
    (ProviderError("429 RESOURCE_EXHAUSTED. You exceeded your current quota, please check your plan and "
                   "billing details.", code=429), "quota"),
    # Anthropic and DeepSeek (OpenAI SDK)
    (ProviderError("Error code: 401 - {'type': 'authentication_error', 'message': 'invalid x-api-key'}",
                   status_code=401), "key"),
    (ProviderError("Error code: 400 - Your credit balance is too low to access the Anthropic API.",
                   status_code=400), "credit"),
    (ProviderError("Error code: 402 - Insufficient Balance", status_code=402), "credit"),
    (ProviderError("Error code: 400 - Model Not Exist", status_code=400), "model"),
    (ProviderError("Error code: 429 - rate_limit_error", status_code=429), "quota"),
    # no usable answer, and the rest
    (llm.LLMError("gemini/gemini-x did not return valid JSON: Expecting value"), "output"),
    (TimeoutError("The read operation timed out"), "other"),
])
def test_error_kind(error, kind):
    assert llm.error_kind(error) == kind


def test_retry_after_waits_out_rate_limits_but_not_daily_quotas():
    per_minute = ProviderError("429 RESOURCE_EXHAUSTED. {'details': [{'quotaId': "
                               "'GenerateRequestsPerMinutePerProjectPerModel-FreeTier'}, {'@type': "
                               "'type.googleapis.com/google.rpc.RetryInfo', 'retryDelay': '31s'}]}", code=429)
    assert llm.retry_after(per_minute) == 32.0
    assert llm.retry_after(ProviderError("Quota exceeded. Please retry in 7.5s.", code=429)) == 8.5
    assert llm.retry_after(ProviderError("rate_limit_error", status_code=429)) == 20.0     # no delay given
    assert llm.retry_after(ProviderError("'retryDelay': '600s'", code=429)) == 60.0       # capped
    daily = ProviderError("429 RESOURCE_EXHAUSTED. {'quotaId': 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', "
                          "'retryDelay': '31s'}", code=429)
    assert llm.retry_after(daily) is None                                                 # resets tomorrow
    assert llm.retry_after(ProviderError("API key not valid", code=400)) is None


def test_gemini_call_uses_its_own_client_and_leaves_room_for_thinking(monkeypatch):
    from google import genai
    seen = {}

    class Models:
        def generate_content(self, *, model, contents, config):
            seen.update(model=model, contents=contents, config=config)
            usage = SimpleNamespace(prompt_token_count=100, candidates_token_count=20, thoughts_token_count=300)
            return SimpleNamespace(text='{"decision": "include"}', usage_metadata=usage)

    class Client:
        def __init__(self, *, api_key, http_options=None):
            seen["key"] = api_key
            self.models = Models()

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            seen["closed"] = True

    monkeypatch.setattr(genai, "Client", Client)
    data, usage = llm.call_json("Screen this record", "gemini", "AQ.test-key", purpose="screening", max_tokens=1024)

    assert data == {"decision": "include"}
    assert (usage.input_tokens, usage.output_tokens) == (100, 320)     # thinking is billed as output
    assert seen["key"] == "AQ.test-key" and seen["closed"]
    assert seen["model"] == llm.DEFAULT_MODELS["screening"]["gemini"] == "gemini-3.8-flash"
    config = seen["config"]
    assert config.max_output_tokens == 1024 + llm.GEMINI_THINKING_TOKENS    # 1024 would leave no room to answer
    assert config.response_mime_type == "application/json" and config.temperature is None


def test_no_default_model_is_one_google_closed_to_new_projects():
    for purpose in ("screening", "extraction"):
        assert not llm.DEFAULT_MODELS[purpose]["gemini"].startswith(("gemini-2.", "gemini-1."))


def fake_claude(monkeypatch, replies):
    """A stand-in for the Anthropic client: `replies` are (blocks, stop_reason), one a call.
    Returns the list the requests are added to."""
    import anthropic
    seen = []

    class Stream:
        def __init__(self, blocks, stop_reason):
            usage = SimpleNamespace(input_tokens=100, output_tokens=50)
            self.message = SimpleNamespace(content=blocks, stop_reason=stop_reason, usage=usage)

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            pass

        def get_final_message(self):
            return self.message

    class Client:
        def __init__(self, *, api_key):
            self.messages = self

        def stream(self, **kwargs):
            seen.append(kwargs)
            return Stream(*replies.pop(0))

    monkeypatch.setattr(anthropic, "Anthropic", Client)
    return seen


THINKING = SimpleNamespace(type="thinking", thinking="", signature="x")
TEXT = SimpleNamespace(type="text", text='{"decision": "include"}')


@pytest.mark.parametrize("model, purpose, effort", [
    ("claude-haiku-5-5", "screening", {"effort": "high"}),
    ("claude-haiku-5-5", "extraction", None),
    ("claude-haiku-4-5", "screening", None),              # refuses the setting
    ("claude-sonnet-5-5", "screening", None),
])
def test_claude_has_room_to_think_before_it_answers(monkeypatch, model, purpose, effort):
    seen = fake_claude(monkeypatch, [([THINKING, TEXT], "end_turn")])
    data, usage = llm.call_json("Criteria STUDY TEXT: a study", "claude", "k", model, purpose=purpose, max_tokens=1024)
    assert data == {"decision": "include"} and usage.total == 150
    assert seen[0]["max_tokens"] == 1024 + llm.CLAUDE_THINKING_TOKENS     # 1024 went on the thinking alone (D-83)
    assert seen[0].get("output_config") == effort


def test_an_answer_that_never_came_says_why(monkeypatch):
    # The limit reached while thinking: tried again, then reported as such.
    seen = fake_claude(monkeypatch, [([THINKING], "max_tokens")] * 2)
    with pytest.raises(llm.LLMError, match="output limit") as e:
        llm.call_json("p", "claude", "k")
    assert llm.error_kind(e.value) == "cut" and len(seen) == 2
    # Declined: not tried again, and what was written before is not taken for an answer.
    seen = fake_claude(monkeypatch, [([TEXT], "refusal")])
    with pytest.raises(llm.LLMError, match="declined") as e:
        llm.call_json("p", "claude", "k")
    assert llm.error_kind(e.value) == "refused" and len(seen) == 1
    # Text that is no JSON stays "output".
    fake_claude(monkeypatch, [([SimpleNamespace(type="text", text="I would include it.")], "end_turn")] * 2)
    with pytest.raises(llm.LLMError, match="valid JSON") as e:
        llm.call_json("p", "claude", "k")
    assert llm.error_kind(e.value) == "output"


def test_endings_are_read_in_the_words_of_each_provider():
    from google.genai import types
    assert llm._ending(types.FinishReason.MAX_TOKENS) == llm._ending("length") == "cut"
    assert llm._ending(types.FinishReason.SAFETY) == llm._ending("content_filter") == "refused"
    assert llm._ending(types.FinishReason.STOP) == llm._ending("stop") == llm._ending(None) == ""


def test_a_pdf_goes_as_a_file_before_the_question(monkeypatch):
    seen = fake_claude(monkeypatch, [([TEXT], "end_turn")])
    llm.call_json("Criteria STUDY TEXT: the attached PDF", "claude", "k", pdf=b"%PDF-1.7")
    document, text = seen[0]["messages"][0]["content"]
    assert document["source"] == {"type": "base64", "media_type": "application/pdf", "data": "JVBERi0xLjc="}
    assert text == {"type": "text", "text": "STUDY TEXT: the attached PDF"}
    with pytest.raises(llm.LLMError, match="PDF"):
        llm.call_json("p", "deepseek", "k", pdf=b"%PDF-1.7")
