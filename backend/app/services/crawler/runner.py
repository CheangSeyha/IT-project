"""Run a crawler source: fetch (in a worker thread), normalize, deduplicate, save, log."""
from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass, field
from datetime import datetime
from typing import Optional

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.opportunity import Opportunity
from app.models.scraper import RunTrigger, ScraperLog, ScraperSource, ScraperStatus
from app.services.crawler.fetcher import Fetcher, FetchError
from app.services.crawler.normalize import Listing, SourceConfig, dedupe_key, from_feed_item, from_job_posting
from app.services.crawler.parsers import extract_job_postings, extract_links, looks_like_feed, parse_feed

log = logging.getLogger(__name__)
PARSERS = {"auto", "rss", "jsonld"}
MAX_ITEMS_LIMIT = 100

# Fields a re-crawl may refresh on a listing this source already created.
REFRESHABLE = ("description", "deadline", "province_city", "country", "skills", "salary_or_funding", "education_level")


class CrawlError(Exception):
    pass


@dataclass
class CrawlResult:
    listings: list[Listing] = field(default_factory=list)
    page_errors: list[str] = field(default_factory=list)  # detail pages that failed (the run still continues)


def config_of(source: ScraperSource) -> SourceConfig:
    return SourceConfig(
        id=source.id, name=source.name, target_url=source.target_url, category=source.category,
        location_type=source.location_type, parser=source.parser or "auto",
        detail_link_pattern=source.detail_link_pattern, max_items=min(source.max_items or 20, MAX_ITEMS_LIMIT),
    )


def crawl(source: SourceConfig, fetcher: Fetcher) -> CrawlResult:
    """Blocking: fetch the target (and detail pages) and return normalized listings."""
    page = fetcher.get(source.target_url)
    result = CrawlResult()
    use_feed = source.parser == "rss" or (source.parser == "auto" and looks_like_feed(page.text, page.content_type))

    if use_feed:
        try:
            items = parse_feed(page.text)
        except ValueError as exc:
            raise CrawlError(str(exc)) from exc
        result.listings = [l for l in (from_feed_item(i, source) for i in items[: source.max_items]) if l]
        return result

    postings = extract_job_postings(page.text)
    result.listings = [l for l in (from_job_posting(j, page.url, source) for j in postings[: source.max_items]) if l]

    links: list[str] = []
    if source.detail_link_pattern:
        links = extract_links(page.text, page.url, source.detail_link_pattern)
        for url in links[: max(0, source.max_items - len(result.listings))]:
            try:
                detail = fetcher.get(url)
            except FetchError as exc:
                result.page_errors.append(str(exc))
                continue
            found = [l for l in (from_job_posting(j, detail.url, source) for j in extract_job_postings(detail.text)) if l]
            if found:
                result.listings.append(found[0])
            else:
                result.page_errors.append(f"No JobPosting data on {url}")

    if not result.listings and not postings and not links:
        hint = " (no links matched the detail link pattern)" if source.detail_link_pattern else ""
        raise CrawlError(f"No RSS/Atom items or schema.org JobPosting data found at {source.target_url}{hint}")
    return result


async def save_listings(db: AsyncSession, source: SourceConfig, listings: list[Listing]) -> tuple[int, int]:
    """Insert new listings; skip duplicates (refreshing ones this source made). Returns (new, duplicates)."""
    urls = {item.source_url for item in listings}
    keys = {dedupe_key(item.title, item.organization) for item in listings}
    rows = []
    if listings:
        # Only the rows that could match this batch, found through indexes (not the whole table).
        rows = (await db.execute(
            select(Opportunity).where(or_(Opportunity.source_url.in_(urls), Opportunity.dedupe_key.in_(keys)))
        )).scalars().all()
    by_url = {o.source_url: o for o in rows}
    by_key = {o.dedupe_key: o for o in rows}
    new = duplicates = 0
    for item in listings:
        key = dedupe_key(item.title, item.organization)
        match = by_url.get(item.source_url) or by_key.get(key)
        if match:
            duplicates += 1
            if match.scraper_source_id == source.id and match.created_by is None:
                for name in REFRESHABLE:
                    value = getattr(item, name)
                    if value is not None:
                        setattr(match, name, value)
                match.updated_at = datetime.utcnow()
            continue
        opp = Opportunity(**item.columns(), is_verified=False, created_by=None)
        db.add(opp)
        by_url[item.source_url] = by_key[key] = opp
        new += 1
    return new, duplicates


