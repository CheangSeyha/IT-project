from app.core.database import Base
from app.models.user import User, UserRole, AlertSettings
from app.models.email_verification import EmailVerification
from app.models.opportunity import Opportunity, OpportunityCategory, LocationType, WorkFormat
from app.models.tracking import Bookmark, ApplicationTracker, ApplicationStatus, CuratedCollection, CollectionItem
from app.models.scraper import ScraperSource, ScraperLog, ScraperStatus
from app.models.analytics import OpportunityView, SearchLog

__all__ = [
    "Base",
    "User",
    "UserRole",
    "EmailVerification",
    "Opportunity",
    "OpportunityCategory",
    "LocationType",
    "WorkFormat",
    "Bookmark",
    "ApplicationTracker",
    "ApplicationStatus",
    "CuratedCollection",
    "CollectionItem",
    "ScraperSource",
    "ScraperLog",
    "ScraperStatus",
    "OpportunityView",
    "SearchLog",
]
