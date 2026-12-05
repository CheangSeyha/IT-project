"""Sprint 5: the Run button does a real crawl (against a fake web here) and logs what happened."""
from datetime import datetime, timedelta

import pytest

from app.core.database import async_session_maker
from app.models.scraper import ScraperSource, ScraperStatus
from app.services.crawler.scheduler import run_due_sources
from tests.crawler_fakes import JOB_PAGE, LISTING_PAGE, RSS, FakeWeb, job_page

API = "/api/v1/scrapers"
OPP = "/api/v1/opportunities"
JOB_SOURCE = {"name": "Example Jobs", "target_url": "https://jobs.example/list", "category": "job",
              "parser": "jsonld", "detail_link_pattern": r"^/job/[^/]+/\d+$"}
FEED_SOURCE = {"name": "Example Scholarships", "target_url": "https://scholarships.example/feed/",
               "category": "scholarship", "location_type": "international", "parser": "rss"}


def serve_jobs(web: FakeWeb):
    web.add("https://jobs.example/list", LISTING_PAGE)
    web.add("https://jobs.example/job/junior-python-developer/101", JOB_PAGE)
    web.add("https://jobs.example/job/accountant/102", job_page("Accountant"))
    web.fail("https://jobs.example/job/broken-page/103")


async def add_source(client, headers, body):
    res = await client.post(f"{API}/sources", json=body, headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def run(client, headers, source_id):
    res = await client.post(f"{API}/sources/{source_id}/run", headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def listing(client, title):
    items = (await client.get(OPP, params={"q": title, "page_size": 100})).json()["items"]
    return [i for i in items if i["title"] == title]


async def test_job_board_run_saves_real_listings(client, admin_headers, fake_web):
    serve_jobs(fake_web)
    src = await add_source(client, admin_headers, JOB_SOURCE)
    log = await run(client, admin_headers, src["id"])
    assert log["status"] == "PARTIAL"  # one detail page was broken
    assert log["items_found"] == 2 and log["new_items"] == 2 and log["duplicates"] == 0
    assert "1 page(s) failed" in log["error_message"]

    [job] = await listing(client, "Junior Python Developer")
    assert job["organization"] == "Example Tech Co., Ltd" and job["province_city"] == "Phnom Penh"
    assert job["deadline"].startswith("2027-01-24") and job["skills"] == "Python, FastAPI, SQL"
    assert job["source_name"] == "Example Jobs" and job["is_verified"] is False and job["created_by"] is None
    assert job["source_url"] == "https://jobs.example/job/junior-python-developer/101"

    sources = {s["id"]: s for s in (await client.get(f"{API}/sources", headers=admin_headers)).json()}
    assert sources[src["id"]]["items_scraped_total"] == 2 and sources[src["id"]]["last_run_at"]


async def test_feed_run(client, admin_headers, fake_web):
    fake_web.add(FEED_SOURCE["target_url"], RSS, "application/rss+xml")
    src = await add_source(client, admin_headers, FEED_SOURCE)
    log = await run(client, admin_headers, src["id"])
    assert log["status"] == "SUCCESS" and log["new_items"] == 3
    [boot] = await listing(client, "Data Science Bootcamp for Young Women")
    assert boot["category"] == "upskilling" and boot["location_type"] == "international"


async def test_second_run_finds_duplicates_and_refreshes_them(client, admin_headers, fake_web):
    serve_jobs(fake_web)
    src = await add_source(client, admin_headers, JOB_SOURCE)
    await run(client, admin_headers, src["id"])
    # The site extends the deadline.
    fake_web.add("https://jobs.example/job/accountant/102", job_page("Accountant").replace("2027-02-01", "2027-03-15"))
    log = await run(client, admin_headers, src["id"])
    assert log["new_items"] == 0 and log["duplicates"] == 2
    [acc] = await listing(client, "Accountant")
    assert acc["deadline"].startswith("2027-03-15")
    assert len(await listing(client, "Accountant")) == 1


async def test_same_job_on_another_source_is_a_duplicate(client, admin_headers, fake_web):
    serve_jobs(fake_web)
    await run(client, admin_headers, (await add_source(client, admin_headers, JOB_SOURCE))["id"])
    # A second board republishes the same job with different punctuation/case and URL.
    fake_web.add("https://other.example/feed", JOB_PAGE.replace("Junior Python Developer", "junior python developer!"))
    other = await add_source(client, admin_headers, {"name": "Other Board", "target_url": "https://other.example/feed",
                                                     "category": "job", "parser": "jsonld"})
    log = await run(client, admin_headers, other["id"])
    assert log["new_items"] == 0 and log["duplicates"] == 1


async def test_manual_listing_is_never_overwritten_by_the_crawler(client, admin_headers, staff_headers, fake_web):
    await client.post(OPP, headers=staff_headers, json={
        "title": "Accountant", "organization": "Example Tech Co., Ltd", "category": "job",
        "location_type": "local", "description": "Posted by staff"})
    serve_jobs(fake_web)
    log = await run(client, admin_headers, (await add_source(client, admin_headers, JOB_SOURCE))["id"])
    assert log["duplicates"] == 1
    [acc] = await listing(client, "Accountant")
    assert acc["description"] == "Posted by staff"


async def test_unreachable_site_is_logged_as_an_error_and_recovers(client, admin_headers, fake_web):
    src = await add_source(client, admin_headers, JOB_SOURCE)
    log = await run(client, admin_headers, src["id"])
    assert log["status"] == "ERROR" and "HTTP 404" in log["error_message"]
    assert log["new_items"] == 0
    status = lambda: client.get(f"{API}/sources", headers=admin_headers)
    assert next(s for s in (await status()).json() if s["id"] == src["id"])["status"] == "error"

    serve_jobs(fake_web)
    assert (await run(client, admin_headers, src["id"]))["status"] == "PARTIAL"
    assert next(s for s in (await status()).json() if s["id"] == src["id"])["status"] == "active"


async def test_page_without_feed_or_job_data_explains_why(client, admin_headers, fake_web):
    fake_web.add("https://spa.example/", "<html><div id=app></div><script src=app.js></script></html>")
    src = await add_source(client, admin_headers, {"name": "SPA", "target_url": "https://spa.example/", "category": "job"})
    log = await run(client, admin_headers, src["id"])
    assert log["status"] == "ERROR" and "No RSS/Atom items or schema.org JobPosting data" in log["error_message"]


async def test_offline_mode_never_touches_the_network(client, admin_headers):
    # No fake_web here: the real dependency is used, and CRAWLER_OFFLINE is set for tests.
    src = await add_source(client, admin_headers, JOB_SOURCE)
    log = await run(client, admin_headers, src["id"])
    assert log["status"] == "ERROR" and "CRAWLER_OFFLINE" in log["error_message"]


@pytest.mark.parametrize("body,message", [
    ({"target_url": "ftp://x"}, "http"),
    ({"parser": "magic"}, "Parser"),
    ({"detail_link_pattern": "(["}, "regular expression"),
    ({"max_items": 500}, "between 1 and 100"),
])
async def test_invalid_source_settings_are_rejected(client, admin_headers, body, message):
    res = await client.post(f"{API}/sources", json={**JOB_SOURCE, **body}, headers=admin_headers)
    assert res.status_code == 422 and message in res.json()["detail"]


async def test_update_pause_and_resume(client, admin_headers):
    src = await add_source(client, admin_headers, JOB_SOURCE)
    res = await client.put(f"{API}/sources/{src['id']}", json={"status": "paused", "max_items": 5}, headers=admin_headers)
    assert res.status_code == 200 and res.json()["status"] == "paused" and res.json()["max_items"] == 5
    res = await client.put(f"{API}/sources/{src['id']}", json={"detail_link_pattern": ""}, headers=admin_headers)
    assert res.json()["detail_link_pattern"] is None
    assert (await client.put(f"{API}/sources/{src['id']}", json={"parser": "magic"}, headers=admin_headers)).status_code == 422
    assert (await client.put(f"{API}/sources/99999", json={"status": "paused"}, headers=admin_headers)).status_code == 404


async def test_update_is_admin_only(client, staff_headers):
    assert (await client.put(f"{API}/sources/1", json={"status": "paused"}, headers=staff_headers)).status_code == 403


async def test_scheduler_runs_only_due_active_sources(client, admin_headers, fake_web):
    serve_jobs(fake_web)
    fake_web.add(FEED_SOURCE["target_url"], RSS, "application/rss+xml")
    due = await add_source(client, admin_headers, JOB_SOURCE)
    paused = await add_source(client, admin_headers, FEED_SOURCE)
    await client.put(f"{API}/sources/{paused['id']}", json={"status": "paused"}, headers=admin_headers)
    async with async_session_maker() as db:  # keep the seeded sources out of this test
        await db.execute(ScraperSource.__table__.update().where(ScraperSource.id.notin_([due["id"], paused["id"]]))
                         .values(status=ScraperStatus.PAUSED))
        await db.commit()

    ran = await run_due_sources(async_session_maker, fake_web)
    assert ran == 1
    assert fake_web.requested[0] == JOB_SOURCE["target_url"]
    assert await run_due_sources(async_session_maker, fake_web) == 0  # just ran: not due again for 6 hours
    later = datetime.utcnow() + timedelta(hours=7)
    assert await run_due_sources(async_session_maker, fake_web, now=later) == 1
