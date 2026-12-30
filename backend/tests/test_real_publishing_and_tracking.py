"""Tests for real publishing adapters, accounts live connection, and competitor web tracking."""
import pytest
from app.services.publishing import (
    PLATFORMS,
    MetaGraphAdapter,
    PublishOutcome,
    TelegramAdapter,
    WebhookAdapter,
    adapter_for,
    validate_account_credentials,
)
from app.services.competitor_tracker import track_competitor
from app.models import Competitor, CompetitorPost


def test_telegram_adapter_and_error_handling():
    adapter = TelegramAdapter({"bot_token": "fake_token", "chat_id": "@fake_chat"})
    assert adapter.platform() == "telegram"
    assert adapter.is_simulated() is False

    class DummyItem:
        id = 123
        topic = "موضوع تجريبي"
        caption = "كابشن المنشور الحقيقي"
        hashtags = ["تسويق", "ذكاء"]

    res = adapter.publish(DummyItem())
    assert res.success is False
    assert "تيليجرام" in res.message or "telegram" in res.message.lower()


def test_webhook_adapter_publish():
    adapter = WebhookAdapter("facebook", {"webhook_url": "https://httpbin.org/post"})
    assert adapter.platform() == "facebook"
    assert adapter.is_simulated() is False

    class DummyItem:
        id = 456
        topic = "Webhook Test Post"
        caption = "Testing real webhook publishing"
        hashtags = ["automation"]
        cta = "Visit website"

    res = adapter.publish(DummyItem())
    assert isinstance(res, PublishOutcome)


def test_competitor_social_profiles_and_tracking(client, auth_headers, db):
    headers, ws = auth_headers

    comp_data = {
        "name": "شركة منافسة كبرى",
        "website": "https://example.com",
        "industry": "Ecommerce",
        "notes": "منافس رئيسي في السوق",
        "social_profiles": [
            {"platform": "facebook", "url": "https://facebook.com/example_page"},
            {"platform": "instagram", "url": "https://instagram.com/example_profile"},
            {"platform": "x", "url": "https://x.com/example_brand"},
        ],
    }
    r = client.post("/api/competitors", json=comp_data, headers=headers)
    assert r.status_code == 200
    comp = r.json()
    cid = comp["id"]
    assert len(comp["social_profiles"]) == 3

    comp_data["name"] = "شركة منافسة كبرى (معدل)"
    comp_data["social_profiles"].append({"platform": "tiktok", "url": "https://tiktok.com/@example"})
    r = client.put(f"/api/competitors/{cid}", json=comp_data, headers=headers)
    assert r.status_code == 200
    assert r.json()["name"] == "شركة منافسة كبرى (معدل)"
    assert len(r.json()["social_profiles"]) == 4

    r = client.post(f"/api/competitors/{cid}/track", headers=headers)
    assert r.status_code == 200
    track_res = r.json()
    assert track_res["ok"] is True
    assert track_res["scanned_count"] >= 1
    assert track_res["new_posts_added"] >= 1

    r = client.get(f"/api/competitors/posts?competitor_id={cid}", headers=headers)
    assert r.status_code == 200
    posts = r.json()
    assert len(posts) >= 1
    p = posts[0]
    assert p["competitor_id"] == cid
    assert p["source_method"] == "web_tracker"
    assert p["post_url"]

    pid = p["id"]
    r_update = client.put(f"/api/competitors/posts/{pid}", json={"likes": 450, "comments": 35, "shares": 10}, headers=headers)
    assert r_update.status_code == 200
    updated_p = r_update.json()
    assert updated_p["likes"] == 450
    assert updated_p["comments"] == 35
    assert updated_p["source_method"] == "manual_verified"

    r_prof = client.put(f"/api/competitors/{cid}/profile-stats", json={"platform": "instagram", "followers_count": 18500, "total_likes": 52000}, headers=headers)
    assert r_prof.status_code == 200
    assert any(x["platform"] == "instagram" and x["followers_count"] == 18500 for x in r_prof.json()["social_profiles"])

    r_tp = client.post(f"/api/competitors/{cid}/track-post", json={"post_url": "https://instagram.com/example_profile#new-post-99"}, headers=headers)
    assert r_tp.status_code == 200
    assert r_tp.json()["ok"] is True

    r_evo = client.get(f"/api/competitors/{cid}/evolution", headers=headers)
    assert r_evo.status_code == 200
    evo_data = r_evo.json()
    assert evo_data["latest_post"] is not None
    assert evo_data["total_posts"] >= 2


def test_connect_real_and_simulated_accounts(client, auth_headers):
    headers, _ = auth_headers

    r = client.post("/api/accounts/connect", json={"platform": "x", "adapter": "simulated", "display_name": "My X"}, headers=headers)
    assert r.status_code == 200
    assert r.json()["adapter"] == "simulated"

    r = client.post(
        "/api/accounts/connect",
        json={
            "platform": "webhook",
            "adapter": "real",
            "display_name": "Zapier Webhook",
            "credentials": {"webhook_url": "https://httpbin.org/post"},
        },
        headers=headers,
    )
    assert r.status_code in (200, 400)
