# OpportunityHub: Sprint Planning & Backlog

Prepared 11 Dec 2026 · Live, editable version: [Claude Docs](https://claude.ai/artifact/KrQokhgJgmKeRKfTTAKR4G)

## Overview

**Sprint 6 goal: make OpportunityHub demo-ready.** Alerts reach students, the crawler covers more real sources, and the system is tested end to end and deployed.

OpportunityHub collects jobs, internships, upskilling programs and scholarships for Cambodia and abroad into one searchable site. It has five roles: public, student, teacher, staff and admin.

Sprints 1 to 5 are done. So is the work merged since then: Meilisearch search, database indexes and migrations, the admin and sign-in rebuild, the homepage redesign, and a Postman test collection. What remains is mostly finishing work: sending alerts, broader crawling, deployment, user acceptance testing (UAT) and the final report.

| Sprint | Delivered | Merged |
| --- | --- | --- |
| 1 | Opportunity CRUD for teacher/staff postings | 29 Nov |
| 2 | Role-based access control, admin approval of teacher/staff sign-ups | 29 Nov |
| 3 | Student match score (skills, field, education) | 29 Nov |
| 4 | Real engagement analytics, catalog pagination, server-side counts | 30 Nov |
| 5 | Real crawler (RSS/Atom + JobPosting), robots.txt, dedup, run logs | Dec |
| After 5 | Meilisearch search, DB indexes/migrations, admin and auth rebuild, homepage redesign, Postman API tests | Dec |

## Sprint details

Sprint 6 runs two weeks, from 14 Dec 2026 to 25 Dec 2026. That gives 10 working days and a proposed capacity of **40 story points** (8 per member). Sprints 1 to 5 were not estimated in points, so treat 40 as a first guess and adjust after this sprint.

| Meeting | When | Length | Purpose |
| --- | --- | --- | --- |
| Sprint planning | 14 Dec 2026 | 1 h | Agree the goal, pick stories, split into tasks, assign owners |
| Daily stand-up | Every working day | 15 min | Done yesterday, plan today, blockers |
| Backlog refinement | 18 Dec 2026 | 45 min | Size and clarify stories for Sprint 7 |
| Sprint review (demo) | 25 Dec 2026 | 1 h | Show finished work on the deployed site |
| Retrospective | 25 Dec 2026 | 30 min | What to keep, stop and try next sprint |

**Team (5):** Cheang Seyha, Bunarith Soksim, Phorn Sophath, Ty-168, Luy Lyhor (Scrum Master, QA and project management).

## Product backlog

12 stories remain, totalling 58 points. Nine of them (40 points) are proposed for Sprint 6; the other three wait in the backlog. Unfinished work comes first, ordered by priority; finished work is listed below it for the record.

| ID | User story | Priority | Points | Status | Sprint |
| --- | --- | --- | --- | --- | --- |
| PB-12 | As a student, I get an email when a new listing matches my profile or a saved deadline is near | Must | 8 | To do | 6 |
| PB-13 | As an admin, the crawler collects from at least 3 more real Cambodian sources, within their robots.txt and terms | Must | 8 | To do | 6 |
| PB-14 | As the team, we have the app deployed to a hosted environment (Docker, PostgreSQL, Meilisearch) for the demo | Must | 5 | To do | 6 |
| PB-15 | As the team, end-to-end tests of the main user journeys run in CI on every pull request | Must | 5 | To do | 6 |
| PB-16 | As the team, we run user acceptance testing with at least 5 students and 1 teacher and fix the top issues | Must | 3 | To do | 6 |
| PB-17 | As the team, we hand in the final report, user guide and demo script | Must | 3 | To do | 6 |
| PB-18 | As a user, the interface uses a clean, consistent color palette and typography | Must | 3 | In progress | 6 |
| PB-19 | As a lecturer, I can read an ethics and compliance audit (robots.txt, no personal data, source attribution) | Should | 2 | To do | 6 |
| PB-20 | As a mobile or keyboard user, every main page works on a phone and passes a basic accessibility check | Should | 3 | To do | 6 |
| PB-21 | As a student, I get alerts on Telegram | Should | 5 | To do | Backlog |
| PB-22 | As a user, I can reset a forgotten password by email | Could | 5 | To do | Backlog |
| PB-23 | As an admin, the crawler can read sites that load listings with JavaScript | Could | 8 | To do | Backlog |
| PB-01 | As a teacher or staff member, I can post, edit and delete my own listings | Must | – | Done | 1 |
| PB-02 | As an admin, I approve or decline teacher/staff sign-ups from an Account Requests queue and manage user roles | Must | – | Done | 2 (queue 2026-12-18) |
| PB-03 | As a student, I see how well each listing matches my skills, field and education | Should | – | Done | 3 |
| PB-04 | As staff, I see real engagement analytics (views, searches, bookmarks) | Should | – | Done | 4 |
| PB-05 | As an admin, I manage crawler sources; crawling respects robots.txt and removes duplicates | Must | – | Done | 5 |
| PB-06 | As a visitor, I search and filter by category, location, field, education level, format and deadline | Must | – | Done | 1–5 |
| PB-07 | As a visitor, keyword search tolerates typos (Meilisearch) | Should | – | Done | After 5 |
| PB-08 | As a student, I save (bookmark) listings and see them on a Saved page (application tracker removed 2026-12-18) | Must | – | Done | 1–5 |
| PB-09 | As a teacher, I publish curated lists of opportunities for my students | Should | – | Removed 2026-12-18 (out of scope: no teacher↔student link) | 1–5 |
| PB-10 | As a user, I can use the site in Khmer or English | Should | – | Done | 1–5 |
| PB-11 | As the team, we have an automated API test collection for sign-in, roles and CRUD (Postman) | Should | – | Done | After 5 |

## Sprint 6 backlog

Nine stories, 40 points, split into tasks below. Owners are assigned at sprint planning; write the name after each story heading.

### PB-12 Email alerts (8 pts) — Owner:

- [ ] Add SMTP settings to config and `.env.example` (host, port, sender, password)
- [ ] Daily job: find new listings matching each student's profile and alert settings
- [ ] Deadline reminder: email 3 days before a saved or bookmarked listing closes
- [ ] Email template in English and Khmer, with an unsubscribe link
- [ ] Tests with a fake mail server; no real emails in CI

### PB-13 More crawler sources (8 pts) — Owner:

- [ ] Pick 3 sources and record each one's robots.txt and terms check
- [ ] Write and test a parser per source, with a saved sample page as the test fixture
- [ ] Add the sources in the admin console with a schedule
- [ ] Confirm duplicates across sources are merged

### PB-14 Deployment (5 pts) — Owner:

- [ ] Choose a host and record the cost (free tier preferred)
- [ ] Production Docker Compose: backend, frontend, PostgreSQL, Meilisearch
- [ ] Set a private `SECRET_KEY` and `ENVIRONMENT=production`; never commit secrets
- [ ] Deploy from `main` through GitHub Actions; write the steps in the README

### PB-15 End-to-end tests in CI (5 pts) — Owner:

- [ ] Playwright journeys: sign up, search and filter, bookmark, track an application
- [ ] Playwright journeys: teacher posts a listing, admin approves a teacher
- [ ] Run the Postman collection with Newman in CI
- [ ] Pull requests cannot merge while tests fail

### PB-16 User acceptance testing (3 pts) — Owner:

- [ ] Write the UAT script: 8 to 10 tasks across student, teacher and admin
- [ ] Run sessions with at least 5 students and 1 teacher on the deployed site
- [ ] Log findings as issues; fix the top 5 before the review

### PB-17 Final report and demo (3 pts) — Owner:

- [ ] Final report: problem, architecture, sprint history, test results, UAT findings
- [ ] User guide with screenshots for each role
- [ ] Demo script (10 minutes) and a backup screen recording

### PB-18 UI color and typography (3 pts) — Owner:

- [ ] Review and merge the `fix/color` pull request
- [ ] Check every page in English and Khmer for contrast and leftover old colors

### PB-19 Ethics and compliance audit (2 pts) — Owner:

- [ ] Document robots.txt handling, crawl delay, user agent and source attribution
- [ ] Confirm no personal data is scraped; list the user data the app stores and why

### PB-20 Mobile and accessibility (3 pts) — Owner:

- [ ] Test the main pages at 375 px width and fix layout breaks
- [ ] Run Lighthouse accessibility on the main pages; fix issues so each scores 90 or more
- [ ] Check keyboard navigation in the filters, modals and dropdowns

## Definition of Ready and Done

A story enters a sprint only when it is **ready**, and it counts toward the sprint total only when it is **done**.

**Ready** (before planning):

1. Written as a user story with a clear user and benefit.
2. Has acceptance criteria someone else can check.
3. Estimated in story points by the team.
4. Small enough to finish in one sprint (8 points or less).
5. Dependencies known: data, accounts, external sites.

**Done** (before the sprint review):

1. Code merged into `staging` through a reviewed pull request (at least 1 approval).
2. Backend and frontend CI pass: lint, unit, integration and end-to-end tests.
3. New endpoints have a test, and the Postman collection is updated if the API changed.
4. Works in English and Khmer, on desktop and mobile.
5. README or docs updated when setup or behavior changed.
6. Shown on the deployed site and accepted by the Scrum Master.

## Risks and open questions

The biggest risk is the new crawler sources: a site can block bots or change its layout without warning.

| Risk | Impact | Plan |
| --- | --- | --- |
| A source forbids crawling or changes its layout | Fewer real listings for the demo | Check robots.txt first; keep a saved page per parser as a test; have 1 spare source |
| Email gets marked as spam or the provider limits sending | Alerts do not arrive | Use a provider with a free tier and a verified sender; test with team inboxes first |
| Holiday break (25 Dec) cuts working days | Stories slip to Sprint 7 | Finish Must stories first; drop PB-20 before any Must story |
| Free hosting sleeps or runs out of memory (Meilisearch) | Demo is slow or down | Keep the local Docker setup and a screen recording as backup |
| Few UAT participants | Weak evidence in the report | Book sessions with classmates and one teacher in week 1 |

**Open questions for the team:**

- [ ] Confirm the sprint dates. When is the final demo or submission?
- [ ] Which member owns each story? Note the README's five tracks (crawling, data cleaning, backend, frontend, QA/PM).
- [ ] Is the 40-point capacity right, given exams and the holiday?
- [ ] Which hosting provider and email provider do we use?
- [ ] What is Ty-168's full name, for the report?
