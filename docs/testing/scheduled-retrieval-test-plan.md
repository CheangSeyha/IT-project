# Test plan: scheduled or manual retrieval per source

Feature: the crawler fetches scholarships, internships and jobs from each source on its own schedule.
The admin decides, per source, whether it runs **automatically** (every hour … weekly) or **only when
they click Retrieve**. Status: ⬜ written, not passing yet · ✅ passing.
Paths: backend tests in `backend/tests/`, frontend tests in `frontend/tests/`.

## 1. Scope

### In scope
- `scraper_sources.schedule_mode` (`scheduled` | `manual`) next to the existing `schedule_interval`.
- Migration 0010: existing sources keep their behaviour (a readable interval → scheduled, else manual).
- The scheduler runs only scheduled, not paused, due sources; each log says what started it (`triggered_by`).
- `next_run_at` in the source list; `GET /scrapers/schedule` says whether the scheduler runs on this server.
- Admin UI: choose the mode when adding a source; change it per source in the table; see the next run.

### Out of scope
- Running several backend processes (the scheduler assumes one instance, as before).
- Cron-style times ("every Monday 9:00"); intervals only.

## 2. Risks
- A scheduled source that is still running when the admin clicks Retrieve → two crawls of one site.
- A manual source run by the scheduler, or a scheduled one with an unreadable interval never running.
- Switching to manual and back loses the chosen frequency.
- The scheduler being off on a server while the UI says "automatic".

## 3. Cases

| ID | Story | Check | Level | Test | Status |
|----|-------|-------|-------|------|--------|
| SR-01 | Only scheduled, active, due sources run | `is_due` false for manual, paused, not yet due; true when due or never run | Unit | `test_crawler.py::test_is_due` | ✅ |
| SR-02 | The scheduler skips manual sources | `run_due_sources` runs the scheduled source, not the manual one; its log has `triggered_by=scheduled` | Integration | `test_crawler_api.py::test_scheduler_runs_only_scheduled_sources` | ✅ |
| SR-03 | Clicking Retrieve logs a manual run | `POST /sources/{id}/run` → log `triggered_by=manual`, also for a manual source | Integration | `test_crawler_api.py::test_manual_run_is_logged_as_manual` | ✅ |
| SR-04 | A scheduled source needs a readable frequency | create/update with `schedule_mode=scheduled` and interval "sometimes" → 422; manual with any interval → 200 | Integration | `test_crawler_api.py::test_scheduled_source_needs_a_valid_interval` | ✅ |
| SR-05 | Switching mode keeps the frequency | PUT manual then scheduled → interval unchanged, `next_run_at` back | Integration | `test_crawler_api.py::test_switching_mode_keeps_the_interval` | ✅ |
| SR-06 | The admin sees the next run | scheduled + last run 1 h ago, every 6 h → `next_run_at` = last + 6 h; never run → about now; manual/paused → null | Integration | `test_crawler_api.py::test_next_run_at` | ✅ |
| SR-07 | No double crawl | Retrieve while the same source is running → 409 "already running" | Integration | `test_crawler_api.py::test_retrieve_while_running_is_refused` | ✅ |
| SR-08 | The admin knows if the scheduler is on | `GET /scrapers/schedule` → `enabled`, `check_minutes`, `last_check_at`; admin only (403 for staff) | Integration | `test_crawler_api.py::test_schedule_status` | ✅ |
| SR-09 | Old sources keep their behaviour | 0009 DB with "Daily" and "Manual Only" sources → upgrade → scheduled / manual; old logs `triggered_by=manual`; bad values refused | Migration | `test_migrations.py::test_0010_sources_get_a_schedule_mode` | ✅ |
| SR-10 | Add a source as manual or scheduled | Modal: choosing "Only when I click Retrieve" hides frequency and sends `schedule_mode=manual` | Component | `AddSourceModal.test.tsx` | ✅ |
| SR-11 | Change a source's schedule in the table | API client sends `{schedule_mode, schedule_interval}`; error detail shown | Unit | `api.test.ts` | ✅ |
| SR-12 | Scheduler off is visible | Admin Sources tab shows a warning when `enabled=false` | Manual (screenshot) | — | ✅ |

## 4. Exit criteria
- Backend `pytest -m "not e2e"` and e2e pass; frontend lint, vitest, build and Playwright pass.

## 5. Results (2026-12-19)
- Backend `pytest`: 465 passed, 6 skipped, 2 xfailed (includes e2e); crawler + migration files 127 passed.
- Frontend: lint clean, vitest 29 files / 240 tests, Playwright 23 journeys, build OK.
- SR-12: screenshot of the Sources tab with the preview server (CRAWLER_OFFLINE, so the scheduler is off): banner shown,
  "Scheduler is off on this server" under each scheduled source; switching Opportunity Desk to Manual and to Every 12 hours saved.
