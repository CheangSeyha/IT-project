# Test plan: admin queue for teacher/staff account requests

Replaces curated lists (removed: out of scope, no teacher↔student link). Status: ⬜ written, not passing yet · ✅ passing. All 16 ✅ (2026-12-18).
Paths: backend tests in `backend/tests/`, frontend tests in `frontend/tests/`.

## 1. Scope

### In scope
- `POST /auth/users/{id}/role-request` with `{"decision": "approve" | "decline"}` (admin only).
- Email to the user after the decision.
- Admin notification: "N account requests waiting".
- Admin page "Account requests" tab: list, Approve, Decline, empty state; badge count in the sidebar.
- Removal of curated lists (API, tables, seed, pages, nav links).

### Out of scope
- A reason text on decline (can be added later).
- Requests for roles other than teacher/staff (admin is never requestable: `ck_users_requested_role`).
- Changing a role through the Users tab dropdown (still works as before).

## 2. Test levels

| Level | What it checks | Tools | Where |
|---|---|---|---|
| Integration | One API route against a real SQLite DB | pytest + httpx | `backend/tests/integration/` |
| Migration | Upgrade/downgrade of the DB schema | pytest + Alembic | `backend/tests/integration/test_migrations.py` |
| System (API e2e) | Full journey against a real uvicorn | pytest `-m e2e` | `backend/tests/e2e/test_user_journeys.py` |
| Component | Admin queue in jsdom | vitest + Testing Library | `frontend/tests/components/` |
| Unit | API client call | vitest | `frontend/tests/unit/api.test.ts` |

## 3. User stories and test cases

| ID | User story | Test case: steps → expected result | Level | Test | Status |
|---|---|---|---|---|---|
| RQ-01 | As an admin I approve a teacher request | Verified sign-up as teacher → approve → role `teacher`, `requested_role` null, gone from `?pending=true` | Integration | `test_auth_api.py::test_admin_approves_role_request` | ✅ |
| RQ-02 | As an admin I decline a request | Sign-up as staff → decline → role stays `student`, `requested_role` null | Integration | `test_auth_api.py::test_admin_declines_role_request` | ✅ |
| RQ-03 | The user hears the decision | Approve and decline each send one email to the user that names the role | Integration | `test_auth_api.py::test_role_request_decision_emails_the_user` | ✅ |
| RQ-04 | Approval needs a verified email | Unverified teacher request → approve → 400, still pending; decline still works | Integration | `test_auth_api.py::test_approve_needs_verified_email` | ✅ |
| RQ-05 | A decision is made once | Decide twice, or decide for a user with no request → 409 | Integration | `test_auth_api.py::test_role_request_decided_once` | ✅ |
| RQ-06 | Only admins decide | Student/teacher/staff → 403; signed out → 401; unknown user → 404; bad decision → 422 | Integration | `test_auth_api.py::test_role_request_admin_only` | ✅ |
| RQ-07 | Admins see waiting requests in notifications | Admin with 1 pending request → one `request` notification; student → none | Integration | `test_tracking_api.py::test_admin_notified_of_waiting_requests` | ✅ |
| RQ-08 | Curated lists are gone | `GET/POST /tracking/curated` → 404 | Integration | `test_tracking_api.py::test_curated_routes_are_gone` | ✅ |
| RQ-09 | The DB drops the curated tables | Upgrade to head → no `curated_collections`, `collection_items`; downgrade to 0007 → both back | Migration | `test_migrations.py::test_0008_drops_curated_tables` | ✅ |
| RQ-10 | Full journey | Sign up as teacher → verify → admin sees pending → approves → user can open teacher routes | System | `test_user_journeys.py::test_teacher_request_is_approved_by_admin` | ✅ |
| RQ-11 | The admin sees who is waiting | Queue renders name, email, requested role, "Email not verified" note | Component | `AdminRoleRequests.test.tsx` | ✅ |
| RQ-12 | Approve is blocked until the email is verified | Unverified row → Approve disabled; verified row → Approve calls `decideRoleRequest(id,'approve')` and the row leaves | Component | `AdminRoleRequests.test.tsx` | ✅ |
| RQ-13 | Decline removes the row | Decline → `decideRoleRequest(id,'decline')`, row leaves; error → toast, row stays | Component | `AdminRoleRequests.test.tsx` | ✅ |
| RQ-14 | Empty queue says so | No requests → "No requests waiting" | Component | `AdminRoleRequests.test.tsx` | ✅ |
| RQ-15 | The client sends the decision | `decideRoleRequest(5,'decline')` → POST `/auth/users/5/role-request` body `{"decision":"decline"}`; error `detail` is thrown | Unit | `api.test.ts` | ✅ |
| RQ-16 | No curated links left | Navbar for visitor/teacher shows no "Curated lists" | Component | `Navbar.test.tsx` | ✅ |
