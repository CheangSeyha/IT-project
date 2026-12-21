from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.api.v1.auth import get_current_user, require_role, require_verified_user
from app.models.user import User, UserRole
from app.models.opportunity import Opportunity, ReviewStatus
from app.models.scraper import ScraperLog
from app.models.tracking import Bookmark
from app.schemas.opportunity import OpportunityResponse
from app.services.analytics import staff_analytics

router = APIRouter()

# Lists below return at most `limit` rows (newest first); `offset` pages further back.
MAX_LIST_LIMIT = 500
Limit = Query(200, ge=1, le=MAX_LIST_LIMIT)
Offset = Query(0, ge=0)


# Students and the public only ever see listings an admin approved (or that never needed review).
IS_LIVE = Opportunity.review_status == ReviewStatus.APPROVED.value


async def ensure_live_opportunity(db: AsyncSession, opportunity_id: int) -> None:
    opp = await db.get(Opportunity, opportunity_id)
    if opp is None or opp.review_status != ReviewStatus.APPROVED.value:
        raise HTTPException(status_code=404, detail="Opportunity not found")


# --- Bookmarks ---
@router.get("/bookmarks", response_model=List[OpportunityResponse])
async def list_bookmarks(
    limit: int = Limit,
    offset: int = Offset,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    query = (
        select(Opportunity)
        .join(Bookmark, Bookmark.opportunity_id == Opportunity.id)
        .where(Bookmark.user_id == current_user.id, IS_LIVE)  # hidden while an edit waits for review
        .order_by(Bookmark.created_at.desc(), Bookmark.id.desc())
        .offset(offset)
        .limit(limit)
    )
    res = await db.execute(query)
    opps = res.scalars().all()
    results = []
    for opp in opps:
        resp = OpportunityResponse.from_orm(opp)
        resp.is_bookmarked = True
        results.append(resp)
    return results


@router.post("/bookmarks/{opportunity_id}")
async def toggle_bookmark(
    opportunity_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    res = await db.execute(
        select(Bookmark).where(Bookmark.user_id == current_user.id, Bookmark.opportunity_id == opportunity_id)
    )
    bookmark = res.scalars().first()
    if bookmark:
        # Removing always works, even if the listing went back to review after being saved.
        await db.delete(bookmark)
        await db.commit()
        return {"bookmarked": False, "message": "Bookmark removed"}
    else:
        await ensure_live_opportunity(db, opportunity_id)
        new_bm = Bookmark(user_id=current_user.id, opportunity_id=opportunity_id)
        db.add(new_bm)
        try:
            await db.commit()
        except IntegrityError:
            # Another request added the same bookmark at the same moment.
            await db.rollback()
        return {"bookmarked": True, "message": "Bookmark added"}


@router.get("/analytics")
async def get_engagement_analytics(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.STAFF, UserRole.ADMIN])),
):
    """Counted from recorded views, searches and bookmarks. No estimates."""
    return await staff_analytics(db)


@router.get("/notifications")
async def get_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    notifications = []
    now = datetime.utcnow()
    in_14_days = now + timedelta(days=14)

    # 1. Closing soon opportunities
    closing_res = await db.execute(
        select(Opportunity)
        .where(IS_LIVE, Opportunity.deadline.isnot(None), Opportunity.deadline >= now, Opportunity.deadline <= in_14_days)
        .order_by(Opportunity.deadline.asc())
        .limit(3)
    )
    for opp in closing_res.scalars().all():
        days_left = max(1, (opp.deadline - now).days)
        notifications.append({
            "id": 1000 + opp.id,
            "title": "Application Deadline Closing Soon",
            "message": f"{opp.title} at {opp.organization} closes in {days_left} day(s).",
            "timestamp": f"{days_left} days left",
            "read": False,
            "type": "deadline",
            "opportunityId": opp.id,
        })

    # 2. Latest Opportunities
    latest_res = await db.execute(
        select(Opportunity).where(IS_LIVE).order_by(Opportunity.created_at.desc()).limit(2)
    )
    for opp in latest_res.scalars().all():
        notifications.append({
            "id": 2000 + opp.id,
            "title": f"New Verified {opp.category.value.capitalize()} Listing",
            "message": f"{opp.title} at {opp.organization} was recently published.",
            "timestamp": "Recently added",
            "read": False,
            "type": "opportunity",
            "opportunityId": opp.id,
        })

    # 3. Admins: teacher/staff account requests and posts waiting for a decision
    if current_user is not None and current_user.role == UserRole.ADMIN:
        posts = (await db.execute(
            select(func.count()).select_from(Opportunity)
            .where(Opportunity.review_status == ReviewStatus.PENDING.value)
        )).scalar_one()
        if posts:
            notifications.append({
                "id": 3001,
                "title": "Posts Waiting for Review",
                "message": f"{posts} post{'s' if posts != 1 else ''} from teachers or staff "
                           f"{'are' if posts != 1 else 'is'} waiting for your review.",
                "timestamp": "Now",
                "read": False,
                "type": "review",
            })
        waiting = (await db.execute(
            select(func.count()).select_from(User).where(User.requested_role.isnot(None))
        )).scalar_one()
        if waiting:
            notifications.append({
                "id": 3000,
                "title": "Account Requests Waiting",
                "message": f"{waiting} account request{'s' if waiting != 1 else ''} for teacher or staff "
                           f"{'are' if waiting != 1 else 'is'} waiting for your decision.",
                "timestamp": "Now",
                "read": False,
                "type": "request",
            })

    # 4. Scraper activity
    log_res = await db.execute(
        select(ScraperLog).order_by(ScraperLog.started_at.desc()).limit(2)
    )
    for log in log_res.scalars().all():
        notifications.append({
            "id": 4000 + log.id,
            "title": "Crawler Health Sync",
            "message": f"{log.source_name}: {log.items_found} items found, {log.new_items} new normalized.",
            "timestamp": "Crawler Pipeline",
            "read": True,
            "type": "system",
        })

    return notifications
