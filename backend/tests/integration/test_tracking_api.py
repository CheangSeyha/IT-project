import asyncio

import pytest
from sqlalchemy import select, func

from app.core.database import async_session_maker
from app.models.tracking import Bookmark
from tests.conftest import auth_headers, verify, STUDENT, TEACHER, STAFF, ADMIN

API = "/api/v1/tracking"


# --- bookmarks ---
async def test_bookmark_toggle_on_and_off(client, student_headers):
    on = await client.post(f"{API}/bookmarks/1", headers=student_headers)
    assert on.json()["bookmarked"] is True
    assert [o["id"] for o in (await client.get(f"{API}/bookmarks", headers=student_headers)).json()] == [1]
    off = await client.post(f"{API}/bookmarks/1", headers=student_headers)
    assert off.json()["bookmarked"] is False
    assert (await client.get(f"{API}/bookmarks", headers=student_headers)).json() == []


async def test_bookmarks_are_per_user(client, student_headers, teacher_headers):
    await client.post(f"{API}/bookmarks/1", headers=student_headers)
    assert (await client.get(f"{API}/bookmarks", headers=teacher_headers)).json() == []


async def test_bookmarks_list_newest_first_and_flagged(client, student_headers):
    for opp_id in (1, 2, 3):
        await client.post(f"{API}/bookmarks/{opp_id}", headers=student_headers)
    items = (await client.get(f"{API}/bookmarks", headers=student_headers)).json()
    assert [o["id"] for o in items] == [3, 2, 1]
    assert all(o["is_bookmarked"] for o in items)


async def test_bookmarks_require_login(client):
    assert (await client.get(f"{API}/bookmarks")).status_code == 401
    assert (await client.post(f"{API}/bookmarks/1")).status_code == 401


async def test_bookmark_missing_opportunity_404(client, student_headers):
    assert (await client.post(f"{API}/bookmarks/999999", headers=student_headers)).status_code == 404


async def test_concurrent_bookmarks_no_duplicates(client, student_headers):
    await asyncio.gather(*[client.post(f"{API}/bookmarks/2", headers=student_headers) for _ in range(6)])
    async with async_session_maker() as s:
        n = (await s.execute(select(func.count()).select_from(Bookmark))).scalar_one()
    assert n <= 1


# --- applications (removed: students only save listings) ---
async def test_application_tracker_routes_are_gone(client, student_headers):
    assert (await client.get(f"{API}/applications", headers=student_headers)).status_code == 404
    assert (await client.post(f"{API}/applications", json={"opportunity_id": 1},
                              headers=student_headers)).status_code == 404


# --- curated lists were removed (out of scope) ---
async def test_curated_routes_are_gone(client, teacher_headers):
    assert (await client.get(f"{API}/curated")).status_code == 404
    res = await client.post(f"{API}/curated", json={"title": "x", "opportunity_ids": [1]}, headers=teacher_headers)
    assert res.status_code == 404


# --- analytics ---
@pytest.mark.parametrize("who,code", [(STAFF, 200), (ADMIN, 200), (TEACHER, 403), (STUDENT, 403)])
async def test_analytics_access(client, who, code):
    res = await client.get(f"{API}/analytics", headers=await auth_headers(client, who))
    assert res.status_code == code
    if code == 200:
        assert {"opportunity_views", "verified_postings", "top_searches", "top_listing_skills", "category_engagement"} <= set(res.json())


async def test_analytics_verified_count_is_real(client, staff_headers):
    data = (await client.get(f"{API}/analytics", headers=staff_headers)).json()
    verified = (await client.get("/api/v1/opportunities?is_verified=true")).json()["total"]
    assert data["verified_postings"] == verified


async def test_analytics_bookmarks_reflect_db(client, staff_headers):
    assert (await client.get(f"{API}/analytics", headers=staff_headers)).json()["student_bookmarks"] == 0


# --- notifications ---
async def test_notifications_public_and_typed(client):
    res = await client.get(f"{API}/notifications")
    assert res.status_code == 200
    notes = res.json()
    assert notes
    assert {n["type"] for n in notes} <= {"deadline", "opportunity", "request", "system"}
    assert len({n["id"] for n in notes}) == len(notes)  # unique ids
    assert "deadline" in {n["type"] for n in notes}  # seed has deadlines within 14 days


async def test_admin_notified_of_waiting_requests(client, student_headers, admin_headers):
    def requests(notes):
        return [n for n in notes if n["type"] == "request"]

    assert requests((await client.get(f"{API}/notifications", headers=admin_headers)).json()) == []
    await client.post("/api/v1/auth/register", json={"email": "t9@x.com", "password": "pw123456",
                                                      "full_name": "T9", "role": "teacher"})
    notes = requests((await client.get(f"{API}/notifications", headers=admin_headers)).json())
    assert len(notes) == 1 and notes[0]["read"] is False and "1 account request" in notes[0]["message"]
    assert requests((await client.get(f"{API}/notifications", headers=student_headers)).json()) == []
    assert requests((await client.get(f"{API}/notifications")).json()) == []
