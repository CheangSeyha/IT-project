# OpportunityHub: Sprint 3 Planning

Task T70 · Prepared 21 Dec 2026 by Luy Lyhor (Scrum Master)

> **Note:** Sprint 3 was built on 29 Nov 2026 and merged on 30 Nov 2026 (PR #7, commit `59c81fa`), before this plan was written down. This document records the plan the work followed, rebuilt from the code, tests and pull request, in the same way as the [Sprint 2 planning](sprint-2-planning.md). The result is checked in the [Sprint 3 review](sprint-3-review.md).

## Sprint goal

> **Show each student how well a listing fits them, and why.** The score must be honest (from real profile data, never invented) and explainable to the student.

**Why now:** after Sprint 2, students could search and filter, but with hundreds of listings they had no way to see which ones suited them. The profile already held skills, field of study and education level, so a match score could use real data without asking students for anything new.

## Story

**PB-03** (Should): As a student, I see how well each listing matches my skills, field and education.

**Acceptance criteria:**

1. A signed-in student sees a score from 0 to 100% on every listing, with the reasons: matching skills, skills to build, and whether the field and education fit.
2. Visitors, teachers, staff and admins see no score. Visitors are asked to sign in instead of being shown a made-up number.
3. The score uses fixed weights: skills 60%, field of study 25%, education level 15%. A perfect match is 100.
4. A closely related skill, such as PostgreSQL for SQL, earns half credit. Missing skills are listed as "skills to build".
5. When the student changes their profile, the score changes with it.
6. A **High Profile Match** filter shows only listings scored 60% or more, and still works across pages.
7. A student with an empty profile matches nothing and is told to complete the profile.
8. For scholarships, the education level compares against the degree to be studied, so the student needs the level below it.
9. The breakdown is shown wherever a listing is opened.

## Design decisions

| Decision | Reason |
| --- | --- |
| A weighted rule, not machine learning | Each student can see *why* a listing scored 62%, and tests can check every rule. There is no training data yet. |
| If a listing says nothing about one part, leave that part out and scale up the others | A listing with no education requirement should not lower anyone's score. |
| Field match uses shared words and a "tech" group; "All fields" always matches | "Computer Science" and "Computer Engineering" should count as a fit. |
| The score is worked out by the API on each request, not stored | It follows profile changes straight away and needs no database migration. |

## Tasks

| # | Task | Area | Owner | Status |
| --- | --- | --- | --- | --- |
| 1 | Match service: skills, field and education rules with the 60/25/15 weights (`backend/app/services/matching.py`) | Backend | Bunarith Soksim | Done |
| 2 | Related-skill table for half credit | Backend | Bunarith Soksim | Done |
| 3 | Add `match_score` and `match_details` to the listing API, for students only | Backend | Bunarith Soksim | Done |
| 4 | High Profile Match filter (60% or more), applied before paging | Backend | Bunarith Soksim | Done |
| 5 | Education-level filter in the catalogue | Backend + Frontend | Bunarith Soksim | Done |
| 6 | Score badge on each listing card (`MatchScore`) | Frontend | Bunarith Soksim | Done |
| 7 | Breakdown in the listing Details pop-up | Frontend | Bunarith Soksim | Done |
| 8 | Disable the filter and show a sign-in or complete-your-profile hint when there is no score | Frontend | Bunarith Soksim | Done |
| 9 | Tests: unit rules, API, components, end-to-end journeys | QA | Bunarith Soksim | Done |

## Definition of Done

1. Merged through a reviewed pull request.
2. Backend and frontend CI pass.
3. Every acceptance criterion has an automated test.
4. Works in English and Khmer.

## Risks found during planning

| Risk | What we did |
| --- | --- |
| Students with an empty profile would see 0% everywhere and think the app is broken | Show no score and a hint to complete the profile |
| Crawled listings often have no skills or education level | Leave the missing part out and scale up the others |
| Scholarship levels mean "the degree you will study", unlike jobs | Separate rule for scholarships, with its own test |
| Filtering by score after paging would show half-empty pages | Filter first, then page; tested across pages |

## Result

Done on 30 Nov 2026. **8 of 9 criteria pass**; criterion 9 is partial because the separate listing page `/opportunities/[id]` shows no score (carry-over C2). Full evidence is in the [Sprint 3 review](sprint-3-review.md).
