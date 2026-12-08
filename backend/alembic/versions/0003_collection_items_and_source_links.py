"""Collection items table, and links from listings and crawler logs to their source by id.

Problems #2 and #3 in docs/design/database/README.md:
- curated_collections.opportunity_ids (text like "6,7,8") becomes rows in collection_items, with
  foreign keys. Ids of listings that no longer exist are dropped, and so are repeated ids.
- scraper_sources.name becomes unique. If two sources already share a name, the newer ones are
  renamed "<name> (2)", "<name> (3)", ...; listings and logs with that name go to the oldest one.
- opportunities and scraper_logs get scraper_source_id. Existing rows are linked by name: logs
  always, listings only when nobody posted them (created_by IS NULL), as the crawler did before.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-01
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: Union[str, Sequence[str], None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _parse_ids(text):
    ids = []
    for part in (text or "").split(","):
        part = part.strip()
        if part.isdigit() and int(part) not in ids:
            ids.append(int(part))
    return ids


def upgrade() -> None:
    bind = op.get_bind()

    # --- #2: collection_items -------------------------------------------------------------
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

    existing = {row[0] for row in bind.execute(sa.text("SELECT id FROM opportunities"))}
    items = []
    for collection_id, text in bind.execute(sa.text("SELECT id, opportunity_ids FROM curated_collections")):
        kept = [oid for oid in _parse_ids(text) if oid in existing]
        items += [{"collection_id": collection_id, "opportunity_id": oid, "sort_order": n} for n, oid in enumerate(kept)]
    if items:
        bind.execute(
            sa.text("INSERT INTO collection_items (collection_id, opportunity_id, sort_order) "
                    "VALUES (:collection_id, :opportunity_id, :sort_order)"),
            items,
        )

    with op.batch_alter_table("curated_collections") as batch:
        batch.drop_column("opportunity_ids")

    # --- #3: unique source names --------------------------------------------------------------
    taken = set()
    for source_id, name in bind.execute(sa.text("SELECT id, name FROM scraper_sources ORDER BY id")).all():
        if name not in taken:
            taken.add(name)
            continue
        n = 2
        while f"{name} ({n})" in taken:
            n += 1
        taken.add(f"{name} ({n})")
        bind.execute(sa.text("UPDATE scraper_sources SET name = :new WHERE id = :id"), {"new": f"{name} ({n})", "id": source_id})

    with op.batch_alter_table("scraper_sources") as batch:
        batch.create_unique_constraint("uq_scraper_sources_name", ["name"])

    # --- #3: scraper_source_id on listings and logs ---------------------------------------------
    for table in ("opportunities", "scraper_logs"):
        with op.batch_alter_table(table) as batch:
            batch.add_column(sa.Column("scraper_source_id", sa.Integer(), nullable=True))
            batch.create_foreign_key(
                f"fk_{table}_scraper_source_id", "scraper_sources", ["scraper_source_id"], ["id"], ondelete="SET NULL"
            )
            batch.create_index(f"ix_{table}_scraper_source_id", ["scraper_source_id"])

    op.execute(
        "UPDATE opportunities SET scraper_source_id = "
        "(SELECT s.id FROM scraper_sources s WHERE s.name = opportunities.source_name) "
        "WHERE created_by IS NULL"
    )
    op.execute(
        "UPDATE scraper_logs SET scraper_source_id = "
        "(SELECT s.id FROM scraper_sources s WHERE s.name = scraper_logs.source_name)"
    )


def downgrade() -> None:
    bind = op.get_bind()

    for table in ("scraper_logs", "opportunities"):
        with op.batch_alter_table(table) as batch:
            batch.drop_index(f"ix_{table}_scraper_source_id")
            batch.drop_constraint(f"fk_{table}_scraper_source_id", type_="foreignkey")
            batch.drop_column("scraper_source_id")

    with op.batch_alter_table("scraper_sources") as batch:
        batch.drop_constraint("uq_scraper_sources_name", type_="unique")
    # Renamed duplicate sources keep their new names.

    with op.batch_alter_table("curated_collections") as batch:
        batch.add_column(sa.Column("opportunity_ids", sa.String(), nullable=False, server_default=""))
    ids = {}
    for collection_id, opportunity_id in bind.execute(sa.text(
        "SELECT collection_id, opportunity_id FROM collection_items ORDER BY collection_id, sort_order"
    )):
        ids.setdefault(collection_id, []).append(str(opportunity_id))
    for collection_id, values in ids.items():
        bind.execute(sa.text("UPDATE curated_collections SET opportunity_ids = :ids WHERE id = :id"),
                     {"ids": ",".join(values), "id": collection_id})
    with op.batch_alter_table("curated_collections") as batch:
        batch.alter_column("opportunity_ids", server_default=None)

    op.drop_index("ix_collection_items_opportunity_id", table_name="collection_items")
    op.drop_table("collection_items")
