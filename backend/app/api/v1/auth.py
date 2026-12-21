import asyncio
import logging
import unicodedata
from datetime import datetime, timedelta
from typing import Optional, List
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status, Query
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from sqlalchemy import select, or_, func, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import verify_password, get_password_hash, create_access_token
from app.core.rate_limit import (
    CV_UPLOADS_PER_USER,
    LOGIN_FAILURES_PER_ACCOUNT,
    LOGIN_FAILURES_PER_IP,
    REGISTER_PER_IP,
    RESEND_PER_USER,
    VERIFY_FAILURES_PER_IP,
    SlidingWindow,
    client_ip,
)
from app.models.user import User, UserRole, AlertSettings
from app.services import cv_skills, email_verification
from app.services import email as email_service
from app.services.matching import _skills
from app.schemas.user import (
    CvUploadResponse,
    RegisterResponse,
    ResendCodeResponse,
    UserCreate,
    UserResponse,
    VerifyEmailRequest,
    VerifyEmailResponse,
    Token,
    UserProfileUpdate,
    UserRoleUpdate,
    RoleRequestDecision,
    AdminUserCreate,
    AlertSettingsUpdate,
)

router = APIRouter()
logger = logging.getLogger(__name__)

EMAIL_NOT_VERIFIED_DETAIL = "Please verify your email to use this feature"
# Roles an admin may grant only to people who proved they own their email.
VERIFIED_ONLY_ROLES = {UserRole.TEACHER, UserRole.STAFF, UserRole.ADMIN}

# Roles anyone may pick at sign-up, and roles that need an admin to approve them.
SELF_SERVICE_ROLES = {UserRole.STUDENT, UserRole.PUBLIC}
APPROVAL_ROLES = {UserRole.TEACHER, UserRole.STAFF}
oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_STR}/auth/login-form", auto_error=False)


async def get_current_user(
    db: AsyncSession = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme)
) -> Optional[User]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        raw_sub = payload.get("sub")
        if raw_sub is None or isinstance(raw_sub, bool):
            return None
        user_id = int(raw_sub)
    except (JWTError, ValueError, TypeError):
        return None
        
    res = await db.execute(select(User).where(User.id == user_id))
    return res.scalars().first()


async def get_current_active_user(current_user: Optional[User] = Depends(get_current_user)) -> User:
    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return current_user


def require_role(roles: list[UserRole]):
    async def role_checker(current_user: User = Depends(get_current_active_user)):
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action",
            )
        return current_user
    return role_checker


async def require_verified_user(current_user: User = Depends(get_current_active_user)) -> User:
    """Signed in AND email confirmed. Unverified users may only browse."""
    if current_user.email_verified_at is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=EMAIL_NOT_VERIFIED_DETAIL)
    return current_user


def _too_many(window: SlidingWindow, key, detail: str) -> None:
    if window.blocked(key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=detail,
            headers={"Retry-After": str(window.retry_after(key))},
        )


@router.post("/register", response_model=RegisterResponse)
async def register(user_in: UserCreate, request: Request, db: AsyncSession = Depends(get_db)):
    ip = client_ip(request)
    _too_many(REGISTER_PER_IP, ip, "Too many sign-ups from this network. Please try again later.")
    email = user_in.email.strip().lower()
    # Check if user already exists (case-insensitive)
    res = await db.execute(select(User).where(func.lower(User.email) == email))
    if res.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")
        
    # Teacher/staff can post verified listings, so those start as student until an admin approves.
    # Admin is never granted (or requested) through sign-up.
    new_user = User(
        email=email,
        hashed_password=get_password_hash(user_in.password),
        full_name=user_in.full_name,
        role=user_in.role if user_in.role in SELF_SERVICE_ROLES else UserRole.STUDENT,
        requested_role=user_in.role.value if user_in.role in APPROVAL_ROLES else None,
        field_of_study=user_in.field_of_study,
        education_level=user_in.education_level,
        skills=user_in.skills,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    REGISTER_PER_IP.hit(ip)

    # The account exists even if the email fails: the user can press "Resend code".
    sent = await email_verification.start_verification(db, new_user)
    await db.refresh(new_user)
    return RegisterResponse(**UserResponse.model_validate(new_user).model_dump(), verification_sent=sent)


@router.post("/verify-email", response_model=VerifyEmailResponse)
async def verify_email(
    body: VerifyEmailRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    ip = client_ip(request)
    _too_many(VERIFY_FAILURES_PER_IP, ip, "Too many wrong codes. Please wait and try again.")
    try:
        await email_verification.check_code(db, current_user, body.code)
    except email_verification.VerificationError as err:
        VERIFY_FAILURES_PER_IP.hit(ip)
        raise HTTPException(status_code=err.status_code, detail=err.detail)
    return {"email_verified": True, "user": current_user}


@router.post("/resend-code", response_model=ResendCodeResponse)
async def resend_verification_code(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if current_user.email_verified_at is None:
        _too_many(RESEND_PER_USER, current_user.id, "Too many codes requested. Please try again later.")
    try:
        result = await email_verification.resend_code(db, current_user)
    except email_verification.VerificationError as err:
        headers = {"Retry-After": str(err.retry_after)} if err.retry_after else None
        raise HTTPException(status_code=err.status_code, detail=err.detail, headers=headers)
    if result.sent:
        RESEND_PER_USER.hit(current_user.id)
    return {"sent": result.sent, "already_verified": result.already_verified, "retry_after": result.retry_after}


@router.post("/login-form", response_model=Token, include_in_schema=False)
@router.post("/login", response_model=Token)
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    ip = client_ip(request)
    email = form_data.username.strip().lower()
    account_key = (ip, email)
    for window, key in ((LOGIN_FAILURES_PER_ACCOUNT, account_key), (LOGIN_FAILURES_PER_IP, ip)):
        if window.blocked(key):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed sign-in attempts. Please wait and try again.",
                headers={"Retry-After": str(window.retry_after(key))},
            )

    res = await db.execute(select(User).where(func.lower(User.email) == email))
    user = res.scalars().first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        LOGIN_FAILURES_PER_ACCOUNT.hit(account_key)
        LOGIN_FAILURES_PER_IP.hit(ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )

    LOGIN_FAILURES_PER_ACCOUNT.reset(account_key)

    access_token = create_access_token(subject=user.id)
    return {"access_token": access_token, "token_type": "bearer", "user": user}


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_active_user)):
    return current_user


