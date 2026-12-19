# Progress vs Lecture Requirements

✅ done · ❌ not done · ⚠️ partly done. Paths are relative to `backend/app/`.

## Admin
- ✅ Add data: admin can add listings (`api/v1/opportunities.py:426`) and crawler sources (`api/v1/scrapers.py:49`)
- ✅ Run a source by hand: "Retrieve" (`api/v1/scrapers.py:419`); refused with 409 while the same source is already running (`api/v1/scrapers.py:433`)
- ✅ Scheduled or manual retrieval per source (2026-12-19): the admin picks "Manual only" or every hour … weekly, per source, in the Sources table or when adding one
  - Model `scraper_sources.schedule_mode` + `scraper_logs.triggered_by` (`models/scraper.py:43,81`), migration `0010`
  - Scheduler runs only scheduled, active, due sources (`services/crawler/scheduler.py:51,64,76`); on by default (`core/config.py:47`)
  - A scheduled source needs a readable frequency (`api/v1/scrapers.py:206`); `GET /scrapers/schedule` says if the scheduler runs (`api/v1/scrapers.py:223`)
  - UI: `frontend/src/components/SourceScheduleControl.tsx`, `frontend/src/components/AddSourceModal.tsx`; warning banner when the scheduler is off; logs show Scheduled / Manual
  - Tests: `docs/testing/scheduled-retrieval-test-plan.md` (SR-01 to SR-12, all ✅)
- ⚠️ Sources from social media and platforms: the crawler reads only RSS/Atom feeds and schema.org JobPosting pages. There is ❌ no social media (Facebook, Telegram, LinkedIn).
- ⚠️ Research all sources into one place: only 3 sources are seeded (JobNet, Scholars4Dev, Opportunity Desk) (`services/seed_data.py:408-432`)
- ✅ List all users (student, teacher, staff), with role filter and search (`api/v1/auth.py:267`, `frontend/src/app/admin/page.tsx`)
- ✅ Account requests queue (2026-12-18): admin sees teacher/staff sign-ups waiting and approves or declines each once
  - List: `GET /auth/users?pending=true` (`api/v1/auth.py:280`); decide: `POST /auth/users/{id}/role-request` (`api/v1/auth.py:329`)
  - Approve needs a verified email; a second decision is 409 (guarded UPDATE, `api/v1/auth.py:351`); the user is emailed either way (`api/v1/auth.py:364`)
  - Admin notification "account requests waiting" (`api/v1/tracking.py:141`)
  - Frontend: "Account Requests" tab with badge, overview banner, "Wants teacher →" in Users (`frontend/src/app/admin/page.tsx:415,730,913,1424`; `frontend/src/components/AdminRoleRequests.tsx:31`)
  - Tests: `docs/testing/role-request-queue-test-plan.md` (RQ-01 to RQ-16, all ✅)

## Search and data
- ✅ Filter by type: job, internship, scholarship, upskilling, school work
- ✅ Filter by location: local or international, province/city, country
- ❌ Skip expired listings:
  - The crawler saves listings that are past their deadline (`services/crawler/runner.py:83`).
  - The catalogue still shows expired listings (`api/v1/opportunities.py:95`).
- ✅ KPI numbers:
  - Staff analytics: views, searches, bookmarks, verified postings (`services/analytics.py:133`)
  - Crawler health: sources, items, success rate

## Student
- ✅ Save (bookmark) a listing (`api/v1/tracking.py:62`); the Saved page lists them with next deadlines (`frontend/src/app/saved/page.tsx`)
- ✅ No in-app Apply or application tracker (removed 2026-12-18): students apply on the original site via the listing link; table dropped in `../alembic/versions/0007_drop_application_trackers.py`; `/applications` redirects to `/saved` (`frontend/next.config.mjs:4`)
- ✅ Verify at sign-up with a 6-digit email code (15 min, 5 tries, 60 s resend cooldown):
  - Sign-up sends the code (`api/v1/auth.py:113`); verify (`api/v1/auth.py:145`); resend (`api/v1/auth.py:162`); logic in `services/email_verification.py:119-139`
  - Unverified users browse only: 403 on bookmarks (`api/v1/tracking.py:41,65`), no match score (`services/matching.py:124`)
  - Admins promote to teacher/staff/admin only verified emails (`api/v1/auth.py:300`)
  - Existing users marked verified once (`core/database.py:85`); production needs SMTP (`core/config.py:83`)
  - Frontend: `frontend/src/app/verify-email/page.tsx`, banner `frontend/src/components/VerifyEmailBanner.tsx`
  - ⚠️ No student ID check: any email that receives the code passes
- ✅ Upload a CV for job matching:
  - `POST /auth/cv` reads the PDF in memory and suggests skills (`api/v1/auth.py:419`, `services/cv_skills.py:82,136`); the file is not stored; `DELETE /auth/cv` (`api/v1/auth.py:460`)
  - The student ticks which skills to add (`frontend/src/components/CvUploadCard.tsx`); matching then uses them via profile skills
