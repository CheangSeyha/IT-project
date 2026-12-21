"""Admin review of teacher/staff posts.

- opportunities.review_status: 'pending' | 'approved' | 'rejected', NOT NULL, default 'approved'
  (every existing and crawled listing stays live), with a CHECK and an index.
- opportunities.review_note (the reject reason) and reviewed_at.

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-18
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: Union[str, Sequence[str], None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("opportunities") as batch:
        batch.add_column(sa.Column("review_status", sa.String(), nullable=False, server_default="approved"))
        batch.add_column(sa.Column("review_note", sa.Text(), nullable=True))
        batch.add_column(sa.Column("reviewed_at", sa.DateTime(), nullable=True))
        batch.create_check_constraint(
            "ck_opportunities_review_status", "review_status IN ('pending', 'approved', 'rejected')"
        )
        batch.create_index("ix_opportunities_review_status", ["review_status"])


def downgrade() -> None:
    with op.batch_alter_table("opportunities") as batch:
        batch.drop_index("ix_opportunities_review_status")
        batch.drop_constraint("ck_opportunities_review_status", type_="check")
        batch.drop_column("reviewed_at")
        batch.drop_column("review_note")
        batch.drop_column("review_status")
