import asyncio
import enum
import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import select, func, or_, and_, case, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import ANON_VIEWS_PER_IP, ANON_VIEWS_PER_LISTING, client_ip
from app.api.v1.auth import get_current_user, require_role
from app.models.user import User, UserRole
from app.models.opportunity import Opportunity, OpportunityCategory, LocationType, WorkFormat, ReviewStatus
from app.models.tracking import Bookmark
from app.models.analytics import OpportunityView
from app.services import email as email_service
from app.services.analytics import record_search, VIEW_DEDUPE_MINUTES
from app.services.search import keyword_ids
from app.services.matching import HIGH_MATCH_THRESHOLD, can_score, education_levels, score_opportunity, user_level
from app.schemas.opportunity import (
    CrawledModerationDecision,
    MatchDetails,
    OpportunityCreate,
    OpportunityUpdate,
    OpportunityResponse,
    OpportunityListResponse,
    PostReviewDecision,
    ReviewQueueItem,
)

router = APIRouter()
logger = logging.getLogger(__name__)
POSTER_ROLES = [UserRole.TEACHER, UserRole.STAFF, UserRole.ADMIN]

# Only listings an admin approved (or that never needed review: crawled, posted by an admin) are public.
IS_LIVE = Opportunity.review_status == ReviewStatus.APPROVED.value


def is_live(opp: Opportunity) -> bool:
    return opp.review_status == ReviewStatus.APPROVED.value


def can_see(opp: Opportunity, user: Optional[User]) -> bool:
    """Students and the public see live listings; the poster and admins also see pending/rejected ones."""
    if is_live(opp):
        return True
    return user is not None and (user.role == UserRole.ADMIN or opp.created_by == user.id)


def to_response(opp: Opportunity, scorer: Optional[User] = None, bookmarked: bool = False) -> OpportunityResponse:
    resp = OpportunityResponse.from_orm(opp)
    resp.is_bookmarked = bookmarked
    if scorer:
        match = score_opportunity(scorer, opp)
        resp.match_score = match.score
        resp.match_details = MatchDetails(**match.details())
    return resp


async def get_manageable_opportunity(db: AsyncSession, opportunity_id: int, user: User) -> Opportunity:
    """Load a listing the user may edit or delete: admins any, others only their own."""
    opp = await db.get(Opportunity, opportunity_id)
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    if user.role != UserRole.ADMIN and opp.created_by != user.id:
        raise HTTPException(status_code=403, detail="You can only change listings you posted")
    return opp


class SortOrder(str, enum.Enum):
    NEWEST = "newest"          # default; with a typo-tolerant keyword search, best match first instead
    DEADLINE = "deadline"      # soonest open deadline first, then no deadline, then closed
    TITLE_ASC = "title_asc"    # A-Z
    TITLE_DESC = "title_desc"  # Z-A


def sort_clauses(sort: SortOrder) -> list:
    """ORDER BY for the catalogue. Every order ends on the id, so pages never repeat or skip a listing."""
    if sort == SortOrder.TITLE_ASC:
        return [func.lower(Opportunity.title).asc(), Opportunity.id.asc()]
    if sort == SortOrder.TITLE_DESC:
        return [func.lower(Opportunity.title).desc(), Opportunity.id.desc()]
    if sort == SortOrder.DEADLINE:
        now = datetime.utcnow()
        group = case(
            (and_(Opportunity.deadline.isnot(None), Opportunity.deadline >= now), 0),
            (Opportunity.deadline.is_(None), 1),
            else_=2,
        )
        # Open: soonest first. Closed: most recently closed first.
        when_open = case((group == 0, Opportunity.deadline), else_=None)
        when_closed = case((group == 2, Opportunity.deadline), else_=None)
        return [group.asc(), when_open.asc(), when_closed.desc(), Opportunity.id.asc()]
    return [Opportunity.created_at.desc(), Opportunity.id.desc()]


