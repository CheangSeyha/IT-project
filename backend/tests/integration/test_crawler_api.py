"""Sprint 5: the Run button does a real crawl (against a fake web here) and logs what happened."""
import asyncio
from datetime import datetime, timedelta

import pytest

from app.core.database import async_session_maker
from app.models.scraper import ScraperLog, ScraperSource, ScraperStatus
from app.services.crawler import runner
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


async def test_manual_listing_is_never_overwritten_by_the_crawler(client, admin_headers, fake_web):
    # Posted by hand (an admin, so it is live without review and the catalogue search finds it).
    await client.post(OPP, headers=admin_headers, json={
        "title": "Accountant", "organization": "Example Tech Co., Ltd", "category": "job",
        "location_type": "local", "description": "Posted by hand"})
    serve_jobs(fake_web)
    log = await run(client, admin_headers, (await add_source(client, admin_headers, JOB_SOURCE))["id"])
    assert log["duplicates"] == 1
    [acc] = await listing(client, "Accountant")
    assert acc["description"] == "Posted by hand"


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


# --- scheduled or manual retrieval (test plan: docs/testing/scheduled-retrieval-test-plan.md) ---
async def only_these_sources(*ids):
    """Pause the seeded sources so the scheduler sees only the ones a test adds."""
    async with async_session_maker() as db:
        await db.execute(ScraperSource.__table__.update().where(ScraperSource.id.notin_(ids)).values(status=ScraperStatus.PAUSED))
        await db.commit()


# SR-02
async def test_scheduler_runs_only_scheduled_sources(client, admin_headers, fake_web):
    serve_jobs(fake_web)
    fake_web.add(FEED_SOURCE["target_url"], RSS, "application/rss+xml")
    auto = await add_source(client, admin_headers, {**JOB_SOURCE, "schedule_mode": "scheduled", "schedule_interval": "Daily"})
    manual = await add_source(client, admin_headers, {**FEED_SOURCE, "schedule_mode": "manual"})
    await only_these_sources(auto["id"], manual["id"])

    assert await run_due_sources(async_session_maker, fake_web) == 1
    assert FEED_SOURCE["target_url"] not in fake_web.requested
    logs = (await client.get(f"{API}/logs", headers=admin_headers)).json()
    assert [(l["source_name"], l["triggered_by"]) for l in logs if l["source_name"] in (auto["name"], manual["name"])] == [
        (auto["name"], "scheduled")
    ]
    # A day later the scheduled source is due again; the manual one still never runs.
    assert await run_due_sources(async_session_maker, fake_web, now=datetime.utcnow() + timedelta(days=1, minutes=1)) == 1
    assert FEED_SOURCE["target_url"] not in fake_web.requested


# SR-03
async def test_manual_run_is_logged_as_manual(client, admin_headers, fake_web):
    fake_web.add(FEED_SOURCE["target_url"], RSS, "application/rss+xml")
    src = await add_source(client, admin_headers, {**FEED_SOURCE, "schedule_mode": "manual"})
    entry = await run(client, admin_headers, src["id"])
    assert entry["status"] == "SUCCESS" and entry["triggered_by"] == "manual"


# SR-04
async def test_scheduled_source_needs_a_valid_interval(client, admin_headers):
    bad = await client.post(f"{API}/sources", json={**FEED_SOURCE, "schedule_mode": "scheduled", "schedule_interval": "sometimes"},
                            headers=admin_headers)
    assert bad.status_code == 422 and "how often" in bad.json()["detail"]
    assert (await client.post(f"{API}/sources", json={**FEED_SOURCE, "schedule_mode": "often"}, headers=admin_headers)).status_code == 422
    src = await add_source(client, admin_headers, {**FEED_SOURCE, "schedule_mode": "manual", "schedule_interval": "Manual Only"})
    assert src["schedule_mode"] == "manual" and src["next_run_at"] is None
    # Switching it to scheduled without a readable interval is refused too.
    res = await client.put(f"{API}/sources/{src['id']}", json={"schedule_mode": "scheduled"}, headers=admin_headers)
    assert res.status_code == 422
    res = await client.put(f"{API}/sources/{src['id']}", json={"schedule_mode": "scheduled", "schedule_interval": "Weekly"},
                           headers=admin_headers)
    assert res.status_code == 200 and res.json()["schedule_mode"] == "scheduled"


# SR-05
async def test_switching_mode_keeps_the_interval(client, admin_headers):
    src = await add_source(client, admin_headers, {**FEED_SOURCE, "schedule_interval": "Every 12 hours"})
    assert src["schedule_mode"] == "scheduled"  # the default for a new source
    off = (await client.put(f"{API}/sources/{src['id']}", json={"schedule_mode": "manual"}, headers=admin_headers)).json()
    assert off["schedule_interval"] == "Every 12 hours" and off["next_run_at"] is None
    on = (await client.put(f"{API}/sources/{src['id']}", json={"schedule_mode": "scheduled"}, headers=admin_headers)).json()
    assert on["schedule_interval"] == "Every 12 hours" and on["next_run_at"] is not None
    # null leaves it as it is instead of failing on the NOT NULL column
    same = await client.put(f"{API}/sources/{src['id']}", json={"schedule_mode": None}, headers=admin_headers)
    assert same.status_code == 200 and same.json()["schedule_mode"] == "scheduled"


# SR-06
async def test_next_run_at(client, admin_headers):
    src = await add_source(client, admin_headers, {**FEED_SOURCE, "schedule_interval": "Every 6 hours"})
    before = datetime.utcnow()
    assert datetime.fromisoformat(src["next_run_at"]) >= before - timedelta(seconds=5)  # never ran: due now
    last = datetime.utcnow() - timedelta(hours=1)
    async with async_session_maker() as db:
        await db.execute(ScraperSource.__table__.update().where(ScraperSource.id == src["id"]).values(last_run_at=last))
        await db.commit()
    listed = {s["id"]: s for s in (await client.get(f"{API}/sources", headers=admin_headers)).json()}
    assert datetime.fromisoformat(listed[src["id"]]["next_run_at"]) == last + timedelta(hours=6)
    paused = (await client.put(f"{API}/sources/{src['id']}", json={"status": "paused"}, headers=admin_headers)).json()
    assert paused["next_run_at"] is None


# SR-07
async def test_retrieve_while_running_is_refused(client, admin_headers, fake_web):
    fake_web.add(FEED_SOURCE["target_url"], RSS, "application/rss+xml")
    src = await add_source(client, admin_headers, FEED_SOURCE)
    lock = runner._locks.setdefault(src["id"], asyncio.Lock())
    await lock.acquire()  # as if the scheduler were crawling it right now
    try:
        res = await client.post(f"{API}/sources/{src['id']}/run", headers=admin_headers)
        assert res.status_code == 409 and "already" in res.json()["detail"]
    finally:
        lock.release()
    assert (await run(client, admin_headers, src["id"]))["status"] == "SUCCESS"
    async with async_session_maker() as db:  # the refused click left no log behind
        count = len((await db.execute(ScraperLog.__table__.select().where(ScraperLog.scraper_source_id == src["id"]))).all())
    assert count == 1


# SR-08
async def test_schedule_status(client, admin_headers, staff_headers):
    res = await client.get(f"{API}/schedule", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["enabled"] is False  # tests run with CRAWLER_OFFLINE, so the loop never starts
    assert set(body) == {"enabled", "check_minutes", "last_check_at"}
    assert (await client.get(f"{API}/schedule", headers=staff_headers)).status_code == 403
