# Test plan: email verification + CV skill suggestions

Design: `docs/flow/student-verify-cv-design.md`. Status: ⬜ written, not passing yet · ✅ passing.

**Result (2026-12-09):** all 17 stories ✅. Backend `pytest`: 403 passed (incl. e2e; baseline before the change: 366 passed, e2e skipped). Frontend: lint clean, vitest 152 passed, `next build` OK, Playwright 20/20 passed.
Paths: backend tests in `backend/tests/`, frontend tests in `frontend/tests/`.

## 1. Scope

### In scope
- Sign-up sends a 6-digit email code; verify, resend, expiry, attempt limit, cooldown.
- "Verified only" gates: bookmarks, application tracking, CV upload, match score, admin promotion.
- One-time backfill: users that exist before the change stay verified.
- CV upload (PDF): file checks, text extraction, skill suggestions, confirm into profile, remove.
- SMTP settings and the production start-up check.
- Frontend: verify-email page, "verify" prompts, profile CV card.

### Out of scope
- Real email delivery (inbox, spam). Tests use a fake outbox; real SMTP is checked by hand before the demo.
- Changing the sign-up email (not built, see design risks).
- Storing or downloading the CV file (not stored by design).
- Load and performance testing (student-project load).
- OCR for scanned PDFs (rejected by design).

## 2. Test levels

| Level | What it checks | Tools | Where |
|---|---|---|---|
| Unit | Pure logic with no HTTP: code hashing, skill matching, PDF text checks, settings validation | pytest | `backend/tests/unit/` |
| Integration | One API route + DB + auth, in-process (ASGI client, temp SQLite, fake outbox) | pytest + httpx | `backend/tests/integration/` |
| System (e2e, API) | Full journeys against a real uvicorn server and a throwaway DB | pytest + httpx (`-m e2e`) | `backend/tests/e2e/` |
| System (e2e, UI) | The same journeys clicked through the browser | Playwright | `frontend/tests/e2e/` |
| Component | One React component in jsdom | vitest | `frontend/tests/components/` |

Test data: seeded demo accounts (verified by the seed), new users registered per test, PDFs generated inside the test (no binary fixtures).
Email: the `outbox` fixture captures sent mail (integration); the server writes mail to `EMAIL_DEV_OUTBOX_DIR` (e2e, dev only).

## 3. User stories and test cases (one per story)

