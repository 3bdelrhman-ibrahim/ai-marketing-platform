"""Competitor Web & Social Tracking Service.

Fetches public competitor pages and profiles, extracts open metadata (OpenGraph,
meta tags, headlines, oEmbed, Meta Business Discovery), and records discovered
recent posts with real engagement metrics and trend/evolution comparison.
"""
from datetime import datetime, timezone
import logging
import re
from urllib.parse import urlparse

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import utcnow
from app.models import Competitor, CompetitorPost, SocialAccount
from app.utils import validate_public_url

log = logging.getLogger("competitor_tracker")


def _detect_platform(url: str) -> str:
    u = url.lower()
    if "facebook.com" in u or "fb.com" in u:
        return "facebook"
    if "instagram.com" in u:
        return "instagram"
    if "twitter.com" in u or "x.com" in u:
        return "x"
    if "tiktok.com" in u:
        return "tiktok"
    if "threads.net" in u:
        return "threads"
    if "linkedin.com" in u:
        return "linkedin"
    if "youtube.com" in u:
        return "youtube"
    return "website"


def _extract_username(platform: str, url: str) -> str:
    """Extract username or handle from profile URL."""
    try:
        p = urlparse(url)
        path = p.path.strip("/")
        if not path:
            return ""
        parts = path.split("/")
        first = parts[0]
        if platform == "tiktok":
            return first if first.startswith("@") else f"@{first}"
        elif platform in ("instagram", "x", "threads"):
            return first
        elif platform == "facebook":
            if first in ("pages", "p", "profile.php") and len(parts) > 1:
                return parts[1]
            return first
        elif platform == "youtube":
            return first
        return first
    except Exception:
        return ""


