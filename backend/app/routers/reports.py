from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.db.session import get_db
from app.models import AiAnalysis, User, Workspace
from app.schemas import ReportGenerateIn
from app.services import report_service

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.post("/generate")
def generate(body: ReportGenerateIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = report_service.build_report(db, ws.id, body.week_start, body.use_ai)
    audit(db, ws.id, user.id, "report.generate", "ai_analysis", report["id"])
    db.commit()
    return report


@router.get("")
def list_reports(limit: int = 20, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    rows = (
        db.query(AiAnalysis)
        .filter(AiAnalysis.workspace_id == ws.id, AiAnalysis.type == "report_summary")
        .order_by(AiAnalysis.id.desc())
        .limit(min(limit, 100))
        .all()
    )
    return [
        {"id": r.id, "week_start": (r.input_refs or {}).get("week_start"), "provider": r.provider,
         "generated_with_ai": bool((r.result_json or {}).get("generated_with_ai")),
         "created_at": r.created_at.isoformat()}
        for r in rows
    ]


@router.get("/{report_id}")
def get_report(report_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    row = db.query(AiAnalysis).filter(AiAnalysis.id == report_id, AiAnalysis.workspace_id == ws.id, AiAnalysis.type == "report_summary").first()
    if not row:
        raise HTTPException(404, "Report not found")
    out = dict(row.result_json or {})
    out["id"] = row.id
    out["created_at"] = row.created_at.isoformat()
    return out


@router.get("/{report_id}/export/csv", response_class=PlainTextResponse)
def export_csv(report_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    row = db.query(AiAnalysis).filter(AiAnalysis.id == report_id, AiAnalysis.workspace_id == ws.id, AiAnalysis.type == "report_summary").first()
    if not row:
        raise HTTPException(404, "Report not found")
    return report_service.report_to_csv(row.result_json)
