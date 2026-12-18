import pytest

from tests.conftest import auth_headers, new_opportunity, register, verify


@pytest.mark.xfail(
    strict=True,
    reason="Known gap (requirements-progress.md): catalogue still returns expired listings",
)
async def test_expired_listings_hidden_from_catalogue(client, admin_headers):
    # Posted by an admin, so it is live without review and only the deadline can hide it.
    created = await client.post(
        "/api/v1/opportunities",
        json=new_opportunity(title="Expired QA Listing", deadline="2020-01-01T00:00:00"),
        headers=admin_headers,
    )
    assert created.status_code == 200, created.text
    opp_id = created.json()["id"]

    res = await client.get("/api/v1/opportunities", params={"page_size": 100})
    assert res.status_code == 200, res.text
    ids = [item["id"] for item in res.json()["items"]]
    assert opp_id not in ids


@pytest.mark.xfail(
    strict=True,
    reason="Known gap (requirements-progress.md): public role is not blocked on bookmark/tracking routes",
)
async def test_public_role_cannot_bookmark(client, outbox, admin_headers):
    created = await register(client, "publicqa@opphub.kh")
    await verify(client, outbox, "publicqa@opphub.kh")

    promoted = await client.put(
        f"/api/v1/auth/users/{created['id']}/role",
        json={"role": "public"},
        headers=admin_headers,
    )
    assert promoted.status_code == 200, promoted.text

    opps = await client.get("/api/v1/opportunities", params={"page_size": 1})
    assert opps.status_code == 200, opps.text
    opp_id = opps.json()["items"][0]["id"]

    public_headers = await auth_headers(client, "publicqa@opphub.kh")
    bookmark = await client.post(f"/api/v1/tracking/bookmarks/{opp_id}", headers=public_headers)
    assert bookmark.status_code == 403


# Fixed 2026-12-18: posts wait for admin review (tests/integration/test_post_review_api.py).
async def test_teacher_post_requires_admin_review(client, teacher_headers):
    res = await client.post(
        "/api/v1/opportunities",
        json=new_opportunity(title="Teacher Pending Review"),
        headers=teacher_headers,
    )
    assert res.status_code == 200, res.text
    assert res.json()["is_verified"] is False
