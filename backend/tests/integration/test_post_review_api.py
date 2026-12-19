"""Admin review of teacher/staff posts (docs/testing/post-review-test-plan.md, PR-01 to PR-11)."""
import pytest

from tests.conftest import auth_headers, new_opportunity, TEACHER, STAFF

API = "/api/v1/opportunities"


async def post(client, headers, **overrides):
    res = await client.post(API, json=new_opportunity(**overrides), headers=headers)
    assert res.status_code == 200, res.text
    return res.json()


async def review(client, opp_id, decision, headers, note=None):
    body = {"decision": decision} if note is None else {"decision": decision, "note": note}
    return await client.post(f"{API}/{opp_id}/review", json=body, headers=headers)


async def catalogue_ids(client, headers=None, **params):
    res = await client.get(API, params={"page_size": 100, **params}, headers=headers or {})
    return [o["id"] for o in res.json()["items"]]


# PR-01
@pytest.mark.parametrize("who", [TEACHER, STAFF])
async def test_teacher_and_staff_posts_start_pending(client, who):
    opp = await post(client, await auth_headers(client, who), is_verified=True)
    assert opp["review_status"] == "pending" and opp["is_verified"] is False
    assert opp["review_note"] is None and opp["reviewed_at"] is None


# PR-02
async def test_admin_post_is_live_at_once(client, admin_headers):
    opp = await post(client, admin_headers)
    assert opp["review_status"] == "approved" and opp["is_verified"] is True
    assert opp["id"] in await catalogue_ids(client)


# PR-03
async def test_pending_post_is_hidden_from_students_and_public(client, teacher_headers, student_headers):
    opp = await post(client, teacher_headers, title="Hidden Lab Role", category="school_work")
    for headers in (None, student_headers):
        assert opp["id"] not in await catalogue_ids(client, headers)
        assert opp["id"] not in await catalogue_ids(client, headers, q="Hidden Lab Role")
        assert (await client.get(f"{API}/{opp['id']}", headers=headers or {})).status_code == 404
    before = (await client.get(f"{API}/counts")).json()
    assert before["school_work"] == len(await catalogue_ids(client, category="school_work"))
    assert (await client.post(f"/api/v1/tracking/bookmarks/{opp['id']}", headers=student_headers)).status_code == 404
    assert (await client.post(f"{API}/{opp['id']}/view")).status_code == 404


# PR-04
async def test_owner_and_admin_can_open_a_pending_post(client, teacher_headers, staff_headers, admin_headers):
    opp = await post(client, teacher_headers)
    for headers in (teacher_headers, admin_headers):
        res = await client.get(f"{API}/{opp['id']}", headers=headers)
        assert res.status_code == 200 and res.json()["review_status"] == "pending"
    assert (await client.get(f"{API}/{opp['id']}", headers=staff_headers)).status_code == 404  # not the owner
    # Opening your own preview is not counted as a student view.
    assert (await client.post(f"{API}/{opp['id']}/view", headers=teacher_headers)).json() == {"recorded": False}


# PR-05
async def test_review_queue_lists_pending_posts_for_admins(client, teacher_headers, staff_headers, admin_headers,
                                                          student_headers):
    first = await post(client, teacher_headers, title="First")
    second = await post(client, staff_headers, title="Second")
    await post(client, admin_headers, title="Admin, already live")
    res = await client.get(f"{API}/pending", headers=admin_headers)
    assert res.status_code == 200
    items = res.json()
    assert [i["id"] for i in items] == [first["id"], second["id"]]  # oldest first
    assert items[0]["poster_name"] and items[0]["poster_role"] == "teacher"
    assert items[1]["poster_role"] == "staff"
    for headers in (teacher_headers, staff_headers, student_headers):
        assert (await client.get(f"{API}/pending", headers=headers)).status_code == 403
    assert (await client.get(f"{API}/pending")).status_code == 401


