from datetime import datetime
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.api.v1.auth import require_role
from app.models.user import User, UserRole
from app.models.opportunity import Opportunity
from app.models.scraper import ScraperSource, ScraperLog, ScraperStatus
from app.services.crawler import get_fetcher
from app.services.crawler.fetcher import Fetcher
from app.services.crawler.runner import run_source, validate_source_settings
from app.schemas.scraper import (
    ScraperSourceUpdate,
    ScraperSourceCreate,
    ScraperSourceResponse,
    ScraperLogResponse,
    ScraperHealthMetrics,
)

router = APIRouter()


async def ensure_name_free(db: AsyncSession, name: str, source_id: int | None = None) -> None:
    """Source names are unique (uq_scraper_sources_name): say so clearly instead of failing on insert."""
    query = select(ScraperSource.id).where(ScraperSource.name == name)
    if source_id is not None:
        query = query.where(ScraperSource.id != source_id)
    if (await db.execute(query)).first():
        raise HTTPException(status_code=409, detail=f"A scraper source named '{name}' already exists")


@router.get("/sources", response_model=List[ScraperSourceResponse])
async def list_scraper_sources(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    res = await db.execute(select(ScraperSource).order_by(ScraperSource.id.asc()))
    sources = res.scalars().all()
    # Counted by source id, so renaming a source keeps its history.
    runs = dict((await db.execute(
        select(ScraperLog.scraper_source_id, func.count(ScraperLog.id)).group_by(ScraperLog.scraper_source_id)
    )).all())
    ok = dict((await db.execute(
        select(ScraperLog.scraper_source_id, func.count(ScraperLog.id))
        .where(ScraperLog.status == "SUCCESS")
        .group_by(ScraperLog.scraper_source_id)
    )).all())
    out = []
    for src in sources:
        resp = ScraperSourceResponse.model_validate(src)
        resp.runs = runs.get(src.id, 0)
        resp.success_rate = round(100 * ok.get(src.id, 0) / resp.runs, 1) if resp.runs else None
        out.append(resp)
    return out


@router.post("/sources", response_model=ScraperSourceResponse)
async def create_scraper_source(
    source_in: ScraperSourceCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    try:
        validate_source_settings(source_in.target_url, source_in.parser, source_in.detail_link_pattern, source_in.max_items)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    await ensure_name_free(db, source_in.name)
    source = ScraperSource(
        name=source_in.name,
        target_url=source_in.target_url,
        category=source_in.category,
        location_type=source_in.location_type,
        schedule_interval=source_in.schedule_interval,
        parser=source_in.parser,
        detail_link_pattern=source_in.detail_link_pattern or None,
        max_items=source_in.max_items,
        status=ScraperStatus.ACTIVE,
        items_scraped_total=0,
    )
    db.add(source)
    await db.commit()
    await db.refresh(source)
    return source


@router.put("/sources/{source_id}", response_model=ScraperSourceResponse)
async def update_scraper_source(
    source_id: int,
    source_in: ScraperSourceUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    source = await db.get(ScraperSource, source_id)
    if not source:
        raise HTTPException(status_code=404, detail="Scraper source not found")
    changes = source_in.model_dump(exclude_unset=True)
    merged = {k: changes.get(k, getattr(source, k)) for k in ("target_url", "parser", "detail_link_pattern", "max_items")}
    try:
        validate_source_settings(merged["target_url"], merged["parser"], merged["detail_link_pattern"], merged["max_items"])
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    if "name" in changes:
        await ensure_name_free(db, changes["name"], source.id)
    if "detail_link_pattern" in changes:
        changes["detail_link_pattern"] = changes["detail_link_pattern"] or None  # "" clears it
    for key, value in changes.items():
        setattr(source, key, value)
    await db.commit()
    await db.refresh(source)
    return source


@router.delete("/sources/{source_id}")
async def delete_scraper_source(
    source_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    res = await db.execute(select(ScraperSource).where(ScraperSource.id == source_id))
    source = res.scalars().first()
    if not source:
        raise HTTPException(status_code=404, detail="Scraper source not found")
    # Keep its listings and logs, unlinked. PostgreSQL does this through ON DELETE SET NULL;
    # SQLite does not apply it, and could give the next new source this id.
    await db.execute(update(Opportunity).where(Opportunity.scraper_source_id == source.id).values(scraper_source_id=None))
    await db.execute(update(ScraperLog).where(ScraperLog.scraper_source_id == source.id).values(scraper_source_id=None))
    await db.delete(source)
    await db.commit()
    return {"message": "Scraper source deleted"}


@router.post("/sources/{source_id}/run", response_model=ScraperLogResponse)
async def trigger_scraper(
    source_id: int,
    db: AsyncSession = Depends(get_db),
    fetcher: Fetcher = Depends(get_fetcher),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Crawl this source now. The log says what really happened, including errors."""
    res = await db.execute(select(ScraperSource).where(ScraperSource.id == source_id))
    source = res.scalars().first()
    if not source:
        raise HTTPException(status_code=404, detail="Scraper source not found")
    return await run_source(db, source, fetcher)


@router.get("/logs", response_model=List[ScraperLogResponse])
async def list_scraper_logs(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    res = await db.execute(select(ScraperLog).order_by(ScraperLog.started_at.desc()).limit(20))
    return res.scalars().all()


@router.get("/health-metrics", response_model=ScraperHealthMetrics)
async def get_scraper_health(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    total_sources_res = await db.execute(select(func.count(ScraperSource.id)))
    total_sources = total_sources_res.scalar_one()

    active_sources_res = await db.execute(
        select(func.count(ScraperSource.id)).where(ScraperSource.status == ScraperStatus.ACTIVE)
    )
    active_sources = active_sources_res.scalar_one()

    total_scraped_res = await db.execute(select(func.sum(ScraperSource.items_scraped_total)))
    total_items = total_scraped_res.scalar_one() or 0

    logs_res = await db.execute(select(ScraperLog).order_by(ScraperLog.started_at.desc()).limit(5))
    recent_logs = logs_res.scalars().all()

    last_time = recent_logs[0].started_at if recent_logs else None

    return ScraperHealthMetrics(
        total_sources=total_sources,
        active_sources=active_sources,
        total_items_scraped=total_items,
        last_crawl_time=last_time,
        recent_logs=recent_logs,
    )
