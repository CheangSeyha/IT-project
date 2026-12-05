"""Keyword search through Meilisearch (a fake one here), its fallback to the database, and index sync."""
import pytest

from app.services import search as search_service
from app.services.search import rebuild_index, set_search, wait_for_sync
from tests.conftest import auth_headers, new_opportunity, STAFF, STUDENT, TEACHER
from tests.crawler_fakes import RSS
from tests.search_fakes import FakeMeili

OPP = "/api/v1/opportunities"
SEARCH = "/api/v1/search"


@pytest.fixture
async def meili(client):
    """Meilisearch turned on (a fake), with the seeded listings indexed."""
    fake = FakeMeili()
    set_search(fake.client())
    await rebuild_index()
    yield fake
    await wait_for_sync()
    set_search(None)


async def search(client, q, **params):
    res = await client.get(OPP, params={"q": q, "page_size": 100, **params})
    assert res.status_code == 200, res.text
    return res.json()


async def test_without_meilisearch_the_database_searches(client):
    body = await search(client, "Python")
    assert body["search_engine"] == "database" and body["total"] > 0
    assert (await search(client, "Pyhton"))["total"] == 0  # the database needs the exact text
    assert (await client.get(OPP)).json()["search_engine"] is None  # no keyword, no search engine


async def test_typo_finds_the_same_listings(client, meili):
    exact = await search(client, "Python")
    typo = await search(client, "Pyhton")
    assert typo["search_engine"] == "meilisearch"
    assert typo["total"] == exact["total"] > 0
    assert [i["id"] for i in typo["items"]] == [i["id"] for i in exact["items"]]


async def test_results_follow_meilisearch_order_and_pages(client, meili):
    ranking = search_service.get_search()
    expected = await ranking.search_ids("python")
    assert len(expected) >= 3
    page1 = (await client.get(OPP, params={"q": "python", "page_size": 2})).json()
    page2 = (await client.get(OPP, params={"q": "python", "page_size": 2, "page": 2})).json()
    assert page1["total"] == page2["total"] == len(expected)
    assert [i["id"] for i in page1["items"] + page2["items"]] == expected[:4]


async def test_filters_and_counts_still_apply(client, meili):
    everything = await search(client, "scholarshp")
    assert everything["total"] > 0 and {i["category"] for i in everything["items"]} == {"scholarship"}
    assert (await search(client, "scholarshp", category="job"))["total"] == 0
    counts = (await client.get(f"{OPP}/counts", params={"q": "scholarshp"})).json()
    assert counts["scholarship"] == everything["total"] and counts["all"] == everything["total"]


async def test_search_falls_back_to_the_database_when_meilisearch_is_down(client, meili):
    meili.down = True
    body = await search(client, "Python")
    assert body["search_engine"] == "database" and body["total"] > 0
    meili.down = False
    calls = meili.searches
    assert (await search(client, "Python"))["search_engine"] == "database"  # still resting after the failure
    assert meili.searches == calls


async def test_created_changed_and_deleted_listings_reach_the_index(client, meili, admin_headers):
    created = (await client.post(OPP, json=new_opportunity(title="Kubernetes Platform Intern"),
                                 headers=admin_headers)).json()
    await wait_for_sync()
    assert meili.docs()[created["id"]]["title"] == "Kubernetes Platform Intern"
    assert [i["id"] for i in (await search(client, "Kubernets"))["items"]] == [created["id"]]

    await client.put(f"{OPP}/{created['id']}", json={"title": "Terraform Platform Intern"}, headers=admin_headers)
    await wait_for_sync()
    assert meili.docs()[created["id"]]["title"] == "Terraform Platform Intern"
    assert (await search(client, "Kubernetes"))["total"] == 0

    await client.delete(f"{OPP}/{created['id']}", headers=admin_headers)
    await wait_for_sync()
    assert created["id"] not in meili.docs()


async def test_crawled_listings_reach_the_index(client, meili, admin_headers, fake_web):
    fake_web.add("https://scholarships.example/feed/", RSS, "application/rss+xml")
    src = (await client.post("/api/v1/scrapers/sources", headers=admin_headers, json={
        "name": "Example Scholarships", "target_url": "https://scholarships.example/feed/", "category": "scholarship",
    })).json()
    log = (await client.post(f"/api/v1/scrapers/sources/{src['id']}/run", headers=admin_headers)).json()
    assert log["new_items"] > 0
    await wait_for_sync()
    assert [i["title"] for i in (await search(client, "Erasmus Mundos"))["items"]] == [
        "Erasmus Mundus Joint Master Scholarship 2027"
    ]


async def test_failed_index_update_does_not_break_the_api(client, meili, admin_headers):
    meili.down = True
    res = await client.post(OPP, json=new_opportunity(title="Saved Anyway"), headers=admin_headers)
    assert res.status_code == 200
    await wait_for_sync()  # logged as a warning; the next rebuild adds it
    meili.down = False
    await rebuild_index()
    assert res.json()["id"] in meili.docs()


async def test_rebuild_removes_listings_deleted_while_it_was_down(client, meili, admin_headers):
    victim = next(iter(meili.docs()))
    meili.down = True
    await client.delete(f"{OPP}/{victim}", headers=admin_headers)
    await wait_for_sync()
    meili.down = False
    assert victim in meili.docs()  # missed while down
    res = await client.post(f"{SEARCH}/reindex", headers=admin_headers)
    assert res.status_code == 200
    assert victim not in meili.docs() and "opportunities_rebuild" not in meili.indexes
    assert res.json()["documents"] == len(meili.docs())


async def test_status_reports_the_index(client, meili, admin_headers):
    status = (await client.get(f"{SEARCH}/status", headers=admin_headers)).json()
    assert status["enabled"] and status["ready"] and status["healthy"] and status["engine"] == "meilisearch"
    assert status["documents"] == status["database_listings"] > 0

    meili.down = True
    status = (await client.get(f"{SEARCH}/status", headers=admin_headers)).json()
    assert status["engine"] == "database" and status["error"]
    assert (await client.post(f"{SEARCH}/reindex", headers=admin_headers)).status_code == 503


async def test_status_and_reindex_when_meilisearch_is_off(client, admin_headers):
    status = (await client.get(f"{SEARCH}/status", headers=admin_headers)).json()
    assert status == {"enabled": False, "ready": False, "healthy": False, "documents": None,
                      "database_listings": status["database_listings"], "engine": "database", "error": None}
    assert (await client.post(f"{SEARCH}/reindex", headers=admin_headers)).status_code == 503


@pytest.mark.parametrize("who", [STUDENT, TEACHER, STAFF])
async def test_only_admins_manage_the_index(client, who):
    headers = await auth_headers(client, who)
    assert (await client.get(f"{SEARCH}/status", headers=headers)).status_code == 403
    assert (await client.post(f"{SEARCH}/reindex", headers=headers)).status_code == 403
