"""Pydantic request/response schemas. AI JSON outputs are validated against the *Result schemas."""
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

ORM = ConfigDict(from_attributes=True)




class RegisterIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(default="", max_length=120)
    workspace_name: str = Field(default="مساحة عملي", max_length=120)


class LoginIn(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    model_config = ORM
    id: int
    email: str
    name: str


class TokenOut(BaseModel):
    token: str
    user: UserOut
    workspace: "WorkspaceOut"


class WorkspaceOut(BaseModel):
    model_config = ORM
    id: int
    name: str
    timezone: str
    currency: str




class BrandIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    industry: str = ""
    website: str = ""
    social_profiles: list[dict[str, Any]] = Field(default_factory=list)
    products: str = ""
    services: str = ""
    offers: str = ""
    audience: str = ""
    country: str = ""
    goals: str = ""
    languages: str = "ar"
    brand_voice: str = ""
    prohibited_claims: str = ""
    positioning: str = ""
    value_proposition: str = ""
    timezone: str = "Africa/Cairo"
    currency: str = "EGP"


class BrandOut(BaseModel):
    model_config = ORM
    id: int
    name: str
    industry: str
    website: str
    social_profiles: list = Field(default_factory=list)
    connected_accounts: list[dict[str, Any]] = Field(default_factory=list)
    products: str
    services: str
    offers: str
    audience: str
    country: str
    goals: str
    languages: str
    brand_voice: str
    prohibited_claims: str
    positioning: str
    value_proposition: str
    timezone: str
    currency: str
    is_demo: bool




class CompetitorIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    category: str = "عام"
    website: str = ""
    social_profiles: list[dict[str, Any]] = Field(default_factory=list)
    industry: str = ""
    notes: str = ""
    is_enabled: bool = True


class TrackPostIn(BaseModel):
    post_url: str
    content_type: str = "post"


class ProfileStatsUpdateIn(BaseModel):
    platform: str
    followers_count: int | None = None
    following_count: int | None = None
    posts_count: int | None = None
    total_likes: int | None = None
    total_views: int | None = None


class CompetitorOut(BaseModel):
    model_config = ORM
    id: int
    name: str
    category: str = "عام"
    website: str
    social_profiles: list
    industry: str
    notes: str
    last_reviewed_at: datetime | None
    is_enabled: bool
    is_demo: bool


class CompetitorPostIn(BaseModel):
    platform: str = "other"
    post_url: str = ""
    text: str = Field(default="", min_length=0, max_length=8000)
    content_type: str = "post"
    published_at: datetime | None = None
    likes: int | None = None
    comments: int | None = None
    shares: int | None = None
    views: int | None = None
    media_url: str = ""
    evidence_url: str = ""
    completeness: str = "partial"


class CompetitorPostUpdate(BaseModel):
    platform: str | None = None
    post_url: str | None = None
    text: str | None = None
    content_type: str | None = None
    published_at: datetime | None = None
    likes: int | None = None
    comments: int | None = None
    shares: int | None = None
    views: int | None = None
    media_url: str | None = None
    evidence_url: str | None = None


class CompetitorPostOut(BaseModel):
    model_config = ORM
    id: int
    competitor_id: int
    platform: str
    post_url: str
    text: str
    content_type: str
    published_at: datetime | None
    likes: int | None
    comments: int | None
    shares: int | None
    views: int | None
    source_method: str
    evidence_url: str
    completeness: str
    collected_at: datetime
    is_demo: bool




class ContentItemIn(BaseModel):
    platform: str = "instagram"
    topic: str = ""
    hook: str = ""
    caption: str = ""
    cta: str = ""
    hashtags: list[str] = Field(default_factory=list)
    objective: str = ""
    content_pillar: str = ""
    format: str = ""
    visual_concept: str = ""
    image_prompt: str = ""
    video_prompt: str = ""
    scheduled_at: datetime | None = None
    status: str = "draft"
    plan_id: int | None = None


class ContentItemPatch(BaseModel):
    platform: str | None = None
    topic: str | None = None
    hook: str | None = None
    caption: str | None = None
    cta: str | None = None
    hashtags: list[str] | None = None
    objective: str | None = None
    content_pillar: str | None = None
    format: str | None = None
    visual_concept: str | None = None
    image_prompt: str | None = None
    video_prompt: str | None = None
    scheduled_at: datetime | None = None
    status: str | None = None


class ContentItemOut(BaseModel):
    model_config = ORM
    id: int
    plan_id: int | None
    platform: str
    status: str
    topic: str
    hook: str
    caption: str
    cta: str
    hashtags: list
    objective: str
    content_pillar: str
    format: str
    visual_concept: str
    image_prompt: str
    video_prompt: str
    reason: str
    evidence_refs: list
    scheduled_at: datetime | None
    published_at: datetime | None
    publish_result: dict
    is_simulated: bool
    source: str
    versions: list
    is_demo: bool
    created_at: datetime
    updated_at: datetime




class SwotBlock(BaseModel):
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    opportunities: list[str] = Field(default_factory=list)
    threats: list[str] = Field(default_factory=list)


class CompetitorAnalysisResult(BaseModel):
    observed_facts: list[str] = Field(default_factory=list)
    themes: list[str] = Field(default_factory=list)
    hooks: list[str] = Field(default_factory=list)
    ctas: list[str] = Field(default_factory=list)
    formats: list[str] = Field(default_factory=list)
    messaging_patterns: list[str] = Field(default_factory=list)
    audience_pain_points: list[str] = Field(default_factory=list)
    high_engagement_observations: list[str] = Field(default_factory=list)
    hypotheses: list[str] = Field(default_factory=list)
    content_gaps: list[str] = Field(default_factory=list)
    differentiation_opportunities: list[str] = Field(default_factory=list)
    swot: SwotBlock = Field(default_factory=SwotBlock)
    positioning_recommendations: list[str] = Field(default_factory=list)
    campaign_ideas: list[str] = Field(default_factory=list)
    experiments: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)


