"""New-listing email alerts: remember when each student's last alert email went out.

- alert_settings.last_email_alert_at (NULL = never sent; the first alert looks back one period).

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-16
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: Union[str, Sequence[str], None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("alert_settings") as batch:
        batch.add_column(sa.Column("last_email_alert_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("alert_settings") as batch:
        batch.drop_column("last_email_alert_at")
