# OpportunityHub: Sprint 2 Planning

Task T57 · Prepared 16 Dec 2026 by Luy Lyhor (Scrum Master)

> **Note:** Sprint 2 was built and merged on 29 Nov 2026 (PR #6), before this plan was written down. This document records the plan the work followed, rebuilt from the code, tests and pull request, and confirms each item against `main` on 16 Dec 2026.

## Sprint goal

> **Only the right people can do the right things.** Every page and API action checks the user's role, and nobody becomes a teacher or staff member without an admin's approval.

**Why now:** after Sprint 1, teachers and staff could post listings, but anyone could register as a teacher or staff member and start posting straight away. Pages for one role could also be opened by another role by typing the URL.

## Story

**PB-02** (Must): As an admin, I approve teacher and staff sign-ups and manage user roles.

**Acceptance criteria:**

1. A new user who picks "student" or "public" gets that role straight away.
2. A new user who picks "teacher" or "staff" starts as a student, with the request marked "pending" until an admin decides.
3. Nobody can register as an admin.
4. The admin sees pending requests and can approve or decline each one.
5. The admin can change any user's role, but the last admin cannot remove their own admin role.
6. Teacher, staff and admin pages are closed to other roles. A visitor who is not signed in is sent to sign-in and comes back afterwards.
7. When a session expires, the user is signed out with a message. When an admin approves a role, the user gets it without signing out.
8. Passwords must be at least 8 characters, and an email can be registered only once.

## Tasks

| # | Task | Area | Owner | Status |
| --- | --- | --- | --- | --- |
| 1 | Add `requested_role` to the user table, with a migration | Backend | Bunarith Soksim | Done |
| 2 | Register: give teacher/staff requests a pending state; block admin sign-up | Backend | Bunarith Soksim | Done |
| 3 | Admin API: list pending users, approve or decline, change role, protect the last admin | Backend | Bunarith Soksim | Done |
| 4 | Stronger password rule and duplicate-email check | Backend | Bunarith Soksim | Done |
| 5 | `RoleGuard`: close pages to the wrong role, send visitors to sign-in | Frontend | Bunarith Soksim | Done |
| 6 | `SessionWatcher`: sign out on expiry; pick up an approved role | Frontend | Bunarith Soksim | Done |
| 7 | Admin console: pending requests with Approve and Decline | Frontend | Bunarith Soksim | Done |
| 8 | Banner telling a user their teacher/staff request is waiting | Frontend | Bunarith Soksim | Done |
| 9 | Tests: API (backend), access control (frontend), end-to-end journeys | QA | Bunarith Soksim | Done |

## Definition of Done

1. Merged through a reviewed pull request.
2. Backend and frontend CI pass.
3. Every acceptance criterion has an automated test.
4. Works in English and Khmer.

## Result (checked 16 Dec 2026 on `main`)

**All 8 acceptance criteria pass.**

| Criterion | Evidence |
| --- | --- |
| 1, 2 | `test_register_self_service_roles_need_no_approval`, `test_register_as_teacher_or_staff_waits_for_approval` |
| 3 | `test_register_cannot_create_admin` |
| 4 | `test_admin_sees_pending_and_approves`, `test_admin_declines_by_keeping_current_role`, `test_pending_filter_is_admin_only` |
| 5 | `test_admin_changes_role`, `test_last_admin_cannot_demote_self` |
| 6 | `AccessControl.test.tsx`: "sends logged-out visitors to login…", "sends the wrong role home…" |
| 7 | `AccessControl.test.tsx`: "signs out and reloads when the token has expired…", "picks up a role an admin approved…" |
| 8 | `test_register_rejects_short_passwords`, `test_register_duplicate_email` |

## Risks found during the sprint

| Risk | What we did |
| --- | --- |
| Old user rows have no `requested_role` | Added it as nullable, with a database check that only allows `teacher` or `staff` |
| An admin locks everyone out by demoting themselves | The last admin cannot remove their own admin role |
| A role changes while the user is signed in | `SessionWatcher` refreshes the user and reloads the page |
