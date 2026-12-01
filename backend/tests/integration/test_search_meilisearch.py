"""The same search against a real Meilisearch, to check its typo tolerance and our index settings.

Skipped unless MEILI_TEST_URL is set. To run it:

    docker run -d --rm --name meili-test -p 7700:7700 -e MEILI_MASTER_KEY=testMasterKey123 getmeili/meilisearch:v1.6
    MEILI_TEST_URL=http://localhost:7700 MEILI_TEST_KEY=testMasterKey123 pytest tests/integration/test_search_meilisearch.py
    docker stop meili-test

It uses its own index (opportunities_test), so it never touches the app's index.
"""
import os
import uuid

import pytest

from app.services.search import MeiliSearch, SEARCHABLE, rebuild_index, set_search, wait_for_sync
from tests.conftest import new_opportunity

URL = os.environ.get("MEILI_TEST_URL")
pytestmark = pytest.mark.skipif(not URL, reason="set MEILI_TEST_URL to test against a real Meilisearch")
OPP = "/api/v1/opportunities"


@pytest.fixture
async def real_meili(client):
    index = f"opportunities_test_{uuid.uuid4().hex[:8]}"
    search = MeiliSearch(URL, os.environ.get("MEILI_TEST_KEY", ""), index)
    set_search(search)
    await rebuild_index()
    yield search
    await wait_for_sync()
    set_search(None)
    await search._request("DELETE", f"/indexes/{index}")
    await search.close()


async def titles(client, q, **params):
    body = (await client.get(OPP, params={"q": q, "page_size": 100, **params})).json()
    assert body["search_engine"] == "meilisearch"
    return [i["title"] for i in body["items"]]


async def test_index_settings(real_meili):
    settings = await real_meili._request("GET", f"/indexes/{real_meili.index}/settings")
    assert settings["searchableAttributes"] == SEARCHABLE
    assert settings["typoTolerance"]["enabled"] is True


@pytest.mark.parametrize("typo,exact", [
    ("pyhton", "python"),
    ("scholarshp", "scholarship"),
    ("phnom phen", "phnom penh"),
    ("machne lerning", "machine learning"),
])
async def test_typos_find_what_the_right_spelling_finds(client, real_meili, typo, exact):
    found = await titles(client, exact)
    assert found and await titles(client, typo) == found


async def test_title_match_ranks_first(client, real_meili, admin_headers):
    in_title = (await client.post(OPP, json=new_opportunity(title="Rust Developer", description="Systems work"),
                                  headers=admin_headers)).json()
    in_text = (await client.post(OPP, json=new_opportunity(title="Backend Developer", description="Some Rust later"),
                                 headers=admin_headers)).json()
    await wait_for_sync()
    import asyncio
    for _ in range(50):  # Meilisearch indexes in the background; give it a moment
        found = await titles(client, "rust")
        if len(found) >= 2:
            break
        await asyncio.sleep(0.1)
    assert found[:2] == [in_title["title"], in_text["title"]]
