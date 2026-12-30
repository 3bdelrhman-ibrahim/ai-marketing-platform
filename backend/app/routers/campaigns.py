import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import audit, get_current_user, get_workspace
from app.core.security import utcnow
from app.db.session import get_db
from app.models import AiAnalysis, CampaignImport, User, Workspace
from app.schemas import CampaignAdviceIn, CampaignAdviceResult, CampaignMappingIn
from app.services import imports_service, metrics_service, prompts
from app.services.groq_client import GroqClient

router = APIRouter(prefix="/api/campaigns", tags=["campaigns"])


@router.post("/imports/preview")
async def import_preview(file: UploadFile = File(...), ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    data = await file.read()
    df = imports_service.read_table(data, file.filename or "upload.csv")
    return imports_service.preview(df)


@router.post("/imports/commit")
async def import_commit(file: UploadFile = File(...), body: str = Form("{}"), ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """`body` is a JSON form field: {"mapping": {...}, "platform_default": "..."}"""
    data = await file.read()
    df = imports_service.read_table(data, file.filename or "upload.csv")
    parsed = json.loads(body or "{}")
    req = CampaignMappingIn(**parsed)
    mapping = req.mapping
    if req.platform_default and "platform" in df.columns:
        pass
    report = imports_service.validate_campaign_csv(df, mapping, db, ws.id)
    if not report["valid"]:
        return {"imported": 0, "total": report["total"], "invalid": report["invalid"][:100],
                "duplicates": report["duplicates"], "message": "No valid rows - fix the mapping and retry."}
    settings = get_settings()
    uploads = settings.storage_subdir("uploads")
    safe = (file.filename or "import.csv").replace("/", "_")[:120]
    path = uploads / f"camp_{utcnow().strftime('%Y%m%d%H%M%S')}_{safe}"
    path.write_bytes(data)
    imp = imports_service.commit_campaign_csv(db, ws.id, user.id, report["valid"], report, file.filename or "import.csv", str(path))
    audit(db, ws.id, user.id, "campaigns.import", "campaign_import", imp.id)
    db.commit()
    return {"imported": imp.rows_valid, "total": imp.rows_total, "invalid": report["invalid"][:100],
            "duplicates": imp.duplicates, "import_id": imp.id}


@router.get("/imports")
def list_imports(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    rows = db.query(CampaignImport).filter(CampaignImport.workspace_id == ws.id).order_by(CampaignImport.id.desc()).limit(50).all()
    return [
        {"id": r.id, "filename": r.filename, "rows_total": r.rows_total, "rows_valid": r.rows_valid,
         "rows_invalid": r.rows_invalid, "duplicates": r.duplicates, "status": r.status,
         "created_at": r.created_at.isoformat()}
        for r in rows
    ]


def _filters(platform, campaign, date_from, date_to):
    return platform, campaign, date_from, date_to


@router.get("/data")
def data(platform: str | None = None, campaign: str | None = None, date_from: str | None = None,
         date_to: str | None = None, limit: int = 500,
         ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    rows = metrics_service.query_rows(db, ws.id, platform, campaign, date_from, date_to)
    return {
        "rows": rows[: min(limit, 2000)],
        "total_rows": len(rows),
        "summary": metrics_service.summarize(rows),
        "by_campaign": metrics_service.aggregate(rows, ("campaign",)),
        "by_platform": metrics_service.aggregate(rows, ("platform",)),
        "by_date": metrics_service.aggregate(rows, ("date",)),
        "field_definitions": {
            "ctr": "CTR = clicks / impressions × 100 (requires impressions & clicks)",
            "cpc": "CPC = spend / clicks (requires spend & clicks)",
            "cpm": "CPM = spend / impressions × 1000",
            "cpa": "CPA = spend / conversions",
            "roas": "ROAS = revenue / spend",
            "engagement_rate": "(likes+comments+shares+saves) / impressions (or reach) × 100",
        },
    }


@router.post("/explain")
def explain(body: CampaignAdviceIn, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    rows = metrics_service.query_rows(db, ws.id, body.platform, body.campaign, body.date_from, body.date_to)
    if not rows:
        raise HTTPException(400, "No campaign data in range. Import a CSV or load demo data first.")
    summary = metrics_service.summarize(rows)
    by_campaign = metrics_service.aggregate(rows, ("campaign",))
    client = GroqClient()
    result = client.complete_json(
        prompts.CAMPAIGN_SYSTEM,
        prompts.campaign_user(metrics_service.metrics_block_for_ai(summary, by_campaign, ws.currency), "Arabic"),
        CampaignAdviceResult,
        max_tokens=3000,
    )
    row = AiAnalysis(
        workspace_id=ws.id, type="campaign_advice", provider="groq", model=client.settings.groq_model,
        prompt_version=prompts.PROMPT_VERSION,
        input_refs={"platform": body.platform, "campaign": body.campaign, "date_from": body.date_from, "date_to": body.date_to},
        result_json=result.model_dump(), status="succeeded",
    )
    db.add(row)
    db.commit()
    return result.model_dump()


@router.get("/export/csv")
def export_csv(platform: str | None = None, campaign: str | None = None, date_from: str | None = None,
               date_to: str | None = None, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    import csv as _csv
    import io as _io

    rows = metrics_service.query_rows(db, ws.id, platform, campaign, date_from, date_to)
    buf = _io.StringIO()
    w = _csv.writer(buf)
    w.writerow(["date", "platform", "campaign", "ad_set", "ad", "impressions", "reach", "clicks",
                "spend", "conversions", "revenue", "likes", "comments", "shares", "saves", "source"])
    for r in rows:
        w.writerow([r["date"], r["platform"], r["campaign"], r["ad_set"], r["ad"]] +
                   [r[f] if r[f] is not None else "" for f in
                    ("impressions", "reach", "clicks", "spend", "conversions", "revenue",
                     "likes", "comments", "shares", "saves")] + [r["source"]])
    return {"filename": "campaign_data.csv", "content": buf.getvalue()}
