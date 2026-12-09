# Backend Audit: all flows so far

FastAPI + async SQLAlchemy. Paths are relative to `backend/app/`. Read: every route, model, the crawler, analytics and the first part of matching.

## Flows

| Flow | Type | Entry |
|---|---|---|
| Auth / profile / roles | HTTP | `api/v1/auth.py` |
| Catalogue, CRUD, views | HTTP | `api/v1/opportunities.py` |
| Bookmarks, tracker, curation, analytics, notifications | HTTP | `api/v1/tracking.py` |
| Crawler sources, run now | HTTP (admin) | `api/v1/scrapers.py` |
| Crawl pipeline | Outbound integration | `services/crawler/{fetcher,parsers,normalize,runner}.py` |
| Scheduled crawl | In-process cron | `services/crawler/scheduler.py`, started in `main.py:18` |
| Email verification (register, verify, resend) | HTTP + outbound SMTP | `api/v1/auth.py:110,142,159`, `services/email_verification.py`, `services/email.py` |
| CV upload → skill suggestions | HTTP (multipart) | `api/v1/auth.py:318,359`, `services/cv_skills.py` |

## Invariants and data model
- **OK**: unique `users.email`, unique bookmark `(user, opportunity)` (`models/tracking.py:18`), enums for role, category and status.
- **Gap**: there is no unique `(user_id, opportunity_id)` on `application_trackers`. The check is done in code only (`api/v1/tracking.py:112-138`), so two requests at once make duplicates.
- **Gap**: crawler dedup lives only in code (`services/crawler/runner.py:85-105`). `opportunities.source_url` has no unique index.
- **Gap**: `scraper_logs` links to its source by `source_name` text, not by FK (`models/scraper.py:37`). Renaming a source loses its run history and success rate (`api/v1/scrapers.py:33-44`).
- **Gap**: `curated_collections.opportunity_ids` is a CSV string (`models/tracking.py:45`), so there is no FK and no check that the IDs exist.
- **Gap**: `ScraperSource.category`, `location_type` and `ScraperLog.status` are free strings (`models/scraper.py:19-20,40`).
- **Risk**: SQLite is the default DB and `PRAGMA foreign_keys=ON` is never set (`core/database.py:10`). Every `ondelete=CASCADE` is then ignored, so deleting a listing leaves orphan bookmarks, trackers and views. Postgres in docker-compose is fine.
- **Gap**: there are no migrations. `create_all` plus `_add_missing_columns` stands in for them (`core/database.py:35-64`).

## Authorization
- Principal at entry: **OK**. A JWT goes through `get_current_user` (`auth.py:30`), and the user is reloaded on every request, so role changes apply at once.
- Scope checks: **OK**. Listings use owner-or-admin (`opportunities.py:38`), trackers are filtered by `user_id` (`tracking.py:150,175`), admin-only routes use `require_role`, and the last admin is protected (`auth.py:195`).
- Enforcement point: app only.
- **Gap**: `/auth/login` has no rate limit or lockout (`auth.py:95`), so passwords can be brute-forced.
- **Gap**: `POST /opportunities/{id}/view` takes anonymous calls with no throttle (`opportunities.py:246`), so view analytics are easy to inflate.

## Error handling
- Boundary validation: **OK** (Pydantic, `validate_source_settings`).
- Broad `except`: `runner.py:133` and `scheduler.py:60` both log, so **OK**.
- Caller vs system errors: **OK**. Crawl errors are split into site errors and bugs (`runner.py:130-136`).
- Stable error codes: **Gap**. Only free-text `detail` strings are returned.

## Idempotence and side effects
- **Gap**: `POST /bookmarks/{id}` is a toggle (`tracking.py:54`). A double click or a retry undoes it. Use `PUT` and `DELETE`.
- **Risk**: `GET /opportunities?log_search=true` writes to the DB (`opportunities.py:169`).
- **Risk**: the crawl `run_source` lock is per process (`runner.py:108`). Scheduler plus manual run is safe in one process, but not with more than one worker or replica.
- Outbound retries: **OK**. Backoff, Retry-After, size cap and robots.txt (`fetcher.py:135-173`).
- **Risk (SSRF)**: the fetcher follows redirects and lets admin URLs and detail links reach any host, including `localhost` and `169.254.169.254` (`fetcher.py:145`). robots.txt is checked only for the URL before the redirect.
- **Risk**: `PoliteFetcher` is shared across threads with plain dicts (`fetcher.py:84-85`), so two runs on the same host can skip the delay.

