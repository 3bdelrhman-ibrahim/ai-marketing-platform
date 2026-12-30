"""Small shared utilities."""
from urllib.parse import urlparse

from app.core.errors import AppError

_BLOCKED_HOSTS = ("localhost", "127.0.0.1", "0.0.0.0", "::1", "metadata.google.internal")


def validate_public_url(url: str, field: str = "url") -> str:
    """Reject non-HTTP(S) and obviously-internal URLs (basic SSRF guard for any future fetch)."""
    if not url:
        return url
    try:
        p = urlparse(url)
    except ValueError:
        raise AppError("bad_url", f"Invalid {field}.")
    if p.scheme not in ("http", "https"):
        raise AppError("bad_url", f"{field} must start with http:// or https://")
    host = (p.hostname or "").lower()
    if host in _BLOCKED_HOSTS or host.endswith(".internal") or host.endswith(".local"):
        raise AppError("bad_url", f"{field} points to an internal address and is not allowed.")
    return url
