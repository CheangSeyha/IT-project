"""Run scheduled sources when their schedule_interval says they are due.

The admin picks per source: schedule_mode 'scheduled' (this loop runs it) or 'manual' (only the
Retrieve button runs it). The loop runs inside the API process, so it assumes one backend instance.
"""
from __future__ import annotations

import asyncio
import logging
import re
from datetime import datetime, timedelta
from dataclasses import dataclass
from typing import Optional

from sqlalchemy import select

from app.models.scraper import RunTrigger, ScheduleMode, ScraperSource, ScraperStatus
from app.services.crawler.fetcher import Fetcher
from app.services.crawler.runner import run_source

log = logging.getLogger(__name__)


def parse_interval(text: Optional[str]) -> Optional[timedelta]:
    """'Every 6 hours', 'Hourly', 'Daily', 'Weekly', 'Every 2 days'. None = manual runs only."""
    t = (text or "").strip().lower()
    named = {"hourly": timedelta(hours=1), "daily": timedelta(days=1), "weekly": timedelta(weeks=1)}
    if t in named:
        return named[t]
    m = re.fullmatch(r"every\s+(\d+)\s+(minute|hour|day|week)s?", t)
    if not m:
        return None
    n, unit = int(m.group(1)), m.group(2)
    if n <= 0:
        return None
    delta = {"minute": timedelta(minutes=n), "hour": timedelta(hours=n), "day": timedelta(days=n), "week": timedelta(weeks=n)}[unit]
    return max(delta, timedelta(minutes=15))  # never hammer a site


@dataclass
class SchedulerState:
    """What GET /scrapers/schedule reports, so the admin page can say if automatic runs happen."""
    enabled: bool = False
    check_minutes: int = 0
    last_check_at: Optional[datetime] = None


STATE = SchedulerState()


def next_run_at(source: ScraperSource, now: datetime) -> Optional[datetime]:
    """When the scheduler will next run this source; None if it never will (manual or paused).
    A source that never ran, or is overdue, is due now (the next check picks it up)."""
    if source.schedule_mode != ScheduleMode.SCHEDULED.value or source.status == ScraperStatus.PAUSED:
        return None
    interval = parse_interval(source.schedule_interval)
    if interval is None:
        return None
    if source.last_run_at is None:
        return now
    return max(source.last_run_at + interval, now)


def is_due(source: ScraperSource, now: datetime) -> bool:
    due = next_run_at(source, now)
    return due is not None and due <= now


async def run_due_sources(session_maker, fetcher: Fetcher, now: Optional[datetime] = None) -> int:
    """Crawl every due source once, one after another. Returns how many ran."""
    now = now or datetime.utcnow()
    async with session_maker() as db:
        sources = (await db.execute(select(ScraperSource).order_by(ScraperSource.id))).scalars().all()
        due = [s for s in sources if is_due(s, now)]
        for source in due:
            entry = await run_source(db, source, fetcher, triggered_by=RunTrigger.SCHEDULED)
            log.info("Scheduled crawl of %s: %s (%s new)", source.name, entry.status, entry.new_items)
        return len(due)


async def scheduler_loop(session_maker, fetcher: Fetcher, check_minutes: int) -> None:
    STATE.enabled, STATE.check_minutes = True, check_minutes
    while True:
        STATE.last_check_at = datetime.utcnow()
        try:
            await run_due_sources(session_maker, fetcher)
        except Exception:
            log.exception("Crawler scheduler pass failed; trying again next time")
        await asyncio.sleep(check_minutes * 60)
