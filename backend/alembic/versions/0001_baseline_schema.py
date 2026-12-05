"""Baseline: the schema as it was before migrations (staging at c7d99e4).

Before this migration the backend made its tables with `Base.metadata.create_all` and added new
columns with `_add_missing_columns`. Databases made that way already hold most of this schema,
so this migration only creates the tables that are missing and adds the columns that older
databases lack. On an empty database it creates everything.

Because it looks at the database first, it cannot be printed with `alembic upgrade --sql`.

Revision ID: 0001
Revises:
Create Date: 2026-12-01
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

ENUMS = ["userrole", "opportunitycategory", "locationtype", "workformat", "applicationstatus", "scraperstatus"]

# Columns added after the first release of a table, as plain DDL that works on SQLite and PostgreSQL.
# All of them are nullable or have a default, so existing rows stay valid.
LATER_COLUMNS = {
    "opportunities": {"created_by": "INTEGER REFERENCES users(id) ON DELETE SET NULL"},
    "users": {"requested_role": "VARCHAR"},
    "scraper_sources": {
        "parser": "VARCHAR NOT NULL DEFAULT 'auto'",
        "detail_link_pattern": "VARCHAR",
        "max_items": "INTEGER NOT NULL DEFAULT 20",
    },
}


def _baseline_tables() -> sa.MetaData:
    """The tables exactly as the models defined them at the baseline (copied, not imported,
    so later model changes cannot change what this migration does)."""
    m = sa.MetaData()
    sa.Table(
        "users", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("email", sa.String(), nullable=False, unique=True, index=True),
        sa.Column("hashed_password", sa.String(), nullable=False),
        sa.Column("full_name", sa.String(), nullable=False),
        sa.Column("role", sa.Enum("PUBLIC", "STUDENT", "TEACHER", "STAFF", "ADMIN", name="userrole"), nullable=False),
        sa.Column("field_of_study", sa.String()),
        sa.Column("education_level", sa.String()),
        sa.Column("skills", sa.String()),
        sa.Column("requested_role", sa.String()),
        sa.Column("created_at", sa.DateTime()),
    )
    sa.Table(
        "alert_settings", m,
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("frequency", sa.String(), nullable=False),
        sa.Column("email_enabled", sa.Boolean(), nullable=False),
        sa.Column("telegram_enabled", sa.Boolean(), nullable=False),
        sa.Column("deadline_alerts", sa.Boolean(), nullable=False),
        sa.Column("scholarship_alerts", sa.Boolean(), nullable=False),
        sa.Column("job_alerts", sa.Boolean(), nullable=False),
    )
    sa.Table(
        "opportunities", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("title", sa.String(), nullable=False, index=True),
        sa.Column("organization", sa.String(), nullable=False, index=True),
        sa.Column("category", sa.Enum("JOB", "INTERNSHIP", "UPSKILLING", "SCHOLARSHIP", "SCHOOL_WORK",
                                      name="opportunitycategory"), nullable=False, index=True),
        sa.Column("location_type", sa.Enum("LOCAL", "INTERNATIONAL", name="locationtype"), nullable=False, index=True),
        sa.Column("country", sa.String(), nullable=False, index=True),
        sa.Column("province_city", sa.String(), index=True),
        sa.Column("work_format", sa.Enum("ON_SITE", "REMOTE", "HYBRID", name="workformat"), nullable=False),
        sa.Column("field_of_study", sa.String(), index=True),
        sa.Column("education_level", sa.String()),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("requirements", sa.Text()),
        sa.Column("skills", sa.String()),
        sa.Column("salary_or_funding", sa.String()),
        sa.Column("local_benefits", sa.String()),
        sa.Column("visa_sponsorship", sa.Boolean()),
        sa.Column("language_requirements", sa.String()),
        sa.Column("deadline", sa.DateTime(), index=True),
        sa.Column("source_url", sa.String(), nullable=False),
        sa.Column("source_name", sa.String(), nullable=False),
        sa.Column("is_verified", sa.Boolean()),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), index=True),
        sa.Column("created_at", sa.DateTime()),
        sa.Column("updated_at", sa.DateTime()),
    )
    sa.Table(
        "bookmarks", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("opportunity_id", sa.Integer(), sa.ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime()),
        sa.UniqueConstraint("user_id", "opportunity_id", name="uq_bookmark_user_opportunity"),
    )
    sa.Table(
        "application_trackers", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("opportunity_id", sa.Integer(), sa.ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.Enum("SAVED", "PREPARING", "APPLIED", "INTERVIEWING", "OFFERED", "REJECTED",
                                    name="applicationstatus"), nullable=False),
        sa.Column("notes", sa.Text()),
        sa.Column("applied_date", sa.DateTime()),
        sa.Column("updated_at", sa.DateTime()),
    )
    sa.Table(
        "curated_collections", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("teacher_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("opportunity_ids", sa.String(), nullable=False),
        sa.Column("target_group", sa.String()),
        sa.Column("created_at", sa.DateTime()),
    )
    sa.Table(
        "opportunity_views", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("opportunity_id", sa.Integer(), sa.ForeignKey("opportunities.id", ondelete="CASCADE"),
                  nullable=False, index=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), index=True),
        sa.Column("viewed_at", sa.DateTime(), nullable=False, index=True),
    )
    sa.Table(
        "search_logs", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("query", sa.String(), nullable=False, index=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), index=True),
        sa.Column("results", sa.Integer(), nullable=False),
        sa.Column("searched_at", sa.DateTime(), nullable=False, index=True),
    )
    sa.Table(
        "scraper_sources", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("target_url", sa.String(), nullable=False),
        sa.Column("category", sa.String(), nullable=False),
        sa.Column("location_type", sa.String(), nullable=False),
        sa.Column("schedule_interval", sa.String(), nullable=False),
        sa.Column("last_run_at", sa.DateTime()),
        sa.Column("status", sa.Enum("ACTIVE", "PAUSED", "ERROR", name="scraperstatus"), nullable=False),
        sa.Column("items_scraped_total", sa.Integer()),
        sa.Column("parser", sa.String(), nullable=False),
        sa.Column("detail_link_pattern", sa.String()),
        sa.Column("max_items", sa.Integer(), nullable=False),
    )
    sa.Table(
        "scraper_logs", m,
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("source_name", sa.String(), nullable=False),
        sa.Column("started_at", sa.DateTime()),
        sa.Column("finished_at", sa.DateTime()),
        sa.Column("status", sa.String()),
        sa.Column("items_found", sa.Integer()),
        sa.Column("new_items", sa.Integer()),
        sa.Column("duplicates", sa.Integer()),
        sa.Column("error_message", sa.Text()),
    )
    return m


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # Older databases: add the columns they are missing. New tables get every column below.
    for table, columns in LATER_COLUMNS.items():
        if not inspector.has_table(table):
            continue
        existing = {c["name"] for c in inspector.get_columns(table)}
        for name, ddl in columns.items():
            if name not in existing:
                op.execute(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")

    # Create every missing table with its indexes (and, on PostgreSQL, its enum types).
    for table in _baseline_tables().sorted_tables:
        if not inspector.has_table(table.name):
            table.create(bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    _baseline_tables().drop_all(bind, checkfirst=True)
    if bind.dialect.name == "postgresql":
        for name in ENUMS:
            op.execute(f"DROP TYPE IF EXISTS {name}")