class PlannedPost(BaseModel):
    day: int = Field(ge=0, le=6)
    suggested_time: str = Field(default="18:00")
    platform: str = "instagram"
    objective: str = ""
    content_pillar: str = ""
    topic: str = ""
    hook: str = ""
    caption: str = ""
    cta: str = ""
    hashtags: list[str] = Field(default_factory=list)
    format: str = ""
    visual_concept: str = ""
    image_prompt: str = ""
    video_prompt: str = ""
    reason: str = ""
    evidence_refs: list[str] = Field(default_factory=list)


class WeeklyPlanResult(BaseModel):
    summary: str = ""
    posts: list[PlannedPost] = Field(default_factory=list)


class CaptionVariant(BaseModel):
    hook: str = ""
    caption: str = ""
    cta: str = ""
    hashtags: list[str] = Field(default_factory=list)


class CaptionResult(BaseModel):
    variants: list[CaptionVariant] = Field(default_factory=list)
    notes: str = ""


class CampaignAdviceItem(BaseModel):
    title: str = ""
    metrics: str = ""
    evidence: str = ""
    reasoning: str = ""
    confidence: Literal["low", "medium", "high"] = "medium"
    action: str = ""
    limitations: str = ""


class CampaignAdviceResult(BaseModel):
    summary: str = ""
    recommendations: list[CampaignAdviceItem] = Field(default_factory=list)


class ReportSummaryResult(BaseModel):
    summary: str = ""
    highlights: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    next_week_experiments: list[str] = Field(default_factory=list)




class ImageGenerateIn(BaseModel):
    prompt: str = Field(min_length=2, max_length=2000)
    headline: str = Field(default="", max_length=200)
    subline: str = Field(default="", max_length=300)
    width: int = Field(default=1080, ge=200, le=2000)
    height: int = Field(default=1080, ge=200, le=2000)
    template: str = "gradient"
    palette: str = "sunset"
    content_item_id: int | None = None


class VideoGenerateIn(BaseModel):
    prompt: str = Field(default="", max_length=2000)
    title: str = Field(default="", max_length=200)
    lines: list[str] = Field(default_factory=list)
    aspect_ratio: Literal["9:16", "1:1", "16:9"] = "9:16"
    seconds_per_slide: float = Field(default=2.5, ge=1, le=10)
    palette: str = "sunset"
    audio_filename: str = ""


class MediaJobOut(BaseModel):
    model_config = ORM
    id: int
    kind: str
    provider: str
    prompt: str
    options: dict
    status: str
    error: str
    asset_id: int | None
    created_at: datetime
    finished_at: datetime | None


class AssetOut(BaseModel):
    model_config = ORM
    id: int
    kind: str
    provider: str
    model: str
    prompt: str
    status: str
    meta: dict
    content_item_id: int | None
    is_ai_generated: bool
    created_at: datetime
    url: str = ""




class CampaignMappingIn(BaseModel):
    mapping: dict[str, str]
    platform_default: str = ""
    skip_invalid: bool = True


class CampaignAdviceIn(BaseModel):
    platform: str | None = None
    campaign: str | None = None
    date_from: str | None = None
    date_to: str | None = None




class ConnectAccountIn(BaseModel):
    platform: str
    display_name: str = ""
    adapter: str = "simulated"
    credentials: dict = Field(default_factory=dict)


class ScheduleIn(BaseModel):
    scheduled_at: datetime


class AnalyzeIn(BaseModel):
    competitor_ids: list[int] = Field(default_factory=list)
    focus: str = ""


class StrategyIn(BaseModel):
    posts_per_week: int = Field(default=7, ge=1, le=21)
    platforms: list[str] = Field(default_factory=lambda: ["instagram", "facebook"])
    language: str = "ar-EG"
    tone: str = ""
    budget: float | None = None
    objective: str = ""
    brand_id: int | None = None
    week_start: str | None = None


class CaptionIn(BaseModel):
    brand_id: int | None = None
    platform: str = "instagram"
    language: str = "ar-EG"
    audience: str = ""
    objective: str = "awareness"
    tone: str = ""
    length: str = "medium"
    format: str = "single_post"
    cta_style: str = "soft"
    keywords: list[str] = Field(default_factory=list)
    prohibited_terms: list[str] = Field(default_factory=list)
    topic: str = Field(min_length=2, max_length=600)
    variants: int = Field(default=3, ge=1, le=5)
    kind: str = "caption"


class ReportGenerateIn(BaseModel):
    week_start: str | None = None
    use_ai: bool = True


class AiAnalysisOut(BaseModel):
    model_config = ORM
    id: int
    type: str
    provider: str
    model: str
    prompt_version: str
    result_json: dict
    status: str
    error: str
    created_at: datetime


class DictOut(BaseModel):
    data: dict[str, Any]
