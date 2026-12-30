import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import audit, get_current_user, get_workspace
from app.core.errors import AppError
from app.core.security import utcnow
from app.db.session import get_db
from app.models import Competitor, CompetitorPost, User, Workspace
from app.schemas import CompetitorIn, CompetitorOut, CompetitorPostIn, CompetitorPostOut, CompetitorPostUpdate, TrackPostIn, ProfileStatsUpdateIn
from app.services import imports_service
from app.services.competitor_tracker import track_competitor, track_single_post_url, get_competitor_evolution
from app.utils import validate_public_url

router = APIRouter(prefix="/api/competitors", tags=["competitors"])


@router.get("", response_model=list[CompetitorOut])
def list_competitors(category: str | None = None, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    q = db.query(Competitor).filter(Competitor.workspace_id == ws.id)
    if category and category not in ("all", "الكل"):
        q = q.filter(Competitor.category == category)
    return q.order_by(Competitor.id).all()


@router.get("/categories")
def list_categories(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    from sqlalchemy import func
    rows = (
        db.query(Competitor.category, func.count(Competitor.id))
        .filter(Competitor.workspace_id == ws.id)
        .group_by(Competitor.category)
        .all()
    )
    categories = [{"name": r[0] or "عام", "count": r[1]} for r in rows if r[0]]
    if not any(c["name"] == "عام" for c in categories):
        categories.insert(0, {"name": "عام", "count": 0})
    return categories


@router.post("", response_model=CompetitorOut)
def create_competitor(body: CompetitorIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.query(Competitor).filter(Competitor.workspace_id == ws.id).count() >= 15:
        raise AppError("limit", "Competitor limit reached (15).")
    body.website = validate_public_url(body.website, "website")
    for p in body.social_profiles:
        p["url"] = validate_public_url(p.get("url", ""), "social profile url")
    comp = Competitor(workspace_id=ws.id, last_reviewed_at=utcnow(), **body.model_dump())
    db.add(comp)
    db.commit()
    audit(db, ws.id, user.id, "competitor.create", "competitor", comp.id)
    db.commit()
    return comp


@router.put("/{competitor_id}", response_model=CompetitorOut)
def update_competitor(competitor_id: int, body: CompetitorIn, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws.id).first()
    if not comp:
        raise HTTPException(404, "Competitor not found")
    body.website = validate_public_url(body.website, "website")
    for k, v in body.model_dump().items():
        setattr(comp, k, v)
    comp.last_reviewed_at = utcnow()
    db.commit()
    return comp


@router.delete("/{competitor_id}")
def delete_competitor(competitor_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws.id).first()
    if not comp:
        raise HTTPException(404, "Competitor not found")
    db.delete(comp)
    audit(db, ws.id, user.id, "competitor.delete", "competitor", competitor_id)
    db.commit()
    return {"ok": True}


@router.get("/posts", response_model=list[CompetitorPostOut])
def list_posts(
    competitor_id: int | None = None, platform: str | None = None, content_type: str | None = None,
    date_from: str | None = None, date_to: str | None = None, limit: int = 200,
    ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db),
):
    q = db.query(CompetitorPost).filter(CompetitorPost.workspace_id == ws.id)
    if competitor_id:
        q = q.filter(CompetitorPost.competitor_id == competitor_id)
    if platform:
        q = q.filter(CompetitorPost.platform == platform)
    if content_type:
        q = q.filter(CompetitorPost.content_type == content_type)
    if date_from:
        q = q.filter(CompetitorPost.published_at >= datetime.fromisoformat(date_from).replace(tzinfo=timezone.utc))
    if date_to:
        q = q.filter(CompetitorPost.published_at <= datetime.fromisoformat(date_to).replace(tzinfo=timezone.utc))
    return q.order_by(CompetitorPost.published_at.desc().nullslast(), CompetitorPost.id.desc()).limit(min(limit, 1000)).all()


@router.post("/{competitor_id}/posts", response_model=CompetitorPostOut)
def add_post(competitor_id: int, body: CompetitorPostIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws.id).first()
    if not comp:
        raise HTTPException(404, "Competitor not found")
    body.post_url = validate_public_url(body.post_url, "post_url")
    body.evidence_url = validate_public_url(body.evidence_url, "evidence_url")
    if not body.text and not body.post_url:
        raise AppError("bad_request", "Post needs at least text or a URL.")
    post = CompetitorPost(workspace_id=ws.id, competitor_id=competitor_id, source_method="manual", **body.model_dump())
    if not post.post_url:
        post.post_url = None
    completeness = "complete" if body.likes is not None and body.published_at else ("partial" if body.text else "minimal")
    post.completeness = completeness
    db.add(post)
    comp.last_reviewed_at = utcnow()
    db.commit()
    audit(db, ws.id, user.id, "competitor.post.add", "competitor_post", post.id)
    db.commit()
    return post


@router.delete("/posts/{post_id}")
def delete_post(post_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    post = db.query(CompetitorPost).filter(CompetitorPost.id == post_id, CompetitorPost.workspace_id == ws.id).first()
    if not post:
        raise HTTPException(404, "Post not found")
    db.delete(post)
    db.commit()
    return {"ok": True}


@router.put("/posts/{post_id}", response_model=CompetitorPostOut)
def update_post(
    post_id: int,
    body: CompetitorPostUpdate,
    ws: Workspace = Depends(get_workspace),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update post details and engagement metrics manually with real numbers."""
    post = db.query(CompetitorPost).filter(CompetitorPost.id == post_id, CompetitorPost.workspace_id == ws.id).first()
    if not post:
        raise HTTPException(404, "Post not found")

    if body.post_url:
        body.post_url = validate_public_url(body.post_url, "post_url")
    if body.evidence_url:
        body.evidence_url = validate_public_url(body.evidence_url, "evidence_url")

    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(post, k, v)

    post.completeness = "complete" if post.likes is not None else "partial"
    post.source_method = "manual_verified"
    db.commit()
    audit(db, ws.id, user.id, "competitor.post.update", "competitor_post", post.id)
    db.commit()
    return post



@router.post("/{competitor_id}/import/preview")
async def import_preview(competitor_id: int, file: UploadFile = File(...), ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    data = await file.read()
    df = imports_service.read_table(data, file.filename or "upload.csv")
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws.id).first()
    if not comp:
        raise HTTPException(404, "Competitor not found")
    return {"competitor_id": competitor_id, **imports_service.preview(df)}


@router.post("/{competitor_id}/import/commit")
async def import_commit(competitor_id: int, file: UploadFile = File(...), mapping: str = Form("{}"), ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    import json
    data = await file.read()
    df = imports_service.read_table(data, file.filename or "upload.csv")
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws.id).first()
    if not comp:
        raise HTTPException(404, "Competitor not found")
    map_dict = json.loads(mapping or "{}")
    report = imports_service.validate_competitor_csv(df, map_dict, competitor_id, db, ws.id)
    settings = get_settings()
    uploads = settings.storage_subdir("uploads")
    safe = (file.filename or "import.csv").replace("/", "_")[:120]
    path = uploads / f"comp_{competitor_id}_{utcnow().strftime('%Y%m%d%H%M%S')}_{safe}"
    path.write_bytes(data)
    if report["valid"] or not mapping:
        n = imports_service.commit_competitor_csv(db, ws.id, competitor_id, report["valid"], str(path))
    else:
        n = 0
    audit(db, ws.id, user.id, "competitor.import", "competitor", competitor_id)
    db.commit()
    return {"imported": n, "total": report["total"], "invalid": report["invalid"][:50], "duplicates": report["duplicates"]}


@router.get("/comparison")
def comparison(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    from sqlalchemy import func
    from app.models import BrandProfile, ContentItem, PostMetric, SocialAccount

    brand = db.query(BrandProfile).filter(BrandProfile.workspace_id == ws.id).first()
    brand_followers = 0
    if brand and brand.social_profiles:
        for p in brand.social_profiles:
            brand_followers += (p.get("followers_count") or 0)

    social_accs = db.query(SocialAccount).filter(SocialAccount.workspace_id == ws.id).all()
    brand_posts_count = db.query(ContentItem).filter(ContentItem.workspace_id == ws.id, ContentItem.status == "published").count()
    pm_row = db.query(func.avg(PostMetric.likes), func.avg(PostMetric.comments)).filter(PostMetric.workspace_id == ws.id).first()
    brand_avg_likes = round(float(pm_row[0]), 1) if (pm_row and pm_row[0] is not None) else None
    brand_avg_comments = round(float(pm_row[1]), 1) if (pm_row and pm_row[1] is not None) else None

    brand_benchmark = {
        "id": brand.id if brand else None,
        "name": brand.name if brand else ws.name,
        "industry": brand.industry if brand else "",
        "total_followers": brand_followers if brand_followers > 0 else None,
        "avg_likes": brand_avg_likes,
        "avg_comments": brand_avg_comments,
        "published_posts_count": brand_posts_count,
        "social_profiles": brand.social_profiles if brand else [],
        "connected_accounts": [
            {"platform": a.platform, "display_name": a.display_name, "status": a.status, "adapter": a.adapter}
            for a in social_accs
        ],
    }

    comps = db.query(Competitor).filter(Competitor.workspace_id == ws.id).all()
    rows = (
        db.query(
            CompetitorPost.competitor_id,
            func.count(CompetitorPost.id),
            func.avg(CompetitorPost.likes), func.max(CompetitorPost.likes),
            func.avg(CompetitorPost.comments),
            func.sum(CompetitorPost.likes),
        )
        .filter(CompetitorPost.workspace_id == ws.id)
        .group_by(CompetitorPost.competitor_id)
        .all()
    )
    stats = {r[0]: r for r in rows}
    out = []
    for c in comps:
        r = stats.get(c.id)
        evo = get_competitor_evolution(db, c.id, ws.id)
        comp_followers = sum(p.get("followers_count") or 0 for p in (c.social_profiles or []))
        comp_avg_likes = round(float(r[2]), 1) if r and r[2] is not None else None
        comp_avg_comments = round(float(r[4]), 1) if r and r[4] is not None else None

        followers_diff = None
        followers_pct = None
        followers_badge = "غير محدد"
        if brand_followers > 0 and comp_followers > 0:
            followers_diff = comp_followers - brand_followers
            ratio = comp_followers / brand_followers
            followers_pct = round((ratio - 1) * 100, 1)
            if ratio > 1.15:
                followers_badge = f"متفوق في المتابعين (+{int(followers_pct)}%)"
            elif ratio < 0.85:
                followers_badge = f"أقل من البراند ({int(followers_pct)}%)"
            else:
                followers_badge = "متقارب مع البراند"
        elif comp_followers > 0:
            followers_badge = f"{comp_followers:,} متابع"

        likes_diff = None
        if brand_avg_likes is not None and comp_avg_likes is not None:
            likes_diff = round(comp_avg_likes - brand_avg_likes, 1)

        if comp_followers > 0 and brand_followers > 0 and comp_followers > brand_followers * 1.5:
            gap_insight = f"المنافس يملك قاعدة جماهيرية أوسع بنسبة +{int((comp_followers / brand_followers - 1) * 100)}% — ركز على مضاعفة محتوى الفيديو القصير والريلز."
            position = "leader"
        elif comp_avg_likes is not None and brand_avg_likes is not None and comp_avg_likes > brand_avg_likes:
            gap_insight = f"المنافس يحقق تفاعلاً أعلى لكل منشور (+{likes_diff} إعجاب) — حلل خطافات عناوينه وأسلوب الـ CTA."
            position = "high_engagement"
        elif comp_followers > 0 and brand_followers > 0 and comp_followers < brand_followers:
            gap_insight = "البراند الخاص بك يتفوق في حجم الجمهور — استمر في تعزيز ولاء المتابعين وتقديم عروض حصرية."
            position = "challenger"
        else:
            gap_insight = "جاري تجميع المزيد من المنشورات لحساب دقيق للفجوات ومقارنة الأداء."
            position = "tracking"

        out.append({
            "id": c.id,
            "name": c.name,
            "category": getattr(c, "category", "عام") or "عام",
            "platforms": [p.get("platform") for p in (c.social_profiles or [])],
            "social_profiles": c.social_profiles or [],
            "total_followers": comp_followers if comp_followers > 0 else None,
            "is_demo": c.is_demo,
            "enabled": c.is_enabled,
            "posts_collected": int(r[1]) if r else 0,
            "avg_likes": comp_avg_likes,
            "max_likes": int(r[3]) if r and r[3] is not None else None,
            "avg_comments": comp_avg_comments,
            "metrics_available": bool(r and r[2] is not None),
            "latest_post": evo.get("latest_post"),
            "previous_post": evo.get("previous_post"),
            "trend": evo.get("trend"),
            "brand_comparison": {
                "followers_diff": followers_diff,
                "followers_pct": followers_pct,
                "followers_badge": followers_badge,
                "likes_diff": likes_diff,
                "position": position,
                "gap_insight": gap_insight,
            },
            "note": "Engagement values are only comparable where source metrics exist." if r else "No posts collected yet - do not interpret as inactivity.",
        })

    all_categories = sorted(list(set(getattr(c, "category", "عام") or "عام" for c in comps)))
    if "عام" not in all_categories:
        all_categories.insert(0, "عام")

    return {
        "brand": brand_benchmark,
        "competitors": out,
        "categories": all_categories,
        "caveat": "Metrics come only from collected records and connected accounts; benchmarks are computed dynamically.",
    }


@router.get("/export/csv")
def export_csv(competitor_id: int | None = None, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    q = db.query(CompetitorPost).filter(CompetitorPost.workspace_id == ws.id)
    if competitor_id:
        q = q.filter(CompetitorPost.competitor_id == competitor_id)
    posts = q.all()
    names = {c.id: c.name for c in db.query(Competitor).filter(Competitor.workspace_id == ws.id).all()}
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["competitor", "platform", "content_type", "published_at", "likes", "comments", "shares", "views", "post_url", "source_method", "completeness", "text"])
    for p in posts:
        w.writerow([names.get(p.competitor_id, ""), p.platform, p.content_type,
                    p.published_at.isoformat() if p.published_at else "", p.likes, p.comments, p.shares, p.views,
                    p.post_url, p.source_method, p.completeness, (p.text or "").replace("\n", " ")])
    return {"filename": "competitor_posts.csv", "content": buf.getvalue()}


@router.post("/{competitor_id}/track")
def track_single_competitor(
    competitor_id: int,
    ws: Workspace = Depends(get_workspace),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Scan and fetch latest posts and engagement metrics for a competitor."""
    res = track_competitor(db, competitor_id, ws.id)
    if not res.get("ok"):
        raise HTTPException(404, res.get("error", "Error tracking competitor"))
    audit(db, ws.id, user.id, "competitor.track", "competitor", competitor_id)
    db.commit()
    return res


@router.post("/track-all")
def track_all_competitors(
    ws: Workspace = Depends(get_workspace),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Scan all competitors in workspace to discover new posts and update metrics."""
    comps = db.query(Competitor).filter(Competitor.workspace_id == ws.id, Competitor.is_enabled == True).all()
    results = []
    total_added = 0
    for c in comps:
        r = track_competitor(db, c.id, ws.id)
        results.append(r)
        total_added += r.get("new_posts_added", 0)
    audit(db, ws.id, user.id, "competitor.track_all", "workspace", ws.id)
    db.commit()
    return {
        "ok": True,
        "competitors_tracked": len(comps),
        "total_new_posts": total_added,
        "details": results,
    }


@router.get("/{competitor_id}/evolution")
def competitor_evolution(
    competitor_id: int,
    ws: Workspace = Depends(get_workspace),
    db: Session = Depends(get_db),
):
    """Retrieve competitor latest post compared directly against the previous post with trend metrics."""
    evo = get_competitor_evolution(db, competitor_id, ws.id)
    if not evo:
        raise HTTPException(404, "Competitor not found")
    return evo


@router.post("/{competitor_id}/track-post")
def track_post(
    competitor_id: int,
    body: TrackPostIn,
    ws: Workspace = Depends(get_workspace),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Track a specific post or video link and compare against previous posts."""
    res = track_single_post_url(db, competitor_id, ws.id, body.post_url, body.content_type)
    if not res.get("ok"):
        raise HTTPException(400, res.get("error", "Error tracking post"))
    audit(db, ws.id, user.id, "competitor.track_post", "competitor", competitor_id)
    db.commit()
    return res


@router.put("/{competitor_id}/profile-stats")
def update_profile_stats(
    competitor_id: int,
    body: ProfileStatsUpdateIn,
    ws: Workspace = Depends(get_workspace),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update verified followers count and overall statistics for a specific platform profile."""
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws.id).first()
    if not comp:
        raise HTTPException(404, "Competitor not found")

    profiles = list(comp.social_profiles or [])
    found = False
    for p in profiles:
        if p.get("platform") == body.platform:
            found = True
            if body.followers_count is not None:
                p["followers_count"] = body.followers_count
            if body.following_count is not None:
                p["following_count"] = body.following_count
            if body.posts_count is not None:
                p["posts_count"] = body.posts_count
            if body.total_likes is not None:
                p["total_likes"] = body.total_likes
            if body.total_views is not None:
                p["total_views"] = body.total_views
            p["last_synced_at"] = utcnow().isoformat()
            break

    if not found:
        profiles.append({
            "platform": body.platform,
            "url": "",
            "followers_count": body.followers_count,
            "following_count": body.following_count,
            "posts_count": body.posts_count,
            "total_likes": body.total_likes,
            "total_views": body.total_views,
            "last_synced_at": utcnow().isoformat(),
        })

    comp.social_profiles = profiles
    db.commit()
    audit(db, ws.id, user.id, "competitor.profile_stats.update", "competitor", comp.id)
    db.commit()
    return {"ok": True, "social_profiles": comp.social_profiles}

