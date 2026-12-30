from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_workspace
from app.db.session import get_db
from app.models import Workspace
from app.services.groq_client import GroqClient
from app.services.media.providers import provider_status
from app.services.publishing import platform_catalog

router = APIRouter(prefix="/api/settings", tags=["settings"])

FEATURE_MATRIX = [
    {"feature": "Brand & workspace management", "status": "local", "needs": None},
    {"feature": "Competitor tracking + manual posts + CSV import", "status": "local", "needs": None},
    {"feature": "Competitor analysis / SWOT / gaps / positioning", "status": "ai", "needs": "GROQ_API_KEY"},
    {"feature": "7-day AI strategy planning", "status": "ai", "needs": "GROQ_API_KEY"},
    {"feature": "AI content studio (captions, hooks, scripts)", "status": "ai", "needs": "GROQ_API_KEY"},
    {"feature": "Local SVG graphics canvas + PNG export", "status": "local", "needs": None},
    {"feature": "Local slide-video rendering", "status": "local", "needs": "FFmpeg on PATH"},
    {"feature": "Remote AI image generation", "status": "unimplemented", "needs": "Verified provider API + key"},
    {"feature": "Remote AI video generation", "status": "unimplemented", "needs": "Verified provider API + key"},
    {"feature": "Simulated social publishing + APScheduler", "status": "simulated", "needs": None},
    {"feature": "Real live publishing (Facebook Page & Meta Graph API)", "status": "live", "needs": "Page ID & Page Access Token"},
    {"feature": "Real live publishing (Instagram Professional)", "status": "live", "needs": "Instagram Account ID & Media URL"},
    {"feature": "Real live publishing (Telegram Channels & Groups)", "status": "live", "needs": "Telegram Bot Token & Channel @Username"},
    {"feature": "Real live publishing (Universal Webhooks / Make / Zapier)", "status": "live", "needs": "Webhook URL"},
    {"feature": "Real-time competitor tracking (Business Discovery & Web)", "status": "live", "needs": "Instagram account or public profile URLs"},
    {"feature": "Campaign CSV/XLSX import + metrics", "status": "local", "needs": None},
    {"feature": "AI campaign explanations & recommendations", "status": "ai", "needs": "GROQ_API_KEY"},
    {"feature": "Weekly reports + CSV export + print view", "status": "local", "needs": None},
    {"feature": "AI report summaries", "status": "ai", "needs": "GROQ_API_KEY"},
    {"feature": "Background jobs + logs + retries", "status": "local", "needs": None},
]


@router.get("")
def settings_overview(ws: Workspace = Depends(get_workspace)):
    s = get_settings()
    groq = GroqClient().status()
    return {
        "app_env": s.app_env,
        "workspace": {"id": ws.id, "name": ws.name, "timezone": ws.timezone, "currency": ws.currency},
        "groq": {**groq, "setup_hint": "Set GROQ_API_KEY and GROQ_MODEL in backend/.env then restart. Create a free key at console.groq.com."},
        "media": provider_status(),
        "storage_dir": str(s.storage_path),
        "limits": {"max_upload_mb": s.max_upload_mb, "max_import_rows": s.max_import_rows},
    }


@router.post("/test-groq")
def test_groq(ws: Workspace = Depends(get_workspace)):
    return GroqClient().ping()


@router.get("/feature-matrix")
def feature_matrix(ws: Workspace = Depends(get_workspace)):
    return {"matrix": FEATURE_MATRIX,
            "legend": {"local": "works offline, no key", "ai": "needs Groq key", "simulated": "labeled local simulation",
                        "unimplemented": "adapter interface exists; needs credentials/verification"}}
