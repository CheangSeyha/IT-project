"""Per-source choice between scheduled and manual retrieval.

- scraper_sources.schedule_mode: 'scheduled' | 'manual', NOT NULL, with a CHECK. Existing sources keep
  what they did before: an interval the scheduler can read ("Daily", "Every 6 hours") → 'scheduled',
  anything else ("Manual Only") → 'manual'. The interval text is kept either way.
- scraper_logs.triggered_by: 'scheduled' | 'manual', NOT NULL, default 'manual' (older runs were
  started by hand: the scheduler was off by default), with a CHECK.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-19
"""
import re
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: Union[str, Sequence[str], None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# A frozen copy of the readable forms in app/services/crawler/scheduler.parse_interval at this revision.
_READABLE = re.compile(r"(hourly|daily|weekly|every\s+[1-9]\d*\s+(minute|hour|day|week)s?)")


def _is_readable(text) -> bool:
    return bool(_READABLE.fullmatch((text or "").strip().lower()))


def upgrade() -> None:
    with op.batch_alter_table("scraper_sources") as batch:
        batch.add_column(sa.Column("schedule_mode", sa.String(), nullable=False, server_default="manual"))
        batch.create_check_constraint("ck_scraper_sources_schedule_mode", "schedule_mode IN ('scheduled', 'manual')")
    with op.batch_alter_table("scraper_logs") as batch:
        batch.add_column(sa.Column("triggered_by", sa.String(), nullable=False, server_default="manual"))
        batch.create_check_constraint("ck_scraper_logs_triggered_by", "triggered_by IN ('scheduled', 'manual')")

    conn = op.get_bind()
    rows = conn.execute(sa.text("SELECT id, schedule_interval FROM scraper_sources")).all()
    scheduled = [r.id for r in rows if _is_readable(r.schedule_interval)]
    if scheduled:
        conn.execute(
            sa.text("UPDATE scraper_sources SET schedule_mode = 'scheduled' WHERE id IN :ids").bindparams(
                sa.bindparam("ids", expanding=True)
            ),
            {"ids": scheduled},
        )


def downgrade() -> None:
    with op.batch_alter_table("scraper_logs") as batch:
        batch.drop_constraint("ck_scraper_logs_triggered_by", type_="check")
        batch.drop_column("triggered_by")
    # Before 0010 a manual source was one whose interval the scheduler could not read.
    op.execute("UPDATE scraper_sources SET schedule_interval = 'Manual Only' WHERE schedule_mode = 'manual'")
    with op.batch_alter_table("scraper_sources") as batch:
        batch.drop_constraint("ck_scraper_sources_schedule_mode", type_="check")
        batch.drop_column("schedule_mode")
