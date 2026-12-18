from datetime import datetime
from sqlalchemy import Column, Integer, DateTime, ForeignKey, UniqueConstraint
from app.core.database import Base


class Bookmark(Base):
    __tablename__ = "bookmarks"
    # The unique constraint also serves lookups by user_id; opportunity_id needs its own index.
    __table_args__ = (UniqueConstraint("user_id", "opportunity_id", name="uq_bookmark_user_opportunity"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    opportunity_id = Column(Integer, ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
