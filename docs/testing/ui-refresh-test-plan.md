# Test plan: UI refresh (new identity + role flows)

Design: plan "Mekong & saffron" (public, student, teacher/staff). Status: ⬜ written, not passing yet · ✅ passing.
Paths: frontend tests in `frontend/tests/`.

## 1. Scope

### In scope
- Design tokens, fonts and shared `ui/` parts (Button, Card, Badge, PageHeader, Tabs, EmptyState, Skeleton, Field, Sheet).
- Role-aware navbar (public, student, teacher, staff); sign out goes to `/`.
- `/` short landing page; catalogue moves to `/opportunities` with filters in the URL.
- Card actions: signed-out Track/Bookmark/Apply open the sign-in prompt; non-students see no Apply/Track.
- Student onboarding after email verification; profile with server match scores; tracker empty states.
- Teacher/staff "My postings" (own listings, edit, delete with confirm) and one shared post form.

### Out of scope
- Admin page flows (only picks up the new colors).
- Backend changes (none needed).
- Dark mode.
- Khmer wording quality (needs a native speaker review).

## 2. Test levels

| Level | What it checks | Tools | Where |
|---|---|---|---|
| Component | One React component or page in jsdom | vitest + Testing Library | `frontend/tests/components/` |
| Unit | Pure helpers (URL ↔ filters, deadline text) | vitest | `frontend/tests/unit/` |
| System (e2e, UI) | Full journeys in a browser against a real backend | Playwright | `frontend/tests/e2e/` |

## 3. User stories and test cases

| ID | User story | Test case: steps → expected result | Level | Test | Status |
|---|---|---|---|---|---|
| UI-01 | As a visitor I can share a filtered search | `filtersToParams` / `paramsToFilters` round-trip category, scope, query, match | Unit | `tests/unit/catalogue.test.ts` | ✅ |
| UI-02 | As a visitor I see how long is left before a deadline | `deadlineInfo` → "5 days left" + urgent < 7 days; past → "Closed"; none → "Rolling" | Unit | `deadline.test.ts` | ✅ |
| UI-03 | As a visitor, Track asks me to sign in instead of failing | Card without signed-in user: click Track → `onTrack` called, no success toast from the card | Component | `OpportunityCard.test.tsx` | ✅ |
| UI-04 | As a teacher I don't see student-only buttons | Card with `showStudentActions=false` → no Apply, no Track | Component | `OpportunityCard.test.tsx` | ✅ |
| UI-05 | Public nav shows Explore, Curated lists, Sign in, Create account | Render signed out → links `/opportunities`, `/curated`, `/login`, `/login?mode=register` | Component | `Navbar.test.tsx` | ✅ |
| UI-06 | Student nav shows My applications | Signed-in student → link `/applications` with badge | Component | `Navbar.test.tsx` | ✅ |
| UI-07 | Teacher/staff nav shows My postings, not My applications | Signed-in staff → `/staff` link "My postings", no `/applications` | Component | `Navbar.test.tsx` | ✅ |
| UI-08 | Pending role request is visible | Student with `requested_role=teacher` → "waiting for admin approval" banner | Component | `Navbar.test.tsx` | ✅ |
| UI-09 | Sign out leaves the private page | Click Sign out → session cleared, router goes to `/` | Component | `Navbar.test.tsx` | ✅ |
| UI-10 | Landing search opens the catalogue | Type in hero search + submit → navigates to `/opportunities?q=…` | Component | `HeroSection.test.tsx` | ✅ |
| UI-11 | Catalogue loads from the URL | e2e: open `/opportunities?category=scholarship` → only scholarships, "Showing N listings" | e2e | `journeys.spec.ts` (opens with the filters from the URL) | ✅ |
| UI-12 | New student finishes onboarding | Onboarding: pick field + level, add skill, finish → `updateUserProfile` called, goes to `/opportunities?match=high` | Component | `Onboarding.test.tsx` | ✅ |
| UI-13 | Student can skip onboarding | Click "Skip for now" → goes to `/opportunities`, no profile call | Component | `Onboarding.test.tsx` | ✅ |
| UI-14 | Empty tracker column offers an action | Tracker with no items → the saved column links to "Browse opportunities"; other empty columns say how to move a card there | Component | `ApplicationTrackerView.test.tsx` | ✅ |
| UI-15 | Teacher/staff see only their own postings, with edit + delete confirm | Existing `MyPostings.test.tsx` cases, now wired on `/staff` and `/teacher` | Component + e2e | `MyPostings.test.tsx`, `PostingsWorkspace.test.tsx`, `journeys.spec.ts` (staff posts, edits and deletes) | ✅ |
| UI-16 | One post form for teacher and staff | `OpportunityForm` requires title, org, description, deadline (link optional); submit calls `createOpportunity`; edit calls `updateOpportunity`; a failed save keeps the dialog open | Component | `OpportunityForm.test.tsx` | ✅ |

## 4. Exit criteria
- `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e` pass.
- Contrast ≥ 4.5:1 for text, focus ring visible, no horizontal scroll at 390px (checked by hand with the audit probes).

## 5. Results (2026-12-10)
- `npm test`: 20 files, 191 tests passed.
- `npm run lint`: no warnings. `npm run build`: OK, 16 routes.
- `npm run test:e2e`: 22 journeys passed (Chromium, fresh demo DB).
- Extra cases added on the way: RoleGuard tells a pending teacher/staff request it is waiting (`AccessControl.test.tsx`).
