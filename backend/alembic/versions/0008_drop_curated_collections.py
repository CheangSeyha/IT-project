"""Remove curated lists: out of project scope (teachers and students are not linked by class).

- drops collection_items, then curated_collections.
- downgrade recreates both empty tables as 0007 left them; old lists are not restored.

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-18
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: Union[str, Sequence[str], None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_table("collection_items")
    op.drop_table("curated_collections")


def downgrade() -> None:
    op.create_table(
        "curated_collections",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("teacher_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("description", sa.Text()),
        sa.Column("target_group", sa.String()),
        sa.Column("created_at", sa.DateTime()),
    )
    op.create_index("ix_curated_collections_teacher_id", "curated_collections", ["teacher_id"])
    op.create_table(
        "collection_items",
        sa.Column("collection_id", sa.Integer(), nullable=False),
        sa.Column("opportunity_id", sa.Integer(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["collection_id"], ["curated_collections.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["opportunity_id"], ["opportunities.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("collection_id", "opportunity_id"),
        sa.CheckConstraint("sort_order >= 0", name="ck_collection_items_sort_order"),
    )
    op.create_index("ix_collection_items_opportunity_id", "collection_items", ["opportunity_id"])