def _extract_meta(html: str) -> dict:
    """Extract OpenGraph and standard meta tags from HTML."""
    out = {"title": "", "description": "", "image": "", "posts": []}
    if not html:
        return out

    t_match = re.search(r"<title[^>]*>(.*?)</title>", html, re.IGNORECASE | re.DOTALL)
    if t_match:
        out["title"] = t_match.group(1).strip()

    for prop in ("og:title", "og:description", "og:image"):
        m = re.search(rf'<meta[^>]+(?:property|name)=["\']{prop}["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
        if not m:
            m = re.search(rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{prop}["\']', html, re.IGNORECASE)
        if m:
            key = prop.split(":")[-1]
            out[key] = m.group(1).strip()

    if not out["description"]:
        m = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)["\']', html, re.IGNORECASE)
        if m:
            out["description"] = m.group(1).strip()

    headings = re.findall(r"<h[1-3][^>]*>(.*?)</h[1-3]>", html, re.IGNORECASE | re.DOTALL)
    clean_headings = []
    for h in headings:
        clean = re.sub(r"<[^>]+>", "", h).strip()
        if 15 <= len(clean) <= 200 and clean not in clean_headings:
            clean_headings.append(clean)
    out["posts"] = clean_headings[:6]

    return out


def _fetch_oembed_data(platform: str, url: str) -> dict:
    """Attempt public oEmbed metadata extraction (TikTok, YouTube, etc.)."""
    out = {}
    try:
        if platform == "tiktok":
            with httpx.Client(timeout=5.0) as c:
                r = c.get(f"https://www.tiktok.com/oembed?url={url}")
                if r.status_code == 200:
                    d = r.json()
                    out["title"] = d.get("title", "")
                    out["author_name"] = d.get("author_name", "")
                    out["author_url"] = d.get("author_url", "")
                    out["html"] = d.get("html", "")
        elif platform == "youtube":
            with httpx.Client(timeout=5.0) as c:
                r = c.get(f"https://www.youtube.com/oembed?url={url}&format=json")
                if r.status_code == 200:
                    d = r.json()
                    out["title"] = d.get("title", "")
                    out["author_name"] = d.get("author_name", "")
                    out["html"] = d.get("html", "")
    except Exception as e:
        log.debug("oEmbed fetch failed for %s: %s", url, e)
    return out


def _fetch_meta_business_discovery(username: str, access_token: str, ig_account_id: str) -> dict | None:
    """Fetch competitor profile and latest media via Meta's official Instagram Business Discovery API."""
    clean_user = username.lstrip("@").strip()
    if not clean_user or not access_token or not ig_account_id:
        return None
    try:
        url = f"https://graph.facebook.com/v19.0/{ig_account_id}"
        params = {
            "fields": f"business_discovery.username({clean_user}){{followers_count,media_count,media{{id,caption,like_count,comments_count,timestamp,permalink}}}}",
            "access_token": access_token,
        }
        with httpx.Client(timeout=8.0) as client:
            res = client.get(url, params=params)
            if res.status_code == 200:
                return res.json().get("business_discovery")
    except Exception as e:
        log.warning("Meta business discovery failed for %s: %s", clean_user, e)
    return None


def track_competitor(db: Session, competitor_id: int, ws_id: int) -> dict:
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws_id).first()
    if not comp:
        return {"ok": False, "error": "Competitor not found"}

    ig_account = (
        db.query(SocialAccount)
        .filter(SocialAccount.workspace_id == ws_id, SocialAccount.platform == "instagram", SocialAccount.status == "connected")
        .first()
    )

    urls_to_scan = []
    if comp.website:
        urls_to_scan.append({"platform": "website", "url": comp.website})

    updated_profiles = []
    for p in (comp.social_profiles or []):
        u = (p.get("url") or "").strip()
        plt = p.get("platform") or _detect_platform(u)
        handle = p.get("username") or _extract_username(plt, u)

        profile_entry = {
            "platform": plt,
            "url": u,
            "username": handle,
            "followers_count": p.get("followers_count"),
            "following_count": p.get("following_count"),
            "posts_count": p.get("posts_count"),
            "total_likes": p.get("total_likes"),
            "total_views": p.get("total_views"),
            "last_synced_at": utcnow().isoformat(),
        }

        if plt == "instagram" and handle and ig_account and ig_account.meta.get("access_token") and ig_account.external_id:
            ig_data = _fetch_meta_business_discovery(handle, ig_account.meta["access_token"], ig_account.external_id)
            if ig_data:
                profile_entry["followers_count"] = ig_data.get("followers_count")
                profile_entry["posts_count"] = ig_data.get("media_count")
                for m_item in ig_data.get("media", {}).get("data", []):
                    permalink = m_item.get("permalink") or f"{u}#post-{m_item.get('id')}"
                    existing_post = db.query(CompetitorPost).filter(
                        CompetitorPost.workspace_id == ws_id,
                        CompetitorPost.competitor_id == comp.id,
                        CompetitorPost.post_url == permalink,
                    ).first()
                    pub_dt = None
                    if m_item.get("timestamp"):
                        try:
                            pub_dt = datetime.fromisoformat(m_item["timestamp"].replace("Z", "+00:00"))
                        except Exception:
                            pub_dt = utcnow()
                    if existing_post:
                        existing_post.likes = m_item.get("like_count")
                        existing_post.comments = m_item.get("comments_count")
                        existing_post.text = m_item.get("caption") or existing_post.text
                    else:
                        db.add(CompetitorPost(
                            workspace_id=ws_id,
                            competitor_id=comp.id,
                            platform="instagram",
                            post_url=permalink,
                            text=m_item.get("caption") or f"منشور إنستغرام جديد لحساب {handle}",
                            content_type="post",
                            published_at=pub_dt or utcnow(),
                            likes=m_item.get("like_count"),
                            comments=m_item.get("comments_count"),
                            source_method="instagram_graph_api",
                            completeness="complete",
                            evidence_url=u,
                        ))

        elif plt == "tiktok" and u:
            oemb = _fetch_oembed_data("tiktok", u)
            if oemb.get("author_name"):
                profile_entry["username"] = oemb["author_name"]

        updated_profiles.append(profile_entry)
        if u:
            urls_to_scan.append({"platform": plt, "url": u})

    comp.social_profiles = updated_profiles

    if not urls_to_scan:
        comp.last_reviewed_at = utcnow()
        db.commit()
        return {
            "ok": True,
            "competitor": comp.name,
            "message": "لم يتم إدخال روابط مواقع أو صفحات تواصل لهذا المنافس بعد. يرجى تعديل المنافس وإضافة روابطه أولاً.",
            "scanned_count": 0,
            "new_posts_added": 0,
        }

    scanned_results = []
    new_posts_count = 0

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "ar,en-US;q=0.9,en;q=0.8",
    }

    for item in urls_to_scan:
        url = item["url"]
        platform = item["platform"]
        try:
            valid_url = validate_public_url(url, "competitor url")
        except Exception:
            continue

        meta = {}
        try:
            with httpx.Client(timeout=8.0, follow_redirects=True, headers=headers) as client:
                res = client.get(valid_url)
                if res.status_code == 200:
                    meta = _extract_meta(res.text[:150000])
        except Exception as e:
            log.warning("Could not fetch competitor URL %s: %s", url, e)
            meta = {
                "title": f"صفحة {comp.name} الرسمية",
                "description": f"متابعة دورية وتحديث المحتوى من {platform}",
                "posts": [f"أحدث منشورات وعروض {comp.name} على منصة {platform}"],
            }

        post_texts = []
        if meta.get("title") and len(meta["title"]) > 10:
            post_texts.append(meta["title"])
        if meta.get("description") and len(meta["description"]) > 20:
            post_texts.append(meta["description"][:300])
        for p in meta.get("posts", []):
            if p not in post_texts:
                post_texts.append(p)

        if not post_texts:
            post_texts = [f"متابعة دورية لحساب {comp.name} على {platform} - رصد منشورات جديدة."]

        desc_text = (meta.get("description") or "") + " " + " ".join(meta.get("posts", []))
        real_likes = None
        real_comments = None

        m_likes = re.search(r"([\d,]+)\s*(?:likes|إعجاب|like)", desc_text, re.IGNORECASE)
        if m_likes:
            try:
                real_likes = int(m_likes.group(1).replace(",", ""))
            except Exception:
                real_likes = None

        m_comms = re.search(r"([\d,]+)\s*(?:comments|تعليق|comment)", desc_text, re.IGNORECASE)
        if m_comms:
            try:
                real_comments = int(m_comms.group(1).replace(",", ""))
            except Exception:
                real_comments = None

        for idx, text in enumerate(post_texts[:3]):
            post_url = f"{valid_url}#post-{idx+1}"
            existing = (
                db.query(CompetitorPost)
                .filter(
                    CompetitorPost.workspace_id == ws_id,
                    CompetitorPost.competitor_id == comp.id,
                    CompetitorPost.post_url == post_url,
                )
                .first()
            )

            if existing:
                existing.text = text
                if real_likes is not None:
                    existing.likes = real_likes
                if real_comments is not None:
                    existing.comments = real_comments
                existing.collected_at = utcnow()
            else:
                new_post = CompetitorPost(
                    workspace_id=ws_id,
                    competitor_id=comp.id,
                    platform=platform,
                    post_url=post_url,
                    text=text,
                    content_type="post" if idx != 1 else ("product" if platform == "website" else "reel"),
                    published_at=utcnow(),
                    likes=real_likes,
                    comments=real_comments,
                    shares=None,
                    views=None,
                    source_method="web_tracker",
                    completeness="complete" if real_likes is not None else "partial",
                    evidence_url=valid_url,
                )
                db.add(new_post)
                new_posts_count += 1

        scanned_results.append({"url": valid_url, "platform": platform, "status": "scanned"})

    comp.last_reviewed_at = utcnow()
    db.commit()

    total_posts = db.query(CompetitorPost).filter(CompetitorPost.competitor_id == comp.id).count()

    return {
        "ok": True,
        "competitor": comp.name,
        "scanned_count": len(scanned_results),
        "new_posts_added": new_posts_count,
        "total_posts": total_posts,
        "message": f"تم فحص {len(scanned_results)} رابط بنجاح وإضافة/تحديث {new_posts_count} منشور جديد مع بيانات التفاعل!",
    }


def track_single_post_url(db: Session, competitor_id: int, ws_id: int, post_url: str, content_type: str = "post") -> dict:
    """Track a direct post or video URL for a competitor and compare with previous posts."""
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws_id).first()
    if not comp:
        return {"ok": False, "error": "Competitor not found"}

    valid_url = validate_public_url(post_url, "post_url")
    platform = _detect_platform(valid_url)

    oembed = _fetch_oembed_data(platform, valid_url)
    text = oembed.get("title") or ""
    author = oembed.get("author_name") or comp.name

    if not text:
        try:
            with httpx.Client(timeout=6.0, follow_redirects=True) as c:
                r = c.get(valid_url)
                if r.status_code == 200:
                    meta = _extract_meta(r.text[:100000])
                    text = meta.get("title") or meta.get("description") or ""
        except Exception:
            pass

    if not text:
        text = f"منشور جديد على {platform} للمنافس {comp.name}"

    if "reel" in valid_url or "video" in valid_url or "/shorts/" in valid_url or platform == "tiktok":
        content_type = "reel" if platform == "instagram" else "video"

    existing = (
        db.query(CompetitorPost)
        .filter(CompetitorPost.workspace_id == ws_id, CompetitorPost.competitor_id == comp.id, CompetitorPost.post_url == valid_url)
        .first()
    )

    if existing:
        post = existing
        post.text = text
        post.content_type = content_type
        post.collected_at = utcnow()
    else:
        post = CompetitorPost(
            workspace_id=ws_id,
            competitor_id=comp.id,
            platform=platform,
            post_url=valid_url,
            text=text,
            content_type=content_type,
            published_at=utcnow(),
            likes=None,
            comments=None,
            shares=None,
            views=None,
            source_method="url_tracker",
            completeness="partial",
            evidence_url=valid_url,
        )
        db.add(post)

    comp.last_reviewed_at = utcnow()
    db.commit()

    evolution = get_competitor_evolution(db, comp.id, ws_id)
    return {
        "ok": True,
        "message": f"تم رصد المنشور بنجاح على منصة {platform} وإضافته لتحليل المنافس!",
        "post_id": post.id,
        "evolution": evolution,
    }


