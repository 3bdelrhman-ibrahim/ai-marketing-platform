import csv
import io
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.db.session import get_db
from app.models import BrandProfile, ContentItem, ContentPlan, User, Workspace
from app.schemas import ContentItemOut, ContentItemPatch, StrategyIn
from app.services import strategy_service

router = APIRouter(prefix="/api/strategy", tags=["strategy"])


@router.post("/generate")
def generate(body: StrategyIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    brand = db.query(BrandProfile).filter(BrandProfile.workspace_id == ws.id).first()
    plan = strategy_service.generate_plan(db, ws.id, brand, body)
    audit(db, ws.id, user.id, "strategy.generate", "content_plan", plan.id)
    db.commit()
    return {"plan_id": plan.id}


@router.get("/plans")
def list_plans(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    plans = db.query(ContentPlan).filter(ContentPlan.workspace_id == ws.id).order_by(ContentPlan.id.desc()).all()
    out = []
    for p in plans:
        items = db.query(ContentItem).filter(ContentItem.plan_id == p.id).order_by(ContentItem.scheduled_at).all()
        out.append({
            "id": p.id, "title": p.title, "week_start": p.week_start, "objective": p.objective,
            "posts_per_week": p.posts_per_week, "platforms": p.platforms, "language": p.language,
            "status": p.status, "summary": p.summary, "is_demo": p.is_demo, "created_at": p.created_at.isoformat(),
            "items": [ContentItemOut.model_validate(i).model_dump() for i in items],
        })
    return out


def _get_item(db: Session, ws: Workspace, item_id: int) -> ContentItem:
    item = db.query(ContentItem).filter(ContentItem.id == item_id, ContentItem.workspace_id == ws.id).first()
    if not item:
        raise HTTPException(404, "Content item not found")
    return item


@router.patch("/items/{item_id}", response_model=ContentItemOut)
def patch_item(item_id: int, body: ContentItemPatch, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _get_item(db, ws, item_id)
    from app.core.security import utcnow
    item.versions = (item.versions or [])[-9:] + [{
        "at": utcnow().isoformat(), "label": "edit", "caption": item.caption[:200], "topic": item.topic[:120],
    }]
    for field in ("platform", "topic", "hook", "caption", "cta", "hashtags", "objective", "content_pillar",
                  "format", "visual_concept", "image_prompt", "video_prompt", "status"):
        val = getattr(body, field, None)
        if val is not None:
            setattr(item, field, val)
    if body.scheduled_at is not None:
        item.scheduled_at = body.scheduled_at
    db.commit()
    audit(db, ws.id, user.id, "strategy.item.update", "content_item", item.id)
    db.commit()
    return item


@router.post("/items/{item_id}/status/{status}", response_model=ContentItemOut)
def set_status(item_id: int, status: str, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _get_item(db, ws, item_id)
    if status not in ("draft", "pending_approval", "approved", "rejected"):
        raise HTTPException(400, "Invalid status")
    item.status = status
    db.commit()
    audit(db, ws.id, user.id, f"strategy.item.{status}", "content_item", item.id)
    db.commit()
    return item


@router.post("/items/{item_id}/duplicate", response_model=ContentItemOut)
def duplicate(item_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    item = _get_item(db, ws, item_id)
    copy = ContentItem(
        workspace_id=ws.id, plan_id=item.plan_id, platform=item.platform, status="draft",
        topic=item.topic, hook=item.hook, caption=item.caption, cta=item.cta, hashtags=item.hashtags,
        objective=item.objective, content_pillar=item.content_pillar, format=item.format,
        visual_concept=item.visual_concept, image_prompt=item.image_prompt, video_prompt=item.video_prompt,
        scheduled_at=(item.scheduled_at + timedelta(days=7)) if item.scheduled_at else None,
        source=item.source, versions=[],
    )
    db.add(copy)
    db.commit()
    return copy


@router.post("/items/{item_id}/to-schedule")
def to_schedule(item_id: int, body: dict, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Convert an approved item into a scheduled post (creates a simulated publishing job)."""
    from datetime import datetime
    from app.services.scheduler_service import schedule_job

    item = _get_item(db, ws, item_id)
    if item.status not in ("approved", "draft", "pending_approval"):
        raise HTTPException(400, f"Cannot schedule an item in status '{item.status}'.")
    when = datetime.fromisoformat(body.get("scheduled_at")).astimezone()
    item.status, item.scheduled_at = "scheduled", when
    job = schedule_job(db, ws.id, item, when, adapter_mode="simulated")
    audit(db, ws.id, user.id, "strategy.item.schedule", "content_item", item.id)
    db.commit()
    out = ContentItemOut.model_validate(item).model_dump()
    out["publishing_job_id"] = job.id
    return out


@router.get("/plans/{plan_id}/export/csv")
def export_plan(plan_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    plan = db.query(ContentPlan).filter(ContentPlan.id == plan_id, ContentPlan.workspace_id == ws.id).first()
    if not plan:
        raise HTTPException(404, "Plan not found")
    items = db.query(ContentItem).filter(ContentItem.plan_id == plan.id).order_by(ContentItem.scheduled_at).all()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["day", "time", "platform", "objective", "pillar", "topic", "hook", "caption", "cta", "hashtags", "format", "status", "reason"])
    for i in items:
        w.writerow([
            i.scheduled_at.date().isoformat() if i.scheduled_at else "", 
            i.scheduled_at.strftime("%H:%M") if i.scheduled_at else "",
            i.platform, i.objective, i.content_pillar, i.topic, i.hook,
            (i.caption or "").replace("\n", " "), i.cta, " ".join(i.hashtags or []), i.format, i.status,
            (i.reason or "").replace("\n", " "),
        ])
    return {"filename": f"plan_{plan.id}.csv", "content": buf.getvalue()}
