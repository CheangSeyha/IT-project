from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy import text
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


async def _ensure_sqlite_columns(conn):
    """Safely add new columns to existing SQLite tables without dropping data."""
    if "sqlite" not in settings.DATABASE_URL:
        return
    res = await conn.execute(text("PRAGMA table_info(scraper_sources)"))
    existing_cols = {row[1] for row in res.fetchall()}
    migrations = {
        "source_type": "ALTER TABLE scraper_sources ADD COLUMN source_type VARCHAR NOT NULL DEFAULT 'job_platform'",
        "platform_name": "ALTER TABLE scraper_sources ADD COLUMN platform_name VARCHAR NOT NULL DEFAULT 'Web Portal'",
        "description": "ALTER TABLE scraper_sources ADD COLUMN description TEXT",
    }
    for col_name, ddl in migrations.items():
        if col_name not in existing_cols:
            await conn.execute(text(ddl))


async def init_db():
    from app.models import Base
    from app.services.seed_data import seed_initial_data
    
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _ensure_sqlite_columns(conn)
        
    async with async_session_maker() as session:
        await seed_initial_data(session)
