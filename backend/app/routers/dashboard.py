from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.deps import get_workspace
from app.core.security import utcnow
from app.db.session import get_db
from app.models import (
    AiAnalysis, CampaignMetric, Competitor, CompetitorPost, ContentItem, PostMetric, PublishingJob, Workspace,
)
from app.services.metrics_service import aggregate, compute_metrics, query_rows, summarize

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary")
def summary(platform: str | None = None, days: int = 30, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    since = utcnow() - timedelta(days=max(days, 1))

    items = db.query(ContentItem).filter(ContentItem.workspace_id == ws.id).all()
    if platform:
        items = [i for i in items if i.platform == platform]
    counts = {}
    for i in items:
        counts[i.status] = counts.get(i.status, 0) + 1

    m_q = db.query(PostMetric).filter(PostMetric.workspace_id == ws.id)
    if platform:
        m_q = m_q.filter(PostMetric.platform == platform)
    metrics = m_q.order_by(PostMetric.id.desc()).limit(2000).all()
    imp = sum(m.impressions or 0 for m in metrics)
    reach = sum(m.reach or 0 for m in metrics)
    clicks = sum(m.clicks or 0 for m in metrics)
    eng = sum((m.likes or 0) + (m.comments or 0) + (m.shares or 0) + (m.saves or 0) for m in metrics)

    camp_rows = query_rows(db, ws.id, platform, None, since.date().isoformat(), None)
    camp = summarize(camp_rows)

    def item_with_metrics(per_item):
        out = []
        for item, m in per_item:
            out.append({
                "id": item.id, "platform": item.platform, "topic": item.topic or (item.caption or "")[:60],
                "status": item.status, "is_demo": item.is_demo, "is_simulated": item.is_simulated,
                "published_at": item.published_at.isoformat() if item.published_at else None,
                "impressions": m["impressions"], "reach": m["reach"], "clicks": m["clicks"],
                "engagement": m["engagement"],
                "source": m["source"],
            })
        return out

    m_by_item: dict[int, list] = {}
    for m in metrics:
        if m.content_item_id:
            m_by_item.setdefault(m.content_item_id, []).append(m)
    items_all = db.query(ContentItem).filter(ContentItem.workspace_id == ws.id).all()
    item_map = {i.id: i for i in items_all}
    per_item = []
    for mid, mlist in m_by_item.items():
        agg = {"source": mlist[0].source}
        for f in ("impressions", "reach", "clicks", "likes", "comments", "shares", "saves"):
            vals = [getattr(m, f) for m in mlist if getattr(m, f) is not None]
            agg[f] = sum(vals) if vals else None
        agg["engagement"] = sum((agg.get(f) or 0) for f in ("likes", "comments", "shares", "saves"))
        if item_map.get(mid):
            per_item.append((item_map[mid], agg))
    per_item.sort(key=lambda t: (t[1]["impressions"] or 0), reverse=True)

    comp_activity = (
        db.query(CompetitorPost.competitor_id, func.count(CompetitorPost.id))
        .filter(CompetitorPost.workspace_id == ws.id, CompetitorPost.collected_at >= since)
        .group_by(CompetitorPost.competitor_id).all()
    )
    comp_names = {c.id: c.name for c in db.query(Competitor).filter(Competitor.workspace_id == ws.id).all()}

    upcoming = sorted(
        [i for i in items if i.status == "scheduled" and i.scheduled_at],
        key=lambda i: i.scheduled_at,
    )[:5]

    recent_ai = (
        db.query(AiAnalysis).filter(AiAnalysis.workspace_id == ws.id)
        .order_by(AiAnalysis.id.desc()).limit(5).all()
    )
    latest_analysis = next((a for a in recent_ai if a.type == "competitor"), None)
    recommendations = []
    if latest_analysis and latest_analysis.status == "succeeded":
        r = latest_analysis.result_json
        recommendations = (r.get("positioning_recommendations") or [])[:4]

    demo_sources = {
        "posts_metrics": sorted({m.source for m in metrics}) if metrics else [],
        "campaign_rows_demo": sum(1 for r in camp_rows if r.get("is_demo")),
        "campaign_rows_imported": sum(1 for r in camp_rows if not r.get("is_demo")),
    }

    return {
        "generated_at": utcnow().isoformat(),
        "filters": {"platform": platform, "days": days},
        "content": {
            "total": len(items), "by_status": counts,
            "scheduled_upcoming": [
                {"id": i.id, "platform": i.platform, "topic": i.topic or i.caption[:60],
                 "scheduled_at": i.scheduled_at.isoformat()} for i in upcoming
            ],
            "top": item_with_metrics(per_item[:5]),
            "weak": item_with_metrics(list(reversed(per_item[-3:]))),
        },
        "metrics": {
            "impressions": imp or None, "reach": reach or None, "clicks": clicks or None, "engagement": eng or None,
            "ctr": round(clicks / imp * 100, 2) if imp and clicks else None,
            "source_note": "Post metrics shown come from demo/manual/import records only - no live platform APIs are connected.",
            "present": bool(metrics),
        },
        "campaigns": {
            **camp,
            "source_note": "Campaign figures come from imported or demo CSV data only.",
            "present": bool(camp_rows),
        },
        "competitors": {
            "activity": [{"competitor": comp_names.get(cid, str(cid)), "posts_collected": n} for cid, n in comp_activity],
            "tracked": len(comp_names),
            "note": "Activity = posts YOU collected in the period. No scraping or live access.",
        },
        "ai": {
            "recent": [{"id": a.id, "type": a.type, "status": a.status, "created_at": a.created_at.isoformat(), "provider": a.provider} for a in recent_ai],
            "recommendations": recommendations,
            "analysis_id": latest_analysis.id if latest_analysis else None,
        },
        "data_quality": {
            "demo_labeled_data_present": any(i.is_demo for i in items) or demo_sources["campaign_rows_demo"] > 0,
            "post_metric_sources": demo_sources["posts_metrics"],
            "campaign_row_mix": {"demo": demo_sources["campaign_rows_demo"], "imported": demo_sources["campaign_rows_imported"]},
            "live_integrations": 0,
        },
        "definitions": {
            "impressions": "عدد مرات ظهور المحتوى (من البيانات المتاحة فقط)",
            "reach": "عدد الحسابات الفريدة التي وصلها المحتوى (إن توفر)",
            "ctr": "النقرات ÷ الظهور × ١٠٠",
            "roas": "الإيرادات ÷ الإنفاق (يتطلب توفر الحقلين)",
        },
    }
