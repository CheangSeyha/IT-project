import enum
import re
import unicodedata
from datetime import datetime
from sqlalchemy import CheckConstraint, Column, Integer, String, Text, DateTime, Boolean, Enum, ForeignKey, Index, event, text
from app.core.database import Base


class OpportunityCategory(str, enum.Enum):
    JOB = "job"
    INTERNSHIP = "internship"
    UPSKILLING = "upskilling"
    SCHOLARSHIP = "scholarship"
    SCHOOL_WORK = "school_work"


class LocationType(str, enum.Enum):
    LOCAL = "local"
    INTERNATIONAL = "international"


class WorkFormat(str, enum.Enum):
    ON_SITE = "on_site"
    REMOTE = "remote"
    HYBRID = "hybrid"


class ReviewStatus(str, enum.Enum):
    """Admin review state. Only APPROVED listings reach students and the public."""
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    HIDDEN = "hidden"  # crawled listing taken down by an admin; can be approved again later


def dedupe_key(title: str, organization: str) -> str:
    """Same listing from two sources: same words in title and organization, ignoring case/punctuation."""
    def norm(s: str) -> str:
        s = unicodedata.normalize("NFKC", s or "").lower()
        return " ".join(re.findall(r"\w+", s))
    return f"{norm(title)}|{norm(organization)}"


class Opportunity(Base):
    __tablename__ = "opportunities"
    # A crawled listing (created_by IS NULL) is saved once per URL, even if two crawls race.
    # Staff posts are left out: they may share a placeholder URL.
    __table_args__ = (
        Index(
            "uq_opportunities_crawled_source_url", "source_url", unique=True,
            sqlite_where=text("created_by IS NULL"), postgresql_where=text("created_by IS NULL"),
        ),
        CheckConstraint(
            "review_status IN ('pending', 'approved', 'rejected', 'hidden')",
            name="ck_opportunities_review_status",
        ),
    )

    id = Column(Integer, primary_key=True)
    title = Column(String, index=True, nullable=False)
    organization = Column(String, index=True, nullable=False)
    category = Column(Enum(OpportunityCategory), index=True, nullable=False)
    location_type = Column(Enum(LocationType), index=True, nullable=False)
    
    # Location details
    country = Column(String, default="Cambodia", index=True, nullable=False)
    province_city = Column(String, nullable=True, index=True)  # e.g., Phnom Penh, Siem Reap, Tokyo, London
    
    # Format and attributes
    work_format = Column(Enum(WorkFormat), default=WorkFormat.ON_SITE, nullable=False)
    field_of_study = Column(String, nullable=True, index=True)  # IT, Business, Engineering, Healthcare
    education_level = Column(String, nullable=True)  # High School, Bachelor, Master, Any
    
    description = Column(Text, nullable=False)
    requirements = Column(Text, nullable=True)
    skills = Column(String, nullable=True)  # Comma-separated string of skills e.g., "Python, React, SQL"
    
    # Compensation / Funding
    salary_or_funding = Column(String, nullable=True)  # e.g. "$600 - $1000", "Fully Funded", "Tuition Waiver"
    local_benefits = Column(String, nullable=True)  # e.g. "NSSF, Health Insurance, Annual Trip, Lunch"
    visa_sponsorship = Column(Boolean, default=False)
    language_requirements = Column(String, nullable=True)  # e.g. "Khmer, English", "IELTS 6.5+"
    
    deadline = Column(DateTime, nullable=True, index=True)
    source_url = Column(String, nullable=False, index=True)  # first duplicate check in the crawler
    source_name = Column(String, nullable=False)  # e.g., "CamHR", "BongThom", "MEXT", "Chevening"
    is_verified = Column(Boolean, default=False)

    # Admin review of teacher/staff posts. Crawled and admin listings start approved.
    # Admins can also approve, hide or reject crawled listings (review_status hidden/rejected).
    review_status = Column(String, nullable=False, default=ReviewStatus.APPROVED.value,
                           server_default=ReviewStatus.APPROVED.value, index=True)
    review_note = Column(Text, nullable=True)  # the admin's reason when a post is rejected
    reviewed_at = Column(DateTime, nullable=True)

    # Who posted it (teacher/staff/admin). NULL means it came from a crawler.
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    # The crawler source that made it. NULL for posted listings, and when the source was deleted.
    scraper_source_id = Column(
        Integer,
        ForeignKey("scraper_sources.id", ondelete="SET NULL", name="fk_opportunities_scraper_source_id"),
        nullable=True,
        index=True,
    )
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # dedupe_key(title, organization), kept up to date below; lets the crawler find duplicates with an index.
    dedupe_key = Column(String, nullable=True, index=True)


@event.listens_for(Opportunity, "before_insert")
@event.listens_for(Opportunity, "before_update")
def _set_dedupe_key(_mapper, _connection, target: Opportunity) -> None:
    target.dedupe_key = dedupe_key(target.title, target.organization)
