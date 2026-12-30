from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import audit, get_current_user, get_workspace
from app.core.security import utcnow
from app.db.session import get_db
from app.models import SocialAccount, User, Workspace
from app.schemas import ConnectAccountIn
from app.services.publishing import PLATFORMS, platform_catalog, validate_account_credentials

router = APIRouter(prefix="/api/accounts", tags=["accounts"])


@router.get("")
def list_accounts(ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    connected = db.query(SocialAccount).filter(SocialAccount.workspace_id == ws.id).all()
    by_platform = {a.platform: a for a in connected}
    out = []
    for p in platform_catalog():
        a = by_platform.get(p["platform"])
        adapter_type = a.adapter if a else "none"
        status = a.status if a else "not_configured"

        if a and adapter_type == "real" and status == "connected":
            note = "متصل بنجاح في وضع النشر المباشر الحقيقي (Live Publishing)."
        elif a and status == "simulated":
            note = "متصل في وضع المحاكاة التجريبي (Simulated) — للنشر التجريبي الآمن محلياً."
        else:
            note = (a.meta or {}).get("note") if a else "غير متصل. يمكنك الربط الحقيقي بإدخال مفاتيح API أو تفعيل المحاكاة التجريبية."

        out.append({
            **p,
            "status": status,
            "adapter": adapter_type,
            "display_name": (a.display_name if a else ""),
            "connected_at": (a.connected_at.isoformat() if a and a.connected_at else None),
            "account_id": (a.id if a else None),
            "note": note,
        })
    return out


@router.post("/connect")
def connect(body: ConnectAccountIn, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.platform not in PLATFORMS:
        raise HTTPException(400, "Unknown platform")

    is_real = (body.adapter == "real") or bool(body.credentials)

    existing = (
        db.query(SocialAccount)
        .filter(SocialAccount.workspace_id == ws.id, SocialAccount.platform == body.platform)
        .first()
    )

    if is_real:
        ok, msg = validate_account_credentials(body.platform, body.credentials)
        if not ok:
            raise HTTPException(400, f"فشل فحص بيانات الاعتماد: {msg}")

        display_name = body.display_name or f"{PLATFORMS[body.platform]['name']} (Live)"
        meta_data = dict(body.credentials)
        meta_data["note"] = "Real connection active for live publishing."

        if existing:
            existing.status = "connected"
            existing.adapter = "real"
            existing.display_name = display_name
            existing.meta = meta_data
            existing.connected_at = utcnow()
            account = existing
        else:
            account = SocialAccount(
                workspace_id=ws.id,
                platform=body.platform,
                status="connected",
                adapter="real",
                display_name=display_name,
                external_id=f"real-{body.platform}-{ws.id}",
                connected_at=utcnow(),
                meta=meta_data,
            )
            db.add(account)

        db.commit()
        audit(db, ws.id, user.id, "accounts.connect_real", "social_account", account.id)
        db.commit()
        return {
            "ok": True,
            "id": account.id,
            "adapter": "real",
            "message": f"تم تفعيل النشر الحقيقي بنجاح على {PLATFORMS[body.platform]['name']}!",
        }

    if existing and existing.adapter == "simulated":
        raise HTTPException(409, "A simulated connection for this platform already exists.")

    display_name = body.display_name or f"Simulated {PLATFORMS[body.platform]['name']}"
    if existing:
        existing.status = "simulated"
        existing.adapter = "simulated"
        existing.display_name = display_name
        existing.meta = {"note": "Simulated connection for local testing."}
        existing.connected_at = utcnow()
        account = existing
    else:
        account = SocialAccount(
            workspace_id=ws.id,
            platform=body.platform,
            status="simulated",
            adapter="simulated",
            display_name=display_name,
            external_id=f"sim-{body.platform}",
            connected_at=utcnow(),
            meta={"note": "Simulated connection for local testing - no real account and no real publishing."},
        )
        db.add(account)

    db.commit()
    audit(db, ws.id, user.id, "accounts.connect_simulated", "social_account", account.id)
    db.commit()
    return {
        "ok": True,
        "id": account.id,
        "adapter": "simulated",
        "warning": "This is a simulated connection. Real publishing requires official API credentials and permissions.",
    }


@router.post("/{account_id}/test")
def test_connection(account_id: int, ws: Workspace = Depends(get_workspace), db: Session = Depends(get_db)):
    a = db.query(SocialAccount).filter(SocialAccount.id == account_id, SocialAccount.workspace_id == ws.id).first()
    if not a:
        raise HTTPException(404, "Account not found")

    if a.adapter == "simulated":
        return {"ok": True, "message": "وضع المحاكاة متصل وجاهز للاختبار المحلي بنجاح!"}

    ok, msg = validate_account_credentials(a.platform, a.meta or {})
    return {"ok": ok, "message": msg}


@router.delete("/{account_id}")
def disconnect(account_id: int, ws: Workspace = Depends(get_workspace), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = db.query(SocialAccount).filter(SocialAccount.id == account_id, SocialAccount.workspace_id == ws.id).first()
    if not a:
        raise HTTPException(404, "Account not found")
    db.delete(a)
    db.commit()
    audit(db, ws.id, user.id, "accounts.disconnect", "social_account", account_id)
    db.commit()
    return {"ok": True}