@router.put("/profile", response_model=UserResponse)
async def update_profile(
    profile_in: UserProfileUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    if profile_in.full_name is not None:
        current_user.full_name = profile_in.full_name
    if profile_in.field_of_study is not None:
        current_user.field_of_study = profile_in.field_of_study
    if profile_in.education_level is not None:
        current_user.education_level = profile_in.education_level
    if profile_in.skills is not None:
        current_user.skills = profile_in.skills

    await db.commit()
    await db.refresh(current_user)
    return current_user


ALERT_FIELDS = list(AlertSettingsUpdate.model_fields)


@router.get("/alert-settings")
async def get_alert_settings(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    row = await db.get(AlertSettings, current_user.id)
    if row is None:
        return AlertSettingsUpdate().model_dump()
    return {f: getattr(row, f) for f in ALERT_FIELDS}


@router.put("/alert-settings")
async def update_alert_settings(
    settings_in: AlertSettingsUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    row = await db.get(AlertSettings, current_user.id)
    if row is None:
        row = AlertSettings(user_id=current_user.id)
        db.add(row)
    for f, v in settings_in.model_dump().items():
        setattr(row, f, v)
    await db.commit()
    return {"message": "Alert preferences saved successfully", "settings": settings_in}


@router.get("/users", response_model=List[UserResponse])
async def list_users(
    role: Optional[UserRole] = Query(None, description="Filter by user role"),
    q: Optional[str] = Query(None, description="Search keyword in name or email"),
    pending: Optional[bool] = Query(None, description="Only users waiting for teacher/staff approval"),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    query = select(User)
    if role:
        query = query.where(User.role == role)
    if pending:
        query = query.where(User.requested_role.isnot(None))
    if q:
        query = query.where(or_(User.email.ilike(f"%{q}%"), User.full_name.ilike(f"%{q}%")))
    query = query.order_by(User.id.asc()).offset(offset).limit(limit)
    res = await db.execute(query)
    return res.scalars().all()


@router.put("/users/{user_id}/role", response_model=UserResponse)
async def update_user_role(
    user_id: int,
    role_in: UserRoleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalars().first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if role_in.role in VERIFIED_ONLY_ROLES and role_in.role != user.role and user.email_verified_at is None:
        raise HTTPException(status_code=400, detail="This user has not verified their email yet")
    if user.role == UserRole.ADMIN and role_in.role != UserRole.ADMIN:
        res = await db.execute(select(func.count()).select_from(User).where(User.role == UserRole.ADMIN))
        if res.scalar_one() <= 1:
            raise HTTPException(status_code=400, detail="Cannot remove the last admin")
    user.role = role_in.role
    # Any admin decision (approve, or keep the current role) settles a pending request.
    user.requested_role = None
    await db.commit()
    await db.refresh(user)
    return user


def _role_decision_email(user: User, role: str, approved: bool) -> tuple[str, str]:
    name = "career staff" if role == UserRole.STAFF.value else role
    if approved:
        subject = "OpportunityHub: your account request was approved"
        body = (f"Hello {user.full_name},\n\nAn admin approved your request for a {name} account. "
                f"Sign in again to use it: {settings.FRONTEND_URL}/login\n")
    else:
        subject = "OpportunityHub: your account request was not approved"
        body = (f"Hello {user.full_name},\n\nAn admin did not approve your request for a {name} account. "
                "You can keep using OpportunityHub as a student. If you think this is a mistake, "
                "contact your school's OpportunityHub admin.\n")
    return subject, body


@router.post("/users/{user_id}/role-request", response_model=UserResponse)
async def decide_role_request(
    user_id: int,
    body: RoleRequestDecision,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Approve or decline a teacher/staff request made at sign-up. Each request is decided once."""
    user = await db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    requested = user.requested_role
    if requested is None:
        raise HTTPException(status_code=409, detail="This user has no pending role request")
    approve = body.decision == "approve"
    if approve and user.email_verified_at is None:
        raise HTTPException(status_code=400, detail="This user has not verified their email yet")

    values = {"requested_role": None}
    if approve:
        values["role"] = UserRole(requested)
    # Only settles the request if nobody decided it in the meantime (two admins, double click).
    res = await db.execute(
        update(User).where(User.id == user_id, User.requested_role == requested).values(**values)
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(status_code=409, detail="This user has no pending role request")
    await db.commit()
    await db.refresh(user)
    logger.info("role_request.decided user_id=%s role=%s decision=%s admin_id=%s",
                user.id, requested, body.decision, current_user.id)

    # The decision stands even if the email fails; the user also sees their role on next sign-in.
    subject, text = _role_decision_email(user, requested, approve)
    try:
        await asyncio.to_thread(email_service.send_email, user.email, subject, text)
    except Exception as exc:
        logger.warning("role_request.email_failed user_id=%s error=%s", user.id, exc)
    return user


@router.post("/users", response_model=UserResponse)
async def admin_create_user(
    user_in: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    email = user_in.email.strip().lower()
    res = await db.execute(select(User).where(func.lower(User.email) == email))
    if res.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        email=email,
        hashed_password=get_password_hash(user_in.password),
        full_name=user_in.full_name,
        role=user_in.role,
        field_of_study=user_in.field_of_study,
        education_level=user_in.education_level,
        skills=user_in.skills,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return new_user


@router.delete("/users/{user_id}")
async def admin_delete_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    if current_user.id == user_id:
        raise HTTPException(status_code=400, detail="Cannot delete your own admin account")
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalars().first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await db.delete(user)
    await db.commit()
    return {"message": "User deleted successfully"}


# --- CV upload -> skill suggestions (the PDF is read in memory and never stored) ---------------
def _clean_filename(raw: Optional[str]) -> str:
    name = (raw or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(ch for ch in name if not unicodedata.category(ch).startswith("C")).strip()
    return name[:255] or "cv.pdf"


@router.post("/cv", response_model=CvUploadResponse)
async def upload_cv(
    request: Request,
    file: UploadFile = File(..., description="CV as a PDF, at most 5 MB"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    _too_many(CV_UPLOADS_PER_USER, current_user.id, "Too many CV uploads. Please try again later.")
    CV_UPLOADS_PER_USER.hit(current_user.id)

    limit = settings.CV_MAX_BYTES
    data = await file.read(limit + 1)
    if len(data) > limit:
        logger.info("cv.rejected user_id=%s reason=too_large", current_user.id)
        raise HTTPException(status_code=413, detail=f"The CV must be {limit // 1_000_000} MB or smaller.")
    try:
        text, pages = await asyncio.to_thread(cv_skills.extract_text, data)
    except cv_skills.CvError as err:
        logger.info("cv.rejected user_id=%s reason=%s", current_user.id, err.reason)
        raise HTTPException(status_code=400, detail=err.detail)

    found = cv_skills.find_skills(text, await cv_skills.listing_skill_terms(db))
    del text, data  # nothing from the file is kept beyond the skill names

    current_user.cv_filename = _clean_filename(file.filename)
    current_user.cv_uploaded_at = datetime.utcnow()
    current_user.cv_skills = ", ".join(found) or None
    await db.commit()
    await db.refresh(current_user)

    have = {s.casefold() for s in _skills(current_user.skills)}
    logger.info("cv.uploaded user_id=%s pages=%d skills_found=%d", current_user.id, pages, len(found))
    return {
        "cv_filename": current_user.cv_filename,
        "cv_uploaded_at": current_user.cv_uploaded_at,
        "pages": pages,
        "suggested_skills": found,
        "new_skills": [s for s in found if s.casefold() not in have],
    }


@router.delete("/cv")
async def remove_cv(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    current_user.cv_filename = None
    current_user.cv_uploaded_at = None
    current_user.cv_skills = None
    await db.commit()
    logger.info("cv.removed user_id=%s", current_user.id)
    return {"message": "CV removed. Your profile skills were not changed."}
