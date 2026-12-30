"""Auth dependencies and a small in-memory per-user rate limiter."""
import time
from collections import defaultdict

from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.security import decode_access_token, utcnow
from app.db.session import get_db
from app.models import AuditLog, User, Workspace, WorkspaceMember

_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)
_RATE_WINDOW = 60
_RATE_MAX = 240


def rate_limit(user_key: str) -> None:
    now = time.time()
    bucket = _RATE_BUCKETS[user_key]
    bucket[:] = [t for t in bucket if now - t < _RATE_WINDOW]
    if len(bucket) >= _RATE_MAX:
        raise HTTPException(status_code=429, detail="Too many requests, slow down.")
    bucket.append(now)


def get_current_user(request: Request, authorization: str | None = Header(None), db: Session = Depends(get_db)) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    payload = decode_access_token(authorization[7:])
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = db.get(User, int(payload["sub"]))
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    request.state.user_id = user.id
    rate_limit(f"u:{user.id}")
    return user


def get_workspace(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Workspace:
    member = (
        db.query(WorkspaceMember)
        .filter(WorkspaceMember.user_id == user.id, WorkspaceMember.role == "owner")
        .first()
    )
    if member:
        ws = db.get(Workspace, member.workspace_id)
        if ws:
            return ws
    raise HTTPException(status_code=403, detail="No workspace for user")


def audit(db: Session, workspace_id: int | None, user_id: int | None, action: str, entity: str = "", entity_id: int | None = None) -> None:
    db.add(AuditLog(workspace_id=workspace_id, user_id=user_id, action=action, entity=entity, entity_id=entity_id, created_at=utcnow()))
