"""Remove the application tracker: students now only save (bookmark) listings.

- drops application_trackers (and the applicationstatus enum type on PostgreSQL).
- downgrade recreates the empty table as 0002 left it; tracked rows are not restored.

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-18
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: Union[str, Sequence[str], None] = "0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_table("application_trackers")
    if op.get_bind().dialect.name == "postgresql":
        op.execute("DROP TYPE IF EXISTS applicationstatus")


def downgrade() -> None:
    op.create_table(
        "application_trackers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("opportunity_id", sa.Integer(), sa.ForeignKey("opportunities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.Enum("SAVED", "PREPARING", "APPLIED", "INTERVIEWING", "OFFERED", "REJECTED",
                                    name="applicationstatus"), nullable=False),
        sa.Column("notes", sa.Text()),
        sa.Column("applied_date", sa.DateTime()),
        sa.Column("updated_at", sa.DateTime()),
        sa.UniqueConstraint("user_id", "opportunity_id", name="uq_tracker_user_opportunity"),
    )
    op.create_index("ix_application_trackers_opportunity_id", "application_trackers", ["opportunity_id"])
