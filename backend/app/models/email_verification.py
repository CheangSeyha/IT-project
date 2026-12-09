from sqlalchemy import Column, DateTime, ForeignKey, Integer, String

from app.core.database import Base


class EmailVerification(Base):
    """The live sign-up code of one user. user_id is the key, so a user has at most one code:
    a resend replaces it, a successful verify deletes it."""

    __tablename__ = "email_verifications"

    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    code_hash = Column(String(64), nullable=False)  # HMAC-SHA256 hex of "user_id:code", never the code
    expires_at = Column(DateTime, nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    last_sent_at = Column(DateTime, nullable=False)
