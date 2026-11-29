from datetime import datetime, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.api.v1.auth import get_current_user, require_role
from app.models.user import User, UserRole
from app.models.opportunity import Opportunity, OpportunityCategory, LocationType, WorkFormat
from app.models.tracking import Bookmark
from app.services.matching import HIGH_MATCH_THRESHOLD, can_score, education_levels, score_opportunity, user_level
from app.schemas.opportunity import (
    MatchDetails,
    OpportunityCreate,
    OpportunityUpdate,
    OpportunityResponse,
    OpportunityListResponse,
)

router = APIRouter()
POSTER_ROLES = [UserRole.TEACHER, UserRole.STAFF, UserRole.ADMIN]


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


@router.get("", response_model=OpportunityListResponse)
async def list_opportunities(
    q: Optional[str] = Query(None, description="Search keyword in title, company, description, or skills"),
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
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    query = select(Opportunity)
    conditions = []

    if q:
        search_filter = or_(
            Opportunity.title.ilike(f"%{q}%"),
            Opportunity.organization.ilike(f"%{q}%"),
            Opportunity.description.ilike(f"%{q}%"),
            Opportunity.skills.ilike(f"%{q}%"),
        )
        conditions.append(search_filter)

    if category:
        conditions.append(Opportunity.category == category)
    if location_type:
        conditions.append(Opportunity.location_type == location_type)
    if province_city:
        conditions.append(Opportunity.province_city.ilike(f"%{province_city}%"))
    if country:
        conditions.append(Opportunity.country.ilike(f"%{country}%"))
    if work_format:
        conditions.append(Opportunity.work_format == work_format)
    if visa_sponsorship is not None:
        conditions.append(Opportunity.visa_sponsorship == visa_sponsorship)
    if is_verified is not None:
        conditions.append(Opportunity.is_verified == is_verified)
    if field_of_study:
        conditions.append(Opportunity.field_of_study.ilike(f"%{field_of_study}%"))
    if closing_soon:
        now = datetime.utcnow()
        conditions.append(
            and_(Opportunity.deadline.isnot(None), Opportunity.deadline >= now, Opportunity.deadline <= now + timedelta(days=14))
        )

    if conditions:
        query = query.where(and_(*conditions))

    wanted_level = None
    if education_level:
        wanted_level = user_level(education_level)
        if wanted_level is None:
            raise HTTPException(status_code=422, detail=f"Unknown education level: {education_level}")

    scorer = current_user if can_score(current_user) else None
    query = query.order_by(Opportunity.created_at.desc(), Opportunity.id.desc())

    if wanted_level is not None or min_match is not None:
        # Education text and match scores are worked out in Python, so filter before paginating
        # to keep `total` and the pages correct.
        rows = (await db.execute(query)).scalars().all()
        if wanted_level is not None:
            rows = [o for o in rows if (lvls := education_levels(o.education_level)) is None or wanted_level in lvls]
        scored = [(o, score_opportunity(scorer, o)) if scorer else (o, None) for o in rows]
        if min_match is not None:
            scored = [(o, m) for o, m in scored if m is not None and m.score >= min_match]
        total = len(scored)
        opportunities = [o for o, _ in scored[(page - 1) * page_size: page * page_size]]
    else:
        total = (await db.execute(select(func.count()).select_from(query.subquery()))).scalar_one()
        res = await db.execute(query.offset((page - 1) * page_size).limit(page_size))
        opportunities = res.scalars().all()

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
    )


@router.get("/counts")
async def get_opportunity_counts(
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Opportunity.category, func.count(Opportunity.id)).group_by(Opportunity.category))
    counts = {row[0].value: row[1] for row in res.all()}
    total = sum(counts.values())
    counts["all"] = total
    return counts


@router.get("/mine", response_model=List[OpportunityResponse])
async def list_my_opportunities(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(POSTER_ROLES)),
):
    res = await db.execute(
        select(Opportunity)
        .where(Opportunity.created_by == current_user.id)
        .order_by(Opportunity.created_at.desc(), Opportunity.id.desc())
    )
    return [OpportunityResponse.from_orm(o) for o in res.scalars().all()]


@router.get("/{opportunity_id}", response_model=OpportunityResponse)
async def get_opportunity(
    opportunity_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    res = await db.execute(select(Opportunity).where(Opportunity.id == opportunity_id))
    opp = res.scalars().first()
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")

    bookmarked = False
    if current_user:
        bm_res = await db.execute(
            select(Bookmark).where(Bookmark.user_id == current_user.id, Bookmark.opportunity_id == opportunity_id)
        )
        bookmarked = bm_res.scalars().first() is not None

    return to_response(opp, current_user if can_score(current_user) else None, bookmarked)


@router.post("", response_model=OpportunityResponse)
async def create_opportunity(
    opp_in: OpportunityCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(POSTER_ROLES)),
):
    # Only trusted roles can post, so their listings are verified by default.
    new_opp = Opportunity(**opp_in.dict(), created_by=current_user.id)
    new_opp.is_verified = True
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