@dataclass
class ListingFilters:
    """Catalogue filters shared by the list and the category counts, so both always agree."""
    q: Optional[str] = None
    category: Optional[OpportunityCategory] = None
    location_type: Optional[LocationType] = None
    province_city: Optional[str] = None
    country: Optional[str] = None
    work_format: Optional[WorkFormat] = None
    visa_sponsorship: Optional[bool] = None
    is_verified: Optional[bool] = None
    closing_soon: Optional[bool] = None
    field_of_study: Optional[str] = None
    education_level: Optional[int] = None  # parsed rank, see app.services.matching
    min_match: Optional[int] = None
    # Listing ids matching `q`, best first, from Meilisearch (typo-tolerant). None: match `q` in SQL instead.
    keyword_ranking: Optional[List[int]] = None

    @property
    def search_engine(self) -> Optional[str]:
        if not self.q:
            return None
        return "meilisearch" if self.keyword_ranking is not None else "database"

    def conditions(self, include_category: bool = True) -> list:
        c = [IS_LIVE]
        if self.q and self.keyword_ranking is not None:
            c.append(Opportunity.id.in_(self.keyword_ranking))
        elif self.q:
            c.append(or_(
                Opportunity.title.ilike(f"%{self.q}%"),
                Opportunity.organization.ilike(f"%{self.q}%"),
                Opportunity.description.ilike(f"%{self.q}%"),
                Opportunity.skills.ilike(f"%{self.q}%"),
            ))
        if include_category and self.category:
            c.append(Opportunity.category == self.category)
        if self.location_type:
            c.append(Opportunity.location_type == self.location_type)
        if self.province_city:
            c.append(Opportunity.province_city.ilike(f"%{self.province_city}%"))
        if self.country:
            c.append(Opportunity.country.ilike(f"%{self.country}%"))
        if self.work_format:
            c.append(Opportunity.work_format == self.work_format)
        if self.visa_sponsorship is not None:
            c.append(Opportunity.visa_sponsorship == self.visa_sponsorship)
        if self.is_verified is not None:
            c.append(Opportunity.is_verified == self.is_verified)
        if self.field_of_study:
            c.append(Opportunity.field_of_study.ilike(f"%{self.field_of_study}%"))
        if self.closing_soon:
            now = datetime.utcnow()
            c.append(and_(Opportunity.deadline.isnot(None), Opportunity.deadline >= now,
                          Opportunity.deadline <= now + timedelta(days=14)))
        return c

    @property
    def needs_python(self) -> bool:
        """Education text and match scores are worked out in Python, not SQL."""
        return self.education_level is not None or self.min_match is not None

    def python_filter(self, rows, scorer: Optional[User]) -> list:
        """(opportunity, match) pairs that pass the Python-side filters."""
        if self.education_level is not None:
            rows = [o for o in rows
                    if (lvls := education_levels(o.education_level)) is None or self.education_level in lvls]
        pairs = [(o, score_opportunity(scorer, o) if scorer else None) for o in rows]
        if self.min_match is not None:
            pairs = [(o, m) for o, m in pairs if m is not None and m.score >= self.min_match]
        return pairs


async def listing_filters(
    q: Optional[str] = Query(
        None, description="Search keyword in title, company, description, or skills. Typo-tolerant when "
                          "Meilisearch is on; then results are sorted by relevance instead of by date."
    ),
    category: Optional[OpportunityCategory] = Query(None, description="Category filter"),
    location_type: Optional[LocationType] = Query(None, description="Local (Cambodia) vs International"),
    province_city: Optional[str] = Query(None, description="Province/City (e.g. Phnom Penh, Siem Reap)"),
    country: Optional[str] = Query(None, description="Target Country"),
    work_format: Optional[WorkFormat] = Query(None, description="On-site, remote, or hybrid"),
    visa_sponsorship: Optional[bool] = Query(None, description="Requires visa sponsorship"),
    is_verified: Optional[bool] = Query(None, description="Verified institutional listing"),
    closing_soon: Optional[bool] = Query(None, description="Deadline within next 14 days"),
    field_of_study: Optional[str] = Query(None, description="Field of study (e.g. Information Technology)"),
    education_level: Optional[str] = Query(
        None, description="Listings open to this level: High School, Undergraduate, Bachelor's Degree or Postgraduate"
    ),
    min_match: Optional[int] = Query(
        None, ge=0, le=100,
        description=f"Only listings matching the signed-in student's profile by at least this much "
                    f"(the 'High profile match' filter uses {HIGH_MATCH_THRESHOLD}). Without a scorable profile nothing matches.",
    ),
) -> ListingFilters:
    level = None
    if education_level:
        level = user_level(education_level)
        if level is None:
            raise HTTPException(status_code=422, detail=f"Unknown education level: {education_level}")
    q = q.strip() if q and q.strip() else None
    return ListingFilters(
        q=q, category=category, location_type=location_type,
        province_city=province_city, country=country, work_format=work_format,
        visa_sponsorship=visa_sponsorship, is_verified=is_verified, closing_soon=closing_soon,
        field_of_study=field_of_study, education_level=level, min_match=min_match,
        keyword_ranking=await keyword_ids(q) if q else None,
    )


