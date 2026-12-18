# Test plan: admin review of teacher/staff posts

Requirement: "A post needs admin review" (`docs/progress/requirements-progress.md`, Teacher / Staff). Status: ⬜ written, not passing yet · ✅ passing. All 17 ✅ (2026-12-18).
Paths: backend tests in `backend/tests/`, frontend tests in `frontend/tests/`.

## 1. Scope

### In scope
- New column `opportunities.review_status`: `pending` | `approved` | `rejected` (existing and crawled rows: `approved`), plus `review_note`, `reviewed_at`.
- Teacher/staff post → `pending`, not verified. Admin post → `approved` and verified (as before).
- Teacher/staff edit → back to `pending` (stops "approve a harmless post, then edit it").
- Only `approved` posts reach students and the public: catalogue, counts, detail, bookmarks, views, notifications.
- The poster and admins can still open their own pending/rejected post.
- `GET /opportunities/pending` (admin queue) and `POST /opportunities/{id}/review` (`approve` | `reject` + reason).
- Email to the poster after the decision; admin notification "N posts waiting for review".
- Admin page "Post Reviews" tab; status badges and reject reason in "My postings".

### Out of scope
- Reviewing crawled listings (the crawler has its own source checks; admins can still verify/unverify).
- Review history (only the latest decision is kept).
- Editing the post from inside the queue (the admin can reject with a reason instead).

## 2. Test levels

| Level | What it checks | Tools | Where |
|---|---|---|---|
| Integration | One API route against a real SQLite DB | pytest + httpx | `backend/tests/integration/test_post_review_api.py` |
| Migration | New columns and defaults on old rows | pytest + Alembic | `backend/tests/integration/test_migrations.py` |
| System (API e2e) | Full journey against a real uvicorn | pytest `-m e2e` | `backend/tests/e2e/test_user_journeys.py` |
| Component | Admin queue, My postings badges | vitest + Testing Library | `frontend/tests/components/` |
| Unit | API client calls | vitest | `frontend/tests/unit/api.test.ts` |

## 3. User stories and test cases

| ID | User story | Test case: steps → expected result | Level | Test | Status |
|---|---|---|---|---|---|
| PR-01 | As a teacher/staff, my post waits for review | Teacher and staff create → `review_status` `pending`, `is_verified` false, even if the body says `is_verified: true` | Integration | `test_teacher_and_staff_posts_start_pending` | ✅ |
| PR-02 | As an admin, my own post goes live | Admin create → `approved`, verified | Integration | `test_admin_post_is_live_at_once` | ✅ |
| PR-03 | Students and the public don't see pending posts | Pending post: not in `GET /opportunities` or `/counts`; detail 404 for visitor and student; bookmark 404; view 404 | Integration | `test_pending_post_is_hidden_from_students_and_public` | ✅ |
| PR-04 | As the poster, I can still preview my post | Owner and admin get detail 200 with `review_status` | Integration | `test_owner_and_admin_can_open_a_pending_post` | ✅ |
| PR-05 | As an admin, I see what waits for review | `GET /opportunities/pending` → pending only, oldest first, with poster name and role; non-admin 403 | Integration | `test_review_queue_lists_pending_posts_for_admins` | ✅ |
| PR-06 | As an admin, I approve a post | Approve → `approved`, verified, `reviewed_at` set; now in catalogue and detail for everyone | Integration | `test_approve_publishes_the_post` | ✅ |
| PR-07 | As an admin, I reject with a reason | Reject without reason → 422; with reason → `rejected`, note saved; still hidden; owner sees the note in `/mine` | Integration | `test_reject_needs_a_reason_and_keeps_it_hidden` | ✅ |
| PR-08 | The poster hears the decision | Approve and reject each email the poster; the reject email has the reason | Integration | `test_review_decision_emails_the_poster` | ✅ |
| PR-09 | A decision is made once | Second review of the same post, or review of an approved post → 409; unknown id → 404; teacher → 403 | Integration | `test_review_is_decided_once_and_admin_only` | ✅ |
| PR-10 | An edit is checked again | Teacher edits an approved post → `pending`, hidden again; edits a rejected post → `pending`, note cleared; admin edit keeps status | Integration | `test_teacher_edit_sends_the_post_back_to_review` | ✅ |
| PR-11 | Admins are told posts are waiting | Admin with 1 pending post → one `review` notification; student → none; pending posts are not in "new listing"/"closing soon" notifications | Integration | `test_admin_notified_of_posts_waiting_for_review` | ✅ |
| PR-12 | Old rows stay live after the upgrade | Listing added at 0008 → after upgrade `review_status` `approved` | Migration | `test_0009_existing_listings_stay_approved` | ✅ |
| PR-13 | Full journey | Teacher posts → student can't find it → admin approves → student finds it | System | `test_teacher_post_is_reviewed_before_students_see_it` | ✅ |
| PR-14 | As an admin, I review in the console | Queue shows title, poster, role; Approve calls `reviewPosting(id,'approve')` and drops the row | Component | `AdminPostReviews.test.tsx` | ✅ |
| PR-15 | Reject asks for a reason | Reject opens a reason box; "Send" disabled until text; sends `reviewPosting(id,'reject', reason)`; error → toast, row stays; empty queue message | Component | `AdminPostReviews.test.tsx` | ✅ |
| PR-16 | As a poster, I see each post's status | My postings shows "Waiting for review", "Live", "Not approved" + reason | Component | `MyPostings.test.tsx` | ✅ |
| PR-17 | The client sends the review | `reviewPosting(3,'reject','Wrong date')` → POST `/opportunities/3/review` body `{decision, note}`; `fetchPostReviewQueue` → GET `/opportunities/pending` | Unit | `api.test.ts` | ✅ |
