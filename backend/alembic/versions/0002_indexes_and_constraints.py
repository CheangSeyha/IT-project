"""Indexes and constraints from the database design review.

See "Problems found" in docs/design/database/README.md:
- one application tracker per student and listing (duplicates are removed first);
- indexes on foreign keys that had none, and on opportunities.source_url for the crawler;
- the extra ix_<table>_id indexes are dropped (the primary key already has an index);
- CHECK constraints on columns whose values the code already limits.

On SQLite, adding a constraint copies the table (Alembic batch mode); data is kept.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-01
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002"
down_revision: Union[str, Sequence[str], None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Tables whose primary key also had a separate ix_<table>_id index.
ID_INDEXED = [
    "users", "opportunities", "bookmarks", "application_trackers", "curated_collections",
    "opportunity_views", "search_logs", "scraper_sources", "scraper_logs",
]

CHECKS = {
    "users": {
        "ck_users_requested_role": "requested_role IS NULL OR requested_role IN ('teacher', 'staff')",
    },
    "search_logs": {
        "ck_search_logs_results": "results >= 0",
    },
    "scraper_sources": {
        "ck_scraper_sources_parser": "parser IN ('auto', 'rss', 'jsonld')",
        "ck_scraper_sources_max_items": "max_items >= 1",
        "ck_scraper_sources_items_scraped_total": "items_scraped_total >= 0",
    },
    "scraper_logs": {
        "ck_scraper_logs_status": "status IN ('SUCCESS', 'PARTIAL', 'ERROR')",
        "ck_scraper_logs_counts": "items_found >= 0 AND new_items >= 0 AND duplicates >= 0",
    },
}

# (index name, table, column) for the new plain indexes.
NEW_INDEXES = [
    ("ix_opportunities_source_url", "opportunities", "source_url"),
    ("ix_bookmarks_opportunity_id", "bookmarks", "opportunity_id"),
    ("ix_application_trackers_opportunity_id", "application_trackers", "opportunity_id"),
    ("ix_curated_collections_teacher_id", "curated_collections", "teacher_id"),
]


def upgrade() -> None:
    # Two requests at the same moment could make two trackers for the same student and listing.
    # Keep the most recently updated one (the higher id if they are equal), delete the others.
    op.execute(
        """
        DELETE FROM application_trackers
        WHERE EXISTS (
            SELECT 1 FROM application_trackers AS newer
            WHERE newer.user_id = application_trackers.user_id
              AND newer.opportunity_id = application_trackers.opportunity_id
              AND (
                  COALESCE(newer.updated_at, '1970-01-01') > COALESCE(application_trackers.updated_at, '1970-01-01')
                  OR (
                      COALESCE(newer.updated_at, '1970-01-01') = COALESCE(application_trackers.updated_at, '1970-01-01')
                      AND newer.id > application_trackers.id
                  )
              )
        )
        """
    )

    for table in ID_INDEXED:
        # IF EXISTS: a database made by an older backend may not have every one of them.
        op.execute(f"DROP INDEX IF EXISTS ix_{table}_id")

    for name, table, column in NEW_INDEXES:
        with op.batch_alter_table(table) as batch:
            batch.create_index(name, [column])

    with op.batch_alter_table("application_trackers") as batch:
        batch.create_unique_constraint("uq_tracker_user_opportunity", ["user_id", "opportunity_id"])

    for table, checks in CHECKS.items():
        with op.batch_alter_table(table) as batch:
            for name, condition in checks.items():
                batch.create_check_constraint(name, condition)


def downgrade() -> None:
    for table, checks in CHECKS.items():
        with op.batch_alter_table(table) as batch:
            for name in checks:
                batch.drop_constraint(name, type_="check")

    with op.batch_alter_table("application_trackers") as batch:
        batch.drop_constraint("uq_tracker_user_opportunity", type_="unique")

    for name, table, _column in NEW_INDEXES:
        with op.batch_alter_table(table) as batch:
            batch.drop_index(name)

    for table in ID_INDEXED:
        with op.batch_alter_table(table) as batch:
            batch.create_index(f"ix_{table}_id", ["id"])
    # Deleted duplicate trackers are not restored.
