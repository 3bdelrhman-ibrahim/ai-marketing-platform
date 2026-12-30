from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_workspace
from app.db.session import get_db
from app.models import JobLog, MediaGenerationJob, PublishingJob, Workspace

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("")
def all_jobs(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    pub = (
        db.query(PublishingJob).filter(PublishingJob.workspace_id == ws.id)
        .order_by(PublishingJob.id.desc()).limit(50).all()
    )
    med = (
        db.query(MediaGenerationJob).filter(MediaGenerationJob.workspace_id == ws.id)
        .order_by(MediaGenerationJob.id.desc()).limit(50).all()
    )
    return {
        "publishing": [
            {"id": j.id, "content_item_id": j.content_item_id, "platform": j.platform, "adapter": j.adapter,
             "scheduled_at": j.scheduled_at.isoformat(), "status": j.status, "attempts": j.attempts,
             "max_attempts": j.max_attempts, "last_error": j.last_error,
             "published_at": j.published_at.isoformat() if j.published_at else None,
             "result_url": j.result_url, "is_simulated": j.is_simulated}
            for j in pub
        ],
        "media": [
            {"id": j.id, "kind": j.kind, "provider": j.provider, "status": j.status,
             "error": j.error, "asset_id": j.asset_id, "created_at": j.created_at.isoformat()}
            for j in med
        ],
    }


@router.get("/logs")
def logs(job_type: str | None = None, limit: int = 100, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    q = db.query(JobLog).filter(JobLog.workspace_id == ws.id)
    if job_type:
        q = q.filter(JobLog.job_type == job_type)
    rows = q.order_by(JobLog.id.desc()).limit(min(limit, 300)).all()
    return [
        {"id": r.id, "job_type": r.job_type, "ref_id": r.ref_id, "status": r.status,
         "message": r.message, "created_at": r.created_at.isoformat()}
        for r in rows
    ]
