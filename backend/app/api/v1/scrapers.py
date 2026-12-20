from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import urljoin, urlparse
import re
import asyncio
import requests
from bs4 import BeautifulSoup
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func, update, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.api.v1.auth import require_role
from app.models.user import User, UserRole
from app.models.opportunity import Opportunity, OpportunityCategory, LocationType, WorkFormat
from app.models.scraper import ScraperSource, ScraperLog, ScraperStatus
from app.services.crawler import get_fetcher
from app.services.crawler.fetcher import (
    BlockedHost,
    FetchError,
    Fetcher,
    MAX_REDIRECTS,
    REDIRECT_STATUSES,
    validate_public_http_url,
)
from app.services.crawler.runner import is_running, run_source, validate_source_settings
from app.services.crawler.scheduler import STATE as SCHEDULER, next_run_at, parse_interval
from app.schemas.scraper import (
    ScraperSourceUpdate,
    ScraperSourceCreate,
    ScraperSourceResponse,
    ScraperLogResponse,
    ScraperHealthMetrics,
    ManualRetrieveRequest,
    ManualRetrievedItem,
    ManualRetrieveResponse,
    ScheduleStatus,
)

router = APIRouter()

CATEGORY_KEYWORDS = {
    "internship": ["intern", "internship", "trainee", "apprentice", "summer cohort"],
    "scholarship": ["scholarship", "fellowship", "grant", "chevening", "mext", "erasmus", "australia awards", "fully funded", "tuition"],
    "upskilling": ["bootcamp", "workshop", "training", "course", "seminar", "hackathon", "upskilling", "certificate"],
    "school_work": ["research assistant", "capstone", "lab assistant", "faculty", "academic", "thesis", "school work"],
    "job": ["developer", "engineer", "manager", "officer", "analyst", "designer", "career", "hiring", "full-time", "job"],
}

SOCIAL_PLATFORMS = {
    "facebook.com": ("social_media", "Facebook"),
    "fb.com": ("social_media", "Facebook"),
    "t.me": ("social_media", "Telegram"),
    "telegram.me": ("social_media", "Telegram"),
    "linkedin.com": ("social_media", "LinkedIn"),
    "x.com": ("social_media", "X (Twitter)"),
    "twitter.com": ("social_media", "X (Twitter)"),
    "instagram.com": ("social_media", "Instagram"),
    "youtube.com": ("social_media", "YouTube"),
}


def _infer_category(text: str, fallback: str = "job") -> str:
    lowered = text.lower()
    for cat, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in lowered for kw in keywords):
            return cat
    return fallback if fallback in CATEGORY_KEYWORDS else "job"


def _infer_platform(url: str, fallback_type: str, fallback_platform: str) -> tuple[str, str]:
    domain = urlparse(url).netloc.lower()
    for host, (s_type, p_name) in SOCIAL_PLATFORMS.items():
        if host in domain:
            return s_type, p_name
    if "camhr" in domain:
        return "job_platform", "CamHR"
    if "bongthom" in domain:
        return "job_platform", "BongThom"
    if "jobify" in domain:
        return "job_platform", "Jobify Cambodia"
    if "khmer24" in domain:
        return "job_platform", "Khmer24"
    if "chevening" in domain:
        return "scholarship_portal", "Chevening UK"
    if "emb-japan" in domain:
        return "scholarship_portal", "MEXT Japan"
    if "australiaawards" in domain:
        return "scholarship_portal", "Australia Awards"
    if "cadt.edu.kh" in domain:
        return "university", "CADT"
    if "rupp.edu.kh" in domain:
        return "university", "RUPP"
    if "itc.edu.kh" in domain:
        return "university", "ITC"
    if "moeys" in domain:
        return "government", "MoEYS Cambodia"
    return fallback_type, fallback_platform


