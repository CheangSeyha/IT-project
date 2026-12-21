# OpportunityHub: Sprint 3 Review and Progress Report

Task T81 · Prepared 16 Dec 2026 by Luy Lyhor (Scrum Master) · Checked against `main` at commit `c5c7076`

## Summary

**Sprint 3 is done and still works today.** Each student sees a match score from 0 to 100% on every listing. The score explains itself: matching skills, skills to build, and whether their field and education fit. A **High Profile Match** filter shows only listings scored 60% or higher. All 74 related tests pass on the current code.

**One small gap:** the full breakdown appears in the **Details** pop-up on the listing cards, but not on the separate listing page that shared links open. That page shows no score at all. It is listed below as carry-over.

**Project progress:** Sprints 1 to 5 are done. Sprint 6 work is moving fast: 7 tasks were finished today. The biggest open risk is still deployment (PB-14). See [Progress report](#progress-report).

## Sprint goal

> **Show each student how well a listing fits them, and why.** The score must be honest (from real profile data, never invented) and explainable to the student.

Story: **PB-03** (Should): As a student, I see how well each listing matches my skills, field and education. Sprint 3 was not estimated in story points.

## What was delivered

| Item | Merged | By |
| --- | --- | --- |
| Match score service, API fields, High Profile Match filter, education-level filter, score badge and breakdown | PR #7, 30 Nov 2026 (commit `59c81fa`, 29 Nov) | Bunarith Soksim |
| "Your top matches" on the profile page (later) | UI refresh, PR #24 | Team |

**How the score works** ([matching.py](../../backend/app/services/matching.py)): a weighted rule that can be explained to students.

| Part | Weight | Rule |
| --- | --- | --- |
| Skills | 60% | Share of the listing's skills the student has. A closely related skill, such as PostgreSQL for SQL, earns half credit. |
| Field of study | 25% | Shared words, such as "Computer Science" and "Computer Engineering", or both in tech. "All fields" always matches. |
| Education level | 15% | Meets the level, or is one step away. For scholarships, the level is the degree you will study, so you need the level below it. |

If a listing says nothing about one part, that part is left out and the others are scaled up. So a listing with no education requirement doesn't lower anyone's score.

**Who gets a score:** students and job seekers only. Visitors, teachers, staff and admins see no score, and visitors are asked to sign in instead of being shown a made-up number.

## Acceptance check

Checked on 16 Dec 2026 against the current `main`. Later sprints and the UI refresh did not break the score.

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | A signed-in student sees a real score and the reasons | Pass | `test_student_gets_real_scores_and_reasons`; e2e "sees real match scores and can filter to high matches" |
| 2 | No score for visitors, teachers, staff or admins | Pass | `test_no_scores_for_visitors_and_staff`; e2e "sees no match scores and the match filter is disabled" |
| 3 | The score uses the 60/25/15 weights; a perfect match is 100 | Pass | `test_perfect_match_is_100`, `test_field_match`, `test_education_levels` |
| 4 | Related skills get half credit; missing skills are listed | Pass | `test_related_skill_gives_half_credit`, `test_missing_skills_are_listed` |
| 5 | Changing the profile changes the score | Pass | `test_score_follows_profile_changes` |
| 6 | High Profile Match shows only scores of 60% or more, across pages | Pass | `test_high_match_filter`, `test_high_match_filter_paginates_after_filtering` |
| 7 | An empty profile matches nothing, and the student is told to complete it | Pass | `test_high_match_filter_without_a_profile_matches_nothing`; "asks a student with an empty profile to complete it" |
| 8 | Scholarships compare against the degree to be studied | Pass | `test_scholarship_level_is_the_degree_you_will_study` |
| 9 | The breakdown is shown wherever a listing is opened | **Partial** | Shown in the Details pop-up; **not on the listing page** `/opportunities/[id]`: see C2 |

**Test results on `main`:**
- Backend: **47 of 47 pass** (`test_matching.py`, `test_matching_api.py`).
- Frontend: **27 of 27 pass** (`MatchScore.test.tsx`, `FilterSidebar.test.tsx`).

## Demo script (4 minutes)

1. Open **Explore** as a visitor. There are no scores, and the High Profile Match filter is greyed out.
2. Sign in as **student@opphub.kh** (password `password123`). Every card now shows a score, for example **62%**.
3. Click **Details** on a card. Show the matching skills, the skills to build, and the field and education result.
4. Tick **High Profile Match**. Only listings scored 60% or more remain.
5. Open the profile and add a skill the listing asks for, such as "Go". Go back: the score goes up.

## Carry-over to the backlog

| ID | Problem | Fix | Size |
| --- | --- | --- | --- |
| C2 | The listing page `/opportunities/[id]`, opened from shared links and "Your top matches", shows no match score or breakdown. Only the Details pop-up does. | Reuse the pop-up's match section on the page. The API already returns `match_details` for this listing. | Small (about 2 hours) |

C1 (admin delete without confirmation) is from the [Sprint 1 review](sprint-1-review.md).

## Lessons

- **Explainable beats clever.** A simple weighted rule lets each student see *why* a listing scored 62%, and the tests can check every rule.
- **Never show a fake number.** Showing no score for visitors and incomplete profiles, with a hint to sign in or complete the profile, keeps the feature trustworthy.
- **Keep shared parts in one place.** The breakdown lives in the pop-up only, so the listing page missed it when it was added. A shared component would have prevented C2.

## Progress report

Status on 16 Dec 2026, Sprint 6, day 3 of 10.

### Sprints

| Sprint | Goal | Status |
| --- | --- | --- |
| 1 | Teachers and staff post, edit and delete their own listings | Done; [review](sprint-1-review.md) |
| 2 | Role-based access and admin approval | Done; [planning record](sprint-2-planning.md) |
| 3 | Student match score | Done; this review |
| 4 | Real analytics, catalog pages, server-side counts | Done (PR #7) |
| 5 | Real crawler with robots.txt and duplicate removal | Done (PR #8) |
| 6 | Make the project demo-ready (14 to 25 Dec) | In progress |

**Numbers:** 28 pull requests merged into `main`, and all frontend and backend tests pass.

### Done in Sprint 6 so far

| Task | What | State |
| --- | --- | --- |
| T46 | Design review | Merged |
| T57 | Progress report and Sprint 2 planning | Merged (PR #31) |
| T58 | Sprint 1 review | Pushed, waiting for review |
| T68 | Mobile test and bug list (PB-20) | Merged (PR #28) |
| T74 | Email alerts for new matching listings (PB-12) | Pushed, waiting for review |
| T84 | User acceptance test plan and scripts (PB-16) | Pushed. **Sessions with users still to run** |
| T88 | User guide with screenshots (PB-17) | Pushed, waiting for review |
| T89 | Database backup and restore for the demo server | Pushed, waiting for review |
| T81 | Sprint 3 review and progress report | This document |

### Problems found and actions

| Problem | Found in | Action | Priority |
| --- | --- | --- | --- |
| App not deployed yet; user testing and the demo depend on it | Planning | Finish PB-14 first | High |
| Admin console lost the Approve and Decline buttons for teacher/staff sign-ups (backend still works) | T88 | Bring them back in the User Roles section | High |
| 5 pull requests waiting for review | Today | Review and merge them at the next stand-up | High |
| Sign-up form says "at least 6 characters"; the server needs 8 | T88 | One-line text fix in `RegisterForm.tsx` | Medium |
| Admin deletes a listing without confirmation (C1) | Sprint 1 review | Reuse `ConfirmDialog` | Medium |
| Listing page shows no match score (C2) | This review | Reuse the pop-up's match section | Low |
| Telegram and deadline-reminder options do nothing yet | T88 | Hide them, or label them "coming soon" | Low |
| Mobile bug list (T68) was tested on older code | T58 | Rerun the mobile test on `main` | Low |

### Next steps (to 25 Dec)

1. Merge the 5 waiting pull requests.
2. Deploy (PB-14), then run the user sessions (T84) on the deployed site.
3. Fix the High items above before the sprint review on 25 Dec.

## Meeting notes

Fill these in at the review meeting:

- **Date:**
- **Attendees:**
- **Feedback:**
- **Decisions:** (for example, accept PB-03 as done; schedule C2)
