"""Weekly reports: aggregate week data, optional Groq summary, CSV export."""
import csv
import io
from datetime import date, timedelta

from sqlalchemy.orm import Session

from app.models import (
    AiAnalysis, CampaignMetric, Competitor, CompetitorPost, ContentItem, PublishingJob, Workspace,
)
from app.schemas import ReportSummaryResult
from app.services import prompts
from app.services.groq_client import GroqClient
from app.services.metrics_service import aggregate, compute_metrics, query_rows, summarize


def week_bounds(week_start: str | None) -> tuple[date, date]:
    if week_start:
        start = date.fromisoformat(week_start)
    else:
        today = date.today()
        start = today - timedelta(days=today.weekday() + 7)
    return start, start + timedelta(days=6)


def gather_week_data(db: Session, workspace_id: int, week_start: str | None) -> dict:
    start, end = week_bounds(week_start)
    iso = lambda d: d.isoformat()

    items = db.query(ContentItem).filter(ContentItem.workspace_id == workspace_id).all()
    published = [i for i in items if i.status == "published" and i.published_at and iso(i.published_at.date()) >= iso(start) and iso(i.published_at.date()) <= iso(end)]
    scheduled = [i for i in items if i.status == "scheduled" and i.scheduled_at and iso(i.scheduled_at.date()) >= iso(start) and iso(i.scheduled_at.date()) <= iso(end)]

    camp_rows = query_rows(db, workspace_id, None, None, iso(start), iso(end))
    camp_summary = summarize(camp_rows)
    by_platform = aggregate(camp_rows, ("platform",))

    comp_posts = (
        db.query(CompetitorPost)
        .filter(CompetitorPost.workspace_id == workspace_id, CompetitorPost.published_at != None)
        .all()
    )
    comp_activity = {}
    for p in comp_posts:
        d = p.published_at.date().isoformat()
        if iso(start) <= d <= iso(end):
            comp_activity[p.competitor_id] = comp_activity.get(p.competitor_id, 0) + 1
    comp_names = {c.id: c.name for c in db.query(Competitor).filter(Competitor.workspace_id == workspace_id).all()}
    comp_summary = [{"competitor": comp_names.get(k, str(k)), "posts_observed": v} for k, v in comp_activity.items()]

    pub_jobs = db.query(PublishingJob).filter(
        PublishingJob.workspace_id == workspace_id,
        PublishingJob.status.in_(("succeeded", "failed")),
    ).all()

    return {
        "week_start": iso(start),
        "week_end": iso(end),
        "content": {
            "published_count": len(published),
            "scheduled_count": len(scheduled),
            "published": [
                {"id": i.id, "platform": i.platform, "topic": i.topic, "simulated": i.is_simulated} for i in published
            ],
        },
        "campaigns": {"summary": camp_summary, "by_platform": by_platform, "rows": len(camp_rows)},
        "competitors": {"activity": comp_summary, "total_posts_observed": sum(comp_activity.values())},
        "publishing_jobs": {"succeeded": sum(1 for j in pub_jobs if j.status == "succeeded"), "failed": sum(1 for j in pub_jobs if j.status == "failed")},
    }


def build_report(db: Session, workspace_id: int, week_start: str | None, use_ai: bool) -> dict:
    data = gather_week_data(db, workspace_id, week_start)
    ws = db.get(Workspace, workspace_id)
    ai = None
    if use_ai:
        client = GroqClient()
        if client.configured:
            try:
                stats_block = _stats_block(data)
                result: ReportSummaryResult = client.complete_json(
                    prompts.REPORT_SYSTEM, prompts.report_user(stats_block, "Arabic"), ReportSummaryResult, max_tokens=1500
                )
                ai = result.model_dump()
            except Exception as e:
                ai = {"summary": "", "highlights": [], "warnings": [f"AI summary unavailable: {getattr(e, 'message', str(e))[:200]}"], "next_week_experiments": []}
        else:
            ai = {"summary": "", "highlights": [], "warnings": ["AI summary skipped: Groq not configured (demo mode)."], "next_week_experiments": []}
    report = {"data": data, "ai": ai, "generated_with_ai": bool(ai and ai.get("summary"))}
    row = AiAnalysis(
        workspace_id=workspace_id, type="report_summary",
        provider="groq" if (ai and ai.get("summary")) else "local",
        model=GroqClient().settings.groq_model if (ai and ai.get("summary")) else "",
        prompt_version=prompts.PROMPT_VERSION,
        input_refs={"week_start": data["week_start"]},
        result_json=report, status="succeeded",
    )
    db.add(row)
    db.commit()
    report["id"] = row.id
    report["created_at"] = row.created_at.isoformat()
    return report


def _stats_block(data: dict) -> str:
    c = data["campaigns"]["summary"]
    return (
        f"Week {data['week_start']}..{data['week_end']}\n"
        f"Published posts: {data['content']['published_count']} (simulated publishing unless stated)\n"
        f"Scheduled posts: {data['content']['scheduled_count']}\n"
        f"Campaign rows: {data['campaigns']['rows']}; spend={c.get('spend')}, impressions={c.get('impressions')}, "
        f"clicks={c.get('clicks')}, conversions={c.get('conversions')}, revenue={c.get('revenue')}, "
        f"CTR%={c.get('ctr')}, CPC={c.get('cpc')}, ROAS={c.get('roas')}; missing={c.get('missing_fields')}\n"
        f"Competitor posts observed: {data['competitors']['total_posts_observed']} across {len(data['competitors']['activity'])} competitors\n"
        f"Publishing jobs succeeded/failed: {data['publishing_jobs']['succeeded']}/{data['publishing_jobs']['failed']}"
    )


def report_to_csv(report: dict) -> str:
    data = report["data"]
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["section", "metric", "value"])
    w.writerow(["week", "start", data["week_start"]])
    w.writerow(["week", "end", data["week_end"]])
    w.writerow(["content", "published_count", data["content"]["published_count"]])
    w.writerow(["content", "scheduled_count", data["content"]["scheduled_count"]])
    for row in data["content"]["published"]:
        w.writerow(["published_post", f"{row['platform']} #{row['id']}", row["topic"]])
    s = data["campaigns"]["summary"]
    for k in ("spend", "impressions", "reach", "clicks", "conversions", "revenue", "ctr", "cpc", "cpm", "cpa", "roas", "engagement_rate"):
        w.writerow(["campaign_total", k, s.get(k)])
    for p in data["campaigns"]["by_platform"]:
        w.writerow(["campaign_platform", p.get("platform", ""), f"spend={p.get('spend')} clicks={p.get('clicks')} ctr%={p.get('ctr')}"])
    for a in data["competitors"]["activity"]:
        w.writerow(["competitor_activity", a["competitor"], a["posts_observed"]])
    w.writerow(["publishing", "succeeded", data["publishing_jobs"]["succeeded"]])
    w.writerow(["publishing", "failed", data["publishing_jobs"]["failed"]])
    if report.get("ai"):
        w.writerow(["ai_summary", "summary", report["ai"].get("summary", "")])
        for h in report["ai"].get("highlights", []):
            w.writerow(["ai_summary", "highlight", h])
        for wexpr in report["ai"].get("next_week_experiments", []):
            w.writerow(["ai_summary", "experiment", wexpr])
        for warn in report["ai"].get("warnings", []):
            w.writerow(["ai_summary", "warning", warn])
    return buf.getvalue()
