from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.db.session import get_db
from app.models import GeneratedAsset, User, Workspace
from app.schemas import AssetOut, ImageGenerateIn, MediaJobOut, VideoGenerateIn
from app.services.media import jobs as media_jobs
from app.services.media.providers import (
    PALETTES, TEMPLATES, active_image_provider, active_video_provider, provider_status,
)

router = APIRouter(prefix="/api/media", tags=["media"])


@router.get("/providers")
def providers(ws: Workspace = Depends(get_workspace)):
    return provider_status()


@router.post("/providers/test")
def test_providers(body: dict, ws: Workspace = Depends(get_workspace)):
    """Test-connection for the active providers. Secrets are never returned."""
    kind = body.get("kind", "image")
    if kind == "image":
        ok, msg = active_image_provider().validate_configuration()
    else:
        ok, msg = active_video_provider().validate_configuration()
    return {"ok": ok, "message": msg}


@router.get("/options")
def options(ws: Workspace = Depends(get_workspace)):
    return {"palettes": list(PALETTES), "templates": list(TEMPLATES), "aspect_ratios": ["9:16", "1:1", "16:9"]}


@router.post("/image/generate", response_model=MediaJobOut)
def generate_image(body: ImageGenerateIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = active_image_provider()
    ok, msg = provider.validate_configuration()
    if not ok:
        raise HTTPException(400, msg)
    opts = body.model_dump(exclude={"prompt"})
    job = media_jobs.enqueue_media_job(
        db, ws.id, "image", provider.name(), body.prompt, opts,
    )
    return job


@router.post("/video/generate", response_model=MediaJobOut)
def generate_video(body: VideoGenerateIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    provider = active_video_provider()
    ok, msg = provider.validate_configuration()
    if not ok:
        raise HTTPException(400, msg)
    opts = body.model_dump(exclude={"prompt"})
    job = media_jobs.enqueue_media_job(
        db, ws.id, "video", provider.name(), body.prompt or body.title, opts,
    )
    return job


def _with_url(a: GeneratedAsset) -> dict:
    out = AssetOut.model_validate(a).model_dump()
    out["url"] = f"/api/media/assets/{a.id}/file"
    return out


@router.get("/jobs")
def list_jobs(kind: str | None = None, limit: int = 50, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    from sqlalchemy import desc
    q = db.query(media_jobs.MediaGenerationJob).filter(media_jobs.MediaGenerationJob.workspace_id == ws.id)
    rows = q.order_by(desc(media_jobs.MediaGenerationJob.id)).limit(min(limit, 200)).all()
    return [MediaJobOut.model_validate(j).model_dump() for j in rows]


@router.post("/jobs/{job_id}/cancel")
def cancel_job(job_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    ok = media_jobs.cancel_media_job(db, job_id, ws.id)
    if not ok:
        raise HTTPException(400, "Job can no longer be cancelled (already running or finished).")
    return {"ok": True}


@router.post("/jobs/{job_id}/retry")
def retry_job(job_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    job = media_jobs.retry_media_job(db, job_id, ws.id)
    if not job:
        raise HTTPException(400, "Only failed or cancelled jobs can be retried.")
    return {"ok": True}


@router.get("/assets")
def list_assets(kind: str | None = None, limit: int = 60, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    q = db.query(GeneratedAsset).filter(GeneratedAsset.workspace_id == ws.id)
    if kind:
        q = q.filter(GeneratedAsset.kind == kind)
    return [_with_url(a) for a in q.order_by(GeneratedAsset.id.desc()).limit(min(limit, 200)).all()]


@router.get("/assets/{asset_id}/file")
def asset_file(asset_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    a = db.query(GeneratedAsset).filter(GeneratedAsset.id == asset_id, GeneratedAsset.workspace_id == ws.id).first()
    if not a:
        raise HTTPException(404, "Asset not found")
    p = Path(a.file_path)
    if not p.exists():
        raise HTTPException(404, "Asset file missing on disk")
    media_type = {
        ".svg": "image/svg+xml", ".png": "image/png", ".mp4": "video/mp4",
    }.get(p.suffix.lower(), "application/octet-stream")
    return FileResponse(p, media_type=media_type, filename=p.name)
