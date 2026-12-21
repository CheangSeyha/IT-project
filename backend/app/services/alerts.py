"""Email alerts: tell students about new listings that match their alert settings.

Who gets one: verified students who saved alert settings with email turned on.
What goes in it, from listings added since their last alert email that are still open:

- jobs and internships (when "job alerts" is on) that match the student's profile with a
  score of at least HIGH_MATCH_THRESHOLD (see services/matching.py);
- scholarships (when "scholarship alerts" is on), whatever the score.

How often: "instant" on every check, "daily" at most once a day, "weekly" at most once a week.
A student with nothing new gets no email, and the clock only moves on when an email goes out,
so nothing is skipped. A failed send is logged and tried again on the next check.

Deadline reminders (the "deadline_alerts" setting) are a separate task and not sent here.
"""
from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import or_, select

from app.core.config import settings
from app.models.opportunity import Opportunity, OpportunityCategory
from app.models.user import AlertSettings, User, UserRole
from app.services import email as email_service
from app.services.matching import HIGH_MATCH_THRESHOLD, score_opportunity

log = logging.getLogger(__name__)

FREQUENCY = {"instant": timedelta(0), "daily": timedelta(days=1), "weekly": timedelta(weeks=1)}
MAX_LISTINGS_PER_EMAIL = 10
JOB_CATEGORIES = {OpportunityCategory.JOB, OpportunityCategory.INTERNSHIP}


@dataclass
class AlertRunResult:
    checked: int = 0  # students whose alert was due
    emailed: int = 0
    failed: int = 0
    listings_sent: int = 0
    skipped_nothing_new: int = 0
    errors: list[str] = field(default_factory=list)


def interval(frequency: Optional[str]) -> timedelta:
    return FREQUENCY.get((frequency or "").lower(), FREQUENCY["daily"])


def is_due(row: AlertSettings, now: datetime) -> bool:
    return row.last_email_alert_at is None or row.last_email_alert_at + interval(row.frequency) <= now


def since(row: AlertSettings, user: User, now: datetime) -> datetime:
    """Listings newer than this are 'new' for this student."""
    if row.last_email_alert_at is not None:
        return row.last_email_alert_at
    # First alert: look back one period (at least a day), but never before the student signed up.
    start = now - max(interval(row.frequency), timedelta(days=1))
    return max(start, user.created_at) if user.created_at else start


def pick_listings(user: User, row: AlertSettings, listings: list[Opportunity]) -> list[tuple[Opportunity, Optional[int]]]:
    """The listings this student asked to hear about, best matches first. Score is None for scholarships."""
    picked: list[tuple[Opportunity, Optional[int]]] = []
    for opp in listings:
        if opp.category in JOB_CATEGORIES and row.job_alerts:
            score = score_opportunity(user, opp).score
            if score >= HIGH_MATCH_THRESHOLD:
                picked.append((opp, score))
        elif opp.category == OpportunityCategory.SCHOLARSHIP and row.scholarship_alerts:
            picked.append((opp, None))
    picked.sort(key=lambda p: (p[1] is None, -(p[1] or 0), p[0].deadline or datetime.max))
    return picked[:MAX_LISTINGS_PER_EMAIL]


def build_email(user: User, picked: list[tuple[Opportunity, Optional[int]]]) -> tuple[str, str]:
    """Subject and plain-text body, in English with a Khmer summary."""
    site = settings.FRONTEND_URL.rstrip("/")
    n = len(picked)
    subject = f"OpportunityHub: {n} new {'listing matches' if n == 1 else 'listings match'} your alerts"
    lines = [
        f"Hello {user.full_name},",
        "",
        f"{n} new {'listing matches' if n == 1 else 'listings match'} your alert settings on OpportunityHub.",
        f"មានឱកាសថ្មីចំនួន {n} ដែលត្រូវនឹងការកំណត់ការជូនដំណឹងរបស់អ្នក។",
        "",
    ]
    for i, (opp, score) in enumerate(picked, 1):
        details = [opp.category.value.replace("_", " ").title()]
        if score is not None:
            details.append(f"{score}% match")
        if opp.deadline:
            details.append(f"deadline {opp.deadline:%d %b %Y}")
        lines += [f"{i}. {opp.title} ({opp.organization})", f"   {' · '.join(details)}", f"   {site}/opportunities/{opp.id}", ""]
    lines += [
        "To change or stop these emails, open Alert settings on your profile:",
        "ដើម្បីប្តូរ ឬបិទអ៊ីមែលទាំងនេះ សូមបើកការកំណត់ការជូនដំណឹងនៅក្នុងប្រវត្តិរូបរបស់អ្នក៖",
        f"{site}/profile",
    ]
    return subject, "\n".join(lines)


async def send_due_alerts(session_maker, now: Optional[datetime] = None) -> AlertRunResult:
    """One pass: email every student whose alert is due and who has something new."""
    now = now or datetime.utcnow()
    result = AlertRunResult()
    async with session_maker() as db:
        rows = (await db.execute(
            select(AlertSettings, User)
            .join(User, User.id == AlertSettings.user_id)
            .where(
                AlertSettings.email_enabled.is_(True),
                User.role == UserRole.STUDENT,
                User.email_verified_at.is_not(None),
            )
            .order_by(User.id)
        )).all()
        due = [(row, user) for row, user in rows if is_due(row, now)]
        if not due:
            return result

        oldest = min(since(row, user, now) for row, user in due)
        recent = (await db.execute(
            select(Opportunity)
            .where(
                Opportunity.created_at > oldest,
                Opportunity.created_at <= now,
                or_(Opportunity.deadline.is_(None), Opportunity.deadline >= now),
            )
            .order_by(Opportunity.created_at)
        )).scalars().all()

        for row, user in due:
            result.checked += 1
            start = since(row, user, now)
            picked = pick_listings(user, row, [o for o in recent if o.created_at > start])
            if not picked:
                result.skipped_nothing_new += 1
                continue
            subject, body = build_email(user, picked)
            try:
                await asyncio.to_thread(email_service.send_email, user.email, subject, body)
            except Exception as exc:  # one bad address or outage must not stop the others
                result.failed += 1
                result.errors.append(f"user {user.id}: {exc.__class__.__name__}")
                log.warning("alerts.send_failed user_id=%s error=%r", user.id, exc)
                continue
            row.last_email_alert_at = now
            await db.commit()  # per student, so a crash later does not resend this one
            result.emailed += 1
            result.listings_sent += len(picked)
            log.info("alerts.sent user_id=%s listings=%s", user.id, len(picked))
    return result


async def alert_loop(session_maker, check_minutes: int) -> None:
    while True:
        try:
            await send_due_alerts(session_maker)
        except Exception:
            log.exception("Alert pass failed; trying again next time")
        await asyncio.sleep(check_minutes * 60)