## Queries and data access
- **N+1**: `list_applications` runs one query per tracker (`tracking.py:95-97`).
- **Unbounded**:
  - `save_listings` loads **every** opportunity on each crawl (`runner.py:85`).
  - The catalogue loads every listing when `education_level` or `min_match` is set (`opportunities.py:161,200`).
  - These lists have no limit: `list_users` (`auth.py:172`), `/mine`, `/bookmarks`, `/applications`, `/curated`.
  - The analytics skill count scans all listings (`analytics.py:121`).
- **Gap**: `ilike '%q%'` on four columns (`opportunities.py:67`) cannot use an index.
- Pagination: offset on the catalogue only, none elsewhere.

## Observability
- Logging: **Gap**. Only the crawler logs, and it uses plain `logging`.
- Trace ID: **Gap**.
- Metrics: **Gap**. There is no request rate, error or latency data. Crawl runs are recorded in `scraper_logs` (**OK**).
- Healthcheck: **fake**. `/health` does not touch the DB (`main.py:58`).

## Boring-tech check
- Meilisearch is in `docker-compose.yml`, but nothing in `backend/app` uses it. Remove it.
- The scheduler runs inside the web process (`main.py:18`). It works for one instance only. An external cron calling `run_due_sources` would be simpler to scale.
- `POST /sources/{id}/run` crawls inside the HTTP request (`scrapers.py:117`). With 100 items, a 2 s delay and retries, it can easily outlast proxy timeouts.

## Audit: email verification + CV (added 2026-12-09, design `docs/flow/student-verify-cv-design.md`)
- Invariants: **OK**. One live code per user (`email_verifications.user_id` is the PK, `models/email_verification.py:12`); only an HMAC of the code is stored (`services/email_verification.py:52`); CV fields are written and cleared together (`api/v1/auth.py:318,359`).
- Authorization: **OK**. `require_verified_user` (`api/v1/auth.py:94`) on all 6 tracking routes (`api/v1/tracking.py:43,67,95,127,169,194`) and the CV routes; no match score when unverified (`services/matching.py:124`); promotion to teacher/staff/admin needs a verified email (`api/v1/auth.py:297`).
- Error handling: **OK**. SMTP failure keeps the account and returns `verification_sent=false` (`services/email_verification.py:101-116`); any unreadable PDF is a 400, never a 500 (`services/cv_skills.py:82-110`).
- Idempotence: **OK**. Verify twice is a no-op; wrong tries are counted by one guarded UPDATE before the compare, so parallel guesses stay ≤ 5 (`services/email_verification.py:139-175`); resend cooldown lives in the DB.
- Queries: **OK**. PK lookups only; CV vocabulary reads `opportunities.skills` once per 10 min (`services/cv_skills.py:146`).
- Observability: **OK**. `verification.*` and `cv.*` log lines with no code, email, CV text or file name (tests: `test_no_code_in_logs_in_production`, `test_logs_hold_no_personal_data`).
- Boring-tech: **OK**. stdlib `smtplib` and `pypdf`; no new infra (no R2/S3, PDF not stored).
- **Gap**: no way to fix a mistyped sign-up email; the user stays browse-only until an admin edits the row.
- **Risk**: new rate limits (`core/rate_limit.py`: register, verify, resend, CV) are per process, like the existing ones; the DB attempts/cooldown are the real guard.
- **Risk**: a crafted PDF can keep a worker thread busy; caps are 5 MB, 30 pages, 200k chars (`core/config.py`), but a thread can't be killed.
- Tests: `tests/integration/test_verification_api.py`, `tests/integration/test_cv_api.py`, `tests/unit/test_cv_skills.py`, `tests/integration/test_migrations.py::test_startup_marks_existing_users_verified_once`.

## Top 5 to fix first (all ✅ fixed, tests in `tests/integration/test_audit_fixes.py` + `tests/unit/test_crawler.py`)
1. **SSRF in crawler**: block private, loopback and link-local IPs after DNS lookup and on every redirect, and re-check robots.txt after a redirect (`fetcher.py:135-145`).
2. **Turn on SQLite FKs** (or drop SQLite) so cascades work (`core/database.py:13`).
3. **Unique `(user_id, opportunity_id)` on application_trackers**, plus a unique index on `opportunities.source_url` (`models/tracking.py:26`, `models/opportunity.py:55`).
4. **Rate-limit `/auth/login` and `/opportunities/{id}/view`** (`auth.py:95`, `opportunities.py:246`).
5. **Stop full-table loads**: in `save_listings`, query only the incoming URLs and keys (`runner.py:85`); fix the N+1 at `tracking.py:95`; add limits to the user and tracker lists.

Next: move "run now" to a background task, link `scraper_logs` to `source_id`, make `/health` ping the DB, adopt Alembic.
