from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from app.core.config import settings

Base = declarative_base()

# Configure engine (SQLite requires check_same_thread=False)
connect_args = {}
if "sqlite" in settings.DATABASE_URL:
    connect_args["check_same_thread"] = False

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    connect_args=connect_args,
)

async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        try:
            yield session
        finally:
            await session.close()


def _add_missing_columns(sync_conn) -> list[str]:
    """Tiny stand-in for migrations: add new nullable columns to tables that already exist.

    `create_all` only creates missing tables, so a database made before a column was
    added would otherwise crash on the first query that touches it.
    Returns the "table.column" names it added.
    """
    from sqlalchemy import inspect, text

    new_columns = {
        "opportunities": {"created_by": "INTEGER REFERENCES users(id) ON DELETE SET NULL"},
        "users": {"requested_role": "VARCHAR"},
        "scraper_sources": {
            "parser": "VARCHAR NOT NULL DEFAULT 'auto'",
            "detail_link_pattern": "VARCHAR",
            "max_items": "INTEGER NOT NULL DEFAULT 20",
        },
    }
    added = []
    inspector = inspect(sync_conn)
    for table, columns in new_columns.items():
        if not inspector.has_table(table):
            continue  # create_all makes new tables with every column already
        existing = {c["name"] for c in inspector.get_columns(table)}
        for name, ddl in columns.items():
            if name not in existing:
                sync_conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
                added.append(f"{table}.{name}")
    return added


async def init_db():
    from app.models import Base
    from app.services.seed_data import seed_initial_data

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        added = await conn.run_sync(_add_missing_columns)

    async with async_session_maker() as session:
        # Old databases get owners for their seeded teacher/staff listings once, when the column appears.
        await seed_initial_data(session, backfill_owners="opportunities.created_by" in added)
