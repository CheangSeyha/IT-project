import enum
from datetime import datetime
from sqlalchemy import Column, Integer, String, DateTime, Enum, Boolean, ForeignKey, CheckConstraint
from app.core.database import Base


class UserRole(str, enum.Enum):
    PUBLIC = "public"
    STUDENT = "student"
    TEACHER = "teacher"
    STAFF = "staff"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "requested_role IS NULL OR requested_role IN ('teacher', 'staff')", name="ck_users_requested_role"
        ),
    )

    id = Column(Integer, primary_key=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    role = Column(Enum(UserRole), default=UserRole.STUDENT, nullable=False)
    field_of_study = Column(String, nullable=True)
    education_level = Column(String, nullable=True)
    skills = Column(String, nullable=True)  # Comma-separated or JSON string
    # Teacher/staff role asked for at sign-up, waiting for an admin to approve. NULL when nothing is pending.
    requested_role = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    # Set when the user confirms the emailed sign-up code. NULL = not verified: browse only.
    email_verified_at = Column(DateTime, nullable=True)
    # Latest CV upload. The PDF itself is never stored, only its name, time and the skills found in it.
    # The three are written and cleared together (see api/v1/auth.py upload_cv / remove_cv).
    cv_filename = Column(String, nullable=True)
    cv_uploaded_at = Column(DateTime, nullable=True)
    cv_skills = Column(String, nullable=True)  # comma-separated, same format as skills

    @property
    def email_verified(self) -> bool:
        return self.email_verified_at is not None


class AlertSettings(Base):
    __tablename__ = "alert_settings"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    frequency = Column(String, default="daily", nullable=False)
    email_enabled = Column(Boolean, default=True, nullable=False)
    telegram_enabled = Column(Boolean, default=True, nullable=False)
    deadline_alerts = Column(Boolean, default=True, nullable=False)
    scholarship_alerts = Column(Boolean, default=True, nullable=False)
    job_alerts = Column(Boolean, default=True, nullable=False)
    # When the last new-listing alert email went out. NULL = never: the first one looks back one period.
    last_email_alert_at = Column(DateTime, nullable=True)