def _fetch_html_metadata(url: str) -> dict:
    """Safely fetch page metadata with a short timeout and SSRF redirect checks; returns fallback dict on failure."""
    if settings.CRAWLER_OFFLINE:
        return {"ok": False, "reason": "Network access is disabled (CRAWLER_OFFLINE is set)"}
    headers = {
        "User-Agent": "Mozilla/5.0 (compatible; OpportunityHubBot/1.0; +https://opphub.kh)",
        "Accept-Language": "en-US,en;q=0.9",
    }
    max_bytes = 2_000_000
    current_url = url
    try:
        resp = None
        for _ in range(MAX_REDIRECTS + 1):
            validate_public_http_url(current_url)
            resp = requests.get(current_url, headers=headers, timeout=5, allow_redirects=False, stream=True)
            if resp.status_code in REDIRECT_STATUSES:
                location = resp.headers.get("Location")
                resp.close()
                if not location:
                    return {"ok": False, "reason": f"HTTP {resp.status_code} without Location"}
                current_url = urljoin(current_url, location)
                continue
            break
        else:
            return {"ok": False, "reason": "Too many redirects"}

        try:
            if resp.status_code >= 400:
                return {"ok": False, "reason": f"HTTP {resp.status_code}"}
            body = bytearray()
            for chunk in resp.iter_content(64 * 1024):
                body.extend(chunk)
                if len(body) > max_bytes:
                    break
            encoding = resp.encoding or resp.apparent_encoding or "utf-8"
            html = bytes(body).decode(encoding, errors="replace")
        finally:
            resp.close()

        if not html:
            return {"ok": False, "reason": "Empty response"}
        soup = BeautifulSoup(html, "html.parser")

        def _meta(prop: str, attr: str = "property") -> Optional[str]:
            tag = soup.find("meta", attrs={attr: prop})
            if tag and tag.get("content"):
                return str(tag["content"]).strip()
            return None

        title = _meta("og:title") or _meta("twitter:title", "name") or (soup.title.string.strip() if soup.title and soup.title.string else None)
        description = _meta("og:description") or _meta("description", "name") or _meta("twitter:description", "name")
        site_name = _meta("og:site_name")
        if not description:
            paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all("p")[:4]]
            description = " ".join(p for p in paragraphs if len(p) > 25)[:450] or None

        return {
            "ok": bool(title or description),
            "title": title,
            "description": description,
            "site_name": site_name,
        }
    except Exception as exc:
        return {"ok": False, "reason": str(exc)}


def _extract_skills(text: str) -> Optional[str]:
    known_skills = [
        "Python", "FastAPI", "Next.js", "React", "TypeScript", "JavaScript", "SQL",
        "PostgreSQL", "Flutter", "Dart", "Java", "Go", "Docker", "AWS", "Linux",
        "Machine Learning", "AI", "NLP", "IELTS", "Leadership", "Research", "Design",
        "Marketing", "Excel", "Project Management", "Cybersecurity",
    ]
    lowered = text.lower()
    matched = [s for s in known_skills if s.lower() in lowered]
    return ", ".join(matched[:6]) if matched else None


