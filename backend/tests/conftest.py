import os
import tempfile
from uuid import uuid4

os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only-0123456789abcdef")
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_social_media.db")
os.environ.setdefault("GROQ_API_KEY", "")
os.environ.setdefault("GROQ_MODEL", "")
os.environ.setdefault("STORAGE_DIR", tempfile.mkdtemp(prefix="mkt_test_storage_"))

import pytest
from fastapi.testclient import TestClient

from app.core.security import create_access_token, hash_password
from app.db.session import SessionLocal, init_db
from app.main import app
from app.models import Base, User, Workspace, WorkspaceMember
from app.seed import seed_demo


@pytest.fixture(scope="session", autouse=True)
def _fresh_db():
    """Clean schema at session start so leftover runs never collide."""
    from app.db.session import engine

    Base.metadata.drop_all(engine)
    init_db()


@pytest.fixture()
def db():
    session = SessionLocal()
    yield session
    session.rollback()
    session.close()


@pytest.fixture()
def client():
    from app.services.scheduler_service import shutdown_scheduler

    with TestClient(app) as c:
        yield c
    shutdown_scheduler()


def make_user(db, email=None, ws_name="Test WS") -> tuple[User, Workspace]:
    user = User(email=email or f"u-{uuid4().hex[:10]}@test.local", name="Tester",
                password_hash=hash_password("password123"))
    db.add(user)
    db.flush()
    ws = Workspace(name=ws_name)
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
    db.commit()
    return user, ws


@pytest.fixture()
def auth_headers(db):
    user, ws = make_user(db)
    token = create_access_token(user.id, ws.id)
    return {"Authorization": f"Bearer {token}"}, ws


@pytest.fixture()
def demo_headers(client):
    r = client.post("/api/auth/login", json={"email": "demo@demo.local", "password": "demo12345"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
