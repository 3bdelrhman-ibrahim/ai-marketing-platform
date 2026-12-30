"""Scheduler duplicate prevention, simulated publishing, media providers."""
import io
from datetime import timedelta

from app.core.security import utcnow
from app.services.publishing import SimulatedAdapter, adapter_for, platform_catalog
from app.services.scheduler_service import _claim, execute_job, schedule_job


def _make_item(db, ws_id, platform="instagram"):
    from app.models import ContentItem
    item = ContentItem(workspace_id=ws_id, platform=platform, status="approved",
                       topic="تست", caption="content", source="manual")
    db.add(item)
    db.flush()
    return item


def test_simulated_adapter_is_labeled(db, auth_headers):
    _, ws = auth_headers
    item = _make_item(db, ws.id)
    adapter = adapter_for("instagram", "simulated")
    out = adapter.publish(item)
    assert out.success and out.simulated
    assert "SIMULATED" in out.message
    assert out.url.startswith("simulated://")


def test_real_adapters_are_stubs():
    for p in platform_catalog():
        adapter = adapter_for(p["platform"], "real")
        ok, msg = adapter.availability()
        assert ok is False and "Not configured" in msg
        out = adapter.publish(None)
        assert out.success is False


def test_schedule_and_execute_simulated_publish(db, auth_headers):
    _, ws = auth_headers
    item = _make_item(db, ws.id)
    job = schedule_job(db, ws.id, item, utcnow() - timedelta(seconds=1))
    db.commit()
    execute_job(job.id)
    db.refresh(job)
    db.refresh(item)
    assert job.status == "succeeded"
    assert job.is_simulated is True
    assert item.status == "published" and item.is_simulated is True
    assert item.publish_result["simulated"] is True


def test_duplicate_execution_prevented(db, auth_headers):
    _, ws = auth_headers
    item = _make_item(db, ws.id, "facebook")
    job = schedule_job(db, ws.id, item, utcnow() - timedelta(seconds=1))
    db.commit()
    assert _claim(db, job.id) is True
    assert _claim(db, job.id) is False


def test_unique_slot_constraint(db, auth_headers):
    from sqlalchemy.exc import IntegrityError
    from app.models import PublishingJob
    _, ws = auth_headers
    item = _make_item(db, ws.id)
    when = utcnow().replace(microsecond=0) + timedelta(hours=2)
    schedule_job(db, ws.id, item, when)
    db.commit()
    db.add(PublishingJob(workspace_id=ws.id, content_item_id=item.id, platform="facebook",
                         scheduled_at=when, status="pending"))
    try:
        db.commit()
        assert False, "duplicate slot should violate unique constraint"
    except IntegrityError:
        db.rollback()


def test_local_svg_provider(db, auth_headers):
    from app.services.media.providers import LocalSVGProvider, image_registry
    _, ws = auth_headers
    p = LocalSVGProvider()
    ok, msg = p.validate_configuration()
    assert ok
    res = p.generate_image("قهوة الصباح الطازجة", {"headline": "خصم ٢٠٪", "subline": "لفترة محدودة",
                                                    "width": 800, "height": 800, "palette": "sunset"})
    import pathlib
    path = pathlib.Path(res["file_path"])
    assert path.exists()
    content = path.read_text(encoding="utf-8")
    assert content.startswith("<svg") and "not an AI-generated image" in content
    stub = image_registry()["replicate"]
    ok, _ = stub.validate_configuration()
    assert ok is False


def test_media_job_via_api(client, auth_headers):
    import time
    headers, ws = auth_headers
    r = client.post("/api/media/image/generate", json={"prompt": "افتتاح فرع جديد", "headline": "قريبًا 🎉"}, headers=headers)
    assert r.status_code == 200, r.text
    job_id = r.json()["id"]
    for _ in range(40):
        jobs = client.get("/api/media/jobs", headers=headers).json()
        job = next(j for j in jobs if j["id"] == job_id)
        if job["status"] in ("succeeded", "failed"):
            break
        time.sleep(0.25)
    assert job["status"] == "succeeded", job
    assets = client.get("/api/media/assets?kind=image", headers=headers).json()
    assert assets and assets[0]["url"].startswith("/api/media/assets/")
    fid = assets[0]["id"]
    r = client.get(f"/api/media/assets/{fid}/file", headers=headers)
    assert r.status_code == 200 and "svg" in r.headers.get("content-type", "")


def test_media_status_labeled(client, auth_headers):
    headers, _ = auth_headers
    r = client.get("/api/media/assets", headers=headers)
    for a in r.json():
        assert a["is_ai_generated"] is False


def test_video_provider_reports_ffmpeg_state():
    from app.services.media.providers import LocalFFmpegVideoProvider
    p = LocalFFmpegVideoProvider()
    ok, msg = p.validate_configuration()
    caps = p.capabilities()
    assert caps["ai_generated"] is False
    assert "FFmpeg" in msg
    if not LocalFFmpegVideoProvider.ffmpeg_available():
        assert "Install" in msg or "not installed" in msg


def test_calendar_workflow(client, auth_headers):
    headers, ws = auth_headers
    r = client.post("/api/calendar/items", json={"platform": "instagram", "topic": "منشور اختبار",
                                                "caption": "مرحبا", "status": "draft"}, headers=headers)
    assert r.status_code == 200, r.text
    iid = r.json()["id"]
    r = client.post(f"/api/calendar/items/{iid}/approve", headers=headers)
    assert r.json()["status"] == "approved"
    from datetime import datetime, timezone
    when = (utcnow() + timedelta(hours=1)).isoformat()
    r = client.post(f"/api/calendar/items/{iid}/schedule", json={"scheduled_at": when}, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "scheduled" and r.json()["publishing_job_id"]
    r = client.post(f"/api/calendar/items/{iid}/publish-now", headers=headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "succeeded" and body["simulated"] is True
    r = client.post(f"/api/calendar/items/{iid}/schedule", json={"scheduled_at": when}, headers=headers)
    assert r.status_code in (400, 409)
