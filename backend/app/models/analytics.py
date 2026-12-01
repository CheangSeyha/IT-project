"""Raw engagement events behind the staff analytics. Counted, never estimated."""
from datetime import datetime
from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String

from app.core.database import Base


class OpportunityView(Base):
    """Someone opened a listing (details modal or page)."""
    __tablename__ = "opportunity_views"

    id = Column(Integer, primary_key=True)
    opportunity_id = Column(Integer, ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)  # NULL = visitor
    viewed_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)


class SearchLog(Base):
    """A keyword search in the public catalogue (lower-cased, trimmed)."""
    __tablename__ = "search_logs"
    __table_args__ = (CheckConstraint("results >= 0", name="ck_search_logs_results"),)

    id = Column(Integer, primary_key=True)
    query = Column(String, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    results = Column(Integer, nullable=False, default=0)
    searched_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
