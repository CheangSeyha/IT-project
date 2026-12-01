# Search design — OpportunityHub

Author: PHORN SOPHATH · Date: 2026-12-01 · Sprint 2 task "Meilisearch index and typo-tolerant search API, kept in sync with PostgreSQL"

## What it does

`GET /api/v1/opportunities?q=...` finds listings even when the keyword has typos, and sorts them by
relevance. "pyhton" finds Python listings, "scholarshp" finds scholarships, "phnom phen" finds Phnom Penh.

PostgreSQL stays the source of truth. Meilisearch answers only one question: *which listings match these
words, best first?* Everything else (the filters, the category counts, match scores, bookmarks, pages
and search analytics) still comes from PostgreSQL, the same code as before. So the catalogue
behaves exactly as it did, except that the keyword now tolerates typos.

```
GET /opportunities?q=pyhton&category=job&page=2
        │
        ├─ Meilisearch: "pyhton" → ids [12, 3, 7, 1, …] best first (up to 1,000)
        │
        └─ PostgreSQL: listings with id IN (…) AND category = 'job' AND other filters
                       → keep Meilisearch's order → page 2 → match scores, bookmarks
```

## API for the frontend

Nothing changes in the requests. The list response has one new field:

| Field | Value |
|---|---|
| `search_engine` | `"meilisearch"`: typo-tolerant, sorted by relevance. `"database"`: exact text (`ILIKE`), sorted by newest first. `null`: no `q`. |

`GET /opportunities/counts?q=...` uses the same search, so the counts always agree with the list.

For instant results (Sprint 2 task "Search page on Meilisearch"), call the list endpoint as the user
types, with a short delay (about 250 ms) and a small `page_size`. Show results by relevance when
`search_engine` is `"meilisearch"`.

Admin only:

| Endpoint | What it does |
|---|---|
| `GET /api/v1/search/status` | `enabled`, `ready`, `healthy`, `documents` in the index, `database_listings`, and the `engine` searches use right now |
| `POST /api/v1/search/reindex` | Rebuilds the index from the database now; `503` when Meilisearch is off or down |

## The index

One Meilisearch index, `opportunities` (`MEILI_INDEX`), one document per listing:
`id`, `title`, `organization`, `category`, `skills`, `field_of_study`, `description`, `province_city`,
`country`, `source_name`.

Searchable fields, most important first (a word in the title ranks above the same word in the
description): `title`, `organization`, `skills`, `field_of_study`, `description`, `province_city`,
`country`, `source_name`. Typo tolerance uses Meilisearch's defaults: one typo allowed in words of
5 or more letters, two typos from 9 letters.

## Keeping it in sync with PostgreSQL

| When | What happens | Code |
|---|---|---|
| A listing is created, changed or deleted (API, crawler, seed, later the moderation screen) | Right after the database commit, those listings are read again from PostgreSQL and sent to Meilisearch; deleted ones are removed | `_after_commit` in `backend/app/services/search.py` (SQLAlchemy session events) |
| The backend starts | The whole index is rebuilt in the background: a new index is filled and then swapped in, so searches never see a half-built index | `rebuild_on_start` |
| An admin asks | Same rebuild, right away | `POST /api/v1/search/reindex` |

Updates go through the ORM session, so new code that saves listings is synced without extra work.
A bulk `update(Opportunity)` or `delete(Opportunity)` statement skips the ORM and is **not** synced;
call `sync_listings(ids)` after it, or rely on the next rebuild.

## When Meilisearch is not there

Keyword search falls back to PostgreSQL `ILIKE` matching (the old behaviour, no typo tolerance) when:

- `MEILI_URL` is empty (the default, and always in the tests);
- the backend has just started and the first rebuild has not finished;
- a search request to Meilisearch fails. It is then skipped for 30 seconds, so a dead Meilisearch
  does not slow every catalogue request down.

A failed index update is logged as a warning and fixed by the next rebuild (at the latest the next start).

## Limits

- One search returns at most 1,000 matches (Meilisearch's `maxTotalHits`), so a keyword that matches more
  than 1,000 listings shows only the best 1,000. Fine for the 1,000-listing target in the plan.
- Filters are applied in PostgreSQL after the keyword search, so they are not typo-tolerant
  (`province_city=phnom phen` still needs the exact text).

## Tests

| File | What it checks |
|---|---|
| `backend/tests/integration/test_search_api.py` | With a fake Meilisearch (`tests/search_fakes.py`): typo search, order and pages, filters and counts, fallback when down, sync after create/update/delete and crawler runs, rebuild, admin endpoints |
| `backend/tests/integration/test_search_meilisearch.py` | Against a real Meilisearch 1.6: index settings, real typo tolerance, title matches ranking first. Skipped unless `MEILI_TEST_URL` is set; the file says how to run it |
