import enum
from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Enum, CheckConstraint, ForeignKey, UniqueConstraint
from app.core.database import Base


class ScraperStatus(str, enum.Enum):
    ACTIVE = "active"
    PAUSED = "paused"
    ERROR = "error"


class ScheduleMode(str, enum.Enum):
    SCHEDULED = "scheduled"  # the scheduler runs it every schedule_interval
    MANUAL = "manual"  # runs only when an admin clicks Retrieve


class RunTrigger(str, enum.Enum):
    SCHEDULED = "scheduled"
    MANUAL = "manual"


class ScraperSource(Base):
    __tablename__ = "scraper_sources"
    __table_args__ = (
        CheckConstraint("parser IN ('auto', 'rss', 'jsonld')", name="ck_scraper_sources_parser"),
        CheckConstraint("max_items >= 1", name="ck_scraper_sources_max_items"),
        CheckConstraint("items_scraped_total >= 0", name="ck_scraper_sources_items_scraped_total"),
        CheckConstraint("schedule_mode IN ('scheduled', 'manual')", name="ck_scraper_sources_schedule_mode"),
        # Listings and logs show the source by name, so two sources must not share one.
        UniqueConstraint("name", name="uq_scraper_sources_name"),
    )

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    target_url = Column(String, nullable=False)
    source_type = Column(String, default="job_platform", nullable=False)  # social_media, job_platform, scholarship_portal, university, government, web_rss
    platform_name = Column(String, default="Web Portal", nullable=False)  # Facebook, Telegram, LinkedIn, CamHR, BongThom, Jobify, Chevening, MEXT, etc.
    category = Column(String, nullable=False)
    location_type = Column(String, default="local", nullable=False)
    # Kept when the source is switched to manual, so switching back restores the frequency.
    schedule_interval = Column(String, default="Every 6 hours", nullable=False)
    schedule_mode = Column(String, default=ScheduleMode.SCHEDULED.value, server_default=ScheduleMode.MANUAL.value, nullable=False)
    description = Column(Text, nullable=True)
    last_run_at = Column(DateTime, nullable=True)
    status = Column(Enum(ScraperStatus), default=ScraperStatus.ACTIVE, nullable=False)
    items_scraped_total = Column(Integer, default=0)
    # How to read the target URL: "rss" (RSS/Atom feed), "jsonld" (schema.org JobPosting data),
    # or "auto" (feed if it looks like one, else JobPosting data).
    parser = Column(String, default="auto", nullable=False)
    # Optional regex for links on a listing page that lead to detail pages with JobPosting data.
    detail_link_pattern = Column(String, nullable=True)
    max_items = Column(Integer, default=20, nullable=False)


class ScraperLog(Base):
    __tablename__ = "scraper_logs"
    __table_args__ = (
        CheckConstraint("status IN ('SUCCESS', 'PARTIAL', 'ERROR')", name="ck_scraper_logs_status"),
        CheckConstraint("items_found >= 0 AND new_items >= 0 AND duplicates >= 0", name="ck_scraper_logs_counts"),
        CheckConstraint("triggered_by IN ('scheduled', 'manual')", name="ck_scraper_logs_triggered_by"),
    )

    id = Column(Integer, primary_key=True)
    source_name = Column(String, nullable=False)  # the name at the time of the run, for display
    # NULL when the source was deleted later.
    scraper_source_id = Column(
        Integer,
        ForeignKey("scraper_sources.id", ondelete="SET NULL", name="fk_scraper_logs_scraper_source_id"),
        nullable=True,
        index=True,
    )
    started_at = Column(DateTime, default=datetime.utcnow)
    finished_at = Column(DateTime, nullable=True)
    status = Column(String, default="SUCCESS")
    items_found = Column(Integer, default=0)
    new_items = Column(Integer, default=0)
    duplicates = Column(Integer, default=0)
    error_message = Column(Text, nullable=True)
    # What started the run: the scheduler or an admin's Retrieve click.
    triggered_by = Column(String, default=RunTrigger.MANUAL.value, server_default=RunTrigger.MANUAL.value, nullable=False)
