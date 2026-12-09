"""Email verification, CV skill suggestions and crawler duplicate detection.

- users: email_verified_at (people who signed up before this are treated as verified since
  sign-up), plus cv_filename, cv_uploaded_at, cv_skills (the PDF itself is never stored);
- email_verifications: the live sign-up code of each user (one row per user);
- opportunities.dedupe_key (indexed; filled in by init_db's _backfill_dedupe_keys) and a
  unique index on source_url for crawled listings only (created_by IS NULL), so two crawls
  that race cannot save the same URL twice. Older duplicate crawled rows are removed first,
  keeping the oldest.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-09
"""
from datetime import datetime
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: Union[str, Sequence[str], None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

CRAWLED = sa.text("created_by IS NULL")


def upgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("email_verified_at", sa.DateTime(), nullable=True))
        batch.add_column(sa.Column("cv_filename", sa.String(), nullable=True))
        batch.add_column(sa.Column("cv_uploaded_at", sa.DateTime(), nullable=True))
        batch.add_column(sa.Column("cv_skills", sa.String(), nullable=True))
    # Email verification arrived after these people signed up: treat them as verified since sign-up.
    bind = op.get_bind()
    signed_up = "COALESCE(created_at, :now)" if "created_at" in {
        c["name"] for c in sa.inspect(bind).get_columns("users")
    } else ":now"
    bind.execute(
        sa.text(f"UPDATE users SET email_verified_at = {signed_up} WHERE email_verified_at IS NULL"),
        {"now": datetime.utcnow()},
    )

    op.create_table(
        "email_verifications",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("code_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("last_sent_at", sa.DateTime(), nullable=False),
    )

    op.execute(
        """
        DELETE FROM opportunities
        WHERE created_by IS NULL
          AND EXISTS (
            SELECT 1 FROM opportunities AS older
            WHERE older.created_by IS NULL
              AND older.source_url = opportunities.source_url
              AND older.id < opportunities.id
          )
        """
    )
    with op.batch_alter_table("opportunities") as batch:
        batch.add_column(sa.Column("dedupe_key", sa.String(), nullable=True))
        batch.create_index("ix_opportunities_dedupe_key", ["dedupe_key"])
        batch.create_index(
            "uq_opportunities_crawled_source_url", ["source_url"], unique=True,
            sqlite_where=CRAWLED, postgresql_where=CRAWLED,
        )


def downgrade() -> None:
    with op.batch_alter_table("opportunities") as batch:
        batch.drop_index("uq_opportunities_crawled_source_url")
        batch.drop_index("ix_opportunities_dedupe_key")
        batch.drop_column("dedupe_key")

    op.drop_table("email_verifications")

    with op.batch_alter_table("users") as batch:
        batch.drop_column("cv_skills")
        batch.drop_column("cv_uploaded_at")
        batch.drop_column("cv_filename")
        batch.drop_column("email_verified_at")