def _build_extracted_item(req: ManualRetrieveRequest, meta: dict) -> ManualRetrievedItem:
    parsed = urlparse(req.target_url)
    inferred_type, inferred_platform = _infer_platform(req.target_url, req.source_type, req.platform_name)
    slug = re.sub(r"[-_/]+", " ", parsed.path.strip("/")).strip()
    raw_snippet = (req.raw_content or "").strip()

    raw_title = meta.get("title")
    if not raw_title and raw_snippet:
        first_line = raw_snippet.splitlines()[0].strip()
        raw_title = first_line[:110]
    if not raw_title:
        raw_title = f"{inferred_platform} Opportunity: {slug.title()}" if slug else f"Centralized Listing from {inferred_platform}"

    raw_desc = meta.get("description") or raw_snippet
    if not raw_desc:
        raw_desc = (
            f"Opportunity retrieved manually from {inferred_platform} ({parsed.netloc or req.target_url}). "
            "Review eligibility details, deadlines, and application requirements via the original source link."
        )

    combined_text = f"{raw_title} {raw_desc} {req.target_url}"
    category = req.category if req.category and req.category != "auto" else _infer_category(combined_text)
    organization = meta.get("site_name") or inferred_platform or parsed.netloc or "External Source"
    location_type = req.location_type or ("international" if any(k in combined_text.lower() for k in ["uk", "japan", "australia", "singapore", "erasmus", "overseas", "remote"]) else "local")
    country = "Cambodia" if location_type == "local" else "International"
    province_city = "Phnom Penh" if location_type == "local" else "Global"

    return ManualRetrievedItem(
        title=raw_title[:160],
        organization=organization[:120],
        category=category,
        location_type=location_type,
        country=country,
        province_city=province_city,
        work_format="remote" if "remote" in combined_text.lower() else ("hybrid" if "hybrid" in combined_text.lower() else "on_site"),
        description=raw_desc[:1200],
        skills=_extract_skills(combined_text),
        salary_or_funding="Fully Funded" if category == "scholarship" and "fully funded" in combined_text.lower() else None,
        source_url=req.target_url,
        source_name=f"{inferred_platform} ({inferred_type.replace('_', ' ').title()})",
        is_verified=True,
    )


async def _check_duplicate(db: AsyncSession, title: str, source_url: str) -> Optional[Opportunity]:
    res = await db.execute(
        select(Opportunity).where(
            or_(
                Opportunity.source_url == source_url,
                func.lower(Opportunity.title) == title.strip().lower(),
            )
        )
    )
    return res.scalars().first()


async def ensure_name_free(db: AsyncSession, name: str, source_id: int | None = None) -> None:
    """Source names are unique (uq_scraper_sources_name): say so clearly instead of failing on insert."""
    query = select(ScraperSource.id).where(ScraperSource.name == name)
    if source_id is not None:
        query = query.where(ScraperSource.id != source_id)
    if (await db.execute(query)).first():
        raise HTTPException(status_code=409, detail=f"A scraper source named '{name}' already exists")


def check_schedule(mode: str, interval: str) -> None:
    """A scheduled source needs a frequency the scheduler can read; a manual one keeps any text."""
    if mode == "scheduled" and parse_interval(interval) is None:
        raise HTTPException(
            status_code=422,
            detail="Choose how often to retrieve this source, e.g. 'Every 6 hours', 'Daily' or 'Weekly'",
        )


def source_response(src: ScraperSource, now: datetime, runs: int = 0, ok: int = 0) -> ScraperSourceResponse:
    resp = ScraperSourceResponse.model_validate(src)
    resp.next_run_at = next_run_at(src, now)
    resp.runs = runs
    resp.success_rate = round(100 * ok / runs, 1) if runs else None
    return resp


@router.get("/schedule", response_model=ScheduleStatus)
async def get_schedule_status(current_user: User = Depends(require_role([UserRole.ADMIN]))):
    """Whether this server runs scheduled sources by itself. If not, only Retrieve runs them."""
    return ScheduleStatus(
        enabled=SCHEDULER.enabled, check_minutes=SCHEDULER.check_minutes, last_check_at=SCHEDULER.last_check_at
    )


