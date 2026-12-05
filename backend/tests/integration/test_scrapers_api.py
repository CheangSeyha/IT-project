import pytest

from tests.conftest import auth_headers, STAFF, TEACHER, STUDENT
from tests.crawler_fakes import RSS

API = "/api/v1/scrapers"
SOURCE = {"name": "Test Board", "target_url": "https://example.com/jobs", "category": "job"}


@pytest.mark.parametrize("method,path", [
    ("get", "/sources"), ("post", "/sources"), ("delete", "/sources/1"),
    ("post", "/sources/1/run"), ("get", "/logs"), ("get", "/health-metrics"),
])
@pytest.mark.parametrize("who", [STAFF, TEACHER, STUDENT])
async def test_non_admin_forbidden(client, method, path, who):
    kwargs = {"headers": await auth_headers(client, who)}
    if method == "post" and path == "/sources":
        kwargs["json"] = SOURCE
    assert (await getattr(client, method)(f"{API}{path}", **kwargs)).status_code == 403


async def test_anonymous_unauthorized(client):
    assert (await client.get(f"{API}/sources")).status_code == 401


async def test_list_sources(client, admin_headers):
    res = await client.get(f"{API}/sources", headers=admin_headers)
    assert res.status_code == 200
    ids = [s["id"] for s in res.json()]
    assert ids == sorted(ids) and len(ids) >= 1


async def test_create_run_and_delete_source(client, admin_headers, fake_web):
    fake_web.add(SOURCE["target_url"], RSS, "application/rss+xml")
    src = (await client.post(f"{API}/sources", json=SOURCE, headers=admin_headers)).json()
    assert src["status"] == "active" and src["items_scraped_total"] == 0
    assert src["location_type"] == "local" and src["schedule_interval"] == "Every 6 hours"

    log = await client.post(f"{API}/sources/{src['id']}/run", headers=admin_headers)
    assert log.status_code == 200
    assert log.json()["source_name"] == "Test Board" and log.json()["status"] == "SUCCESS"

    after = next(s for s in (await client.get(f"{API}/sources", headers=admin_headers)).json() if s["id"] == src["id"])
    assert after["items_scraped_total"] == log.json()["new_items"]
    assert after["last_run_at"] is not None

    logs = (await client.get(f"{API}/logs", headers=admin_headers)).json()
    assert logs[0]["id"] == log.json()["id"]  # newest first

    assert (await client.delete(f"{API}/sources/{src['id']}", headers=admin_headers)).status_code == 200
    assert (await client.delete(f"{API}/sources/{src['id']}", headers=admin_headers)).status_code == 404


async def test_run_missing_source(client, admin_headers):
    assert (await client.post(f"{API}/sources/99999/run", headers=admin_headers)).status_code == 404


async def test_create_source_invalid(client, admin_headers):
    assert (await client.post(f"{API}/sources", json={"name": "x"}, headers=admin_headers)).status_code == 422


async def test_logs_limited_to_20(client, admin_headers):
    for _ in range(22):
        await client.post(f"{API}/sources/1/run", headers=admin_headers)
    assert len((await client.get(f"{API}/logs", headers=admin_headers)).json()) == 20


async def test_health_metrics_match_sources(client, admin_headers):
    await client.post(f"{API}/sources/1/run", headers=admin_headers)  # nothing is seeded: make one real log
    m = (await client.get(f"{API}/health-metrics", headers=admin_headers)).json()
    sources = (await client.get(f"{API}/sources", headers=admin_headers)).json()
    assert m["total_sources"] == len(sources)
    assert m["active_sources"] == sum(s["status"] == "active" for s in sources)
    assert m["total_items_scraped"] == sum(s["items_scraped_total"] for s in sources)
    assert len(m["recent_logs"]) <= 5
    assert m["last_crawl_time"] == m["recent_logs"][0]["started_at"]


async def test_source_names_are_unique(client, admin_headers):
    first = (await client.post(f"{API}/sources", json=SOURCE, headers=admin_headers)).json()
    res = await client.post(f"{API}/sources", json=SOURCE, headers=admin_headers)
    assert res.status_code == 409 and res.json()["detail"] == "A scraper source named 'Test Board' already exists"

    other = (await client.post(f"{API}/sources", json={**SOURCE, "name": "Other Board"}, headers=admin_headers)).json()
    res = await client.put(f"{API}/sources/{other['id']}", json={"name": "Test Board"}, headers=admin_headers)
    assert res.status_code == 409
    # Saving a source with its own name is fine.
    res = await client.put(f"{API}/sources/{first['id']}", json={"name": "Test Board", "max_items": 5},
                           headers=admin_headers)
    assert res.status_code == 200 and res.json()["max_items"] == 5


async def test_renamed_source_keeps_its_run_history(client, admin_headers, fake_web):
    fake_web.add(SOURCE["target_url"], RSS, "application/rss+xml")
    src = (await client.post(f"{API}/sources", json=SOURCE, headers=admin_headers)).json()
    await client.post(f"{API}/sources/{src['id']}/run", headers=admin_headers)
    await client.put(f"{API}/sources/{src['id']}", json={"name": "Renamed Board"}, headers=admin_headers)

    after = next(s for s in (await client.get(f"{API}/sources", headers=admin_headers)).json() if s["id"] == src["id"])
    assert after["name"] == "Renamed Board" and after["runs"] == 1 and after["success_rate"] == 100.0


async def test_deleted_source_leaves_its_listings_and_logs_unlinked(client, admin_headers, fake_web):
    from sqlalchemy import select
    from app.core.database import async_session_maker
    from app.models import Opportunity, ScraperLog

    fake_web.add(SOURCE["target_url"], RSS, "application/rss+xml")
    src = (await client.post(f"{API}/sources", json=SOURCE, headers=admin_headers)).json()
    log = (await client.post(f"{API}/sources/{src['id']}/run", headers=admin_headers)).json()
    assert log["new_items"] > 0
    async with async_session_maker() as db:
        linked = (await db.execute(select(Opportunity.id).where(Opportunity.scraper_source_id == src["id"]))).all()
    assert len(linked) == log["new_items"]

    assert (await client.delete(f"{API}/sources/{src['id']}", headers=admin_headers)).status_code == 200
    async with async_session_maker() as db:
        listings = (await db.execute(select(Opportunity.scraper_source_id).where(Opportunity.source_name == "Test Board"))).scalars().all()
        logs = (await db.execute(select(ScraperLog.scraper_source_id).where(ScraperLog.id == log["id"]))).scalars().all()
    assert listings and set(listings) == {None}  # listings are kept, unlinked
    assert logs == [None]
