from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.security import create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models import User, Workspace, WorkspaceMember
from app.schemas import LoginIn, RegisterIn, TokenOut, UserOut, WorkspaceOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "Email already registered")
    user = User(email=email, name=body.name.strip(), password_hash=hash_password(body.password))
    db.add(user)
    db.flush()
    ws = Workspace(name=body.workspace_name.strip() or "مساحة عملي")
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
    db.commit()
    return TokenOut(
        token=create_access_token(user.id, ws.id),
        user=UserOut.model_validate(user),
        workspace=WorkspaceOut.model_validate(ws),
    )


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.strip().lower()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    member = db.query(WorkspaceMember).filter(WorkspaceMember.user_id == user.id).first()
    if not member:
        raise HTTPException(403, "No workspace for user")
    ws = db.get(Workspace, member.workspace_id)
    return TokenOut(
        token=create_access_token(user.id, ws.id),
        user=UserOut.model_validate(user),
        workspace=WorkspaceOut.model_validate(ws),
    )


@router.get("/me", response_model=TokenOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    member = db.query(WorkspaceMember).filter(WorkspaceMember.user_id == user.id).first()
    ws = db.get(Workspace, member.workspace_id)
    return TokenOut(
        token="", user=UserOut.model_validate(user), workspace=WorkspaceOut.model_validate(ws)
    )
