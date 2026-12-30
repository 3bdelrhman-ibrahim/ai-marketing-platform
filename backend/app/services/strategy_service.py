"""Weekly 7-day AI marketing strategy generation."""
from datetime import date, datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models import AiAnalysis, BrandProfile, ContentItem, ContentPlan, PostMetric
from app.schemas import StrategyIn, WeeklyPlanResult
from app.services import prompts
from app.services.analysis_service import _brand_block
from app.services.groq_client import GroqClient


def _next_monday(today: date | None = None) -> date:
    d = today or date.today()
    return d + timedelta(days=(7 - d.weekday()) % 7 or 7)


def _insights_block(db: Session, workspace_id: int) -> str:
    parts = []
    a = (
        db.query(AiAnalysis)
        .filter(AiAnalysis.workspace_id == workspace_id, AiAnalysis.type == "competitor", AiAnalysis.status == "succeeded")
        .order_by(AiAnalysis.id.desc())
        .first()
    )
    if a:
        r = a.result_json
        parts.append("From latest competitor analysis:\n- Themes: " + "; ".join(r.get("themes", [])[:6]))
        parts.append("- Content gaps: " + "; ".join(r.get("content_gaps", [])[:5]))
        parts.append("- Differentiation: " + "; ".join(r.get("differentiation_opportunities", [])[:5]))
        parts.append("- Campaign ideas: " + "; ".join(r.get("campaign_ideas", [])[:4]))
    else:
        parts.append("(no competitor analysis available yet - plan without competitor insights)")
    m = db.query(PostMetric).filter(PostMetric.workspace_id == workspace_id).order_by(PostMetric.id.desc()).limit(50).all()
    if m:
        imp = sum(x.impressions or 0 for x in m)
        clk = sum(x.clicks or 0 for x in m)
        eng = sum((x.likes or 0) + (x.comments or 0) + (x.shares or 0) for x in m)
        parts.append(f"Own-post history (last {len(m)} records): impressions={imp}, clicks={clk}, engagements={eng}. CTR={clk / imp * 100:.2f}% of impressions." if imp else "Own-post history present but impressions missing.")
    else:
        parts.append("(no own-post analytics available - timing suggestions are hypotheses)")
    return "\n".join(parts)


def generate_plan(db: Session, workspace_id: int, brand: BrandProfile | None, params: StrategyIn) -> ContentPlan:
    week_start = date.fromisoformat(params.week_start) if params.week_start else _next_monday()
    params_block = (
        f"Week starts: {week_start.isoformat()} (day 0 = Monday of that week, day 6 = Sunday)\n"
        f"Number of posts in the plan: {params.posts_per_week}\n"
        f"Target platforms: {', '.join(params.platforms)}\n"
        f"Main objective: {params.objective or 'grow awareness and engagement'}\n"
        f"Budget available: {params.budget if params.budget is not None else 'not specified'}\n"
        f"Tone: {params.tone or (brand.brand_voice if brand else 'brand-appropriate')}"
    )
    client = GroqClient()
    result: WeeklyPlanResult = client.complete_json(
        prompts.STRATEGY_SYSTEM,
        prompts.strategy_user(_brand_block(brand), _insights_block(db, workspace_id), params_block, params.language),
        WeeklyPlanResult,
    )
    plan = ContentPlan(
        workspace_id=workspace_id,
        title=f"خطة أسبوع {week_start.isoformat()}",
        week_start=week_start.isoformat(),
        objective=params.objective,
        posts_per_week=params.posts_per_week,
        platforms=params.platforms,
        language=params.language,
        tone=params.tone,
        budget=params.budget,
        status="draft",
        summary=result.summary,
    )
    db.add(plan)
    db.flush()
    for p in result.posts[: params.posts_per_week * 2]:
        day = min(max(p.day, 0), 6)
        d = week_start + timedelta(days=day)
        hh, mm = (18, 0)
        try:
            parts_ = p.suggested_time.split(":")
            hh, mm = int(parts_[0]) % 24, int(parts_[1]) % 60
        except (ValueError, IndexError):
            pass
        db.add(ContentItem(
            workspace_id=workspace_id,
            plan_id=plan.id,
            platform=p.platform,
            status="draft",
            topic=p.topic, hook=p.hook, caption=p.caption, cta=p.cta, hashtags=p.hashtags,
            objective=p.objective, content_pillar=p.content_pillar, format=p.format,
            visual_concept=p.visual_concept, image_prompt=p.image_prompt, video_prompt=p.video_prompt,
            reason=p.reason, evidence_refs=p.evidence_refs,
            scheduled_at=datetime(d.year, d.month, d.day, hh, mm, tzinfo=timezone.utc),
            source="ai",
        ))
    db.add(AiAnalysis(
        workspace_id=workspace_id, type="strategy", provider="groq", model=client.settings.groq_model,
        prompt_version=prompts.PROMPT_VERSION,
        input_refs={"plan_params": params.model_dump(), "week_start": week_start.isoformat()},
        result_json=result.model_dump(), status="succeeded",
    ))
    db.commit()
    return plan
