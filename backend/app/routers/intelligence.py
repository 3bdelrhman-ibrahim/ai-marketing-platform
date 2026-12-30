from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.db.session import get_db
from app.models import AiAnalysis, BrandProfile, User, Workspace
from app.schemas import AiAnalysisOut, AnalyzeIn
from app.services import analysis_service

router = APIRouter(prefix="/api/intelligence", tags=["intelligence"])


@router.post("/analyze", response_model=AiAnalysisOut)
def analyze(body: AnalyzeIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    brand = db.query(BrandProfile).filter(BrandProfile.workspace_id == ws.id).first()
    row = analysis_service.run_competitor_analysis(db, ws.id, brand, body.competitor_ids, body.focus)
    audit(db, ws.id, user.id, "intelligence.analyze", "ai_analysis", row.id)
    db.commit()
    return row


@router.get("/analyses", response_model=list[AiAnalysisOut])
def list_analyses(type: str | None = None, limit: int = 20, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    q = db.query(AiAnalysis).filter(AiAnalysis.workspace_id == ws.id)
    if type:
        q = q.filter(AiAnalysis.type == type)
    return q.order_by(AiAnalysis.id.desc()).limit(min(limit, 100)).all()


@router.get("/analyses/{analysis_id}", response_model=AiAnalysisOut)
def get_analysis(analysis_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    row = db.query(AiAnalysis).filter(AiAnalysis.id == analysis_id, AiAnalysis.workspace_id == ws.id).first()
    if not row:
        raise HTTPException(404, "Analysis not found")
    return row
