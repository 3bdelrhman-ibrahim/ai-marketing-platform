"""Content plan generation (mocked Groq), strategy item lifecycle, reports, dashboard."""
from datetime import date

from app.schemas import StrategyIn, WeeklyPlanResult
from app.services.strategy_service import _next_monday

PLAN_JSON = {
    "summary": "خطة تركيز على الفيديو القصير",
    "posts": [
        {"day": 0, "suggested_time": "18:30", "platform": "instagram", "objective": "awareness",
         "content_pillar": "تعليمي", "topic": "أخطاء تحضير القهوة", "hook": "٣ أخطاء بتعملها كل صباح",
         "caption": "معظم الناس بيغلطوا في الخطوة التانية...", "cta": "احفظ البوست",
         "hashtags": ["#قهوة"], "format": "reel", "visual_concept": "فيديو سريع",
         "image_prompt": "", "video_prompt": "b-roll", "reason": "رييلز المنافسين الأعلى تفاعلًا", "evidence_refs": ["post #5"]},
        {"day": 2, "suggested_time": "25:99", "platform": "facebook", "objective": "conversion",
         "content_pillar": "ترويجي", "topic": "عرض الاشتراك", "hook": "خصم ١٥٪",
         "caption": "اشترك النهاردة", "cta": "اطلب الآن", "hashtags": ["#عرض"],
         "format": "post", "visual_concept": "صورة العرض", "image_prompt": "x", "video_prompt": "",
         "reason": "العرض الحالي", "evidence_refs": []},
    ],
}


def test_next_monday():
    d = _next_monday(date(2026, 10, 14))
    assert d.weekday() == 0 and d == date(2026, 10, 19)
    d2 = _next_monday(date(2026, 10, 19))
    assert d2 == date(2026, 10, 26)


def test_generate_plan_and_lifecycle(client, auth_headers, monkeypatch):
    headers, ws = auth_headers

    class FakeClient:
        settings = type("S", (), {"groq_model": "mock-model"})()
        configured = True

        def complete_json(self, system, user, schema, **kw):
            return schema.model_validate(PLAN_JSON)

    import app.services.strategy_service as strat
    monkeypatch.setattr(strat, "GroqClient", lambda: FakeClient())

    r = client.post("/api/strategy/generate", json={"posts_per_week": 5, "platforms": ["instagram", "facebook"],
                                                    "language": "ar-EG", "objective": "growth"}, headers=headers)
    assert r.status_code == 200, r.text
    plan_id = r.json()["plan_id"]

    plans = client.get("/api/strategy/plans", headers=headers).json()
    plan = next(p for p in plans if p["id"] == plan_id)
    assert plan["summary"].startswith("خطة")
    assert len(plan["items"]) == 2
    first = plan["items"][0]
    second = plan["items"][1]
    assert second["scheduled_at"] is not None

    r = client.patch(f"/api/strategy/items/{first['id']}", json={"caption": "تعديل جديد"}, headers=headers)
    assert r.json()["caption"] == "تعديل جديد"
    assert len(r.json()["versions"]) >= 1

    r = client.post(f"/api/strategy/items/{first['id']}/status/approved", headers=headers)
    assert r.json()["status"] == "approved"
    when = (date.today().isoformat()) + "T18:00:00+00:00"
    r = client.post(f"/api/strategy/items/{first['id']}/to-schedule", json={"scheduled_at": when}, headers=headers)
    assert r.status_code == 200 and r.json()["publishing_job_id"]
    r = client.post(f"/api/strategy/items/{first['id']}/duplicate", headers=headers)
    assert r.status_code == 200 and r.json()["id"] != first["id"]
    r = client.post(f"/api/strategy/items/{first['id']}/status/rejected", headers=headers)

    r = client.get(f"/api/strategy/plans/{plan_id}/export/csv", headers=headers)
    assert "أخطاء تحضير القهوة" in r.json()["content"]


def test_report_generation_local(client, demo_headers):
    headers = demo_headers
    r = client.post("/api/reports/generate", json={"use_ai": False}, headers=headers)
    assert r.status_code == 200, r.text
    rep = r.json()
    assert rep["generated_with_ai"] is False
    assert rep["data"]["content"]["published_count"] >= 1
    assert rep["data"]["campaigns"]["rows"] > 0
    rid = rep["id"]
    r = client.get(f"/api/reports/{rid}", headers=headers)
    assert r.status_code == 200
    r = client.get(f"/api/reports/{rid}/export/csv", headers=headers)
    assert "campaign_total" in r.text


def test_dashboard_summary(client, demo_headers):
    headers = demo_headers
    r = client.get("/api/dashboard/summary", headers=headers)
    assert r.status_code == 200
    body = r.json()
    assert body["content"]["total"] > 0
    assert body["metrics"]["present"] is True
    assert body["data_quality"]["live_integrations"] == 0
    assert "demo" in body["data_quality"]["post_metric_sources"]
    assert body["campaigns"]["spend"] > 0
    r = client.get("/api/dashboard/summary?platform=instagram", headers=headers)
    assert r.status_code == 200


def test_accounts_catalog(client, auth_headers):
    headers, _ = auth_headers
    r = client.get("/api/accounts", headers=headers)
    platforms = {a["platform"] for a in r.json()}
    assert {"facebook", "instagram", "threads", "tiktok", "x"} <= platforms
    r = client.post("/api/accounts/connect", json={"platform": "tiktok", "display_name": "Test"}, headers=headers)
    assert r.status_code == 200 and "simulated" in r.json()["warning"].lower()
    r = client.post("/api/accounts/connect", json={"platform": "tiktok"}, headers=headers)
    assert r.status_code == 409
