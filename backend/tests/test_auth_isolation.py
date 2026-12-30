"""Auth, workspace isolation, and brand CRUD tests."""
from conftest import make_user


def test_register_login_me(client):
    from uuid import uuid4
    email = f"new-{uuid4().hex[:8]}@test.local"
    r = client.post("/api/auth/register", json={
        "email": email, "password": "longpassword1", "name": "New", "workspace_name": "WS"})
    assert r.status_code == 200, r.text
    token = r.json()["token"]
    assert token

    r = client.post("/api/auth/login", json={"email": email, "password": "longpassword1"})
    assert r.status_code == 200
    assert r.json()["user"]["email"] == email

    r = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200

    r = client.post("/api/auth/login", json={"email": email, "password": "wrongpass123"})
    assert r.status_code == 401


def test_endpoints_require_auth(client):
    for path in ("/api/brands", "/api/competitors", "/api/dashboard/summary", "/api/calendar"):
        assert client.get(path).status_code == 401


def test_password_hashing_roundtrip(db):
    from app.core.security import hash_password, verify_password
    h = hash_password("s3cret-pass")
    assert h != "s3cret-pass" and "pbkdf2" in h
    assert verify_password("s3cret-pass", h)
    assert not verify_password("other", h)


def test_workspace_isolation(client, db, auth_headers):
    headers, ws = auth_headers
    r = client.post("/api/brands", json={"name": "BrandA"}, headers=headers)
    assert r.status_code == 200
    brand_a_id = r.json()["id"]

    user_b, ws_b = make_user(db, email="b@test.local", ws_name="WS-B")
    from app.core.security import create_access_token
    token_b = create_access_token(user_b.id, ws_b.id)
    headers_b = {"Authorization": f"Bearer {token_b}"}
    r = client.get("/api/brands", headers=headers_b)
    assert r.status_code == 200 and all(b["id"] != brand_a_id for b in r.json())
    r = client.put(f"/api/brands/{brand_a_id}", json={"name": "HACKED"}, headers=headers_b)
    assert r.status_code == 404


def test_brand_crud(client, auth_headers):
    headers, _ = auth_headers
    r = client.post("/api/brands", json={"name": "بيت القهوة", "industry": "قهوة", "country": "EG"}, headers=headers)
    assert r.status_code == 200
    bid = r.json()["id"]
    r = client.get("/api/brands", headers=headers)
    assert any(b["id"] == bid for b in r.json())
    r = client.put(f"/api/brands/{bid}", json={"name": "Updated", "industry": "قهوة", "country": "EG"}, headers=headers)
    assert r.json()["name"] == "Updated"
    r = client.delete(f"/api/brands/{bid}", headers=headers)
    assert r.status_code == 200


def test_demo_login_seeded(client, demo_headers):
    r = client.get("/api/competitors", headers=demo_headers)
    assert r.status_code == 200
    comps = r.json()
    assert len(comps) >= 3
    assert all(c["is_demo"] for c in comps)
