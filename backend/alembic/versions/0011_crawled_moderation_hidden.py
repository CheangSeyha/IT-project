"""Allow crawled listings to be hidden by an admin.

- opportunities.review_status CHECK now accepts 'hidden' as well as 'pending' | 'approved' | 'rejected'.
- Existing rows are unchanged (crawled listings still start 'approved').

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0011"
down_revision: Union[str, Sequence[str], None] = "0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("opportunities") as batch:
        batch.drop_constraint("ck_opportunities_review_status", type_="check")
        batch.create_check_constraint(
            "ck_opportunities_review_status",
            "review_status IN ('pending', 'approved', 'rejected', 'hidden')",
        )


def downgrade() -> None:
    # Hidden crawled listings go back to live before the old constraint rejects 'hidden'.
    op.execute("UPDATE opportunities SET review_status = 'approved' WHERE review_status = 'hidden'")
    with op.batch_alter_table("opportunities") as batch:
        batch.drop_constraint("ck_opportunities_review_status", type_="check")
        batch.create_check_constraint(
            "ck_opportunities_review_status",
            "review_status IN ('pending', 'approved', 'rejected')",
        )
