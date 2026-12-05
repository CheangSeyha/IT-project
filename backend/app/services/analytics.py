"""Engagement analytics for staff: every number here is counted from recorded events or rows."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import func, select, union_all, literal
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.analytics import OpportunityView, SearchLog
from app.models.opportunity import Opportunity, OpportunityCategory
from app.models.tracking import ApplicationTracker, Bookmark
from app.models.user import User

VIEW_DEDUPE_MINUTES = 30  # a signed-in user re-opening a listing within this window counts once
SEARCH_MERGE_SECONDS = 120  # "py" then "python" from the same user within this window is one search
MIN_QUERY_LENGTH = 2
TOP_N = 5


def normalize_query(q: str) -> str:
    return " ".join(q.lower().split())


async def record_search(db: AsyncSession, q: str, user: Optional[User], results: int) -> None:
    """Log a catalogue search, merging a signed-in user's in-progress typing into one row."""
    query = normalize_query(q)
    if len(query) < MIN_QUERY_LENGTH:
        return
    now = datetime.utcnow()
    if user:
        last = (await db.execute(
            select(SearchLog)
            .where(SearchLog.user_id == user.id, SearchLog.searched_at >= now - timedelta(seconds=SEARCH_MERGE_SECONDS))
            .order_by(SearchLog.searched_at.desc(), SearchLog.id.desc())
            .limit(1)
        )).scalars().first()
        # Same words, or still typing / backspacing the same word: update instead of adding.
        if last and (query.startswith(last.query) or last.query.startswith(query)):
            last.query, last.results, last.searched_at = query, results, now
            await db.commit()
            return
    db.add(SearchLog(query=query, user_id=user.id if user else None, results=results, searched_at=now))
    await db.commit()


def _change(current: int, previous: int) -> Optional[int]:
    """Percent change vs the previous period; None when there is nothing to compare with."""
    if previous == 0:
        return None
    return round(100 * (current - previous) / previous)


async def _count(db: AsyncSession, stmt) -> int:
    return (await db.execute(stmt)).scalar_one() or 0


async def staff_analytics(db: AsyncSession, now: Optional[datetime] = None) -> dict:
    now = now or datetime.utcnow()
    week, prev_week = now - timedelta(days=7), now - timedelta(days=14)
    month, prev_month = now - timedelta(days=30), now - timedelta(days=60)

    views_total = await _count(db, select(func.count(OpportunityView.id)))
    views_week = await _count(db, select(func.count(OpportunityView.id)).where(OpportunityView.viewed_at >= week))
    views_prev_week = await _count(db, select(func.count(OpportunityView.id)).where(
        OpportunityView.viewed_at >= prev_week, OpportunityView.viewed_at < week))
    unique_viewers = await _count(db, select(func.count(func.distinct(OpportunityView.user_id))))
    searches_month = await _count(db, select(func.count(SearchLog.id)).where(SearchLog.searched_at >= month))

    # Top searches this month, with the same query's count in the month before.
    top = (await db.execute(
        select(SearchLog.query, func.count(SearchLog.id).label("n"))
        .where(SearchLog.searched_at >= month)
        .group_by(SearchLog.query)
        .order_by(func.count(SearchLog.id).desc(), SearchLog.query)
        .limit(TOP_N)
    )).all()
    previous = dict((await db.execute(
        select(SearchLog.query, func.count(SearchLog.id))
        .where(SearchLog.searched_at >= prev_month, SearchLog.searched_at < month,
               SearchLog.query.in_([q for q, _ in top]))
        .group_by(SearchLog.query)
    )).all()) if top else {}
    zero_results = (await db.execute(
        select(SearchLog.query, func.count(SearchLog.id))
        .where(SearchLog.searched_at >= month, SearchLog.results == 0)
        .group_by(SearchLog.query)
        .order_by(func.count(SearchLog.id).desc(), SearchLog.query)
        .limit(TOP_N)
    )).all()

    top_viewed = (await db.execute(
        select(Opportunity.id, Opportunity.title, Opportunity.organization, func.count(OpportunityView.id).label("n"))
        .join(OpportunityView, OpportunityView.opportunity_id == Opportunity.id)
        .where(OpportunityView.viewed_at >= month)
        .group_by(Opportunity.id)
        .order_by(func.count(OpportunityView.id).desc(), Opportunity.id)
        .limit(TOP_N)
    )).all()

    # Engagement per category: views + bookmarks + tracked applications on its listings.
    events = union_all(
        select(OpportunityView.opportunity_id.label("oid"), literal(1).label("one")),
        select(Bookmark.opportunity_id.label("oid"), literal(1).label("one")),
        select(ApplicationTracker.opportunity_id.label("oid"), literal(1).label("one")),
    ).subquery()
    per_category = dict((await db.execute(
        select(Opportunity.category, func.count())
        .join(events, events.c.oid == Opportunity.id)
        .group_by(Opportunity.category)
    )).all())
    engagement_total = sum(per_category.values())
    category_engagement = {
        c.value: round(100 * per_category.get(c, 0) / engagement_total) if engagement_total else 0
        for c in OpportunityCategory
    }

    # Skills employers ask for most, counted across listings.
    skill_counts: dict[str, int] = {}
    display: dict[str, str] = {}
    for raw in (await db.execute(select(Opportunity.skills).where(Opportunity.skills.isnot(None)))).scalars():
        for skill in {s.strip() for s in raw.split(",") if s.strip()}:
            key = skill.lower()
            display.setdefault(key, skill)
            skill_counts[key] = skill_counts.get(key, 0) + 1
    top_skills = sorted(skill_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:TOP_N]

    return {
        "opportunity_views": views_total,
        "views_last_7_days": views_week,
        "views_change_pct": _change(views_week, views_prev_week),
        "unique_viewers": unique_viewers,  # signed-in people; visitors are counted in views only
        "searches_last_30_days": searches_month,
        "student_bookmarks": await _count(db, select(func.count(Bookmark.id))),
        "applications_started": await _count(db, select(func.count(ApplicationTracker.id))),
        "verified_postings": await _count(db, select(func.count(Opportunity.id)).where(Opportunity.is_verified.is_(True))),
        "top_searches": [
            {"query": q, "count": n, "previous_count": previous.get(q, 0), "change_pct": _change(n, previous.get(q, 0))}
            for q, n in top
        ],
        "searches_without_results": [{"query": q, "count": n} for q, n in zero_results],
        "top_viewed": [{"id": i, "title": t, "organization": o, "views": n} for i, t, o, n in top_viewed],
        "top_listing_skills": [{"skill": display[k], "listings": n} for k, n in top_skills],
        "category_engagement": category_engagement,
        "engagement_events": engagement_total,
    }
