# Design review — OpportunityHub

Reviewer: Luy Lyhor · Date: 2026-12-11 · Task: T46 "Design reviewed"

**Result: approved with changes.** The three designs match the code that was built. The search design is approved as it is. The database design is approved, but its document needs four updates. The mock-ups are approved, but their README has broken file names and unfinished placeholders.

## What was reviewed

| Document | Author | Result |
| --- | --- | --- |
| [Database design](database/README.md) + [schema.sql](database/schema.sql) | Phorn Sophath | Approved, document needs updates (D-1 to D-4) |
| [Search design](search.md) | Phorn Sophath | Approved as it is |
| [UI mock-ups](mockups/README.md) | Bunarith Soksim | Approved, README needs fixing (M-1 to M-5) |

## How it was checked

- **Database:** regenerated the schema from the models with `scripts/dump_schema.py` and compared it with the committed `schema.sql`. Read every migration in `backend/alembic/versions/`, and checked the "still open" problems against the code.
- **Search:** checked each claim against `backend/app/services/search.py`: the 1,000-result limit, the 30-second skip when Meilisearch is down, sync after commit, and the rebuild at start-up.
- **Tests:** `pytest tests/integration/test_migrations.py tests/integration/test_search_api.py`: 22 passed.
- **Mock-ups:** compared the README with the files in `mockups/`, and the new screens N1–N5 with the frontend code.

## Findings

Severity: **Medium** = wrong or missing information someone will rely on. **Low** = tidy-up.

| ID | Document | Finding | Severity | Action |
| --- | --- | --- | --- | --- |
| D-1 | Database | `schema.sql` is out of date. It is missing the 3 columns migration `0004` added to `scraper_sources`: `source_type`, `platform_name`, `description`. Tables and indexes otherwise match. | Medium | Run `python scripts/dump_schema.py > ../docs/design/database/schema.sql` from `backend/` and commit the result |
| D-2 | Database | The Migrations table lists `0001`–`0003` but not `0004` (scraper source metadata). The diagram and the `scraper_sources` table also lack its 3 columns. | Medium | Add a `0004` row and the 3 columns to the diagram |
| D-3 | Database | The intro says "Meilisearch runs … but nothing writes to it yet". That is no longer true: search is built and documented in `search.md`. | Low | Replace the line with a link to `search.md` |
| D-4 | Database | Status still says "draft for the design review (2026-12-10)". | Low | Change to "Reviewed 2026-12-11" and link this review |
| M-1 | Mock-ups | 3 file names in the README do not exist: `03-opportunity-detail.png` (is `03-card-detail.png`), `19-staff-postings.png` (is `19-stuff-posting.png`), `N4-post-form-fixed.png` (is `N4-post-dropdown.png`). | Medium | Fix the names in the README |
| M-2 | Mock-ups | The "Existing screens" table still has the placeholder "… add one line for every picture …". Only 4 of the 27 screenshots are listed. | Medium | Add one row per screenshot |
| M-3 | Mock-ups | The Figma link is wrapped as `<(…)>`, so it does not open, and the date is the placeholder `<Nov 29 2026>`. | Low | Use a plain `[Figma](…)` link and a real date |
| M-4 | Mock-ups | Files `19-stuff-posting.png` and `20-stuff-post-popup.png` say "stuff" instead of "staff". There is also no screenshot numbered 11. | Low | Rename both files (and update the README); renumber or note the gap |
| M-5 | Mock-ups | The "existing" screenshots show the app before the homepage redesign and the new colors and fonts (`fix/color`). They no longer match the current app. | Medium | Recapture them after `fix/color` is merged |

## Open design issues (from the database design, still open)

These were already listed under "Problems found" in the database design. The review confirms they are still open in the code. They are not blockers for the demo, but they belong in the backlog.

| Issue | Where | Why it matters |
| --- | --- | --- |
| SQLite does not enforce foreign keys (`PRAGMA foreign_keys` is never set) | `backend/app/core/database.py` | On SQLite (local development), deleting a listing leaves its bookmarks, trackers and views behind. PostgreSQL is fine. |
| The crawler loads every listing into memory to find duplicates | `save_listings` in `backend/app/services/crawler/runner.py` | Each crawler run gets slower as listings grow; query by `source_url` instead |
| `alert_settings.frequency`, `scraper_sources.category` and `scraper_sources.location_type` accept any text | `backend/app/schemas/` | Bad values get stored; validate in the API, then add `CHECK` constraints |
| Composite index for the catalog filters not yet measured | `opportunities` table | Check with `EXPLAIN ANALYZE` at about 1,000 listings |

## Confirmed as built

- **New screens N1–N5:** My Postings with View/Edit/Delete (`MyPostingsList.tsx`), the delete confirmation (`ConfirmDialog.tsx`), and the post form with a required deadline and the School work category (`StaffPostModal.tsx`). The empty, loading and error states in N5 are also built in `MyPostingsList.tsx`.
- **Database problems 1–3, 5–8, 10 and 12** are fixed by migrations `0002` and `0003`, as the document says.
- **Search** works as `search.md` describes, including the fallback to database search when Meilisearch is off or down.

## Sign-off

The designs are accepted. The authors should fix D-1 to D-4 and M-1 to M-5, then mark this review closed.

| Role | Name | Date |
| --- | --- | --- |
| Reviewer | Luy Lyhor | 2026-12-11 |
| Database and search author | Phorn Sophath | |
| UI mock-ups author | Bunarith Soksim | |
