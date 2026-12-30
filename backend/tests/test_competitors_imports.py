"""Competitor CRUD, posts, CSV import, comparison, and URL validation."""
import io

COMP_CSV = """platform,post_url,text,content_type,published_at,likes,comments,shares
instagram,https://inst.example/p/1,عرض جديد للقهوة,post,2026-10-01,100,10,2
instagram,,,post,bad-date,50,5,1
facebook,,منشور بدون لينك,post,2026-10-02,,
"""


def test_competitor_crud_and_posts(client, auth_headers):
    headers, _ = auth_headers
    r = client.post("/api/competitors", json={"name": "منافس ١", "website": "https://comp.example"}, headers=headers)
    assert r.status_code == 200
    cid = r.json()["id"]

    r = client.post(f"/api/competitors/{cid}/posts", json={
        "platform": "instagram", "text": "منشور منافس تجريبي", "likes": 42, "comments": 3,
    }, headers=headers)
    assert r.status_code == 200
    assert r.json()["source_method"] == "manual"

    r = client.post(f"/api/competitors/{cid}/posts", json={"platform": "x", "text": ""}, headers=headers)
    assert r.status_code == 400

    r = client.get("/api/competitors/posts?competitor_id=" + str(cid), headers=headers)
    assert len(r.json()) == 1

    r = client.get("/api/competitors/comparison", headers=headers)
    assert r.status_code == 200
    row = next(c for c in r.json()["competitors"] if c["id"] == cid)
    assert row["posts_collected"] == 1 and row["avg_likes"] == 42.0

    r = client.delete(f"/api/competitors/{cid}", headers=headers)
    assert r.status_code == 200


def test_ssrf_guard_rejects_internal_urls(client, auth_headers):
    headers, _ = auth_headers
    r = client.post("/api/competitors", json={"name": "X", "website": "http://localhost/admin"}, headers=headers)
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "bad_url"
    r = client.post("/api/competitors", json={"name": "X", "website": "file:///etc/passwd"}, headers=headers)
    assert r.status_code == 400


def test_competitor_csv_import_preview_and_commit(client, auth_headers):
    headers, _ = auth_headers
    cid = client.post("/api/competitors", json={"name": "CSV منافس"}, headers=headers).json()["id"]

    files = {"file": ("posts.csv", io.BytesIO(COMP_CSV.encode("utf-8")), "text/csv")}
    r = client.post(f"/api/competitors/{cid}/import/preview", files=files, headers=headers)
    assert r.status_code == 200
    assert r.json()["row_count"] == 3 and "text" in r.json()["columns"]

    mapping = {"platform": "platform", "post_url": "post_url", "text": "text",
               "content_type": "content_type", "published_at": "published_at",
               "likes": "likes", "comments": "comments", "shares": "shares"}
    files = {"file": ("posts.csv", io.BytesIO(COMP_CSV.encode("utf-8")), "text/csv")}
    r = client.post(f"/api/competitors/{cid}/import/commit", files=files,
                    data={"mapping": __import__("json").dumps(mapping)}, headers=headers)
    body = r.json()
    assert body["imported"] == 2
    assert body["total"] == 3
    assert any("row" in inv for inv in body["invalid"]) and len(body["invalid"]) == 1

    files = {"file": ("posts.csv", io.BytesIO(COMP_CSV.encode("utf-8")), "text/csv")}
    r = client.post(f"/api/competitors/{cid}/import/commit", files=files,
                    data={"mapping": __import__("json").dumps(mapping)}, headers=headers)
    assert r.json()["imported"] == 0


def test_upload_validation(client, auth_headers):
    headers, _ = auth_headers
    files = {"file": ("posts.exe", io.BytesIO(b"MZ..."), "application/octet-stream")}
    r = client.post("/api/competitors/1/import/preview", files=files, headers=headers)
    assert r.status_code == 400
    files = {"file": ("empty.csv", io.BytesIO(b"a,b\n"), "text/csv")}
    r = client.post("/api/competitors/1/import/preview", files=files, headers=headers)
    assert r.status_code == 400
