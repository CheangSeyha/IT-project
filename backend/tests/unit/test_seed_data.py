import pytest
from sqlalchemy import select, func

from app.core.database import engine, async_session_maker
from app.models import Base, User, Opportunity, ScraperSource, ScraperLog, CuratedCollection
from app.services.seed_data import seed_initial_data


@pytest.fixture
async def empty_session():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    async with async_session_maker() as s:
        yield s


async def count(s, model):
    return (await s.execute(select(func.count()).select_from(model))).scalar_one()


async def test_seed_creates_one_user_per_role(empty_session):
    await seed_initial_data(empty_session)
    roles = (await empty_session.execute(select(User.role))).scalars().all()
    assert {r.value for r in roles} == {"student", "teacher", "staff", "admin"}


async def test_seed_creates_opportunities_and_real_sources(empty_session):
    import re
    await seed_initial_data(empty_session)
    assert await count(empty_session, Opportunity) >= 10
    sources = (await empty_session.execute(select(ScraperSource))).scalars().all()
    assert {s.name for s in sources} >= {"JobNet Cambodia", "Scholars4Dev"}
    for s in sources:
        assert s.target_url.startswith("https://") and s.parser in {"rss", "jsonld"} and s.items_scraped_total == 0
        if s.detail_link_pattern:
            re.compile(s.detail_link_pattern)
    assert re.search(next(s for s in sources if s.name == "JobNet Cambodia").detail_link_pattern,
                     "/job/specialist-content-marketing-passapp/7096")
    # Logs only ever show real runs: nothing is seeded.
    assert await count(empty_session, ScraperLog) == 0


async def test_seed_is_idempotent(empty_session):
    await seed_initial_data(empty_session)
    users, opps = await count(empty_session, User), await count(empty_session, Opportunity)
    await seed_initial_data(empty_session)
    assert await count(empty_session, User) == users
    assert await count(empty_session, Opportunity) == opps


async def test_seed_creates_curated_on_first_run(empty_session):
    await seed_initial_data(empty_session)
    assert await count(empty_session, CuratedCollection) >= 1
