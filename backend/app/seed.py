"""Repeatable demo seed. Everything seeded carries is_demo=True / source='demo' so the UI can
label it. Idempotent: safe to run on every startup."""
import random
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.security import hash_password, utcnow
from app.models import (
    BrandProfile, CampaignMetric, Competitor, CompetitorPost, ContentItem, PostMetric,
    SocialAccount, User, Workspace, WorkspaceMember,
)

DEMO_EMAIL = "demo@demo.local"
DEMO_PASSWORD = "demo12345"

_COMPETITORS = [
    {
        "name": "كافيه النخبة", "website": "https://example-competitor1.com",
        "industry": "قهوة ومشروبات",
        "profiles": [{"platform": "instagram", "url": "https://instagram.com/example_c1"}, {"platform": "facebook", "url": "https://facebook.com/example_c1"}],
        "posts": [
            ("instagram", "reel", "عرض خاص للإفطار! اشترِ قهوتك المفضلة واحصل على الثانية بنصف السعر ☕ العرض لفترة محدودة", 850, 64, 22, 12400),
            ("instagram", "post", "سر الطعم المثالي يبدأ من الحبوب المختارة بعناية من مزارعنا المفضلة 🌱 #قهوة_مختصة", 320, 18, 6, 4100),
            ("facebook", "post", "افتتحنا فرعنا الجديد في مدينة نصر! زورونا وذوقوا ألذ قهوة مختصة 🎉 العنوان في التعليقات", 540, 87, 31, None),
            ("instagram", "carousel", "٥ أخطاء بتعمليها في تحضير القهوة في البيت - الصفحة الأخيرة الأهم 👀", 1100, 143, 67, 18600),
            ("instagram", "reel", "شوف الطريقة الصح لعمل الكابتشينو في ٣٠ ثانية ☕✨", 2300, 201, 94, 35000),
        ],
    },
    {
        "name": "قهوة الصباح", "website": "https://example-competitor2.com",
        "industry": "قهوة ومشروبات",
        "profiles": [{"platform": "tiktok", "url": "https://tiktok.com/@example_c2"}, {"platform": "instagram", "url": "https://instagram.com/example_c2"}],
        "posts": [
            ("tiktok", "video", "٣ وصفات قهوة باردة للصيف تعملها في دقيقة! أي وصفة تحب نشرحها بالتفصيل؟", 5400, 380, 210, 92000),
            ("tiktok", "video", "جربنا أغلى قهوة في مصر... هل تستحق؟ 🤔", 8200, 950, 460, 150000),
            ("instagram", "post", "قهوتك الصباحية توصلك لحد باب البيت 🚚 اطلب دلوقتي قبل ٩ الصبح", 210, 12, 3, 2600),
            ("instagram", "reel", "راء اليوم في المحل: تعلموا فن اللاتيه آرت مع بطلنا أحمد 🎨", 640, 55, 14, 9800),
        ],
    },
    {
        "name": "The Coffee Hub", "website": "https://example-competitor3.com",
        "industry": "Coffee & beverages",
        "profiles": [{"platform": "x", "url": "https://x.com/example_c3"}, {"platform": "instagram", "url": "https://instagram.com/example_c3"}],
        "posts": [
            ("x", "post", "Our new single-origin Ethiopian beans just landed. First 50 orders get a free brewing guide.", 95, 12, 8, None),
            ("x", "post", "Coffee tip: grind right before brewing. Freshness = flavor. What's your morning ritual?", 41, 7, 2, None),
            ("instagram", "post", "Behind the scenes: how we calibrate every espresso shot, every morning ☕⚙️", 480, 39, 11, 7200),
        ],
    },
]


