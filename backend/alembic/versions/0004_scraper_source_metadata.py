"""Add metadata fields used by centralized scraper sources.

Revision ID: 0004
Revises: 0003
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, Sequence[str], None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "scraper_sources",
        sa.Column("source_type", sa.String(), nullable=False, server_default="job_platform"),
    )
    op.add_column(
        "scraper_sources",
        sa.Column("platform_name", sa.String(), nullable=False, server_default="Web Portal"),
    )
    op.add_column("scraper_sources", sa.Column("description", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("scraper_sources", "description")
    op.drop_column("scraper_sources", "platform_name")
    op.drop_column("scraper_sources", "source_type")