| ID | User story | Test case: steps → expected result | Level | Test | Status |
|---|---|---|---|---|---|
| US-01 | As a new user, I get a code by email when I sign up, so I can prove the email is mine. | Register a new email → 200, `email_verified=false`, `verification_sent=true`, one mail in the outbox to that address with a 6-digit code; DB stores only a hash. | Integration | `test_verification_api.py::test_register_sends_a_code` | ✅ |
| US-02 | As a new user, I enter the code to verify my email. | Register → read code from outbox → `POST /auth/verify-email` → 200, `email_verified=true`; verifying again → 200 (no-op). | Integration | `test_verification_api.py::test_correct_code_verifies_once` | ✅ |
| US-03 | As a user whose code was lost or expired, I can ask for a new one, but not spam it. | Register → resend at once → 429 + `Retry-After`; move `last_sent_at` back 61 s → resend → 200, new code works, old code fails. | Integration | `test_verification_api.py::test_resend_cooldown_and_new_code_replaces_old` | ✅ |
| US-04 | As a user, my account is safe from someone guessing my code. | 5 wrong codes → 400 each with attempts left; 6th try with the **right** code → 400 "request a new code"; an expired code → 400. | Integration | `test_verification_api.py::test_wrong_code_limit_and_expiry` | ✅ |
| US-05 | As an unverified user, I can browse, but personal features wait until I verify. | Unverified user: catalogue 200 with `match_score=null`; all 6 bookmark/application routes and CV upload → 403 "verify your email"; after verify → bookmark 200, match score present. | Integration | `test_verification_api.py::test_unverified_user_can_only_browse` | ✅ |
| US-06 | As an admin, I only approve teacher/staff requests from verified emails. | Unverified teacher request → promote → 400; after verify → promote → 200. | Integration | `test_verification_api.py::test_admin_promotes_only_verified_users` | ✅ |
| US-07 | As an existing user, I keep working after the update without verifying again. | Old DB with users and no `email_verified_at` → `init_db` → every old user verified; a user added later stays unverified after another start. | Integration | `test_migrations.py::test_startup_marks_existing_users_verified_once` | ✅ |
| US-08 | As a sign-up user, I still get an account when the email server is down. | Make `send_email` raise → register → 200, user exists, `verification_sent=false`; resend at once → 200 (cooldown not used up). | Integration | `test_verification_api.py::test_register_survives_smtp_failure` | ✅ |
| US-09 | As the operator, production must not start without an email server. | `Settings(ENVIRONMENT="production", SECRET_KEY=<strong>, SMTP_HOST="")` → validation error; with `SMTP_HOST` set → OK. | Unit | `test_config.py::test_production_requires_smtp` | ✅ |
| US-10 | As a verified student, I upload my CV and get suggested skills. | Upload a text PDF mentioning "Python, React, PostgreSQL, Java" → 200, `suggested_skills` include them (canonical spelling), `new_skills` exclude skills already in profile; `cv_filename` saved; profile `skills` unchanged. | Integration | `test_cv_api.py::test_upload_cv_suggests_skills` | ✅ |
| US-11 | As a student, a bad file gets a clear message, not a crash. | Wrong bytes named `.pdf` → 400; > 5 MB → 413; garbage after `%PDF-` → 400; PDF with no text → 400; encrypted PDF → 400. | Integration | `test_cv_api.py::test_bad_files_are_rejected_clearly` | ✅ |
| US-12 | As a student, I only get real skills from my CV (no false matches). | Text "JavaScript and C++ with node.js; POSTGRES" → finds JavaScript, C++, Node.js, PostgreSQL; does **not** find Java or C; max 40 skills. | Unit | `test_cv_skills.py::test_find_skills_whole_words_and_aliases` | ✅ |
| US-13 | As a student, I add the suggested skills I choose, and matching uses them. | Upload CV → `PUT /auth/profile` with merged skills → match score for a listing needing those skills goes up. | Integration | `test_cv_api.py::test_confirmed_cv_skills_raise_match_score` | ✅ |
| US-14 | As a student, I remove my CV. | Upload → `DELETE /auth/cv` → 200, `cv_filename`/`cv_skills` null, profile `skills` kept; delete again → 200. | Integration | `test_cv_api.py::test_remove_cv_clears_fields_only` | ✅ |
| US-15 | As a new student, I sign up, verify, upload my CV and bookmark, end to end. | Real server: register → code from dev outbox → bookmark before verify 403 → verify → upload CV → bookmark 200. | System (API) | `e2e/test_user_journeys.py::test_new_student_journey` (updated) | ✅ |
| US-16 | As a new student in the browser, I am led to verify my email. | Sign up in the UI → lands on `/verify-email` → enter code from dev outbox → back on the catalogue, banner gone. | System (UI) | `journeys.spec.ts` "student verifies email after sign-up" | ✅ |
| US-17 | As a student on the profile page, I tick suggested skills to add. | Render CV card with suggestions `[Python, SQL]`, profile has `sql` → only Python pre-checked; "Add selected" sends `skills` without duplicates. | Component | `CvUploadCard.test.tsx` | ✅ |

## 4. Supporting checks (not stories; guard the design)
- Code stored as HMAC hash, never plain; compare is constant time — `test_verification_api.py` (US-01 asserts it).
- 10 parallel wrong guesses never pass 5 attempts — `test_verification_api.py::test_parallel_guesses_capped`.
- No code, CV text or file name in logs when `ENVIRONMENT=production` — `test_cv_api.py::test_logs_hold_no_personal_data`.
- New columns are added to an old DB — `test_migrations.py` (existing test updated).
- Existing tests that registered new users then bookmarked or got promoted are updated to verify first.

## 5. Entry and exit criteria
- **Entry:** design approved; baseline backend suite recorded before any change.
- **Exit:** every US row ✅; full backend suite (incl. e2e) green; frontend lint, vitest, build green; Playwright journeys green.

## 6. Risks for testing
- Real SMTP is not covered by automated tests → manual check with a real mailbox before the demo.
- In-memory rate limits reset per test (`reset_all`); multi-process behaviour is not tested.
