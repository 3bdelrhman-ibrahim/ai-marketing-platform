"""Groq service behavior: demo mode, JSON validation, error mapping, key secrecy."""
import json

from app.core.errors import GroqNotConfigured
from app.schemas import CompetitorAnalysisResult, WeeklyPlanResult
from app.services.groq_client import GroqClient


def test_demo_mode_without_key(monkeypatch):
    from app.core.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "groq_api_key", "", raising=False)
    monkeypatch.setattr(s, "groq_model", "", raising=False)
    client = GroqClient()
    assert client.configured is False
    status = client.status()
    assert status["demo_mode"] is True and status["configured"] is False
    try:
        client.complete_json("sys", "user", CompetitorAnalysisResult)
        assert False, "should have raised"
    except GroqNotConfigured as e:
        assert e.code == "groq_not_configured"


def test_ai_endpoints_report_missing_key(client, auth_headers):
    headers, _ = auth_headers
    r = client.post("/api/intelligence/analyze", json={}, headers=headers)
    assert r.status_code == 400
    assert r.json()["error"]["code"] in ("groq_not_configured", "no_data")
    r = client.post("/api/studio/generate", json={"topic": "قهوة الصباح"}, headers=headers)
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "groq_not_configured"
    assert client.get("/api/competitors", headers=headers).status_code == 200


class _FakeCompletions:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs)

        class Msg:
            def __init__(self, content):
                self.content = content

        class Choice:
            def __init__(self, content):
                self.message = Msg(content)

        class Resp:
            def __init__(self, content):
                self.choices = [Choice(content)]

        item = self.responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return Resp(item)


def test_complete_json_validates_and_repairs(monkeypatch):
    import groq as groq_sdk

    from app.core.config import get_settings
    s = get_settings()
    monkeypatch.setattr(s, "groq_api_key", "gsk_test", raising=False)
    monkeypatch.setattr(s, "groq_model", "test-model-x", raising=False)
    monkeypatch.setattr(s, "groq_base_url", "", raising=False)

    client = GroqClient()
    good = json.dumps({
        "observed_facts": ["f1"], "themes": ["t"], "hooks": [], "ctas": [], "formats": [],
        "messaging_patterns": [], "audience_pain_points": [], "high_engagement_observations": [],
        "hypotheses": [], "content_gaps": [], "differentiation_opportunities": [],
        "swot": {"strengths": [], "weaknesses": [], "opportunities": [], "threats": []},
        "positioning_recommendations": [], "campaign_ideas": [], "experiments": [], "missing_information": [],
    })
    fake = _FakeCompletions(["not json at all", f"```json\n{good}\n```"])
    monkeypatch.setattr(client, "_get_client", lambda: type("C", (), {"chat": type("S", (), {"completions": fake})})())
    result = client.complete_json("sys", "usr", CompetitorAnalysisResult)
    assert result.observed_facts == ["f1"]
    assert len(fake.calls) == 2


def test_auth_error_not_retried(monkeypatch):
    import groq as groq_sdk

    from app.core.config import get_settings
    from app.services.groq_client import GroqAuthError
    s = get_settings()
    monkeypatch.setattr(s, "groq_api_key", "gsk_bad", raising=False)
    monkeypatch.setattr(s, "groq_model", "m", raising=False)
    client = GroqClient()
    calls = {"n": 0}

    def raise_auth(**kw):
        calls["n"] += 1
        import httpx
        req = httpx.Request("POST", "https://api.groq.com/test")
        resp = httpx.Response(401, request=req, json={"error": {"message": "bad key"}})
        raise groq_sdk.AuthenticationError(message="bad key", response=resp, body=None)

    fake = type("C", (), {"chat": type("S", (), {"completions": type("P", (), {"create": staticmethod(raise_auth)})})})()
    monkeypatch.setattr(client, "_get_client", lambda: fake)
    try:
        client.complete_json("s", "u", WeeklyPlanResult)
        assert False
    except GroqAuthError:
        assert calls["n"] == 1


def test_transient_errors_retried_bounded(monkeypatch):
    import groq as groq_sdk

    from app.core.config import get_settings
    from app.services.groq_client import GroqUnavailable
    s = get_settings()
    monkeypatch.setattr(s, "groq_api_key", "gsk_x", raising=False)
    monkeypatch.setattr(s, "groq_model", "m", raising=False)
    monkeypatch.setattr(s, "groq_base_url", "", raising=False)
    client = GroqClient()
    calls = {"n": 0}
    monkeypatch.setattr("time.sleep", lambda *_: None)

    def raise_conn(**kw):
        calls["n"] += 1
        raise groq_sdk.APIConnectionError(request=None)

    fake = type("C", (), {"chat": type("S", (), {"completions": type("P", (), {"create": staticmethod(raise_conn)})})})()
    monkeypatch.setattr(client, "_get_client", lambda: fake)
    try:
        client.complete_json("s", "u", WeeklyPlanResult)
        assert False
    except GroqUnavailable:
        assert calls["n"] == 3


def test_api_key_never_leaks_in_responses(client, auth_headers):
    headers, _ = auth_headers
    r = client.get("/api/settings", headers=headers)
    text = r.text
    assert "gsk_" not in text
    groq_block = r.json()["groq"]
    assert "api_key" not in groq_block and "GROQ_API_KEY" not in str(groq_block.get("base_url"))
    assert groq_block["has_key"] in (True, False)