def seed_demo(db: Session) -> bool:
    """Returns True if the demo workspace was created (first run)."""
    if db.query(User).filter(User.email == DEMO_EMAIL).first():
        return False
    now = utcnow()
    user = User(email=DEMO_EMAIL, name="مستخدم تجريبي", password_hash=hash_password(DEMO_PASSWORD))
    db.add(user)
    db.flush()
    ws = Workspace(name="مساحة تجريبية", timezone="Africa/Cairo", currency="EGP")
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))

    brand = BrandProfile(
        workspace_id=ws.id, name="بيت القهوة", industry="قهوة مختصة ومشروبات",
        website="https://example-brand.com",
        products="قهوة مختصة، حبوب طازجة، أدوات تحضير منزلية",
        services="اشتراك شهري للقهوة، ورش تحضير القهوة",
        offers="خصم 15% لأول اشتراك شهري",
        audience="محبو القهوة المختصة في القاهرة 22-40 سنة",
        country="مصر", goals="زيادة المتابعين والمبيعات الأونلاين",
        languages="ar", brand_voice="ودود، خبير، بسيط",
        prohibited_claims="أفضل قهوة في مصر (ادعاء غير قابل للإثبات)",
        positioning="قهوة طازجة محمصة محليًا بأسعار عادلة",
        value_proposition="قهوة مختصة طازجة توصلك للبيت باشتراك مرن",
        timezone="Africa/Cairo", currency="EGP", is_demo=True,
    )
    db.add(brand)

    comp_ids: list[int] = []
    for c in _COMPETITORS:
        comp = Competitor(
            workspace_id=ws.id, name=c["name"], website=c["website"],
            social_profiles=c["profiles"], industry=c["industry"],
            notes="بيانات تجريبية للعرض فقط", last_reviewed_at=now, is_enabled=True, is_demo=True,
        )
        db.add(comp)
        db.flush()
        comp_ids.append(comp.id)
        for i, (platform, ctype, text, likes, comments, shares, views) in enumerate(c["posts"]):
            db.add(CompetitorPost(
                workspace_id=ws.id, competitor_id=comp.id, platform=platform,
                post_url=f"https://example.com/demo/{comp.id}/{i}", text=text,
                content_type=ctype, published_at=now - timedelta(days=random.randint(1, 45)),
                likes=likes, comments=comments, shares=shares, views=views,
                source_method="manual", evidence_url=f"https://example.com/demo/{comp.id}/{i}",
                completeness="complete", is_demo=True,
            ))

    for platform in ("instagram", "facebook", "tiktok"):
        db.add(SocialAccount(
            workspace_id=ws.id, platform=platform, status="simulated", adapter="simulated",
            display_name=f"بيت القهوة ({platform})", external_id=f"demo-{platform}",
            meta={"note": "Simulated connection for demo - no real account linked."},
            connected_at=now, is_demo=True,
        ))

    demo_posts = [
        ("instagram", "reel", "٣ أسرار لقهوة أحلى في البيت", 12000, 8500, 320, 480, 62),
        ("instagram", "post", "تعرف على مزارع القهوة اللي بنشتغل معاها 🌱", 8000, 6100, 190, 260, 38),
        ("facebook", "post", "عرض الاشتراك الشهري اتحدث!", 15000, 11000, 540, 720, 95),
        ("tiktok", "video", "جربنا ٣ طرق للقهوة الباردة", 26000, 19000, 880, 1200, 204),
        ("instagram", "carousel", "دليلك الكامل لتحضير الفلتر", 9500, 7000, 240, 310, 44),
    ]
    metrics_rows = []
    for i, (platform, fmt, topic, imp, reach, clicks, likes, comments) in enumerate(demo_posts):
        item = ContentItem(
            workspace_id=ws.id, platform=platform, status="published",
            topic=topic, hook=topic, caption=f"{topic} - منشور تجريبي لعرض لوحة التحليلات.",
            cta="شاركنا رأيك في التعليقات", hashtags=["#قهوة", "#قهوة_مختصة"],
            objective="engagement", content_pillar="تعليمي", format=fmt,
            published_at=now - timedelta(days=i * 2 + 1), source="demo", is_demo=True,
            is_simulated=True, publish_result={"message": "DEMO DATA - not published anywhere.", "simulated": True},
        )
        db.add(item)
        db.flush()
        metrics_rows.append((item, imp, reach, clicks, likes, comments))
        if i == 3:
            upcoming = ContentItem(
                workspace_id=ws.id, platform="instagram", status="scheduled",
                topic="إعلان عن ورشة تحضير القهوة القادمة", caption="ورشة جديدة قادمة! التفاصيل قريبًا 👀",
                cta="فعّل التنبيهات", hashtags=["#ورشة_قهوة"], objective="awareness",
                content_pillar="ترويجي", format="post",
                scheduled_at=now + timedelta(days=1, hours=3), source="demo", is_demo=True,
            )
            db.add(upcoming)
    for item, imp, reach, clicks, likes, comments in metrics_rows:
        d = item.published_at
        db.add(PostMetric(
            workspace_id=ws.id, content_item_id=item.id, platform=item.platform,
            date=d.date().isoformat(), impressions=imp, reach=reach, clicks=clicks,
            likes=likes, comments=comments, shares=max(1, comments // 3), saves=max(1, likes // 10),
            source="demo",
        ))

    platforms = ["facebook", "instagram", "tiktok"]
    campaigns = [("حملة الوعي - قهوة الصيف", "facebook", 0.015), ("حملة تحويلات - اشتراك شهري", "instagram", 0.024), ("حملة تفاعل - ريلز", "tiktok", 0.008)]
    for camp_name, default_platform, conv_rate in campaigns:
        for day in range(14):
            d = (now - timedelta(days=day)).date().isoformat()
            impressions = random.randint(4000, 30000)
            clicks = int(impressions * random.uniform(0.008, 0.03))
            spend = round(clicks * random.uniform(2.5, 6.0), 2)
            conversions = int(clicks * conv_rate * random.uniform(0.6, 1.4))
            revenue = round(conversions * random.uniform(150, 420), 2) if conversions else None
            db.add(CampaignMetric(
                workspace_id=ws.id, date=d, platform=default_platform if random.random() > 0.2 else random.choice(platforms),
                campaign=camp_name, ad_set=f"مجموعة إعلانية {random.randint(1, 3)}",
                ad=f"إعلان {random.randint(1, 4)}",
                impressions=impressions, reach=int(impressions * random.uniform(0.6, 0.9)), clicks=clicks,
                spend=spend, conversions=conversions, revenue=revenue,
                likes=int(clicks * random.uniform(0.5, 2)), comments=int(clicks * random.uniform(0.05, 0.3)),
                shares=int(clicks * random.uniform(0.02, 0.15)), saves=int(clicks * random.uniform(0.1, 0.5)),
                source="demo", is_demo=True,
            ))
    db.commit()
    return True
