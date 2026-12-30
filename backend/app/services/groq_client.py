"""Groq LLM client wrapper.

- Official Groq SDK, model name always from settings (GROQ_MODEL), never hardcoded.
- Bounded retries for transient failures only; auth/permission errors fail fast.
- JSON responses validated against Pydantic schemas before returning.
- No key -> GroqNotConfigured, so non-AI features stay usable (demo mode).
"""
import json
import re
import time
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.core.errors import AppError, GroqNotConfigured

T = TypeVar("T", bound=BaseModel)

_MAX_ATTEMPTS = 3
_JSON_FENCE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL)


class GroqAuthError(AppError):
    def __init__(self, detail: str = ""):
        super().__init__(
            "groq_auth_error",
            f"Groq rejected the API key or model. Check GROQ_API_KEY / GROQ_MODEL. {detail}".strip(),
            400,
        )


class GroqModelUnavailable(AppError):
    def __init__(self, detail: str = ""):
        super().__init__(
            "groq_model_unavailable",
            f"The configured GROQ_MODEL is unavailable. Pick a currently supported model from console.groq.com. {detail}".strip(),
            400,
        )


class GroqRateLimited(AppError):
    def __init__(self, detail: str = ""):
        super().__init__(
            "groq_rate_limited",
            f"Groq rate limit or quota reached. Wait and retry, or lower request size. {detail}".strip(),
            429,
        )


class GroqBadJSON(AppError):
    def __init__(self):
        super().__init__(
            "groq_bad_response",
            "Groq returned output that could not be validated against the expected schema. Try again or adjust the model.",
            502,
        )


class GroqUnavailable(AppError):
    def __init__(self, detail: str = ""):
        super().__init__("groq_unavailable", f"Groq request failed: {detail}".strip(), 502)


def _sdk():
    try:
        import groq
        return groq
    except ImportError:
        raise GroqUnavailable("groq package is not installed (pip install groq)")


class GroqClient:
    """Stateless per-call client; safe to instantiate anywhere."""

    def __init__(self):
        self.settings = get_settings()
        self._client = None

    @property
    def configured(self) -> bool:
        return self.settings.groq_configured

    def status(self) -> dict:
        s = self.settings
        return {
            "configured": s.groq_configured,
            "has_key": bool(s.groq_api_key.strip()),
            "model": s.groq_model or None,
            "base_url": (s.groq_base_url or None) if s.groq_api_key.strip() else None,
            "demo_mode": not s.groq_configured,
        }

    def _get_client(self):
        if self._client is None:
            groq = _sdk()
            kwargs = {"api_key": self.settings.groq_api_key}
            base = self.settings.groq_base_url.strip()
            if base:
                kwargs["base_url"] = base
            self._client = groq.Groq(**kwargs)
        return self._client

    def _create(self, system: str, user: str, max_tokens: int, temperature: float):
        return self._get_client().chat.completions.create(
            model=self.settings.groq_model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            temperature=temperature,
            max_tokens=max_tokens,
            response_format={"type": "json_object"},
        )

    def _call_with_retries(self, system: str, user: str, max_tokens: int, temperature: float) -> str:
        groq = _sdk()
        transient = (
            getattr(groq, "RateLimitError", ()),
            getattr(groq, "APITimeoutError", ()),
            getattr(groq, "APIConnectionError", ()),
            getattr(groq, "InternalServerError", ()),
        )
        last_err = None
        for attempt in range(_MAX_ATTEMPTS):
            try:
                resp = self._create(system, user, max_tokens, temperature)
                return resp.choices[0].message.content or ""
            except groq.AuthenticationError as e:
                raise GroqAuthError(str(e)) from None
            except groq.NotFoundError as e:
                raise GroqModelUnavailable(str(e)) from None
            except groq.PermissionDeniedError as e:
                raise GroqAuthError(str(e)) from None
            except transient as e:
                last_err = e
                if isinstance(e, getattr(groq, "RateLimitError", ()) ):
                    wait = min(float(getattr(getattr(e, "response", None), "headers", {}).get("retry-after", 2**attempt) or 2**attempt), 15)
                else:
                    wait = 2**attempt
                time.sleep(wait)
            except groq.BadRequestError as e:
                raise GroqUnavailable(f"bad request: {e}") from None
            except Exception as e:
                raise GroqUnavailable(str(e)[:300]) from None
        raise GroqUnavailable(f"transient failures persisted: {str(last_err)[:200]}")

    def complete_json(self, system: str, user: str, schema: type[T], max_tokens: int = 4500, temperature: float = 0.4) -> T:
        if not self.configured:
            raise GroqNotConfigured()
        raw = self._call_with_retries(system, user, max_tokens, temperature)
        for attempt in range(2):
            text = raw.strip()
            m = _JSON_FENCE.match(text)
            if m:
                text = m.group(1)
            try:
                data = json.loads(text)
            except json.JSONDecodeError:
                if attempt == 0:
                    raw = self._call_with_retries(
                        system,
                        user + "\n\nIMPORTANT: reply with a single valid JSON object only, no prose, no code fences.",
                        max_tokens,
                        temperature=0.1,
                    )
                    continue
                raise GroqBadJSON() from None
            try:
                return schema.model_validate(data)
            except ValidationError:
                if attempt == 0:
                    raw = self._call_with_retries(
                        system,
                        user + f"\n\nIMPORTANT: the JSON must match this shape exactly: {json.dumps(_shape(schema), ensure_ascii=False)}",
                        max_tokens,
                        temperature=0.1,
                    )
                    continue
                raise GroqBadJSON() from None
        raise GroqBadJSON()

    def ping(self) -> dict:
        """Cheap connectivity check used by the settings screen."""
        if not self.configured:
            return {"ok": False, **self.status()}
        try:
            resp = self._get_client().models.list()
            models = [m.id for m in resp.data]
            ok = self.settings.groq_model in models
            return {"ok": ok, **self.status(),
                    "message": None if ok else f"Model '{self.settings.groq_model}' not in account model list ({len(models)} models available)."}
        except Exception as e:
            return {"ok": False, **self.status(), "message": str(e)[:200]}


def _shape(schema: type[BaseModel]) -> dict:
    """Small JSON-shape hint derived from the schema itself."""
    props = {}
    for name, field in schema.model_fields.items():
        t = field.annotation
        if isinstance(t, type) and issubclass(t, BaseModel):
            props[name] = _shape(t)
        else:
            origin = getattr(t, "__origin__", None)
            if origin is list:
                props[name] = ["string"]
            else:
                props[name] = "string"
    return props