_locks: dict[int, asyncio.Lock] = {}


def is_running(source_id: int) -> bool:
    """A crawl of this source is in progress in this process (scheduled or manual)."""
    lock = _locks.get(source_id)
    return lock is not None and lock.locked()


async def run_source(
    db: AsyncSession, source: ScraperSource, fetcher: Fetcher, triggered_by: RunTrigger = RunTrigger.MANUAL
) -> ScraperLog:
    """Crawl one source now and record the outcome. One run per source at a time."""
    lock = _locks.setdefault(source.id, asyncio.Lock())
    async with lock:
        cfg = config_of(source)
        started = datetime.utcnow()
        entry = ScraperLog(
            source_name=source.name, scraper_source_id=source.id, started_at=started, triggered_by=triggered_by.value
        )
        try:
            result = await asyncio.to_thread(crawl, cfg, fetcher)
            new, duplicates = await save_listings(db, cfg, result.listings)
            entry.items_found, entry.new_items, entry.duplicates = len(result.listings), new, duplicates
            if result.page_errors:
                entry.status = "PARTIAL"
                entry.error_message = f"{len(result.page_errors)} page(s) failed, e.g. {result.page_errors[0]}"[:1000]
            else:
                entry.status = "SUCCESS"
            source.items_scraped_total = (source.items_scraped_total or 0) + new
            if source.status == ScraperStatus.ERROR:
                source.status = ScraperStatus.ACTIVE
        except (FetchError, CrawlError) as exc:
            entry.status, entry.error_message = "ERROR", str(exc)[:1000]
            source.status = ScraperStatus.ERROR
        except Exception as exc:  # a bug, not a site problem: still log it instead of losing the run
            log.exception("Crawler run failed for source %s", source.id)
            entry.status, entry.error_message = "ERROR", f"Unexpected error: {type(exc).__name__}: {exc}"[:1000]
            source.status = ScraperStatus.ERROR
        entry.finished_at = datetime.utcnow()
        source.last_run_at = entry.finished_at
        db.add(entry)
        try:
            await db.commit()
        except IntegrityError:
            # Another crawl saved one of these listings at the same moment (unique source_url).
            # Nothing from this run was saved; record that honestly instead of failing the request.
            await db.rollback()
            await db.refresh(source)
            entry = ScraperLog(
                source_name=source.name, scraper_source_id=source.id, started_at=started, finished_at=datetime.utcnow(),
                status="ERROR", triggered_by=triggered_by.value,
                error_message="Another crawl saved the same listings at the same time; nothing was saved. Run again.",
            )
            source.last_run_at = entry.finished_at
            db.add(entry)
            await db.commit()
        await db.refresh(entry)
        return entry


def validate_source_settings(target_url: str, parser: str, detail_link_pattern: Optional[str], max_items: int) -> None:
    """Raise ValueError with a readable message for settings that can never work."""
    import re
    if not target_url.startswith(("http://", "https://")):
        raise ValueError("Target URL must start with http:// or https://")
    if parser not in PARSERS:
        raise ValueError(f"Parser must be one of: {', '.join(sorted(PARSERS))}")
    if detail_link_pattern:
        try:
            re.compile(detail_link_pattern)
        except re.error as exc:
            raise ValueError(f"Detail link pattern is not a valid regular expression: {exc}") from exc
    if not 1 <= max_items <= MAX_ITEMS_LIMIT:
        raise ValueError(f"Max items must be between 1 and {MAX_ITEMS_LIMIT}")
