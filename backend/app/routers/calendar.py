from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.core.security import utcnow
from app.db.session import get_db
from app.models import ContentItem, PublishingJob, User, Workspace
from app.schemas import ContentItemIn, ContentItemOut, ContentItemPatch, ScheduleIn
from app.services.scheduler_service import execute_job, schedule_job

router = APIRouter(prefix="/api/calendar", tags=["calendar"])


def _scoped(db: Session, ws: Workspace, item_id: int) -> ContentItem:
    item = db.query(ContentItem).filter(ContentItem.id == item_id, ContentItem.workspace_id == ws.id).first()
    if not item:
        raise HTTPException(404, "Content item not found")
    return item


@router.get("")
def calendar(from_: str | None = None, to: str | None = None, platform: str | None = None,
             status: str | None = None, campaign_like: str | None = None, view: str = "month",
             ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    q = db.query(ContentItem).filter(ContentItem.workspace_id == ws.id)
    base = datetime.now(timezone.utc)
    if from_:
        q = q.filter(ContentItem.scheduled_at >= datetime.fromisoformat(from_))
        if to:
            q = q.filter(ContentItem.scheduled_at <= datetime.fromisoformat(to))
    else:
        q = q.filter(ContentItem.scheduled_at >= base.replace(hour=0, minute=0, second=0) - timedelta(days=base.weekday()))
    if platform:
        q = q.filter(ContentItem.platform == platform)
    if status:
        q = q.filter(ContentItem.status == status)
    items = q.order_by(ContentItem.scheduled_at).all()
    jobs = {j.content_item_id: j for j in db.query(PublishingJob).filter(PublishingJob.workspace_id == ws.id).all()}
    out = []
    for i in items:
        d = ContentItemOut.model_validate(i).model_dump()
        j = jobs.get(i.id)
        d["publishing_job"] = (
            {"id": j.id, "status": j.status, "attempts": j.attempts, "last_error": j.last_error,
             "is_simulated": j.is_simulated, "result_url": j.result_url}
            if j else None
        )
        out.append(d)
    return out


@router.post("/items", response_model=ContentItemOut)
def create_item(body: ContentItemIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = ContentItem(workspace_id=ws.id, source="manual", **body.model_dump())
    if item.status == "scheduled" and item.scheduled_at:
        schedule_job(db, ws.id, item, item.scheduled_at)
    db.add(item)
    db.commit()
    return item


@router.patch("/items/{item_id}", response_model=ContentItemOut)
def patch_item(item_id: int, body: ContentItemPatch, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _scoped(db, ws, item_id)
    item.versions = (item.versions or [])[-9:] + [{"at": utcnow().isoformat(), "label": "edit", "caption": item.caption[:200]}]
    for field in ("platform", "topic", "hook", "caption", "cta", "hashtags", "objective", "content_pillar",
                  "format", "visual_concept", "image_prompt", "video_prompt", "status"):
        val = getattr(body, field, None)
        if val is not None:
            setattr(item, field, val)
    if body.scheduled_at is not None:
        item.scheduled_at = body.scheduled_at
    db.commit()
    return item


@router.delete("/items/{item_id}")
def delete_item(item_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _scoped(db, ws, item_id)
    if item.status in ("scheduled", "running"):
        for j in db.query(PublishingJob).filter(PublishingJob.content_item_id == item.id, PublishingJob.status == "pending").all():
            j.status = "cancelled"
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.post("/items/{item_id}/approve", response_model=ContentItemOut)
def approve(item_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _scoped(db, ws, item_id)
    item.status = "approved"
    db.commit()
    audit(db, ws.id, user.id, "calendar.approve", "content_item", item.id)
    db.commit()
    return item


@router.post("/items/{item_id}/reject", response_model=ContentItemOut)
def reject(item_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _scoped(db, ws, item_id)
    item.status = "rejected"
    db.commit()
    audit(db, ws.id, user.id, "calendar.reject", "content_item", item.id)
    db.commit()
    return item


@router.post("/items/{item_id}/schedule")
def schedule(item_id: int, body: ScheduleIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _scoped(db, ws, item_id)
    if item.status not in ("draft", "pending_approval", "approved", "failed"):
        raise HTTPException(400, f"Cannot schedule from status '{item.status}'.")
    when = body.scheduled_at.astimezone(timezone.utc) if body.scheduled_at.tzinfo else body.scheduled_at.replace(tzinfo=timezone.utc)
    try:
        job = schedule_job(db, ws.id, item, when)
    except Exception:
        db.rollback()
        raise HTTPException(409, "A publishing job already exists for this item at this time (duplicate prevented).")
    item.status, item.scheduled_at = "scheduled", when
    db.commit()
    out = ContentItemOut.model_validate(item).model_dump()
    out["publishing_job_id"] = job.id
    return out


@router.post("/items/{item_id}/publish-now")
def publish_now(item_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Runs the publishing adapter (live or simulated) immediately and synchronously."""
    item = _scoped(db, ws, item_id)
    if item.status == "published":
        raise HTTPException(400, "Item already published.")
    job = schedule_job(db, ws.id, item, utcnow())
    item.status = "scheduled"
    db.commit()
    execute_job(job.id)
    db.expire_all()
    job = db.get(PublishingJob, job.id)
    item = db.get(ContentItem, item_id)
    success = (job.status == "succeeded" or item.status == "published")
    return {
        "job_id": job.id,
        "status": job.status,
        "item_status": item.status,
        "simulated": job.is_simulated,
        "result_url": job.result_url,
        "success": success,
        "message": (item.publish_result or {}).get("message") or job.last_error or ("تم النشر بنجاح!" if success else "فشل النشر"),
    }


@router.post("/jobs/{job_id}/retry")
def retry_publishing(job_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = db.query(PublishingJob).filter(PublishingJob.id == job_id, PublishingJob.workspace_id == ws.id).first()
    if not job:
        raise HTTPException(404, "Job not found")
    if job.status not in ("failed",):
        raise HTTPException(400, "Only failed publishing jobs can be retried.")
    job.status, job.attempts = "pending", 0
    job.scheduled_at = utcnow()
    db.commit()
    return {"ok": True, "note": "Job re-queued; the scheduler tick (every 30s) will execute it."}
