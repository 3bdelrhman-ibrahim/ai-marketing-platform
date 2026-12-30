"""AI content studio: captions, hooks, CTAs, hashtags, outlines, scripts, repurposing."""
from sqlalchemy.orm import Session

from app.models import AiAnalysis, BrandProfile, ContentItem
from app.schemas import CaptionIn, CaptionResult
from app.services import prompts
from app.services.analysis_service import _brand_block
from app.services.groq_client import GroqClient

_KIND_LABELS = {
    "caption": "social media caption",
    "hooks": "opening hook variations",
    "cta": "call-to-action lines",
    "hashtags": "hashtag sets",
    "carousel": "carousel post outline (caption = slide-by-slide outline)",
    "video_script": "short-form video script (hook + scenes + CTA)",
    "repurpose": "repurposed variants of the given content",
}


def generate_variants(db: Session, workspace_id: int, brand: BrandProfile | None, req: CaptionIn) -> CaptionResult:
    params_block = (
        f"Topic / brief: {req.topic}\nPlatform: {req.platform}\nObjective: {req.objective}\n"
        f"Format: {req.format}\nLength: {req.length}\nTone: {req.tone or (brand.brand_voice if brand else 'natural, credible')}\n"
        f"CTA style: {req.cta_style}\nAudience: {req.audience or (brand.audience if brand else 'general audience')}\n"
        f"Required keywords: {', '.join(req.keywords)}\nProhibited terms (NEVER use): {', '.join(req.prohibited_terms)}\n"
        f"Number of variants: {req.variants}\n"
        + (f"Brand context:\n{_brand_block(brand)}\n" if brand else "")
    )
    client = GroqClient()
    result = client.complete_json(
        prompts.CAPTION_SYSTEM,
        prompts.caption_user(params_block, req.language, _KIND_LABELS.get(req.kind, req.kind)),
        CaptionResult,
    )
    db.add(AiAnalysis(
        workspace_id=workspace_id, type="caption", provider="groq", model=client.settings.groq_model,
        prompt_version=prompts.PROMPT_VERSION, input_refs=req.model_dump(),
        result_json=result.model_dump(), status="succeeded",
    ))
    db.commit()
    return result


def save_variant_as_draft(db: Session, workspace_id: int, req: CaptionIn, variant: dict, platform: str) -> ContentItem:
    item = ContentItem(
        workspace_id=workspace_id,
        platform=platform,
        status="draft",
        topic=req.topic[:300],
        hook=variant.get("hook", ""),
        caption=variant.get("caption", ""),
        cta=variant.get("cta", ""),
        hashtags=variant.get("hashtags", []),
        objective=req.objective,
        format=req.format,
        source="studio",
        versions=[{"at": _now_iso(), "label": "initial (AI studio)"}],
    )
    db.add(item)
    db.commit()
    return item


def _now_iso() -> str:
    from app.core.security import utcnow
    return utcnow().isoformat()