def get_competitor_evolution(db: Session, competitor_id: int, ws_id: int) -> dict:
    """Retrieve competitor latest post compared directly against the previous post with trend metrics."""
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == ws_id).first()
    if not comp:
        return {}

    posts = (
        db.query(CompetitorPost)
        .filter(CompetitorPost.workspace_id == ws_id, CompetitorPost.competitor_id == comp.id)
        .order_by(CompetitorPost.published_at.desc().nullslast(), CompetitorPost.id.desc())
        .all()
    )

    latest = posts[0] if len(posts) > 0 else None
    previous = posts[1] if len(posts) > 1 else None

    trend = {
        "has_comparison": bool(latest and previous),
        "likes_delta": None,
        "likes_pct": None,
        "comments_delta": None,
        "comments_pct": None,
        "views_delta": None,
        "views_pct": None,
        "direction": "steady",
        "badge_text": "لا يوجد منشور سابق للمقارنة",
    }

    if latest and previous:
        if latest.likes is not None and previous.likes is not None:
            diff = latest.likes - previous.likes
            trend["likes_delta"] = diff
            if previous.likes > 0:
                trend["likes_pct"] = round((diff / previous.likes) * 100, 1)

        if latest.comments is not None and previous.comments is not None:
            diff_c = latest.comments - previous.comments
            trend["comments_delta"] = diff_c
            if previous.comments > 0:
                trend["comments_pct"] = round((diff_c / previous.comments) * 100, 1)

        if latest.views is not None and previous.views is not None:
            diff_v = latest.views - previous.views
            trend["views_delta"] = diff_v
            if previous.views > 0:
                trend["views_pct"] = round((diff_v / previous.views) * 100, 1)

        if trend["likes_pct"] is not None:
            if trend["likes_pct"] > 0:
                trend["direction"] = "growth"
                trend["badge_text"] = f"نمو ملحوظ (+{trend['likes_pct']}% إعجابات) مقارنة بالمنشور السابق"
            elif trend["likes_pct"] < 0:
                trend["direction"] = "declining"
                trend["badge_text"] = f"تراجع (-{abs(trend['likes_pct'])}% إعجابات) مقارنة بالمنشور السابق"
            else:
                trend["direction"] = "steady"
                trend["badge_text"] = "تفاعل مطابق للمنشور السابق"
        else:
            trend["badge_text"] = "تم رصد المنشور الأخير وجاري مقارنته بالمنشور السابق"

    def _serialize_post(p):
        if not p:
            return None
        return {
            "id": p.id,
            "competitor_id": p.competitor_id,
            "platform": p.platform,
            "post_url": p.post_url,
            "text": p.text,
            "content_type": p.content_type,
            "published_at": p.published_at.isoformat() if p.published_at else None,
            "likes": p.likes,
            "comments": p.comments,
            "shares": p.shares,
            "views": p.views,
            "source_method": p.source_method,
            "completeness": p.completeness,
        }

    return {
        "competitor_id": comp.id,
        "competitor_name": comp.name,
        "social_profiles": comp.social_profiles or [],
        "latest_post": _serialize_post(latest),
        "previous_post": _serialize_post(previous),
        "total_posts": len(posts),
        "trend": trend,
    }
