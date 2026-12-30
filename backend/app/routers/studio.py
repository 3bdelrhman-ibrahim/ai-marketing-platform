from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.db.session import get_db
from app.models import BrandProfile, ContentItem, User, Workspace
from app.schemas import CaptionIn, ContentItemOut
from app.services import content_service

router = APIRouter(prefix="/api/studio", tags=["studio"])


@router.post("/generate")
def generate(body: CaptionIn, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    brand = db.query(BrandProfile).filter(BrandProfile.workspace_id == ws.id).first()
    result = content_service.generate_variants(db, ws.id, brand, body)
    return result.model_dump()


@router.post("/drafts", response_model=ContentItemOut)
def save_draft(body: CaptionIn, variant: dict, platform: str = "instagram", ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = content_service.save_variant_as_draft(db, ws.id, None, body, variant, platform)
    audit(db, ws.id, user.id, "studio.draft.create", "content_item", item.id)
    db.commit()
    return item


@router.get("/drafts", response_model=list[ContentItemOut])
def list_drafts(limit: int = 100, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    return (
        db.query(ContentItem)
        .filter(ContentItem.workspace_id == ws.id, ContentItem.source == "studio")
        .order_by(ContentItem.id.desc())
        .limit(min(limit, 300))
        .all()
    )
