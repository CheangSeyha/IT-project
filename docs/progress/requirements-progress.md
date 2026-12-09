# Progress vs Lecture Requirements

✅ done · ❌ not done · ⚠️ partly done. Paths are relative to `backend/app/`.

## Admin
- ✅ Add data: admin can add listings (`api/v1/opportunities.py:271`) and crawler sources (`api/v1/scrapers.py:49`)
- ✅ Run a source by hand: "Run now" (`api/v1/scrapers.py:117`)
- ⚠️ Sources from social media and platforms: the crawler reads only RSS/Atom feeds and schema.org JobPosting pages. There is ❌ no social media (Facebook, Telegram, LinkedIn).
- ⚠️ Research all sources into one place: only 3 sources are seeded (JobNet, Scholars4Dev, Opportunity Desk) (`services/seed_data.py:408-432`)
- ✅ List all users (student, teacher, staff), with role filter and search (`api/v1/auth.py:164`, `frontend/src/app/admin/page.tsx`)

## Search and data
- ✅ Filter by type: job, internship, scholarship, upskilling, school work
- ✅ Filter by location: local or international, province/city, country
- ❌ Skip expired listings:
  - The crawler saves listings that are past their deadline (`services/crawler/runner.py:83`).
  - The catalogue still shows expired listings (`api/v1/opportunities.py:154`).
- ✅ KPI numbers:
  - Staff analytics: views, searches, bookmarks, applications (`services/analytics.py`)
  - Crawler health: sources, items, success rate

## Student
- ✅ Bookmark (`api/v1/tracking.py:54`)
- ✅ Verify at sign-up with a 6-digit email code (15 min, 5 tries, 60 s resend cooldown):
  - Sign-up sends the code (`api/v1/auth.py:110`); verify (`api/v1/auth.py:142`); resend (`api/v1/auth.py:159`); logic in `services/email_verification.py:119-139`
  - Unverified users browse only: 403 on bookmarks and tracking (`api/v1/tracking.py:43,67,95,127,169,194`), no match score (`services/matching.py:124`)
  - Admins promote to teacher/staff/admin only verified emails (`api/v1/auth.py:297`)
  - Existing users marked verified once (`core/database.py:85`); production needs SMTP (`core/config.py:83`)
  - Frontend: `frontend/src/app/verify-email/page.tsx`, banner `frontend/src/components/VerifyEmailBanner.tsx`
  - ⚠️ No student ID check: any email that receives the code passes
- ✅ Upload a CV for job matching:
  - `POST /auth/cv` reads the PDF in memory and suggests skills (`api/v1/auth.py:318`, `services/cv_skills.py:82,136`); the file is not stored; `DELETE /auth/cv` (`api/v1/auth.py:359`)
  - The student ticks which skills to add (`frontend/src/components/CvUploadCard.tsx`); matching then uses them via profile skills
- Tests: `docs/testing/student-verify-cv-test-plan.md` (17 user stories, all ✅)

## Public
- ✅ Search without an account
- ❌ Search only: a signed-up "public" user can still bookmark and track applications. No route blocks that role (`api/v1/tracking.py:54,105`).
- ⚠️ Public as the default role: a visitor without an account browses as public, but sign-up defaults to student (`schemas/user.py:10`)

## Teacher / Staff
- ✅ The teacher/staff role needs admin approval at sign-up (`api/v1/auth.py:76-83`)
- ❌ A post needs admin review: posts are verified the moment they are made (`api/v1/opportunities.py:279`). There is no pending state and no admin review queue.

## To do next
1. Hide expired listings in the catalogue, and skip them in the crawler.
2. Make new teacher/staff posts pending (`is_verified=False`), and add an admin review queue.
3. Make the public role search-only.
4. Add more sources, including social media where the site's terms allow it.
5. Let a user fix a mistyped sign-up email (today an admin must fix it).
