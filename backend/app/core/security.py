"""Password hashing (PBKDF2-HMAC-SHA256) and JWT tokens. Stdlib only - no external crypto deps."""
import hashlib
import hmac
import secrets
import time
from datetime import datetime, timezone

import jwt

from app.core.config import get_settings

_ITERATIONS = 260_000


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), _ITERATIONS)
    return f"pbkdf2_sha256${_ITERATIONS}${salt}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, iterations, salt, expected = stored.split("$")
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt), int(iterations)
        )
        return hmac.compare_digest(digest.hex(), expected)
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: int, workspace_id: int) -> str:
    settings = get_settings()
    payload = {
        "sub": str(user_id),
        "ws": workspace_id,
        "iat": int(time.time()),
        "exp": int(time.time()) + settings.access_token_hours * 3600,
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_access_token(token: str) -> dict | None:
    try:
        return jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def utcnow() -> datetime:
    return datetime.now(timezone.utc)
