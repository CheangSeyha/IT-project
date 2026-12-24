"""Backend half of task 6: admin moderation of crawled listings (approve, hide or reject)."""
import pytest

from tests.conftest import new_opportunity
from tests.crawler_fakes import JOB_PAGE, LISTING_PAGE

API = "/api/v1/opportunities"
SCRAPERS = "/api/v1/scrapers"
JOB_SOURCE = {"name": "Example Jobs", "target_url": "https://jobs.example/list", "category": "job",
              "parser": "jsonld", "detail_link_pattern": r"^/job/[^/]+/\d+$"}


async def catalog_ids(client, headers=None, **params):
    res = await client.get(API, params={"page_size": 100, **params}, headers=headers or {})
    assert res.status_code == 200, res.text
    return [o["id"] for o in res.json()["items"]]


async def a_crawled_listing(client):
    res = await client.get(API, params={"page_size": 100})
    return next(o for o in res.json()["items"] if o["created_by"] is None)


async def moderate(client, opp_id, decision, headers, note=None):
    body = {"decision": decision} if note is None else {"decision": decision, "note": note}
    return await client.post(f"{API}/{opp_id}/moderate", json=body, headers=headers)


async def test_moderation_queue_lists_crawled_listings_admin_only(client, admin_headers, teacher_headers,
                                                                 student_headers):
    res = await client.get(f"{API}/moderation", headers=admin_headers)
    assert res.status_code == 200
    items = res.json()
    assert items and all(o["created_by"] is None for o in items)
    assert [o["review_status"] for o in items] == ["approved"] * len(items)

    for headers in (teacher_headers, student_headers):
        assert (await client.get(f"{API}/moderation", headers=headers)).status_code == 403
    assert (await client.get(f"{API}/moderation")).status_code == 401


async def test_approve_publishes_and_verifies_a_crawled_listing(client, admin_headers):
    opp = await a_crawled_listing(client)
    assert opp["is_verified"] is True  # seeded crawled listings may already be verified; approving keeps it true

    res = await moderate(client, opp["id"], "approve", admin_headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["review_status"] == "approved" and body["is_verified"] is True
    assert body["reviewed_at"] and body["review_note"] is None
    assert opp["id"] in await catalog_ids(client)


async def test_hide_takes_a_crawled_listing_off_the_catalogue_until_approved(client, admin_headers, student_headers):
    opp = await a_crawled_listing(client)
    res = await moderate(client, opp["id"], "hide", admin_headers, note="Looks like a duplicate")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["review_status"] == "hidden" and body["is_verified"] is False
    assert body["review_note"] == "Looks like a duplicate" and body["reviewed_at"]

    assert opp["id"] not in await catalog_ids(client)
    assert opp["id"] not in await catalog_ids(client, student_headers)
    assert (await client.get(f"{API}/{opp['id']}")).status_code == 404
    assert (await client.get(f"{API}/{opp['id']}", headers=student_headers)).status_code == 404
    assert (await client.get(f"{API}/{opp['id']}", headers=admin_headers)).json()["review_status"] == "hidden"
    assert (await client.post(f"/api/v1/tracking/bookmarks/{opp['id']}", headers=student_headers)).status_code == 404

    queue = (await client.get(f"{API}/moderation", params={"status": "hidden"}, headers=admin_headers)).json()
    assert [o["id"] for o in queue] == [opp["id"]]

    res = await moderate(client, opp["id"], "approve", admin_headers)
    assert res.status_code == 200, res.text
    assert res.json()["review_status"] == "approved" and res.json()["is_verified"] is True
    assert res.json()["review_note"] is None
    assert opp["id"] in await catalog_ids(client)


async def test_reject_needs_a_reason_and_keeps_the_crawled_listing_hidden(client, admin_headers, student_headers):
    opp = await a_crawled_listing(client)
    assert (await moderate(client, opp["id"], "reject", admin_headers)).status_code == 422
    assert (await moderate(client, opp["id"], "reject", admin_headers, note="   ")).status_code == 422

    res = await moderate(client, opp["id"], "reject", admin_headers, note="Not a real job")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["review_status"] == "rejected" and body["is_verified"] is False
    assert body["review_note"] == "Not a real job" and body["reviewed_at"]
    assert opp["id"] not in await catalog_ids(client)
    assert opp["id"] not in await catalog_ids(client, student_headers)
    assert (await client.get(f"{API}/{opp['id']}")).status_code == 404

    queue = (await client.get(f"{API}/moderation", params={"status": "rejected"}, headers=admin_headers)).json()
    assert [o["id"] for o in queue] == [opp["id"]]


async def test_moderation_is_admin_only_and_for_crawled_listings_only(
    client, admin_headers, teacher_headers, student_headers
):
    opp = await a_crawled_listing(client)
    assert (await moderate(client, opp["id"], "approve", teacher_headers)).status_code == 403
    assert (await moderate(client, opp["id"], "approve", student_headers)).status_code == 403
    assert (await moderate(client, opp["id"], "approve", {})).status_code == 401
    assert (await moderate(client, 999999, "approve", admin_headers)).status_code == 404
    assert (await moderate(client, opp["id"], "maybe", admin_headers)).status_code == 422

    posted = (await client.post(API, json=new_opportunity(), headers=teacher_headers)).json()
    res = await moderate(client, posted["id"], "hide", admin_headers)
    assert res.status_code == 409 and res.json()["detail"] == "Only crawled listings can be moderated here"


async def test_moderation_sticks_when_the_crawler_runs_again(client, admin_headers, fake_web):
    fake_web.add("https://jobs.example/list", LISTING_PAGE)
    fake_web.add("https://jobs.example/job/junior-python-developer/101", JOB_PAGE)
    src = (await client.post(f"{SCRAPERS}/sources", json=JOB_SOURCE, headers=admin_headers)).json()
    assert (await client.post(f"{SCRAPERS}/sources/{src['id']}/run", headers=admin_headers)).status_code == 200

    found = (await client.get(API, params={"q": "Junior Python Developer", "page_size": 100})).json()["items"]
    opp = next(o for o in found if o["title"] == "Junior Python Developer")
    assert (await moderate(client, opp["id"], "hide", admin_headers, note="Not relevant")).status_code == 200

    log = (await client.post(f"{SCRAPERS}/sources/{src['id']}/run", headers=admin_headers)).json()
    assert log["status"] == "PARTIAL" and log["duplicates"] >= 1
    assert opp["id"] not in await catalog_ids(client)
    detail = (await client.get(f"{API}/{opp['id']}", headers=admin_headers)).json()
    assert detail["review_status"] == "hidden" and detail["review_note"] == "Not relevant"