@router.get("", response_model=OpportunityListResponse)
async def list_opportunities(
    filters: ListingFilters = Depends(listing_filters),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    log_search: bool = Query(False, description="Record `q` for search analytics (the catalogue sets this)"),
    sort: SortOrder = Query(SortOrder.NEWEST, description="newest, deadline (soonest open first), title_asc or title_desc"),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    scorer = current_user if can_score(current_user) else None
    query = select(Opportunity)
    if conds := filters.conditions():
        query = query.where(and_(*conds))
    query = query.order_by(*sort_clauses(sort))
    page_slice = slice((page - 1) * page_size, page * page_size)

    # A chosen sort wins over the keyword ranking; "newest" keeps best-match-first for keyword searches.
    if filters.keyword_ranking is not None and sort == SortOrder.NEWEST:
        # Meilisearch decided the order (best match first); SQL decides which listings pass the filters.
        rank = {oid: n for n, oid in enumerate(filters.keyword_ranking)}
        if filters.needs_python:
            rows = sorted((await db.execute(query)).scalars().all(), key=lambda o: rank[o.id])
            pairs = filters.python_filter(rows, scorer)
            total = len(pairs)
            opportunities = [o for o, _ in pairs[page_slice]]
        else:
            ids = sorted((await db.execute(select(Opportunity.id).where(and_(*conds)))).scalars().all(), key=rank.get)
            total = len(ids)
            page_ids = ids[page_slice]
            loaded = {o.id: o for o in (await db.execute(
                select(Opportunity).where(Opportunity.id.in_(page_ids))
            )).scalars().all()}
            opportunities = [loaded[i] for i in page_ids]
    elif filters.needs_python:
        # Filter everything first, then paginate, so `total` and the pages stay correct.
        pairs = filters.python_filter((await db.execute(query)).scalars().all(), scorer)
        total = len(pairs)
        opportunities = [o for o, _ in pairs[page_slice]]
    else:
        total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar_one()
        res = await db.execute(query.offset(page_slice.start).limit(page_size))
        opportunities = res.scalars().all()

    if log_search and filters.q and page == 1:
        await record_search(db, filters.q, current_user, total)

    # Determine user bookmarks if logged in
    bookmarked_ids = set()
    if current_user:
        bm_res = await db.execute(select(Bookmark.opportunity_id).where(Bookmark.user_id == current_user.id))
        bookmarked_ids = set(bm_res.scalars().all())

    items = [to_response(opp, scorer, opp.id in bookmarked_ids) for opp in opportunities]

    return OpportunityListResponse(
        total=total,
        page=page,
        page_size=page_size,
        items=items,
        search_engine=filters.search_engine,
    )


@router.get("/counts")
async def get_opportunity_counts(
    filters: ListingFilters = Depends(listing_filters),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """Listings per category under the current filters (the category filter itself is ignored)."""
    counts = {c.value: 0 for c in OpportunityCategory}
    conds = filters.conditions(include_category=False)
    if filters.needs_python:
        query = select(Opportunity).where(and_(*conds)) if conds else select(Opportunity)
        scorer = current_user if can_score(current_user) else None
        for opp, _ in filters.python_filter((await db.execute(query)).scalars().all(), scorer):
            counts[opp.category.value] += 1
    else:
        query = select(Opportunity.category, func.count(Opportunity.id))
        if conds:
            query = query.where(and_(*conds))
        for cat, n in (await db.execute(query.group_by(Opportunity.category))).all():
            counts[cat.value] = n
    counts["all"] = sum(counts.values())
    return counts


@router.get("/mine", response_model=List[OpportunityResponse])
async def list_my_opportunities(
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(POSTER_ROLES)),
):
    res = await db.execute(
        select(Opportunity)
        .where(Opportunity.created_by == current_user.id)
        .order_by(Opportunity.created_at.desc(), Opportunity.id.desc())
        .offset(offset)
        .limit(limit)
    )
    return [OpportunityResponse.from_orm(o) for o in res.scalars().all()]


@router.get("/pending", response_model=List[ReviewQueueItem])
async def list_posts_waiting_for_review(
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Teacher/staff posts waiting for an admin, oldest first (also after an edit sent one back)."""
    res = await db.execute(
        select(Opportunity, User)
        .outerjoin(User, User.id == Opportunity.created_by)
        .where(Opportunity.review_status == ReviewStatus.PENDING.value)
        .order_by(Opportunity.updated_at.asc(), Opportunity.id.asc())
        .offset(offset)
        .limit(limit)
    )
    items = []
    for opp, poster in res.all():
        item = ReviewQueueItem.model_validate(opp)
        if poster:
            item.poster_name, item.poster_email, item.poster_role = poster.full_name, poster.email, poster.role.value
        items.append(item)
    return items


@router.get("/moderation", response_model=List[OpportunityResponse])
async def list_crawled_listings_for_moderation(
    status: Optional[ReviewStatus] = Query(None, description="Filter crawled listings by review status"),
    limit: int = Query(200, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Crawled listings for admin moderation, newest first, optionally filtered by status."""
    query = select(Opportunity).where(Opportunity.created_by.is_(None))
    if status is not None:
        query = query.where(Opportunity.review_status == status.value)
    res = await db.execute(
        query.order_by(Opportunity.created_at.desc(), Opportunity.id.desc()).offset(offset).limit(limit)
    )
    return [OpportunityResponse.from_orm(o) for o in res.scalars().all()]


def _review_email(opp: Opportunity, poster: User, approved: bool, note: Optional[str]) -> tuple[str, str]:
    link = f"{settings.FRONTEND_URL}/opportunities/{opp.id}"
    if approved:
        subject = "OpportunityHub: your post was approved"
        body = (f"Hello {poster.full_name},\n\nAn admin approved \"{opp.title}\". "
                f"Students can now find it in Explore: {link}\n")
    else:
        subject = "OpportunityHub: your post was not approved"
        body = (f"Hello {poster.full_name},\n\nAn admin did not approve \"{opp.title}\".\n\n"
                f"Reason: {note}\n\nEdit the post in My postings to send it for review again: {link}\n")
    return subject, body


@router.post("/{opportunity_id}/review", response_model=OpportunityResponse)
async def review_post(
    opportunity_id: int,
    body: PostReviewDecision,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Approve (publish) or reject (with a reason) a post waiting for review. Each wait is decided once."""
    opp = await db.get(Opportunity, opportunity_id)
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    approve = body.decision == "approve"
    now = datetime.utcnow()
    values = {
        "review_status": (ReviewStatus.APPROVED if approve else ReviewStatus.REJECTED).value,
        "is_verified": approve,
        "review_note": None if approve else body.note,
        "reviewed_at": now,
    }
    # Only a post that is still pending changes: two admins or a double click give one decision.
    res = await db.execute(
        update(Opportunity)
        .where(Opportunity.id == opportunity_id, Opportunity.review_status == ReviewStatus.PENDING.value)
        .values(**values)
        .execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        await db.rollback()
        raise HTTPException(status_code=409, detail="This post is not waiting for review")
    await db.commit()
    await db.refresh(opp)
    logger.info("post_review.decided opportunity_id=%s decision=%s admin_id=%s",
                opp.id, body.decision, current_user.id)

    poster = await db.get(User, opp.created_by) if opp.created_by else None
    if poster:
        # The decision stands even if the email fails; the poster also sees it in My postings.
        subject, text = _review_email(opp, poster, approve, body.note)
        try:
            await asyncio.to_thread(email_service.send_email, poster.email, subject, text)
        except Exception as exc:
            logger.warning("post_review.email_failed opportunity_id=%s error=%s", opp.id, exc)
    return OpportunityResponse.from_orm(opp)


@router.post("/{opportunity_id}/moderate", response_model=OpportunityResponse)
async def moderate_crawled_listing(
    opportunity_id: int,
    body: CrawledModerationDecision,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Approve (verify and publish), hide (take down temporarily) or reject a crawled listing."""
    opp = await db.get(Opportunity, opportunity_id)
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    if opp.created_by is not None:
        raise HTTPException(status_code=409, detail="Only crawled listings can be moderated here")

    now = datetime.utcnow()
    if body.decision == "approve":
        opp.review_status = ReviewStatus.APPROVED.value
        opp.is_verified = True
        opp.review_note = None
    elif body.decision == "hide":
        opp.review_status = ReviewStatus.HIDDEN.value
        opp.is_verified = False
        opp.review_note = body.note
    else:
        opp.review_status = ReviewStatus.REJECTED.value
        opp.is_verified = False
        opp.review_note = body.note
    opp.reviewed_at = now
    opp.updated_at = now
    await db.commit()
    await db.refresh(opp)
    logger.info("crawled_moderation.decided opportunity_id=%s decision=%s admin_id=%s",
                opp.id, body.decision, current_user.id)
    return OpportunityResponse.from_orm(opp)


@router.get("/{opportunity_id}", response_model=OpportunityResponse)
async def get_opportunity(
    opportunity_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    res = await db.execute(select(Opportunity).where(Opportunity.id == opportunity_id))
    opp = res.scalars().first()
    # A post waiting for review looks like it does not exist, except to its poster and admins.
    if not opp or not can_see(opp, current_user):
        raise HTTPException(status_code=404, detail="Opportunity not found")

    bookmarked = False
    if current_user:
        bm_res = await db.execute(
            select(Bookmark).where(Bookmark.user_id == current_user.id, Bookmark.opportunity_id == opportunity_id)
        )
        bookmarked = bm_res.scalars().first() is not None

    return to_response(opp, current_user if can_score(current_user) else None, bookmarked)


@router.post("/{opportunity_id}/view")
async def record_view(
    opportunity_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """Count that someone opened this listing, once per 30 minutes per signed-in user
    (or, for visitors, per address), so views can't be inflated by repeating the call."""
    opp = await db.get(Opportunity, opportunity_id)
    if opp is None or not can_see(opp, current_user):
        raise HTTPException(status_code=404, detail="Opportunity not found")
    if not is_live(opp):
        return {"recorded": False}  # the poster or an admin previewing it is not a student view
    now = datetime.utcnow()
    if not current_user:
        ip = client_ip(request)
        if ANON_VIEWS_PER_LISTING.blocked((ip, opportunity_id)) or ANON_VIEWS_PER_IP.blocked(ip):
            return {"recorded": False}
        ANON_VIEWS_PER_LISTING.hit((ip, opportunity_id))
        ANON_VIEWS_PER_IP.hit(ip)
    else:
        recent = await db.execute(
            select(OpportunityView.id).where(
                OpportunityView.opportunity_id == opportunity_id,
                OpportunityView.user_id == current_user.id,
                OpportunityView.viewed_at >= now - timedelta(minutes=VIEW_DEDUPE_MINUTES),
            ).limit(1)
        )
        if recent.first():
            return {"recorded": False}
    db.add(OpportunityView(opportunity_id=opportunity_id, user_id=current_user.id if current_user else None, viewed_at=now))
    await db.commit()
    return {"recorded": True}


@router.post("", response_model=OpportunityResponse)
async def create_opportunity(
    opp_in: OpportunityCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(POSTER_ROLES)),
):
    new_opp = Opportunity(**opp_in.dict(), created_by=current_user.id)
    if current_user.role == UserRole.ADMIN:
        new_opp.is_verified = True
        new_opp.review_status = ReviewStatus.APPROVED.value
    else:
        # Teacher/staff posts stay hidden until an admin approves them (POST /{id}/review).
        new_opp.is_verified = False
        new_opp.review_status = ReviewStatus.PENDING.value
    db.add(new_opp)
    await db.commit()
    await db.refresh(new_opp)
    return OpportunityResponse.from_orm(new_opp)


@router.put("/{opportunity_id}", response_model=OpportunityResponse)
async def update_opportunity(
    opportunity_id: int,
    opp_in: OpportunityUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(POSTER_ROLES)),
):
    opp = await get_manageable_opportunity(db, opportunity_id, current_user)

    update_data = opp_in.dict(exclude_unset=True)
    if current_user.role != UserRole.ADMIN:
        # Verification is an admin moderation decision.
        update_data.pop("is_verified", None)
    for field, val in update_data.items():
        setattr(opp, field, val)
    if current_user.role != UserRole.ADMIN and update_data:
        # Any change by the poster is checked again, so an approved post can't be edited into something else.
        opp.review_status = ReviewStatus.PENDING.value
        opp.is_verified = False
        opp.review_note = None
        opp.reviewed_at = None
    opp.updated_at = datetime.utcnow()

    await db.commit()
    await db.refresh(opp)
    return OpportunityResponse.from_orm(opp)


@router.delete("/{opportunity_id}")
async def delete_opportunity(
    opportunity_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(POSTER_ROLES)),
):
    opp = await get_manageable_opportunity(db, opportunity_id, current_user)

    await db.delete(opp)
    await db.commit()
    return {"message": "Opportunity deleted successfully"}