- Tests: `docs/testing/student-verify-cv-test-plan.md` (17 user stories, all ✅)

## Public
- ✅ Search without an account
- ❌ Search only: a signed-up "public" user can still bookmark. No route blocks that role (`api/v1/tracking.py:62`).
- ⚠️ Public as the default role: a visitor without an account browses as public, but sign-up defaults to student (`schemas/user.py:10`)

## Teacher / Staff
- ✅ The teacher/staff role needs admin approval at sign-up (`api/v1/auth.py:129`); admins decide in the Account Requests tab (see Admin)
- ✅ Curated lists removed (2026-12-18): out of scope, since teachers and students are not linked by class. Tables dropped in `../alembic/versions/0008_drop_curated_collections.py`; `/curated` redirects to `/opportunities` (`frontend/next.config.mjs:7`)
- ✅ A post needs admin review (2026-12-18):
  - Teacher/staff posts start `pending` and unverified; admin posts go live (`api/v1/opportunities.py:439`); column `review_status` (`models/opportunity.py:88`, migration `../alembic/versions/0009_post_review_status.py`)
  - Only approved posts reach students and the public: catalogue and counts (`api/v1/opportunities.py:96`), detail and views (`api/v1/opportunities.py:377,400`), bookmarks and notifications (`api/v1/tracking.py:29,46,109,127`); the poster and admins can still preview (`api/v1/opportunities.py:44`)
  - A poster's edit sends the post back to review (`api/v1/opportunities.py:463`)
  - Admin queue `GET /opportunities/pending` (`api/v1/opportunities.py:285`); approve or reject with a required reason `POST /opportunities/{id}/review` (`api/v1/opportunities.py:323`); decided once (`api/v1/opportunities.py:344-349`); the poster is emailed (`api/v1/opportunities.py:362`); admin notification (`api/v1/tracking.py:154`)
  - Frontend: admin "Post Reviews" tab (`frontend/src/app/admin/page.tsx:446,969`, `frontend/src/components/AdminPostReviews.tsx:30`); status and reject reason in My postings (`frontend/src/components/MyPostingsList.tsx:16`); "Sent for admin review" toast (`frontend/src/components/OpportunityForm.tsx:184`); preview banner (`frontend/src/app/opportunities/[id]/page.tsx:176`)
  - Tests: `docs/testing/post-review-test-plan.md` (PR-01 to PR-17, all ✅)

## UI refresh (frontend, 2026-12-10)
Paths in this section are relative to `frontend/src/`. Tests: `docs/testing/ui-refresh-test-plan.md` (UI-01 to UI-20, all ✅).
- ✅ New look: colors as CSS variables (`app/globals.css:10`), Tailwind tokens (`../tailwind.config.ts`), self-hosted fonts (`app/layout.tsx`), shared parts in `components/ui/`
- ✅ Nav per role: public, student, teacher, staff (`components/Navbar.tsx:30`); sign out goes to `/`
- ✅ Short landing page `/` and catalogue `/opportunities` with filters in the URL (`lib/catalogue.ts:27,44`, `app/opportunities/page.tsx`)
- ✅ Deadline shown on every card, red under 7 days (`lib/deadline.ts:21`, `components/OpportunityCard.tsx:214`)
- ✅ Signed-out Save asks to sign in instead of failing (`hooks/useOpportunityActions.tsx:71`)
- ✅ Student onboarding after email check: field, level, skills or CV, then matches (`components/Onboarding.tsx:40`)
- ✅ Profile shows the server's match scores, no made-up numbers (`app/profile/page.tsx:61`)
- ✅ Teacher/staff "My postings": only own listings, edit, delete with confirm (`components/PostingsWorkspace.tsx:28`, `hooks/useMyPostings.ts:58`)
- ✅ One post form for teacher and staff (`components/OpportunityForm.tsx:92`); `?new=1` opens it (`components/PostingsWorkspace.tsx:54`)
- ✅ A pending teacher/staff request is told it is waiting, not "no access" (`components/RoleGuard.tsx:39`)
- ✅ Filters open in a modal from an icon button, with an "on" count (`app/opportunities/page.tsx:269,387`, `components/ui/Modal.tsx`)
- ✅ Sort: newest, deadline soonest, title A–Z / Z–A (`app/opportunities/page.tsx:309`; backend `api/v1/opportunities.py:72,79,216`)
- ✅ Lazy loading: 10 cards at a time, the next 10 load as you scroll; a failed load shows "Try again" (`hooks/useLoadOnScroll.ts`, `app/opportunities/page.tsx`, `services/api.ts:192`)
- ✅ Auth page: form side 60%, left panel 40% (`app/login/page.tsx:30`)
- ⚠️ Khmer text is machine-written; a native speaker should review it
- ✅ Admin has a list of pending role requests (Account Requests tab, see Admin)

## To do next
1. Hide expired listings in the catalogue, and skip them in the crawler.
2. Make the public role search-only.
3. Add more sources, including social media where the site's terms allow it.
4. Let a user fix a mistyped sign-up email (today an admin must fix it).
5. Native Khmer review of the new UI text.
