"""Competitor intelligence analysis orchestrated through Groq, with strict evidence labeling."""
from sqlalchemy.orm import Session

from app.models import AiAnalysis, BrandProfile, Competitor, CompetitorPost
from app.schemas import CompetitorAnalysisResult
from app.services import prompts
from app.services.groq_client import GroqClient

_MAX_POSTS = 120
_MAX_TEXT = 400


def _brand_block(brand: BrandProfile | None) -> str:
    if not brand:
        return "(no brand profile configured)"
    return (
        f"Name: {brand.name}\nIndustry: {brand.industry}\nCountry: {brand.country}\n"
        f"Products: {brand.products[:500]}\nServices: {brand.services[:500]}\nOffers: {brand.offers[:300]}\n"
        f"Audience: {brand.audience[:400]}\nGoals: {brand.goals[:300]}\nVoice: {brand.brand_voice[:200]}\n"
        f"Prohibited claims: {brand.prohibited_claims[:200]}"
    )


def _posts_block(db: Session, workspace_id: int, competitor_ids: list[int]) -> tuple[str, int, dict]:
    q = (
        db.query(CompetitorPost)
        .filter(CompetitorPost.workspace_id == workspace_id)
        .order_by(CompetitorPost.published_at.desc().nullslast(), CompetitorPost.id.desc())
        .limit(_MAX_POSTS)
    )
    if competitor_ids:
        q = q.filter(CompetitorPost.competitor_id.in_(competitor_ids))
    posts = q.all()
    names = {c.id: c.name for c in db.query(Competitor).filter(Competitor.workspace_id == workspace_id).all()}
    lines = []
    for i, p in enumerate(posts, 1):
        eng = ""
        if any(v is not None for v in (p.likes, p.comments, p.shares, p.views)):
            eng = f" | likes={p.likes} comments={p.comments} shares={p.shares} views={p.views}"
        text = (p.text or "").replace("\n", " ")[:_MAX_TEXT]
        lines.append(
            f"#{i} [{names.get(p.competitor_id, '?')}] platform={p.platform} type={p.content_type} "
            f"date={p.published_at.date().isoformat() if p.published_at else 'unknown'}{eng} "
            f"url={p.post_url or '-'} source={p.source_method}\ntext: {text}"
        )
    counts: dict[str, int] = {}
    for p in posts:
        counts[names.get(p.competitor_id, "?")] = counts.get(names.get(p.competitor_id, "?"), 0) + 1
    quality = {
        "posts_used": len(posts),
        "per_competitor": counts,
        "posts_missing_metrics": sum(1 for p in posts if p.likes is None),
        "posts_missing_date": sum(1 for p in posts if p.published_at is None),
    }
    return "\n\n".join(lines), len(posts), quality


def run_competitor_analysis(
    db: Session, workspace_id: int, brand: BrandProfile | None,
    competitor_ids: list[int], focus: str, language: str = "Arabic (Egyptian dialect allowed)",
) -> AiAnalysis:
    block, count, quality = _posts_block(db, workspace_id, competitor_ids)
    if count == 0:
        from app.core.errors import AppError
        raise AppError("no_data", "No competitor posts collected yet. Add posts manually or import a CSV first, then run the analysis.", 400)

    client = GroqClient()
    result = client.complete_json(
        prompts.ANALYSIS_SYSTEM,
        prompts.analysis_user(_brand_block(brand), block, focus, language),
        CompetitorAnalysisResult,
    )
    row = AiAnalysis(
        workspace_id=workspace_id,
        type="competitor",
        provider="groq" if client.configured else "none",
        model=client.settings.groq_model,
        prompt_version=prompts.PROMPT_VERSION,
        input_refs={**quality, "competitor_ids": competitor_ids, "focus": focus},
        result_json={**result.model_dump(), "data_quality": quality},
        status="succeeded",
    )
    db.add(row)
    db.commit()
    return row


def latest_analysis(db: Session, workspace_id: int) -> AiAnalysis | None:
    return (
        db.query(AiAnalysis)
        .filter(AiAnalysis.workspace_id == workspace_id, AiAnalysis.type == "competitor", AiAnalysis.status == "succeeded")
        .order_by(AiAnalysis.id.desc())
        .first()
    )
