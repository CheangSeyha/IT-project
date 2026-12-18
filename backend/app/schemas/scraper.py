from datetime import datetime
from typing import Literal, Optional, List
from pydantic import BaseModel
from app.models.scraper import ScraperStatus


class ScraperSourceCreate(BaseModel):
    name: str
    target_url: str
    source_type: str = "job_platform"
    platform_name: str = "Web Portal"
    category: str
    location_type: str = "local"
    schedule_interval: str = "Every 6 hours"
    # scheduled: the crawler runs it every schedule_interval; manual: only the Retrieve button runs it.
    schedule_mode: Literal["scheduled", "manual"] = "scheduled"
    description: Optional[str] = None
    parser: str = "auto"  # auto | rss | jsonld
    detail_link_pattern: Optional[str] = None
    max_items: int = 20


class ScraperSourceUpdate(BaseModel):
    name: Optional[str] = None
    target_url: Optional[str] = None
    source_type: Optional[str] = None
    platform_name: Optional[str] = None
    category: Optional[str] = None
    location_type: Optional[str] = None
    schedule_interval: Optional[str] = None
    schedule_mode: Optional[Literal["scheduled", "manual"]] = None
    description: Optional[str] = None
    parser: Optional[str] = None
    detail_link_pattern: Optional[str] = None
    max_items: Optional[int] = None
    status: Optional[ScraperStatus] = None


class ScraperSourceResponse(BaseModel):
    id: int
    name: str
    target_url: str
    source_type: str = "job_platform"
    platform_name: str = "Web Portal"
    category: str
    location_type: str
    schedule_interval: str
    schedule_mode: str = "scheduled"
    next_run_at: Optional[datetime] = None  # None: the scheduler will not run it (manual or paused)
    description: Optional[str] = None
    last_run_at: Optional[datetime] = None
    status: ScraperStatus
    items_scraped_total: int
    parser: str = "auto"
    detail_link_pattern: Optional[str] = None
    max_items: int = 20
    runs: int = 0
    success_rate: Optional[float] = None  # % of logged runs that succeeded; None before the first run

    class Config:
        from_attributes = True


class ManualRetrieveRequest(BaseModel):
    target_url: str
    source_type: str = "social_media"
    platform_name: str = "Web Portal"
    category: Optional[str] = None
    location_type: str = "local"
    raw_content: Optional[str] = None
    auto_publish: bool = False
    source_id: Optional[int] = None


class ManualRetrievedItem(BaseModel):
    title: str
    organization: str
    category: str
    location_type: str
    country: str
    province_city: Optional[str] = None
    work_format: str = "on_site"
    description: str
    skills: Optional[str] = None
    salary_or_funding: Optional[str] = None
    source_url: str
    source_name: str
    is_verified: bool = True


class ManualRetrieveResponse(BaseModel):
    fetch_status: str
    message: str
    extracted: ManualRetrievedItem
    published_opportunity_id: Optional[int] = None
    is_duplicate: bool = False


class ScraperLogResponse(BaseModel):
    id: int
    source_name: str
    started_at: datetime
    finished_at: Optional[datetime] = None
    status: str
    items_found: int
    new_items: int
    duplicates: int
    error_message: Optional[str] = None
    triggered_by: str = "manual"  # scheduled | manual

    class Config:
        from_attributes = True


class ScheduleStatus(BaseModel):
    """Whether automatic retrieval runs on this server (CRAWLER_SCHEDULE_ENABLED)."""
    enabled: bool
    check_minutes: int
    last_check_at: Optional[datetime] = None


class ScraperHealthMetrics(BaseModel):
    total_sources: int
    active_sources: int
    total_items_scraped: int
    last_crawl_time: Optional[datetime] = None
    recent_logs: List[ScraperLogResponse]
