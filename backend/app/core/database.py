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
        cfg.attributes["connection"] = connection  # alembic/env.py runs on this connection
    return cfg


def run_migrations(sync_conn) -> bool:
    """Bring the database up to the newest migration (alembic/versions/).

    Works on an empty database, on one made by an older backend with `create_all`
    (the baseline migration only adds what is missing), and on one already migrated.
    Returns True when opportunities.created_by did not exist yet, so the seed can give
    the old seeded teacher/staff listings an owner.
    """
    from alembic import command
    from sqlalchemy import inspect

    inspector = inspect(sync_conn)
    needs_owner_backfill = inspector.has_table("opportunities") and "created_by" not in {
        c["name"] for c in inspector.get_columns("opportunities")
    }
    command.upgrade(_alembic_config(sync_conn), "head")
    return needs_owner_backfill


async def init_db():
    from app.services.seed_data import seed_initial_data

    async with engine.begin() as conn:
        backfill_owners = await conn.run_sync(run_migrations)

    async with async_session_maker() as session:
        # Old databases get owners for their seeded teacher/staff listings once, when the column appears.
        await seed_initial_data(session, backfill_owners=backfill_owners)
