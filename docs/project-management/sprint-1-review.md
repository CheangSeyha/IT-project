# OpportunityHub: Sprint 1 Review

Task T58 · Prepared 16 Dec 2026 by Luy Lyhor (Scrum Master) · Checked against `main` at commit `5588233`

## Summary

**Sprint 1 is done and still works today.** Teachers and staff can post, edit and delete their own listings, and nobody else's. The backend enforces this, so a student or another teacher cannot change a listing even by calling the API directly. All the related automated tests pass on the current code.

One gap remains from the original goal: **the admin console still deletes a listing on one click**, without the "Are you sure?" dialog that teachers and staff get. It is listed below as carry-over.

## Sprint goal

> **Main data: create, list, edit, delete.** A teacher or staff member can post a listing, see only their own postings, edit them, and delete them after confirming.

Story: **PB-01**, "As a teacher or staff member, I can post, edit and delete my own listings" (Must). Sprint 1 was not estimated in story points.

**Before Sprint 1**, the app had these problems (from the design mock-ups, [docs/design/mockups/README.md](../design/mockups/README.md)):

- Anyone could delete anyone's listing.
- There was no edit screen.
- Delete happened on one click, with no confirmation.
- The deadline was hard-coded to 30 days from posting.
- There were no friendly messages for empty, loading or error states.

## What was delivered

| Item | Merged | By |
| --- | --- | --- |
| UI mock-ups for the 5 new screens (N1 to N5) | PR #3, 29 Nov 2026 | Bunarith Soksim |
| Sprint 1 code: owner rules, "My postings", edit, delete confirmation, deadline field | PR #5 (`feat/sprint1-crud`), 29 Nov 2026 | Bunarith Soksim |
| Rebuilt as one shared postings page for teacher and staff (`PostingsWorkspace`) | UI refresh, PR #24 | Team |

**Backend** ([opportunities.py](../../backend/app/api/v1/opportunities.py)):

- Every listing records who posted it (`created_by`). The poster is taken from the sign-in token and cannot be faked in the request.
- `GET /opportunities/mine` returns only your own listings (teacher, staff and admin only).
- `PUT` and `DELETE` are allowed only for the poster or an admin. Anyone else gets `403 You can only change listings you posted`.
- Only an admin can change the "verified" badge.

**Frontend** ([PostingsWorkspace.tsx](../../frontend/src/components/PostingsWorkspace.tsx), [OpportunityForm.tsx](../../frontend/src/components/OpportunityForm.tsx)):

- The teacher and staff pages show "My postings": only listings you posted, each with Edit and Delete (mock-up N1).
- Edit opens the same form, pre-filled with the listing (N2).
- Delete asks "Are you sure?" first. If the server refuses, the listing stays in the list (N3).
- The deadline is a required date field. The form will not post without it (N4).
- Empty, loading and error states each show a clear message (N5).
- Works in English and Khmer.

## Acceptance check

Each criterion was checked on 16 Dec 2026 against the current `main`, not the original Sprint 1 commit. Later sprints did not break any of it.

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Teacher, staff and admin can create a listing; students and visitors cannot | Pass | Backend tests `test_staff_roles_can_create…`, `test_student_cannot_create`, `test_anonymous_cannot_create` |
| 2 | "My postings" shows only my own listings | Pass | `test_mine_lists_only_my_postings`; frontend "lists only the postings from /opportunities/mine" |
| 3 | I can edit and delete my own listing | Pass | `test_poster_can_edit_and_delete_own_listing`; frontend "opens the form in edit mode" |
| 4 | I cannot edit or delete someone else's listing, or a crawled one | Pass | `test_poster_cannot_touch_someone_elses_listing`, `test_teacher_cannot_delete_crawled_listing` |
| 5 | The poster cannot be faked | Pass | `test_created_by_cannot_be_spoofed` |
| 6 | Delete asks for confirmation (teacher and staff) | Pass | Frontend "asks before deleting, then removes the row" |
| 7 | Delete asks for confirmation (admin) | **Fail** | Admin console deletes on one click: see C1 |
| 8 | Deadline is required and chosen by the poster | Pass | Frontend "does not post without a deadline" |
| 9 | Empty, loading and error states show a message | Pass | `MyPostings.test.tsx` |

**Test results on `main`:**

- Frontend, postings tests (`MyPostings`, `PostingsWorkspace`, `OpportunityForm`): **22 of 22 pass**.
- Backend, listing and sign-in API tests (`test_opportunities_api.py`, `test_auth_api.py`): **75 of 75 pass**.

## Demo script (5 minutes)

Use the seeded accounts. They all use the password `password123`.

1. Sign in as **teacher@opphub.kh** and open the teacher page. Only the teacher's own listings are shown.
2. Post a new listing, leaving the deadline empty. The form refuses. Add a deadline and post it.
3. Edit the new listing's title. The change appears straight away.
4. Delete it. The "Are you sure?" dialog appears. Confirm.
5. Sign in as **staff@opphub.kh**. The teacher's listings are not in "My postings".
6. Switch to Khmer and show the same page.

## Carry-over to the backlog

| ID | Problem | Fix | Size |
| --- | --- | --- | --- |
| C1 | The admin console ([admin/page.tsx:307](../../frontend/src/app/admin/page.tsx#L307)) deletes a listing on one click, with no "Are you sure?". If the server refuses, the row disappears anyway until the page is reloaded. | Reuse `ConfirmDialog`, and put the row back if the delete fails, like `PostingsWorkspace` does. | Small (about 1 hour) |

## Lessons for later sprints

- **Estimate in story points.** Sprint 1 had none, so we can't measure velocity from it. Sprint 6 is the first estimated sprint.
- **Mock-ups first worked well.** The 5 screens (N1 to N5) made the scope clear and became the acceptance criteria above.
- **Tests protected the feature.** The UI was rebuilt twice after Sprint 1, and the owner rules and confirmation still work because tests cover them.
- **Check every role.** The confirmation was added for teacher and staff but missed on the admin console. A checklist that names each role would have caught it.

## Meeting notes

Fill these in at the review meeting:

- **Date:**
- **Attendees:**
- **Feedback from the lecturer or stakeholders:**
- **Decisions:** (for example, accept PB-01 as done; add C1 to Sprint 6 or the backlog)
