# OpportunityHub: Progress Report

Task T57 · 16 Dec 2026 · Prepared by Luy Lyhor (Scrum Master) · Sprint 6, day 3 of 10

## Summary

**The project is on track for the 25 Dec demo.** All 11 stories from Sprints 1 to 5 and the work after them are done and merged into `main`. All 191 frontend tests and 417 backend tests pass. What remains is finishing work: email alerts, more crawler sources, deployment, user testing, and the final report. Sprint 6 plans these as 9 stories (40 points).

**Biggest risk:** the app is not deployed yet (PB-14). Deployment, user testing (PB-16) and the demo itself all depend on it, so it should be finished first.

## Where we are

| Sprint | Goal | Status | Record |
| --- | --- | --- | --- |
| 1 | Teachers and staff post, edit and delete their own listings | Done, 29 Nov | [Sprint 1 review](sprint-1-review.md) |
| 2 | Role-based access and admin approval of teacher/staff sign-ups | Done, 29 Nov | [Sprint 2 planning](sprint-2-planning.md) |
| 3 | Student match score (skills, field, education) | Done, 29 Nov | PR #7 (with Sprint 4) |
| 4 | Real analytics, catalog pages, server-side counts | Done, 30 Nov | PR #7 |
| 5 | Real crawler: RSS/Atom, robots.txt, duplicate removal, run logs | Done, 30 Nov | PR #8 |
| After 5 | Typo-tolerant search, database migrations, admin and sign-in rebuild, homepage redesign, API test collection | Done, 1 to 11 Dec | PRs #13 to #27 |
| 6 | Make it demo-ready | **In progress** (14 to 25 Dec) | [Sprint 6 planning](sprint-6-planning.md) |

## Numbers

| Measure | Value |
| --- | --- |
| Pull requests merged into `main` | 25 |
| Product backlog | 23 stories: 11 done, 12 to do (58 points) |
| Frontend tests | 191 of 191 pass |
| Backend tests | 417 pass, 6 skipped. 8 CV-upload tests fail on one laptop only, because the `pypdf` package is missing there (it is in `requirements.txt`) |
| Languages | English and Khmer, on every page except the admin console |

## Sprint 6 progress

| Story | Points | Status |
| --- | --- | --- |
| PB-12 Email alerts | 8 | To do |
| PB-13 More crawler sources | 8 | To do |
| PB-14 Deployment | 5 | To do |
| PB-15 End-to-end tests in CI | 5 | To do |
| PB-16 User acceptance testing | 3 | To do |
| PB-17 Final report and demo | 3 | To do |
| PB-18 UI colour and typography | 3 | In progress (`fix/color` merged in PR #20) |
| PB-19 Ethics and compliance audit | 2 | To do |
| PB-20 Mobile and accessibility | 3 | In progress: mobile test and bug list done (T68) |

**Project management tasks done this sprint:** Sprint 6 planning, design review (T46), mobile test report (T68), Sprint 1 review (T58), Sprint 2 planning and this report (T57).

## Issues and actions

| Issue | Action | Owner |
| --- | --- | --- |
| App not deployed; UAT and demo depend on it | Start PB-14 now; finish by 20 Dec | To assign |
| Admin console deletes a listing without confirmation (Sprint 1 carry-over C1) | Small fix, add to Sprint 6 | Frontend |
| Mobile bug list (T68) was tested on older code | Rerun the mobile test on current `main` and update the bug list | Luy Lyhor |
| Admin console is English only | Backlog, after the demo | Frontend |
| Sprints 1 to 5 had no story points, so there is no velocity history | Sprint 6 is the first estimated sprint; review the 40-point guess at the retrospective | Team |

## Next steps (to 25 Dec)

1. Assign an owner to each Sprint 6 story at the next stand-up.
2. Deploy first (PB-14), then run user testing on the deployed site (PB-16).
3. Hold the backlog refinement on 18 Dec.
4. Sprint review and retrospective on 25 Dec.
