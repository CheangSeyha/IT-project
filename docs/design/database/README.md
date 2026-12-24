# Database design — OpportunityHub

Author: PHORN SOPHATH · Date: 2026-12-01 · Status: draft for the design review (2026-12-10)

This describes the database **as it is in the code today** (`backend/app/models/` and `backend/alembic/versions/`).
The design review found the problems listed under [Problems found](#problems-found). The Sprint 1 task
"Database indexes, constraints and migration scripts" fixed most of them (migration `0002`); the rest are still open.

- Engine: PostgreSQL 15 in Docker Compose (`opportunity_hub` database); SQLite (`opphub.db`) when the backend runs without Docker.
- ORM: SQLAlchemy (async), declarative models in `backend/app/models/`.
- Schema changes: Alembic migrations in `backend/alembic/versions/`, run automatically at start-up. See [Migrations](#migrations).
- Search: Meilisearch runs in Docker Compose but nothing writes to it yet (Sprint 2 task).
- Exact SQL: [`schema.sql`](schema.sql) is the PostgreSQL schema the models create (6 enum types, 11 tables, 37 indexes counting primary keys and unique constraints). It is generated, not written by hand: after changing a model, run `python scripts/dump_schema.py > ../docs/design/database/schema.sql` from `backend/` and commit the result.

## Diagram

The diagram is Mermaid, so GitHub draws it. Every line is a foreign key in the database.

```mermaid
erDiagram
    users ||--o| alert_settings : "has"
    users |o--o{ opportunities : "posts (created_by)"
    users ||--o{ bookmarks : "saves"
    opportunities ||--o{ bookmarks : "saved in"
    users ||--o{ application_trackers : "tracks"
    opportunities ||--o{ application_trackers : "tracked in"
    users ||--o{ curated_collections : "curates (teacher_id)"
    curated_collections ||--o{ collection_items : "lists"
    opportunities ||--o{ collection_items : "listed in"
    opportunities ||--o{ opportunity_views : "viewed"
    users |o--o{ opportunity_views : "views"
    users |o--o{ search_logs : "searches"
    scraper_sources |o--o{ scraper_logs : "logs (scraper_source_id)"
    scraper_sources |o--o{ opportunities : "crawled (scraper_source_id)"

    users {
        int id PK
        string email UK "unique, indexed"
        string hashed_password
        string full_name
        enum role "userrole, default STUDENT"
        string field_of_study "nullable"
        string education_level "nullable"
        string skills "nullable, comma-separated"
        string requested_role "nullable, teacher or staff, waiting for admin"
        datetime created_at
    }

    alert_settings {
        int user_id PK, FK "users.id, CASCADE"
        string frequency "default daily"
        bool email_enabled
        bool telegram_enabled
        bool deadline_alerts
        bool scholarship_alerts
        bool job_alerts
    }

    opportunities {
        int id PK
        string title "indexed"
        string organization "indexed"
        enum category "opportunitycategory, indexed"
        enum location_type "locationtype, indexed"
        string country "default Cambodia, indexed"
        string province_city "nullable, indexed"
        enum work_format "workformat, default ON_SITE"
        string field_of_study "nullable, indexed"
        string education_level "nullable"
        text description
        text requirements "nullable"
        string skills "nullable, comma-separated"
        string salary_or_funding "nullable"
        string local_benefits "nullable"
        bool visa_sponsorship
        string language_requirements "nullable"
        datetime deadline "nullable, indexed"
        string source_url "indexed"
        string source_name "display text"
        bool is_verified
        int created_by FK "users.id, SET NULL, indexed, NULL = crawled"
        int scraper_source_id FK "scraper_sources.id, SET NULL, indexed"
        datetime created_at
        datetime updated_at
    }

    bookmarks {
        int id PK
        int user_id FK "users.id, CASCADE, unique with opportunity_id"
        int opportunity_id FK "opportunities.id, CASCADE, indexed"
        datetime created_at
    }

    application_trackers {
        int id PK
        int user_id FK "users.id, CASCADE, unique with opportunity_id"
        int opportunity_id FK "opportunities.id, CASCADE, indexed"
        enum status "applicationstatus, default SAVED"
        text notes "nullable"
        datetime applied_date "nullable"
        datetime updated_at
    }

    curated_collections {
        int id PK
        int teacher_id FK "users.id, CASCADE, indexed"
        string title
        text description "nullable"
        string target_group "nullable"
        datetime created_at
    }

    collection_items {
        int collection_id PK, FK "curated_collections.id, CASCADE"
        int opportunity_id PK, FK "opportunities.id, CASCADE, indexed"
        int sort_order ">= 0, 0 = first"
    }

    opportunity_views {
        int id PK
        int opportunity_id FK "opportunities.id, CASCADE, indexed"
        int user_id FK "users.id, SET NULL, NULL = visitor"
        datetime viewed_at "indexed"
    }

    search_logs {
        int id PK
        string query "lower-cased, indexed"
        int user_id FK "users.id, SET NULL, nullable"
        int results ">= 0"
        datetime searched_at "indexed"
    }

    scraper_sources {
        int id PK
        string name UK "unique"
        string target_url
        string category
        string location_type "default local"
        string schedule_interval "default Every 6 hours"
        datetime last_run_at "nullable"
        enum status "scraperstatus, default ACTIVE"
        int items_scraped_total ">= 0"
        string parser "auto, rss or jsonld (checked)"
        string detail_link_pattern "nullable, regex"
        int max_items "default 20, >= 1"
    }

    scraper_logs {
        int id PK
        string source_name "name at the time of the run"
        int scraper_source_id FK "scraper_sources.id, SET NULL, indexed"
        datetime started_at
        datetime finished_at "nullable"
        string status "SUCCESS, PARTIAL or ERROR (checked)"
        int items_found
        int new_items
        int duplicates
        text error_message "nullable"
    }
```

## Tables

The 11 tables fall into five groups.

| Group | Tables | Model file |
|---|---|---|
| Accounts | `users`, `alert_settings` | `user.py` |
| Listings | `opportunities` | `opportunity.py` |
| Student and teacher activity | `bookmarks`, `application_trackers`, `curated_collections`, `collection_items` | `tracking.py` |
| Analytics | `opportunity_views`, `search_logs` | `analytics.py` |
| Crawler | `scraper_sources`, `scraper_logs` | `scraper.py` |

### Accounts

- **`users`**: one row per account. `role` is one of `public`, `student`, `teacher`, `staff`, `admin`. A person who signs up as a teacher or staff member gets the student role and `requested_role` holds the role they asked for until an admin approves it (`backend/app/api/v1/auth.py`). `field_of_study`, `education_level` and `skills` feed the match score.
- **`alert_settings`**: at most one row per user (`user_id` is the primary key). Read by the alert settings screen; the email alerts in Sprint 3 will use it.

### Listings

- **`opportunities`**: every job, internship, upskilling course, scholarship and school-work listing, whether a teacher, staff member or admin posted it or the crawler found it.
  - `created_by` is the poster. `NULL` means the crawler made it (or it is an old row from before Sprint 1). Owner checks on edit and delete use this column.
  - `source_name` and `source_url` say where the listing came from; `source_name` is display text. For crawled rows `scraper_source_id` points to the source; it stays when the source is renamed and becomes `NULL` when the source is deleted.
  - The crawler treats two listings as the same when `source_url` matches or when `title` + `organization` give the same key (`save_listings` in `backend/app/services/crawler/runner.py`). It only refreshes a duplicate that the same source made (same `scraper_source_id`).
  - `is_verified` is `false` for crawled listings until an admin approves them. Admins can approve, hide or reject a crawled listing (`POST /api/v1/opportunities/{id}/moderate`); hidden and rejected listings stay in the database but are not public (`review_status = 'hidden' | 'rejected'`).

### Student and teacher activity

- **`bookmarks`**: a student saved a listing. One bookmark per user and listing (`uq_bookmark_user_opportunity`).
- **`application_trackers`**: a student's progress on one listing: `saved` → `preparing` → `applied` → `interviewing` → `offered` / `rejected`. The API updates the existing row when the same user tracks the same listing again, and `uq_tracker_user_opportunity` makes the database refuse a second row.
- **`curated_collections`**: a teacher's list of listings for a group of students.
- **`collection_items`**: the listings in a collection, one row each, in `sort_order`. A listing appears at most once per collection (primary key). The API still returns the list as text, `"opportunity_ids": "6,7,8"`, built from these rows, and refuses ids of listings that do not exist (404).

### Analytics

- **`opportunity_views`**: one row each time someone opens a listing. `user_id` is `NULL` for visitors who are not signed in.
- **`search_logs`**: one row per keyword search in the public catalogue, with the number of results.

Both tables only grow; the staff analytics count their rows (`backend/app/services/analytics.py`).

### Crawler

- **`scraper_sources`**: a site or feed the crawler reads, and how to read it (`parser`, `detail_link_pattern`, `max_items`). Names are unique (`uq_scraper_sources_name`); the API answers 409 for a name that is taken.
- **`scraper_logs`**: one row per crawler run, with how many items were found, new and duplicate. The run counts and success rate on the sources screen are counted by `scraper_source_id`, so renaming a source keeps them.

## Enum types

The columns declared with `Enum(...)` become PostgreSQL enum types. SQLAlchemy stores the **member names**
(upper case, e.g. `JOB`), not the lower-case values the API returns (`job`). Keep this in mind when writing
raw SQL or migrations.

| PostgreSQL type | Column | Stored values |
|---|---|---|
| `userrole` | `users.role` | `PUBLIC`, `STUDENT`, `TEACHER`, `STAFF`, `ADMIN` |
| `opportunitycategory` | `opportunities.category` | `JOB`, `INTERNSHIP`, `UPSKILLING`, `SCHOLARSHIP`, `SCHOOL_WORK` |
| `locationtype` | `opportunities.location_type` | `LOCAL`, `INTERNATIONAL` |
| `workformat` | `opportunities.work_format` | `ON_SITE`, `REMOTE`, `HYBRID` |
| `applicationstatus` | `application_trackers.status` | `SAVED`, `PREPARING`, `APPLIED`, `INTERVIEWING`, `OFFERED`, `REJECTED` |
| `scraperstatus` | `scraper_sources.status` | `ACTIVE`, `PAUSED`, `ERROR` |

Other columns that hold a fixed set of values are plain strings. Where the code already limits the values,
a `CHECK` constraint does too:

| Column | Allowed values | Checked by the database |
|---|---|---|
| `users.requested_role` | `NULL`, `teacher`, `staff` | yes, `ck_users_requested_role` |
| `scraper_sources.parser` | `auto`, `rss`, `jsonld` | yes, `ck_scraper_sources_parser` |
| `scraper_logs.status` | `SUCCESS`, `PARTIAL`, `ERROR` | yes, `ck_scraper_logs_status` |
| `alert_settings.frequency` | meant to be `daily` etc. | no: the API accepts any text |
| `scraper_sources.category`, `scraper_sources.location_type` | meant to match the listing enums | no: the API accepts any text |

The last two rows need the API to validate the value first; a database check alone would turn bad input
into a server error instead of a clear message.

## What happens when a row is deleted

| Deleted | Effect |
|---|---|
| A user | Their alert settings, bookmarks, application trackers and curated collections (with their items) are deleted. Their listings stay with `created_by = NULL` (they then look crawled). Their views and searches stay with `user_id = NULL`. |
| A listing | Its bookmarks, application trackers, views and collection items are deleted, so it leaves every collection. |
| A crawler source | Its logs and listings are kept, with `scraper_source_id = NULL`; they still show the old `source_name`. |

`ON DELETE` rules are only applied by PostgreSQL. SQLite ignores them unless `PRAGMA foreign_keys = ON`
is set, and the backend does not set it. For collection items and source links the API does the same work
itself (deleting a listing or a source), so SQLite behaves like PostgreSQL there; bookmarks, trackers and
views of a deleted listing are still left behind on SQLite.

## Conventions

- Table names are plural `snake_case`; each table has an integer `id` primary key, except `alert_settings`.
- Times are `TIMESTAMP WITHOUT TIME ZONE` filled with `datetime.utcnow()`, so every stored time is UTC.
- Index names come from SQLAlchemy: `ix_<table>_<column>`. Primary keys have only their own index.
- Constraint names: `uq_<table>_<columns>` for unique, `ck_<table>_<column>` for check. Always name a constraint, so a migration can drop it later.

## Migrations

The schema is changed only through Alembic migrations in `backend/alembic/versions/`.

| Revision | What it does |
|---|---|
| `0001` | Baseline: the schema as `create_all` made it before migrations. On an older database it only creates the missing tables and adds the columns added in Sprint 1 and Sprint 5; on an empty one it creates everything. |
| `0002` | The indexes and constraints below: removes duplicate application trackers (keeps the most recently updated), adds `uq_tracker_user_opportunity`, adds four foreign-key and lookup indexes, drops the nine extra `ix_<table>_id` indexes, adds seven `CHECK` constraints. |
| `0003` | Problems 2 and 3: moves `curated_collections.opportunity_ids` into `collection_items` (dropping ids of deleted listings and repeated ids), makes source names unique (renaming existing duplicates to `<name> (2)`, `<name> (3)`, ...), and adds `scraper_source_id` to listings and logs, filled in by matching the source name (listings only when nobody posted them). |

**At start-up** `init_db` (`backend/app/core/database.py`) runs `alembic upgrade head` on its own connection, then
adds the demo data. Nobody has to run a command; a database that is already up to date is left alone.

**To change the schema** (from `backend/`):

1. Change the model in `app/models/`.
2. `alembic revision --autogenerate -m "short description"`, then read the new file in `alembic/versions/` and fix it by hand. Autogenerate does not see `CHECK` constraints or renamed columns, and data changes are always written by hand.
3. `alembic upgrade head` on your local database, then `alembic downgrade -1` and `alembic upgrade head` again to test the way back.
4. `python scripts/dump_schema.py > ../docs/design/database/schema.sql`.
5. `pytest tests/integration/test_migrations.py`: it fails if the migrated database and the models differ.

Other useful commands: `alembic current` (version of your database), `alembic history`.
The commands use `DATABASE_URL`, like the backend, so set it to the PostgreSQL URL to work on the Docker database.

## Problems found

Found in the design review. **Done** means a migration fixed it; the others are still open.

**Constraints**

1. **Done.** `application_trackers` has no unique constraint on (`user_id`, `opportunity_id`). The API checks first, but two requests at the same time can make two rows. Add `uq_tracker_user_opportunity` like the one on `bookmarks`.
2. **Done** (`0003`). `curated_collections.opportunity_ids` was comma-separated text, so the database cannot check the ids or remove a deleted listing from a collection. Replaced by the `collection_items` table with foreign keys.
3. **Done** (`0003`). `scraper_logs.source_name` and `opportunities.source_name` linked to a source by its name, and `scraper_sources.name` was not unique, so renaming a source broke the link. Now names are unique and both tables have a `scraper_source_id` foreign key.
4. **Partly done.** Plain-string columns with fixed values accepted any text. `requested_role`, `parser` and `scraper_logs.status` now have `CHECK` constraints; `frequency`, `category` and `location_type` still need validation in the API first (see [Enum types](#enum-types)).
5. **Done** (`max_items` must be at least 1). Counters (`results`, `items_found`, `new_items`, `duplicates`, `max_items`, `items_scraped_total`) can be negative. Add `CHECK (... >= 0)`.

**Indexes**

6. **Done.** `application_trackers` has no index on `user_id` or `opportunity_id`. The tracker screen filters by `user_id`, and deleting a listing has to find its trackers. The unique constraint in point 1 covers `user_id`.
7. **Done.** `bookmarks.opportunity_id` has no index of its own (the unique constraint only helps lookups that start with `user_id`).
8. **Done.** `curated_collections.teacher_id` has no index.
9. **Index done.** `opportunities.source_url` had no index, although it is the first duplicate check. Still open: `save_listings` loads every listing into memory instead of querying with this index; that will get slow as the crawler adds rows.
10. **Done.** Every `id` column has both the primary key index and an extra `ix_<table>_id` index, because the models set `index=True` on primary keys. The extra ones can be dropped.
11. For the catalogue, a composite index such as (`category`, `location_type`, `deadline`) may serve the faceted filters better than the single-column ones. Check with `EXPLAIN ANALYZE` once there are about 1,000 listings (the Sprint 3 performance check).

**Migrations**

12. **Done**, see [Migrations](#migrations). There is no migration tool. `create_all` only creates missing tables and `_add_missing_columns` only adds nullable columns, so it cannot add constraints, change types or rename anything. Set up Alembic with a first migration that matches today's schema, then add the changes above as separate migrations. `backend/tests/integration/test_migrations.py` should then test the Alembic upgrade.

**Other**

13. `skills` on `users` and `opportunities` is comma-separated text. That is fine for the match score today; a `TEXT[]` column or a tags table would be needed if we ever filter by skill in SQL. Meilisearch may make this unnecessary.
