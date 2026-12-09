from pathlib import Path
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

if engine.dialect.name == "sqlite":
    from sqlalchemy import event

    @event.listens_for(engine.sync_engine, "connect")
    def _sqlite_enforce_foreign_keys(dbapi_conn, _record):
        # SQLite ignores FOREIGN KEY / ON DELETE CASCADE unless this is set on every connection.
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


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


BACKEND_DIR = Path(__file__).resolve().parents[2]


def _alembic_config(connection=None):
    from alembic.config import Config

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    if connection is not None:
        cfg.attributes["connection"] = connection
    return cfg


def run_migrations(sync_conn) -> bool:
    """Upgrade the database and report whether seeded opportunity owners need backfilling."""
    from alembic import command
    from sqlalchemy import inspect

    inspector = inspect(sync_conn)
    needs_owner_backfill = inspector.has_table("opportunities") and "created_by" not in {
        column["name"] for column in inspector.get_columns("opportunities")
    }
    command.upgrade(_alembic_config(sync_conn), "head")
    return needs_owner_backfill


async def _backfill_dedupe_keys(session) -> None:
    """Fill dedupe_key on listings saved before the column existed (runs once, then finds nothing)."""
    from sqlalchemy import select
    from app.models.opportunity import Opportunity, dedupe_key

    rows = (await session.execute(select(Opportunity).where(Opportunity.dedupe_key.is_(None)))).scalars().all()
    for row in rows:
        row.dedupe_key = dedupe_key(row.title, row.organization)
    if rows:
        await session.commit()


async def init_db():
    from app.services.seed_data import seed_initial_data

    async with engine.begin() as conn:
        backfill_owners = await conn.run_sync(run_migrations)

    async with async_session_maker() as session:
        await _backfill_dedupe_keys(session)
        # Old databases get owners for their seeded teacher/staff listings once, when the column appears.
        await seed_initial_data(session, backfill_owners=backfill_owners)
