"""Regression tests for the fixes from docs/flow/backend-audit.md (top 5)."""
import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import ApplicationTracker, Bookmark, Opportunity, OpportunityView, User
from app.models.opportunity import LocationType, OpportunityCategory
from app.services.crawler.normalize import Listing, SourceConfig
from app.services.crawler.runner import save_listings
from tests.conftest import ADMIN, PASSWORD, STUDENT

API = "/api/v1"
OPP = f"{API}/opportunities"


async def first_id(client):
    return (await client.get(OPP)).json()["items"][0]["id"]


# --- rate limits ---
async def test_login_locks_after_repeated_failures(client):
    for _ in range(5):
        res = await client.post(f"{API}/auth/login", data={"username": STUDENT, "password": "wrong"})
        assert res.status_code == 401
    res = await client.post(f"{API}/auth/login", data={"username": STUDENT, "password": PASSWORD})
    assert res.status_code == 429  # even the right password waits now
    assert int(res.headers["Retry-After"]) > 0
    # Another account from the same address is not locked by this one.
    assert (await client.post(f"{API}/auth/login", data={"username": ADMIN, "password": PASSWORD})).status_code == 200


async def test_successful_login_clears_failures(client):
    for _ in range(4):
        await client.post(f"{API}/auth/login", data={"username": STUDENT, "password": "wrong"})
    assert (await client.post(f"{API}/auth/login", data={"username": STUDENT, "password": PASSWORD})).status_code == 200
    for _ in range(4):
        assert (await client.post(f"{API}/auth/login", data={"username": STUDENT, "password": "wrong"})).status_code == 401


async def test_anonymous_repeat_views_count_once(client, db_session):
    oid = await first_id(client)
    assert (await client.post(f"{OPP}/{oid}/view")).json()["recorded"] is True
    for _ in range(5):
        assert (await client.post(f"{OPP}/{oid}/view")).json()["recorded"] is False
    n = (await db_session.execute(select(func.count(OpportunityView.id)))).scalar_one()
    assert n == 1


# --- foreign keys on SQLite ---
async def test_deleting_a_listing_removes_its_bookmarks_and_trackers(client, admin_headers, student_headers, db_session):
    oid = await first_id(client)
    await client.post(f"{API}/tracking/bookmarks/{oid}", headers=student_headers)
    await client.post(f"{API}/tracking/applications", json={"opportunity_id": oid}, headers=student_headers)
    await client.post(f"{OPP}/{oid}/view")

    assert (await client.delete(f"{OPP}/{oid}", headers=admin_headers)).status_code == 200

    for model in (Bookmark, ApplicationTracker, OpportunityView):
        left = (await db_session.execute(select(func.count()).select_from(model).where(model.opportunity_id == oid))).scalar_one()
        assert left == 0, model.__name__


async def test_foreign_keys_are_enforced(db_session):
    db_session.add(Bookmark(user_id=999999, opportunity_id=999999))
    with pytest.raises(IntegrityError):
        await db_session.commit()


# --- unique rules ---
async def test_tracker_is_unique_per_user_and_listing(client, db_session):
    user = (await db_session.execute(select(User).where(User.email == STUDENT))).scalars().one()
    oid = await first_id(client)
    db_session.add_all([ApplicationTracker(user_id=user.id, opportunity_id=oid),
                        ApplicationTracker(user_id=user.id, opportunity_id=oid)])
    with pytest.raises(IntegrityError):
        await db_session.commit()


def _listing(url: str, title: str = "Unique Test Job") -> Listing:
    return Listing(title=title, organization="Org", category=OpportunityCategory.JOB, location_type=LocationType.LOCAL,
                   source_url=url, source_name="Test Source", description="d")


async def test_crawled_source_url_is_unique_but_staff_posts_may_share_one(db_session):
    src = SourceConfig(id=1, name="Test Source", target_url="https://x.example", category="job", location_type="local")
    db_session.add(Opportunity(**_listing("https://x.example/1", "A").columns(), created_by=None))
    db_session.add(Opportunity(**_listing("https://x.example/1", "B").columns(), created_by=None))
    with pytest.raises(IntegrityError):
        await db_session.commit()
    await db_session.rollback()

    # Staff posts share the placeholder URL: still allowed.
    admin = (await db_session.execute(select(User).where(User.email == ADMIN))).scalars().one()
    for title in ("P1", "P2"):
        db_session.add(Opportunity(**_listing("https://opphub.kh/verified-post", title).columns(), created_by=admin.id))
    await db_session.commit()

    # The crawler's own dedup still finds matches by URL and by title+organization.
    new, dup = await save_listings(db_session, src, [_listing("https://x.example/2", "Fresh"),
                                                      _listing("https://other.example/9", "P1")])
    assert (new, dup) == (1, 1)


async def test_dedupe_key_is_kept_up_to_date(db_session):
    opp = Opportunity(**_listing("https://x.example/k", "Python Developer!").columns())
    db_session.add(opp)
    await db_session.commit()
    assert opp.dedupe_key == "python developer|org"
    opp.title = "Senior Python Developer"
    await db_session.commit()
    assert opp.dedupe_key == "senior python developer|org"


# --- list limits ---
async def test_lists_accept_limit(client, admin_headers):
    res = await client.get(f"{API}/auth/users?limit=2", headers=admin_headers)
    assert res.status_code == 200 and len(res.json()) == 2
    assert (await client.get(f"{API}/auth/users?limit=0", headers=admin_headers)).status_code == 422
