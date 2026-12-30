"""APScheduler-based publishing scheduler.

Jobs live in the publishing_jobs table (persistent). A 30s tick claims due jobs with an
atomic UPDATE ... WHERE status='pending' so concurrent ticks / restarts cannot double-publish.
On startup, jobs stuck in 'running' (crash recovery) are re-queued if attempts remain."""
import logging
from datetime import timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import update

from app.core.security import utcnow
from app.db.session import SessionLocal
from app.models import ContentItem, JobLog, PublishingJob
from app.services.publishing import adapter_for

log = logging.getLogger("scheduler")

_scheduler: BackgroundScheduler | None = None
started = False


def recover_interrupted() -> None:
    db = SessionLocal()
    try:
        stuck = db.query(PublishingJob).filter(PublishingJob.status == "running").all()
        for job in stuck:
            if job.attempts < job.max_attempts:
                job.status = "pending"
                db.add(JobLog(workspace_id=job.workspace_id, job_type="publishing", ref_id=job.id,
                              status="recovered", message="Re-queued after restart (was running)."))
            else:
                job.status = "failed"
                job.last_error = "Interrupted and retries exhausted."
                db.add(JobLog(workspace_id=job.workspace_id, job_type="publishing", ref_id=job.id,
                              status="failed", message=job.last_error))
        db.commit()
        if stuck:
            log.info("Recovered %d interrupted publishing jobs", len(stuck))
    finally:
        db.close()


def _claim(db, job_id: int) -> bool:
    """Atomic claim: only one caller transitions pending->running."""
    res = db.execute(
        update(PublishingJob)
        .where(PublishingJob.id == job_id, PublishingJob.status == "pending")
        .values(status="running", attempts=PublishingJob.attempts + 1)
    )
    db.commit()
    return res.rowcount == 1


def execute_job(job_id: int) -> None:
    db = SessionLocal()
    try:
        job = db.get(PublishingJob, job_id)
        if not job or not _claim(db, job_id):
            return
        item = db.get(ContentItem, job.content_item_id)
        if not item:
            job.status, job.last_error = "failed", "Content item deleted."
            db.commit()
            return
        from app.models import SocialAccount
        acc = (
            db.query(SocialAccount)
            .filter(SocialAccount.workspace_id == job.workspace_id, SocialAccount.platform == job.platform)
            .first()
        )
        if acc and acc.status == "connected" and acc.adapter == "real" and acc.meta:
            adapter = adapter_for(job.platform, mode="real", credentials=acc.meta)
        else:
            adapter = adapter_for(job.platform, "real" if job.adapter == "real" else "simulated")
        outcome = adapter.publish(item)
        if outcome.success:
            job.status, job.published_at = "succeeded", utcnow()
            job.result_url = outcome.url
            job.is_simulated = outcome.simulated
            item.status = "published"
            item.published_at = utcnow()
            item.is_simulated = outcome.simulated
            item.publish_result = {"message": outcome.message, "url": outcome.url, "simulated": outcome.simulated}
        else:
            job.last_error = outcome.message
            avail, _ = adapter.availability() if hasattr(adapter, "availability") else (True, "")
            is_unrecoverable = (
                not avail
                or "missing" in outcome.message.lower()
                or "غير مهيأ" in outcome.message
                or "يتطلب" in outcome.message
                or job.attempts >= job.max_attempts
            )
            if is_unrecoverable:
                job.status = "failed"
                item.status = "failed"
            else:
                job.status = "pending"
                job.scheduled_at = utcnow() + timedelta(minutes=2)
            item.publish_result = {"message": outcome.message, "simulated": False}
        db.add(JobLog(workspace_id=job.workspace_id, job_type="publishing", ref_id=job.id,
                      status=job.status, message=(outcome.message or "")[:400]))
        db.commit()
    finally:
        db.close()


def tick() -> int:
    """Claim and run every due pending job. Returns number executed."""
    db = SessionLocal()
    try:
        due = (
            db.query(PublishingJob.id)
            .filter(PublishingJob.status == "pending", PublishingJob.scheduled_at <= utcnow())
            .limit(10)
            .all()
        )
    finally:
        db.close()
    for (job_id,) in due:
        execute_job(job_id)
    return len(due)


def schedule_job(db, workspace_id: int, item: ContentItem, scheduled_at, adapter_mode: str = "auto") -> PublishingJob:
    from app.models import SocialAccount
    if adapter_mode == "auto":
        acc = (
            db.query(SocialAccount)
            .filter(SocialAccount.workspace_id == workspace_id, SocialAccount.platform == item.platform)
            .first()
        )
        if acc and acc.status == "connected" and acc.adapter == "real":
            adapter_mode = "real"
        else:
            adapter_mode = "simulated"

    job = PublishingJob(
        workspace_id=workspace_id, content_item_id=item.id, platform=item.platform,
        adapter=adapter_mode, scheduled_at=scheduled_at, status="pending",
        is_simulated=(adapter_mode == "simulated"),
    )
    db.add(job)
    db.flush()
    return job


def competitor_tracking_tick() -> None:
    """Periodic tick to scan enabled competitors for new posts across all workspaces."""
    from app.models import Competitor
    from app.services.competitor_tracker import track_competitor
    db = SessionLocal()
    try:
        comps = db.query(Competitor).filter(Competitor.is_enabled == True).all()
        for c in comps:
            try:
                track_competitor(db, c.id, c.workspace_id)
            except Exception as e:
                log.warning("Periodic tracking failed for competitor %s: %s", c.name, e)
    finally:
        db.close()


def start_scheduler() -> None:
    global _scheduler, started
    if started:
        return
    recover_interrupted()
    _scheduler = BackgroundScheduler(daemon=True)
    _scheduler.add_job(tick, "interval", seconds=30, id="publishing_tick", max_instances=1, coalesce=True)
    _scheduler.add_job(competitor_tracking_tick, "interval", hours=1, id="competitor_tracking_tick", max_instances=1, coalesce=True)
    _scheduler.start()
    started = True
    log.info("Publishing scheduler started (30s tick, 1h competitor auto-tracker).")


def shutdown_scheduler() -> None:
    global started
    if _scheduler is not None:
        try:
            if _scheduler.running:
                _scheduler.shutdown(wait=False)
        except Exception:
            pass
    started = False
