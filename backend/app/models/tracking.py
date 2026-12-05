import enum
from datetime import datetime
from sqlalchemy import CheckConstraint, Column, Integer, String, Text, DateTime, Enum, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base


class ApplicationStatus(str, enum.Enum):
    SAVED = "saved"
    PREPARING = "preparing"
    APPLIED = "applied"
    INTERVIEWING = "interviewing"
    OFFERED = "offered"
    REJECTED = "rejected"


class Bookmark(Base):
    __tablename__ = "bookmarks"
    # The unique constraint also serves lookups by user_id; opportunity_id needs its own index.
    __table_args__ = (UniqueConstraint("user_id", "opportunity_id", name="uq_bookmark_user_opportunity"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    opportunity_id = Column(Integer, ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class ApplicationTracker(Base):
    __tablename__ = "application_trackers"
    # One tracker per student and listing; also serves lookups by user_id.
    __table_args__ = (UniqueConstraint("user_id", "opportunity_id", name="uq_tracker_user_opportunity"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    opportunity_id = Column(Integer, ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(Enum(ApplicationStatus), default=ApplicationStatus.SAVED, nullable=False)
    notes = Column(Text, nullable=True)
    applied_date = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class CuratedCollection(Base):
    __tablename__ = "curated_collections"

    id = Column(Integer, primary_key=True)
    teacher_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    target_group = Column(String, nullable=True)  # e.g. "Year 4 CS Students"
    created_at = Column(DateTime, default=datetime.utcnow)

    # Loaded with every collection. The ORM deletes the items with the collection, so this also
    # works on SQLite, where the ON DELETE rules are not applied.
    items = relationship(
        "CollectionItem", order_by="CollectionItem.sort_order", cascade="all, delete-orphan", lazy="selectin"
    )

    @property
    def opportunity_ids(self) -> str:
        """The listings in order, in the form the API has always returned: "6,7,8"."""
        return ",".join(str(item.opportunity_id) for item in self.items)

    def set_opportunities(self, opportunity_ids) -> None:
        """Replace the listings, keeping the given order and dropping repeated ids.
        The caller checks that the listings exist."""
        unique = list(dict.fromkeys(opportunity_ids))
        self.items = [CollectionItem(opportunity_id=oid, sort_order=n) for n, oid in enumerate(unique)]


class CollectionItem(Base):
    """One listing in a curated collection."""
    __tablename__ = "collection_items"
    __table_args__ = (CheckConstraint("sort_order >= 0", name="ck_collection_items_sort_order"),)

    collection_id = Column(Integer, ForeignKey("curated_collections.id", ondelete="CASCADE"), primary_key=True)
    opportunity_id = Column(
        Integer, ForeignKey("opportunities.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    sort_order = Column(Integer, nullable=False)  # 0 = first
