"""Centralized API error handling."""
from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(self, code: str, message: str, status: int = 400, extra: dict | None = None):
        self.code = code
        self.message = message
        self.status = status
        self.extra = extra or {}
        super().__init__(message)


class GroqNotConfigured(AppError):
    def __init__(self):
        super().__init__(
            "groq_not_configured",
            "Groq is not configured. Set GROQ_API_KEY and GROQ_MODEL in backend/.env, restart the backend, then retry. / لم يتم إعداد Groq: أضف GROQ_API_KEY و GROQ_MODEL في ملف backend/.env ثم أعد تشغيل الخادم.",
            400,
        )


class ProviderNotConfigured(AppError):
    def __init__(self, provider: str, kind: str = "provider"):
        super().__init__(
            "provider_not_configured",
            f"{kind} provider '{provider}' is not configured. This feature stays disabled until valid credentials are supplied. / مزود الخدمة '{provider}' غير مهيأ.",
            400,
        )


def register_error_handlers(app) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return JSONResponse(
            status_code=exc.status,
            content={"error": {"code": exc.code, "message": exc.message, **exc.extra}},
        )