@router.get("/sources", response_model=List[ScraperSourceResponse])
async def list_scraper_sources(
    category: Optional[str] = None,
    source_type: Optional[str] = None,
    q: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    query = select(ScraperSource)
    if category and category != "all":
        query = query.where(ScraperSource.category == category)
    if source_type and source_type != "all":
        query = query.where(ScraperSource.source_type == source_type)
    if q:
        query = query.where(ScraperSource.name.ilike(f"%{q}%"))
    res = await db.execute(query.order_by(ScraperSource.id.asc()))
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
    now = datetime.utcnow()
    return [source_response(src, now, runs.get(src.id, 0), ok.get(src.id, 0)) for src in sources]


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
    check_schedule(source_in.schedule_mode, source_in.schedule_interval)
    await ensure_name_free(db, source_in.name)
    source = ScraperSource(
        name=source_in.name,
        target_url=source_in.target_url,
        source_type=source_in.source_type,
        platform_name=source_in.platform_name,
        description=source_in.description,
        category=source_in.category,
        location_type=source_in.location_type,
        schedule_interval=source_in.schedule_interval,
        schedule_mode=source_in.schedule_mode,
        parser=source_in.parser,
        detail_link_pattern=source_in.detail_link_pattern or None,
        max_items=source_in.max_items,
        status=ScraperStatus.ACTIVE,
        items_scraped_total=0,
    )
    db.add(source)
    await db.commit()
    await db.refresh(source)
    return source_response(source, datetime.utcnow())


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
    if changes.get("schedule_mode") is None:
        changes.pop("schedule_mode", None)  # null means "leave it" (the column is NOT NULL)
    if changes.get("schedule_interval") is None:
        changes.pop("schedule_interval", None)
    check_schedule(changes.get("schedule_mode", source.schedule_mode), changes.get("schedule_interval", source.schedule_interval))
    if "name" in changes:
        await ensure_name_free(db, changes["name"], source.id)
    if "detail_link_pattern" in changes:
        changes["detail_link_pattern"] = changes["detail_link_pattern"] or None  # "" clears it
    for key, value in changes.items():
        setattr(source, key, value)
    await db.commit()
    await db.refresh(source)
    return source_response(source, datetime.utcnow())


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


@router.post("/retrieve-manual", response_model=ManualRetrieveResponse)
async def retrieve_source_manually(
    req: ManualRetrieveRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Manually retrieve an opportunity from a social media link, job platform, or portal URL."""
    try:
        await asyncio.to_thread(validate_public_http_url, req.target_url)
    except (ValueError, BlockedHost) as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except FetchError as exc:
        meta = {"ok": False, "reason": str(exc)}
    else:
        meta = await asyncio.to_thread(_fetch_html_metadata, req.target_url)
    extracted = _build_extracted_item(req, meta)
    fetch_status = "live_extracted" if meta.get("ok") else "metadata_fallback"
    existing = await _check_duplicate(db, extracted.title, extracted.source_url)

    published_id = None
    now = datetime.utcnow()
    if req.auto_publish and not existing:
        cat_enum = OpportunityCategory(extracted.category)
        loc_enum = LocationType(extracted.location_type)
        fmt_enum = WorkFormat(extracted.work_format)
        new_opp = Opportunity(
            title=extracted.title,
            organization=extracted.organization,
            category=cat_enum,
            location_type=loc_enum,
            country=extracted.country,
            province_city=extracted.province_city,
            work_format=fmt_enum,
            description=extracted.description,
            skills=extracted.skills,
            salary_or_funding=extracted.salary_or_funding,
            deadline=now + timedelta(days=30),
            source_url=extracted.source_url,
            source_name=extracted.source_name,
            is_verified=True,
        )
        db.add(new_opp)
        await db.flush()
        published_id = new_opp.id

        log = ScraperLog(
            source_name=f"Manual Retrieve • {extracted.source_name}",
            started_at=now,
            finished_at=now,
            status="SUCCESS",
            items_found=1,
            new_items=1,
            duplicates=0,
        )
        db.add(log)

        if req.source_id:
            src_res = await db.execute(select(ScraperSource).where(ScraperSource.id == req.source_id))
            src = src_res.scalars().first()
            if src:
                src.last_run_at = now
                src.items_scraped_total += 1

        await db.commit()

    return ManualRetrieveResponse(
        fetch_status=fetch_status,
        message=(
            "Live metadata extracted from target URL."
            if fetch_status == "live_extracted"
            else "Target portal restricted direct HTML scraping; generated structured draft from URL & source content."
        ),
        extracted=extracted,
        published_opportunity_id=published_id,
        is_duplicate=existing is not None,
    )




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
    if is_running(source.id):
        # A scheduled run is crawling it now; a second crawl would only hit the site twice.
        raise HTTPException(status_code=409, detail="This source is already being retrieved. Try again in a minute.")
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
