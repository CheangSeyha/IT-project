"""Sign-up email codes: issue, send, check. Design: docs/flow/student-verify-cv-design.md (A).

- One live code per user (email_verifications.user_id is the primary key).
- Only an HMAC of the code is stored, keyed with SECRET_KEY and the user id, so a leaked
  database row cannot be brute-forced offline.
- Wrong tries are counted with one guarded UPDATE before the code is compared, so parallel
  guesses can never get more than EMAIL_CODE_MAX_ATTEMPTS tries.
- The resend cooldown lives in the database (last_sent_at), so it survives restarts.
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import secrets
import time
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.email_verification import EmailVerification
from app.models.user import User
from app.services import email as email_service

logger = logging.getLogger(__name__)

SUBJECT = "Your OpportunityHub verification code"


class VerificationError(Exception):
    def __init__(self, status_code: int, detail: str, reason: str, retry_after: int | None = None):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.reason = reason
        self.retry_after = retry_after


@dataclass
class ResendResult:
    sent: bool
    already_verified: bool = False
    retry_after: int = 0


def hash_code(user_id: int, code: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), f"{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _new_code() -> str:
    return f"{secrets.randbelow(10 ** 6):06d}"


def _cooldown() -> timedelta:
    return timedelta(seconds=settings.EMAIL_RESEND_COOLDOWN_SECONDS)


def _body(code: str) -> str:
    return (
        f"Your OpportunityHub verification code is {code}.\n\n"
        f"It works for {settings.EMAIL_CODE_TTL_MINUTES} minutes. "
        "If you did not sign up, you can ignore this email."
    )


async def _store_code(db: AsyncSession, user: User, *, respect_cooldown: bool) -> str:
    """Create or replace the user's code. With respect_cooldown, refuse (429) inside the cooldown."""
    user_id = user.id  # read once: a rollback below would expire the ORM object
    code, now = _new_code(), datetime.utcnow()
    values = dict(
        code_hash=hash_code(user_id, code),
        expires_at=now + timedelta(minutes=settings.EMAIL_CODE_TTL_MINUTES),
        attempts=0,
        last_sent_at=now,
    )
    stmt = update(EmailVerification).where(EmailVerification.user_id == user_id).values(**values)
    if respect_cooldown:
        stmt = stmt.where(EmailVerification.last_sent_at <= now - _cooldown())
    if (await db.execute(stmt)).rowcount == 0:
        existing = (await db.execute(
            select(EmailVerification.last_sent_at).where(EmailVerification.user_id == user_id)
        )).scalar_one_or_none()
        if existing is not None:  # a code exists and the cooldown is still running (nothing was written)
            wait = max(1, int((existing + _cooldown() - now).total_seconds()) + 1)
            raise VerificationError(429, "Please wait before asking for a new code.", "cooldown", retry_after=wait)
        db.add(EmailVerification(user_id=user_id, **values))
    try:
        await db.commit()
    except IntegrityError:  # another request created the row at the same moment
        await db.rollback()
        raise VerificationError(429, "Please wait before asking for a new code.", "cooldown",
                                retry_after=settings.EMAIL_RESEND_COOLDOWN_SECONDS)
    return code


async def _send(db: AsyncSession, user: User, code: str) -> bool:
    """Email the code. On failure, give the cooldown back so the user can press Resend at once."""
    started = time.perf_counter()
    try:
        await asyncio.to_thread(email_service.send_email, user.email, SUBJECT, _body(code))
    except Exception as exc:  # SMTP down, refused, timeout, or no SMTP in production
        logger.warning("verification.send_failed user_id=%s error_type=%s", user.id, type(exc).__name__)
        await db.execute(
            update(EmailVerification)
            .where(EmailVerification.user_id == user.id)
            .values(last_sent_at=datetime.utcnow() - _cooldown())
        )
        await db.commit()
        return False
    logger.info("verification.sent user_id=%s ms=%d", user.id, (time.perf_counter() - started) * 1000)
    return True


async def start_verification(db: AsyncSession, user: User) -> bool:
    """Right after sign-up: create the first code and email it. Returns whether the email went out."""
    code = await _store_code(db, user, respect_cooldown=False)
    return await _send(db, user, code)


async def resend_code(db: AsyncSession, user: User) -> ResendResult:
    if user.email_verified_at is not None:
        return ResendResult(sent=False, already_verified=True)
    user_id = user.id
    try:
        code = await _store_code(db, user, respect_cooldown=True)
    except VerificationError as err:
        logger.info("verification.failed user_id=%s reason=%s", user_id, err.reason)
        raise
    if not await _send(db, user, code):
        raise VerificationError(503, "We could not send the email. Please try again in a moment.", "send_failed")
    return ResendResult(sent=True)


async def check_code(db: AsyncSession, user: User, code: str) -> None:
    """Mark the user verified if the code is right. Raises VerificationError (400) otherwise."""
    if user.email_verified_at is not None:
        return  # already verified: a repeat is a harmless no-op

    max_attempts = settings.EMAIL_CODE_MAX_ATTEMPTS
    row = (await db.execute(
        select(EmailVerification.user_id).where(EmailVerification.user_id == user.id)
    )).scalar_one_or_none()
    if row is None:
        _fail(user, "no_code", "There is no active code. Request a new code.")

    now = datetime.utcnow()
    counted = await db.execute(
        update(EmailVerification)
        .where(
            EmailVerification.user_id == user.id,
            EmailVerification.attempts < max_attempts,
            EmailVerification.expires_at > now,
        )
        .values(attempts=EmailVerification.attempts + 1)
    )
    await db.commit()
    if counted.rowcount == 0:
        _fail(user, "expired_or_locked", "This code has expired or had too many wrong tries. Request a new code.")

    current = (await db.execute(
        select(EmailVerification.code_hash, EmailVerification.attempts).where(EmailVerification.user_id == user.id)
    )).one_or_none()
    if current is None:  # a parallel request just used the code
        _fail(user, "no_code", "There is no active code. Request a new code.")
    stored_hash, attempts = current
    if not hmac.compare_digest(stored_hash, hash_code(user.id, code)):
        left = max(0, max_attempts - attempts)
        _fail(user, "wrong_code", f"Incorrect code. {left} tries left." + (" Request a new code." if not left else ""))

    await db.execute(delete(EmailVerification).where(EmailVerification.user_id == user.id))
    await db.execute(
        update(User).where(User.id == user.id, User.email_verified_at.is_(None)).values(email_verified_at=now)
    )
    await db.commit()
    await db.refresh(user)
    logger.info("verification.succeeded user_id=%s", user.id)


def _fail(user: User, reason: str, detail: str):
    logger.info("verification.failed user_id=%s reason=%s", user.id, reason)
    raise VerificationError(400, detail, reason)
