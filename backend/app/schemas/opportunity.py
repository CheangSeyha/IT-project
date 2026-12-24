from datetime import datetime
from typing import Literal, Optional, List
from urllib.parse import urlsplit
from pydantic import BaseModel, Field, field_validator, model_validator
from app.models.opportunity import OpportunityCategory, LocationType, WorkFormat, ReviewStatus


def _validate_source_url(v: Optional[str]) -> Optional[str]:
    if v is None:
        return None
    cleaned = v.strip()
    parts = urlsplit(cleaned)
    if parts.scheme.lower() not in ("http", "https") or not parts.netloc:
        raise ValueError("source_url must be a valid http:// or https:// URL")
    return cleaned


class OpportunityBase(BaseModel):
    title: str
    organization: str
    category: OpportunityCategory
    location_type: LocationType
    country: str = "Cambodia"
    province_city: Optional[str] = None
    work_format: WorkFormat = WorkFormat.ON_SITE
    field_of_study: Optional[str] = None
    education_level: Optional[str] = None
    description: str
    requirements: Optional[str] = None
    skills: Optional[str] = None
    salary_or_funding: Optional[str] = None
    local_benefits: Optional[str] = None
    visa_sponsorship: bool = False
    language_requirements: Optional[str] = None
    deadline: Optional[datetime] = None
    source_url: str = "https://opphub.kh/verified-post"
    source_name: str = "OppHub Verified Listing"
    is_verified: bool = False


class OpportunityCreate(OpportunityBase):
    @field_validator("source_url")
    @classmethod
    def check_source_url(cls, v: str) -> str:
        return _validate_source_url(v) or ""


class OpportunityUpdate(BaseModel):
    title: Optional[str] = None
    organization: Optional[str] = None
    category: Optional[OpportunityCategory] = None
    location_type: Optional[LocationType] = None
    country: Optional[str] = None
    province_city: Optional[str] = None
    work_format: Optional[WorkFormat] = None
    field_of_study: Optional[str] = None
    education_level: Optional[str] = None
    description: Optional[str] = None
    requirements: Optional[str] = None
    skills: Optional[str] = None
    salary_or_funding: Optional[str] = None
    local_benefits: Optional[str] = None
    visa_sponsorship: Optional[bool] = None
    language_requirements: Optional[str] = None
    deadline: Optional[datetime] = None
    source_url: Optional[str] = None
    source_name: Optional[str] = None
    is_verified: Optional[bool] = None

    @field_validator("source_url")
    @classmethod
    def check_source_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_source_url(v)


class MatchDetails(BaseModel):
    matched_skills: List[str] = []
    related_skills: List[str] = []
    missing_skills: List[str] = []
    field_match: Optional[str] = None  # strong | related | none
    education_match: Optional[str] = None  # meets | close | no
    tips: List[str] = []


class OpportunityResponse(OpportunityBase):
    id: int
    created_by: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    # Admin review: only "approved" listings are shown to students and the public.
    review_status: ReviewStatus = ReviewStatus.APPROVED
    review_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    is_bookmarked: bool = False
    # Only for a signed-in student/applicant with a profile; null for everyone else.
    match_score: Optional[int] = None
    match_details: Optional[MatchDetails] = None

    class Config:
        from_attributes = True


class ReviewQueueItem(OpportunityResponse):
    """A post waiting for review, with who posted it."""
    poster_name: Optional[str] = None
    poster_email: Optional[str] = None
    poster_role: Optional[str] = None


class PostReviewDecision(BaseModel):
    decision: Literal["approve", "reject"]
    # Shown to the poster; required when rejecting so they know what to fix.
    note: Optional[str] = Field(None, max_length=500)

    @field_validator("note")
    @classmethod
    def strip_note(cls, v: Optional[str]) -> Optional[str]:
        return v.strip() or None if v is not None else None

    @model_validator(mode="after")
    def reject_needs_note(self):
        if self.decision == "reject" and not self.note:
            raise ValueError("Give a reason when rejecting, so the poster knows what to fix")
        return self


class CrawledModerationDecision(BaseModel):
    """Approve, hide or reject a crawled listing. Rejecting needs a note for the audit trail."""
    decision: Literal["approve", "hide", "reject"]
    note: Optional[str] = Field(None, max_length=500)

    @field_validator("note")
    @classmethod
    def strip_note(cls, v: Optional[str]) -> Optional[str]:
        return v.strip() or None if v is not None else None

    @model_validator(mode="after")
    def reject_needs_note(self):
        if self.decision == "reject" and not self.note:
            raise ValueError("Give a reason when rejecting a crawled listing")
        return self


class OpportunityListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: List[OpportunityResponse]
    # Who matched the keyword `q`: "meilisearch" (typo-tolerant, sorted by relevance) or "database"
    # (exact text, sorted by date). None when there is no keyword.
    search_engine: Optional[str] = None
