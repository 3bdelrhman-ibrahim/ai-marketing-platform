from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.core.security import utcnow
from app.db.session import get_db
from app.models import BrandProfile, User, Workspace
from app.schemas import BrandIn, BrandOut
from app.utils import validate_public_url

router = APIRouter(prefix="/api/brands", tags=["brands"])


def _enrich_brand(b: BrandProfile, db: Session, ws_id: int) -> dict:
    from app.models import SocialAccount
    accs = db.query(SocialAccount).filter(SocialAccount.workspace_id == ws_id).all()
    connected = [
        {
            "id": a.id,
            "platform": a.platform,
            "display_name": a.display_name,
            "status": a.status,
            "adapter": a.adapter,
            "connected_at": a.connected_at.isoformat() if a.connected_at else None,
        }
        for a in accs
    ]
    d = BrandOut.model_validate(b).model_dump()
    d["connected_accounts"] = connected
    return d


@router.get("", response_model=list[BrandOut])
def list_brands(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    brands = db.query(BrandProfile).filter(BrandProfile.workspace_id == ws.id).order_by(BrandProfile.id).all()
    return [_enrich_brand(b, db, ws.id) for b in brands]


@router.post("", response_model=BrandOut)
def create_brand(body: BrandIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    body.website = validate_public_url(body.website, "website")
    brand = BrandProfile(workspace_id=ws.id, **body.model_dump())
    db.add(brand)
    db.commit()
    audit(db, ws.id, user.id, "brand.create", "brand", brand.id)
    db.commit()
    return _enrich_brand(brand, db, ws.id)


@router.put("/{brand_id}", response_model=BrandOut)
def update_brand(brand_id: int, body: BrandIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    brand = db.query(BrandProfile).filter(BrandProfile.id == brand_id, BrandProfile.workspace_id == ws.id).first()
    if not brand:
        raise HTTPException(404, "Brand not found")
    body.website = validate_public_url(body.website, "website")
    for k, v in body.model_dump().items():
        setattr(brand, k, v)
    brand.updated_at = utcnow()
    db.commit()
    audit(db, ws.id, user.id, "brand.update", "brand", brand.id)
    db.commit()
    return _enrich_brand(brand, db, ws.id)


@router.delete("/{brand_id}")
def delete_brand(brand_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    brand = db.query(BrandProfile).filter(BrandProfile.id == brand_id, BrandProfile.workspace_id == ws.id).first()
    if not brand:
        raise HTTPException(404, "Brand not found")
    db.delete(brand)
    audit(db, ws.id, user.id, "brand.delete", "brand", brand_id)
    db.commit()
    return {"ok": True}