# PR-06
async def test_approve_publishes_the_post(client, teacher_headers, admin_headers, student_headers):
    opp = await post(client, teacher_headers, title="Approved Seminar")
    res = await review(client, opp["id"], "approve", admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["review_status"] == "approved" and body["is_verified"] is True and body["reviewed_at"]
    assert opp["id"] in await catalogue_ids(client)
    assert (await client.get(f"{API}/{opp['id']}", headers=student_headers)).status_code == 200
    assert (await client.get(f"{API}/pending", headers=admin_headers)).json() == []


# PR-07
async def test_reject_needs_a_reason_and_keeps_it_hidden(client, teacher_headers, admin_headers):
    opp = await post(client, teacher_headers)
    assert (await review(client, opp["id"], "reject", admin_headers)).status_code == 422
    assert (await review(client, opp["id"], "reject", admin_headers, note="   ")).status_code == 422
    res = await review(client, opp["id"], "reject", admin_headers, note="The deadline has already passed.")
    assert res.status_code == 200
    assert res.json()["review_status"] == "rejected" and res.json()["is_verified"] is False
    assert opp["id"] not in await catalogue_ids(client)
    mine = next(o for o in (await client.get(f"{API}/mine", headers=teacher_headers)).json() if o["id"] == opp["id"])
    assert mine["review_status"] == "rejected" and mine["review_note"] == "The deadline has already passed."


# PR-08
async def test_review_decision_emails_the_poster(client, outbox, teacher_headers, admin_headers):
    ok = await post(client, teacher_headers, title="Good Post")
    bad = await post(client, teacher_headers, title="Bad Post")
    await review(client, ok["id"], "approve", admin_headers)
    await review(client, bad["id"], "reject", admin_headers, note="Add the organization's real website.")
    assert [m["to"] for m in outbox.sent] == [TEACHER, TEACHER]
    assert "approved" in outbox.sent[0]["subject"].lower() and "Good Post" in outbox.sent[0]["body"]
    assert "not approved" in outbox.sent[1]["subject"].lower()
    assert "Add the organization's real website." in outbox.sent[1]["body"]


# PR-09
async def test_review_is_decided_once_and_admin_only(client, teacher_headers, staff_headers, admin_headers):
    opp = await post(client, teacher_headers)
    assert (await review(client, opp["id"], "approve", teacher_headers)).status_code == 403
    assert (await review(client, opp["id"], "approve", staff_headers)).status_code == 403
    assert (await review(client, opp["id"], "approve", {})).status_code == 401
    assert (await review(client, opp["id"], "maybe", admin_headers)).status_code == 422
    assert (await review(client, 999999, "approve", admin_headers)).status_code == 404
    assert (await review(client, opp["id"], "approve", admin_headers)).status_code == 200
    again = await review(client, opp["id"], "reject", admin_headers, note="Too late")
    assert again.status_code == 409 and again.json()["detail"] == "This post is not waiting for review"


# PR-10
async def test_teacher_edit_sends_the_post_back_to_review(client, teacher_headers, admin_headers):
    opp = await post(client, teacher_headers)
    await review(client, opp["id"], "approve", admin_headers)
    res = await client.put(f"{API}/{opp['id']}", json={"title": "Changed after approval"}, headers=teacher_headers)
    assert res.json()["review_status"] == "pending" and res.json()["is_verified"] is False
    assert opp["id"] not in await catalogue_ids(client)

    await review(client, opp["id"], "reject", admin_headers, note="Title is misleading")
    res = await client.put(f"{API}/{opp['id']}", json={"title": "Fixed title"}, headers=teacher_headers)
    assert res.json()["review_status"] == "pending" and res.json()["review_note"] is None

    await review(client, opp["id"], "approve", admin_headers)
    res = await client.put(f"{API}/{opp['id']}", json={"title": "Admin typo fix"}, headers=admin_headers)
    assert res.json()["review_status"] == "approved"


# PR-11
async def test_admin_notified_of_posts_waiting_for_review(client, teacher_headers, admin_headers, student_headers):
    def reviews(notes):
        return [n for n in notes if n["type"] == "review"]

    notes_url = "/api/v1/tracking/notifications"
    assert reviews((await client.get(notes_url, headers=admin_headers)).json()) == []
    opp = await post(client, teacher_headers, title="Waiting Post", deadline="2099-01-01T00:00:00")
    notes = (await client.get(notes_url, headers=admin_headers)).json()
    assert len(reviews(notes)) == 1 and "1 post" in reviews(notes)[0]["message"]
    assert reviews((await client.get(notes_url, headers=student_headers)).json()) == []
    assert all(n.get("opportunityId") != opp["id"] for n in (await client.get(notes_url)).json())
