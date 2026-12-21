from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field
from app.models.user import UserRole


class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    role: UserRole = UserRole.STUDENT
    field_of_study: Optional[str] = None
    education_level: Optional[str] = None
    skills: Optional[str] = None


PASSWORD_MIN_LENGTH = 8


class UserCreate(UserBase):
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(UserBase):
    id: int
    requested_role: Optional[UserRole] = None
    created_at: datetime
    email_verified: bool = False
    cv_filename: Optional[str] = None
    cv_uploaded_at: Optional[datetime] = None
    cv_skills: Optional[str] = None

    class Config:
        from_attributes = True


class RegisterResponse(UserResponse):
    # False when the code email could not be sent; the user can press "Resend code".
    verification_sent: bool


class VerifyEmailRequest(BaseModel):
    code: str = Field(pattern=r"^\d{6}$", description="The 6-digit code from the email")


class VerifyEmailResponse(BaseModel):
    email_verified: bool
    user: UserResponse


class ResendCodeResponse(BaseModel):
    sent: bool
    already_verified: bool
    retry_after: int


class CvUploadResponse(BaseModel):
    cv_filename: str
    cv_uploaded_at: datetime
    pages: int
    suggested_skills: List[str]  # every known skill found in the CV
    new_skills: List[str]  # the ones not yet in the profile's skills


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    field_of_study: Optional[str] = None
    education_level: Optional[str] = None
    skills: Optional[str] = None


class UserRoleUpdate(BaseModel):
    role: UserRole


class RoleRequestDecision(BaseModel):
    """An admin's answer to a teacher/staff account request."""
    decision: Literal["approve", "decline"]


class AdminUserCreate(UserBase):
    password: str = Field(min_length=PASSWORD_MIN_LENGTH, max_length=128)


class AlertSettingsUpdate(BaseModel):
    frequency: str = "daily"
    email_enabled: bool = True
    telegram_enabled: bool = True
    deadline_alerts: bool = True
    scholarship_alerts: bool = True
    job_alerts: bool = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
