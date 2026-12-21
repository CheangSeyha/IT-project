# OpportunityHub: Midterm Demo Preparation and Progress Report

Task T70 · Prepared 21 Dec 2026 by Luy Lyhor (Scrum Master) · Checked against `staging` at commit `4376d95` · Sprint 6, day 6 of 10

## Summary

**The app is ready to demo on a local machine, but not yet on a hosted site.** Every main journey works for all five roles: search, match score, bookmarks, CV skills, email alerts, teacher posting with admin review, the crawler and staff analytics. The demo below runs in about 10 minutes.

**Three things to do before the demo:**

1. **Deploy (PB-14).** The app is still not hosted. Until it is, the demo runs on one laptop with Docker, and a screen recording is the backup.
2. **Merge `staging` into `main`.** `main` is 5 pull requests and 4 direct commits behind `staging`, so `main` is not what we will show.
3. **Install `pypdf` on the demo laptop.** Without it, CV upload fails (see [Checklist](#checklist-the-day-before)).

Sprint 3 is recorded in [Sprint 3 planning](sprint-3-planning.md) and the [Sprint 3 review](sprint-3-review.md).

## Demo plan

**Length:** 10 minutes, plus 5 minutes of questions. **Date:** to confirm (task due 12 Jan 2027).

| Time | Part | Presenter |
| --- | --- | --- |
| 0:00 | Problem and goal: one place for jobs, internships, scholarships and training in Cambodia | To assign |
| 1:00 | Visitor and student journey | To assign |
| 5:00 | Teacher posts, admin reviews | To assign |
| 7:30 | Crawler and staff analytics | To assign |
| 9:00 | How we work: sprints, tests, security check, what is next | Luy Lyhor |

### Demo script

All seeded accounts use the password `password123`.

**Visitor (1 min)**

1. Open **Explore** without signing in. Search with a typo, such as "scholarshp", to show the search still finds scholarships.
2. Filter by type and location. There are no match scores, and High Profile Match is greyed out.

**Student, `student@opphub.kh` (3 min)**

3. Sign in. Every card now shows a match score.
4. Click **Details** on a card. Show the matching skills, the skills to build, and the field and education result.
5. Tick **High Profile Match**. Only listings scored 60% or more remain.
6. On the profile, upload a sample CV (PDF). Tick the suggested skills to add them, then go back: the scores go up.
7. Bookmark a listing and open **Saved** to show it with its deadline.
8. Open the alert settings and turn on email alerts for new matching listings.

**Teacher and admin (2.5 min)**

9. Sign in as `teacher@opphub.kh`. Post a new listing. It is marked "pending" and students cannot see it yet.
10. Sign in as `admin@opphub.kh`. Open **Post Reviews** and approve the listing. It now appears in Explore.
11. Open **Account Requests** to show how teacher and staff sign-ups wait for approval.

**Crawler and analytics (1.5 min)**

12. In the admin **Sources & Retrieval** tab, show one source set to a schedule and one set to "Manual only". Click **Retrieve** on a source, then show the run in **Ingestion Logs**.
13. Sign in as `staff@opphub.kh`. Show the analytics: views, searches, bookmarks and crawler health.

### Avoid during the demo

These are known gaps. Don't click them live:

| Gap | Instead |
| --- | --- |
| The listing page `/opportunities/[id]` shows no match score (C2) | Use the **Details** pop-up on the card |
| The admin deletes a listing without asking for confirmation (C1) | Don't delete anything |
| The Telegram and deadline-reminder options in alert settings do nothing yet | Only turn on email alerts |
| Expired listings still show in the catalogue | Sort by deadline, or filter to open listings |
| Clicking **Retrieve** needs internet | If the network is poor, show an earlier run log instead |

### Checklist (the day before)

- [ ] Check out the latest `staging` (or `main` after it is merged) on the demo laptop.
- [ ] Run `pip install -r requirements.txt` in `backend`. On this laptop `pypdf` was missing, and the 8 CV tests failed until it is installed.
- [ ] Run `docker compose up`: PostgreSQL and Meilisearch must be running. Load the seed data.
- [ ] Sign in once with each of the 4 seeded accounts.
- [ ] Put a sample CV PDF on the desktop. Use made-up details, never a real student's CV.
- [ ] Reset the data after the rehearsal, so the teacher's listing can be posted again live.
- [ ] Record the whole script as a backup video.
- [ ] Rehearse once with a timer. Each presenter knows their part.

### Likely questions

| Question | Short answer |
| --- | --- |
| How is the match score worked out? | A weighted rule: skills 60%, field 25%, education 15%. Related skills earn half credit. No score is shown without real profile data. |
| Is crawling the sites allowed? | The crawler checks robots.txt, waits between requests, and reads only RSS/Atom feeds and schema.org JobPosting data. It collects listings, not personal data. |
| What happens to a student's CV? | The PDF is read in memory to suggest skills and is not stored. The student chooses which skills to keep. |
| How do you know it is secure? | Security check on 20 Dec: 6 findings, all fixed with a test each, including an SSRF in manual retrieve and unsafe links in listings. See the [security report](../testing/security-pentest-report.md). |
| How do you test it? | 242 frontend tests and about 520 backend tests. Playwright end-to-end tests run in CI on every pull request. |
| Why isn't it online yet? | Deployment (PB-14) is the next task. It is the top priority before the final demo. |

## Progress report

Status on 21 Dec 2026, Sprint 6 (14 to 25 Dec), day 6 of 10.

### Sprints

| Sprint | Goal | Status | Record |
| --- | --- | --- | --- |
| 1 | Teachers and staff post, edit and delete their own listings | Done | [Review](sprint-1-review.md) |
| 2 | Role-based access and admin approval | Done | [Planning](sprint-2-planning.md) |
| 3 | Student match score | Done | [Planning](sprint-3-planning.md), [review](sprint-3-review.md) |
| 4 | Real analytics, catalogue pages, server-side counts | Done | PR #7 |
| 5 | Real crawler with robots.txt and duplicate removal | Done | PR #8 |
| After 5 | Typo-tolerant search, migrations, admin and sign-in rebuild, homepage redesign | Done | PRs #13 to #27 |
| 6 | Make the project demo-ready | In progress | [Planning](sprint-6-planning.md) |

### Numbers

| Measure | Value |
| --- | --- |
| Pull requests merged | 33 into `staging`; 28 of them are in `main` |
| Frontend tests | **242 of 242 pass** (29 files), run 21 Dec |
| Backend tests | Team run on 20 Dec: **523 pass**, 6 skipped, 2 expected failures. On this laptop on 21 Dec: 491 pass and 32 fail. 8 fail because `pypdf` is not installed. 24 are live-server security tests that time out on this Windows laptop. Neither is a code bug. |
| Security | 6 findings from the 20 Dec security check, all fixed and tested |

### Since the last report (16 Dec)

| Work | By | State |
| --- | --- | --- |
| Email alerts for new matching listings (T74, PB-12) | Luy Lyhor | Merged (PR #32) |
| User acceptance test plan and scripts (T84, PB-16) | Luy Lyhor | Merged (PR #33). Sessions not run yet |
| Sprint 1 review (T58), Sprint 3 review (T81) | Luy Lyhor | Merged (PRs #30, #37) |
| Account Requests queue; teacher and staff posts need admin review; scheduled or manual crawling per source | Team | Merged (PR #38) |
| Application tracker and teacher curated lists removed (out of scope) | Team | Merged (PR #38) |
| More unit and integration tests | Axgust22 | On `staging` |
| CV skill-extraction Lambda function | Axgust22 | On `staging` |
| Security check: 6 findings fixed | Axgust22 | On `staging` |
| User guide (T88), database backup and restore (T89) | Luy Lyhor | Pushed, **not merged yet** |

### Sprint 6 stories

| Story | Points | Status |
| --- | --- | --- |
| PB-12 Email alerts | 8 | In progress: match alerts done; deadline reminders still to do |
| PB-13 More crawler sources | 8 | To do: still 3 sources |
| PB-14 Deployment | 5 | **To do** |
| PB-15 End-to-end tests in CI | 5 | Mostly done: Playwright runs in CI; the Postman collection does not |
| PB-16 User acceptance testing | 3 | In progress: plan ready; sessions need the deployed site |
| PB-17 Final report and demo | 3 | In progress: this demo plan; user guide waiting for review |
| PB-18 UI colour and typography | 3 | In progress |
| PB-19 Ethics and compliance audit | 2 | To do (the security report covers part of it) |
| PB-20 Mobile and accessibility | 3 | In progress: mobile test done (T68) |

### Problems and actions

| Problem | Action | Priority |
| --- | --- | --- |
| The app is not deployed; UAT and the demo depend on it | Finish PB-14 first | High |
| `main` is behind `staging` | Open one `staging` → `main` pull request and review it as a team | High |
| 4 commits were pushed straight to `staging` without a pull request | Use a pull request for every change, as the Definition of Done says | High |
| T88 and T89 are waiting for review | Review and merge them at the next stand-up | Medium |
| Admin deletes a listing without confirmation (C1) | Reuse `ConfirmDialog` | Medium |
| Expired listings show in the catalogue | Hide listings past their deadline | Medium |
| Listing page shows no match score (C2) | Reuse the pop-up's match section | Low |
| Telegram and deadline-reminder options do nothing | Hide them, or label them "coming soon" | Low |

**Fixed since 16 Dec:** the sign-up form now says "at least 8 characters", matching the server. Admins can approve and decline teacher and staff sign-ups again, in the new **Account Requests** tab.

### Next steps

1. Deploy (PB-14) and merge `staging` into `main`.
2. Merge T88 and T89.
3. Run the UAT sessions (T84) on the deployed site.
4. Assign presenters, then rehearse the demo once with the checklist above.
5. Sprint 6 review and retrospective on 25 Dec.

## Meeting notes

Fill these in after the demo:

- **Date:**
- **Attendees:**
- **Feedback from the lecturer:**
- **Actions:**
