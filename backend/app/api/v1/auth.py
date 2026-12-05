from datetime import timedelta
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from sqlalchemy import select, or_, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import verify_password, get_password_hash, create_access_token
from app.models.user import User, UserRole, AlertSettings
from app.schemas.user import (
    UserCreate,
    UserResponse,
    Token,
    UserProfileUpdate,
    UserRoleUpdate,
    AdminUserCreate,
    AlertSettingsUpdate,
)

router = APIRouter()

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
        user_id: str = payload.get("sub")
        if user_id is None:
            return None
    except JWTError:
        return None
        
    res = await db.execute(select(User).where(User.id == int(user_id)))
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


@router.post("/register", response_model=UserResponse)
async def register(user_in: UserCreate, db: AsyncSession = Depends(get_db)):
    # Check if user already exists
    res = await db.execute(select(User).where(User.email == user_in.email))
    if res.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")
        
    # Teacher/staff can post verified listings, so those start as student until an admin approves.
    # Admin is never granted (or requested) through sign-up.
    new_user = User(
        email=user_in.email,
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
    return new_user


@router.post("/login-form", response_model=Token, include_in_schema=False)
@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(User).where(User.email == form_data.username))
    user = res.scalars().first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
        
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
    query = query.order_by(User.id.asc())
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


@router.post("/users", response_model=UserResponse)
async def admin_create_user(
    user_in: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    res = await db.execute(select(User).where(User.email == user_in.email))
    if res.scalars().first():
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        email=user_in.email,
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
