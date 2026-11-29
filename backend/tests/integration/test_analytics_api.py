"""Sprint 4: staff analytics are counted from real events, never estimated."""
from datetime import datetime, timedelta

import pytest
from sqlalchemy import update

from app.core.database import async_session_maker
from app.models.analytics import OpportunityView, SearchLog
from tests.conftest import auth_headers, STUDENT, TEACHER

OPP = "/api/v1/opportunities"
ANALYTICS = "/api/v1/tracking/analytics"


async def analytics(client, staff_headers):
    res = await client.get(ANALYTICS, headers=staff_headers)
    assert res.status_code == 200
    return res.json()


async def first_id(client):
    return (await client.get(f"{OPP}?page_size=1")).json()["items"][0]["id"]


async def search(client, q, headers=None, log=True):
    return (await client.get(OPP, params={"q": q, "log_search": str(log).lower()}, headers=headers)).json()


# --- fresh database: zeros, not invented numbers ---
async def test_empty_engagement_is_zero(client, staff_headers):
    data = await analytics(client, staff_headers)
    assert data["opportunity_views"] == 0 and data["views_last_7_days"] == 0
    assert data["views_change_pct"] is None
    assert data["top_searches"] == [] and data["top_viewed"] == []
    assert data["engagement_events"] == 0
    assert set(data["category_engagement"].values()) == {0}
    assert "school_work" in data["category_engagement"]


async def test_listing_skills_are_real_counts(client, staff_headers):
    skills = {s["skill"]: s["listings"] for s in (await analytics(client, staff_headers))["top_listing_skills"]}
    # Python appears in 5 seeded listings; nothing is multiplied.
    assert skills["Python"] == 5
    assert max(skills.values()) <= 13


# --- views ---
async def test_view_is_recorded_and_counted(client, staff_headers):
    oid = await first_id(client)
    assert (await client.post(f"{OPP}/{oid}/view")).json() == {"recorded": True}
    data = await analytics(client, staff_headers)
    assert data["opportunity_views"] == 1 and data["views_last_7_days"] == 1
    assert data["top_viewed"][0]["id"] == oid and data["top_viewed"][0]["views"] == 1


async def test_signed_in_repeat_views_count_once(client, student_headers, staff_headers):
    oid = await first_id(client)
    assert (await client.post(f"{OPP}/{oid}/view", headers=student_headers)).json()["recorded"] is True
    assert (await client.post(f"{OPP}/{oid}/view", headers=student_headers)).json()["recorded"] is False
    data = await analytics(client, staff_headers)
    assert data["opportunity_views"] == 1 and data["unique_viewers"] == 1


async def test_view_of_missing_listing_is_404(client):
    assert (await client.post(f"{OPP}/999999/view")).status_code == 404


async def test_week_over_week_change(client, staff_headers):
    oid = await first_id(client)
    now = datetime.utcnow()
    async with async_session_maker() as db:
        db.add_all([OpportunityView(opportunity_id=oid, viewed_at=now - timedelta(days=9)) for _ in range(2)])
        db.add_all([OpportunityView(opportunity_id=oid, viewed_at=now - timedelta(hours=1)) for _ in range(3)])
        await db.commit()
    data = await analytics(client, staff_headers)
    assert data["views_last_7_days"] == 3 and data["views_change_pct"] == 50


# --- searches ---
async def test_catalogue_search_is_logged_and_ranked(client, staff_headers):
    for q in ["Python", "python ", "PYTHON", "scholarship"]:
        await search(client, q)
    top = (await analytics(client, staff_headers))["top_searches"]
    assert top[0] == {"query": "python", "count": 3, "previous_count": 0, "change_pct": None}
    assert top[1]["query"] == "scholarship"


async def test_searches_are_not_logged_unless_asked(client, staff_headers):
    await search(client, "python", log=False)
    await client.get(OPP, params={"q": "python", "log_search": "true", "page": 2})  # loading more isn't a new search
    await search(client, "a")  # too short
    assert (await analytics(client, staff_headers))["top_searches"] == []


async def test_typing_merges_into_one_search_for_a_signed_in_user(client, student_headers, staff_headers):
    for partial in ["py", "pyth", "python"]:
        await search(client, partial, headers=student_headers)
    await search(client, "react", headers=student_headers)  # a different search
    top = {s["query"]: s["count"] for s in (await analytics(client, staff_headers))["top_searches"]}
    assert top == {"python": 1, "react": 1}


async def test_zero_result_searches_are_reported(client, staff_headers):
    await search(client, "underwater basket weaving")
    data = await analytics(client, staff_headers)
    assert data["searches_without_results"] == [{"query": "underwater basket weaving", "count": 1}]


async def test_search_change_compares_with_previous_month(client, staff_headers):
    now = datetime.utcnow()
    async with async_session_maker() as db:
        db.add_all([SearchLog(query="python", searched_at=now - timedelta(days=40), results=5) for _ in range(2)])
        db.add_all([SearchLog(query="python", searched_at=now - timedelta(days=1), results=5) for _ in range(3)])
        await db.commit()
    top = (await analytics(client, staff_headers))["top_searches"][0]
    assert top == {"query": "python", "count": 3, "previous_count": 2, "change_pct": 50}


# --- category engagement ---
async def test_category_engagement_counts_views_bookmarks_and_applications(client, student_headers, staff_headers):
    items = (await client.get(f"{OPP}?page_size=100")).json()["items"]
    job = next(i["id"] for i in items if i["category"] == "job")
    scholarship = next(i["id"] for i in items if i["category"] == "scholarship")
    await client.post(f"{OPP}/{job}/view")
    await client.post(f"/api/v1/tracking/bookmarks/{job}", headers=student_headers)
    await client.post("/api/v1/tracking/applications", json={"opportunity_id": job}, headers=student_headers)
    await client.post(f"{OPP}/{scholarship}/view")

    data = await analytics(client, staff_headers)
    assert data["engagement_events"] == 4
    assert data["category_engagement"]["job"] == 75 and data["category_engagement"]["scholarship"] == 25


@pytest.mark.parametrize("who,code", [(STUDENT, 403), (TEACHER, 403)])
async def test_analytics_stay_staff_only(client, who, code):
    assert (await client.get(ANALYTICS, headers=await auth_headers(client, who))).status_code == code


# --- counts follow the filters (pagination needs server-side counts) ---
async def test_counts_without_filters(client):
    counts = (await client.get(f"{OPP}/counts")).json()
    assert counts["all"] == 13 and counts["school_work"] == 2


async def test_counts_follow_filters_but_ignore_category(client):
    counts = (await client.get(f"{OPP}/counts", params={"location_type": "international", "category": "job"})).json()
    listed = (await client.get(f"{OPP}", params={"location_type": "international", "page_size": 100})).json()
    assert counts["all"] == listed["total"]
    assert counts["scholarship"] == sum(1 for i in listed["items"] if i["category"] == "scholarship")


async def test_counts_follow_python_side_filters(client, student_headers):
    counts = (await client.get(f"{OPP}/counts", params={"min_match": 60}, headers=student_headers)).json()
    listed = (await client.get(f"{OPP}", params={"min_match": 60, "page_size": 100}, headers=student_headers)).json()
    assert counts["all"] == listed["total"] > 0


async def test_pages_cover_every_listing_once(client):
    seen = []
    page = 1
    while True:
        body = (await client.get(OPP, params={"page": page, "page_size": 5})).json()
        seen += [i["id"] for i in body["items"]]
        if len(seen) >= body["total"]:
            break
        page += 1
    assert len(seen) == len(set(seen)) == 13
