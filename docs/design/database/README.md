# Database design — OpportunityHub

Author: PHORN SOPHATH · Date: 2026-12-01 · Status: draft for the design review (2026-12-10)

This describes the database **as it is in the code today** (`backend/app/models/`, on `staging` at `c7d99e4`).
Things that should change are listed under [Problems found](#problems-found); they feed the Sprint 1 task
"Database indexes, constraints and migration scripts".

- Engine: PostgreSQL 15 in Docker Compose (`opportunity_hub` database); SQLite (`opphub.db`) when the backend runs without Docker.
- ORM: SQLAlchemy (async), declarative models in `backend/app/models/`.
- Schema creation: `Base.metadata.create_all` at start-up, plus `_add_missing_columns` in `backend/app/core/database.py` for columns added later. There is no migration tool yet.
- Search: Meilisearch runs in Docker Compose but nothing writes to it yet (Sprint 2 task).
- Exact SQL: [`schema.sql`](schema.sql) is the PostgreSQL schema the models create (6 enum types, 10 tables, 36 indexes). It is generated, not written by hand: after changing a model, run `python scripts/dump_schema.py > ../docs/design/database/schema.sql` from `backend/` and commit the result.

## Diagram

The diagram is Mermaid, so GitHub draws it. Solid lines are real foreign keys; dotted lines are links kept
only by matching values, with no foreign key in the database.

```mermaid
erDiagram
    users ||--o| alert_settings : "has"
    users |o--o{ opportunities : "posts (created_by)"
    users ||--o{ bookmarks : "saves"
    opportunities ||--o{ bookmarks : "saved in"
    users ||--o{ application_trackers : "tracks"
    opportunities ||--o{ application_trackers : "tracked in"
    users ||--o{ curated_collections : "curates (teacher_id)"
    curated_collections }o..o{ opportunities : "opportunity_ids text"
    opportunities ||--o{ opportunity_views : "viewed"
    users |o--o{ opportunity_views : "views"
    users |o--o{ search_logs : "searches"
    scraper_sources |o..o{ scraper_logs : "source_name = name"
    scraper_sources |o..o{ opportunities : "source_name = name"

    users {
        int id PK
        string email UK "unique, indexed"
        string hashed_password
        string full_name
        enum role "userrole, default STUDENT"
        string field_of_study "nullable"
        string education_level "nullable"
        string skills "nullable, comma-separated"
        string requested_role "nullable, teacher/staff waiting for admin"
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
        string source_url
        string source_name
        bool is_verified
        int created_by FK "users.id, SET NULL, indexed, NULL = crawled"
        datetime created_at
        datetime updated_at
    }

    bookmarks {
        int id PK
        int user_id FK "users.id, CASCADE"
        int opportunity_id FK "opportunities.id, CASCADE"
        datetime created_at
    }

    application_trackers {
        int id PK
        int user_id FK "users.id, CASCADE"
        int opportunity_id FK "opportunities.id, CASCADE"
        enum status "applicationstatus, default SAVED"
        text notes "nullable"
        datetime applied_date "nullable"
        datetime updated_at
    }

    curated_collections {
        int id PK
        int teacher_id FK "users.id, CASCADE"
        string title
        text description "nullable"
        string opportunity_ids "comma-separated ids, no FK"
        string target_group "nullable"
        datetime created_at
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
        int results
        datetime searched_at "indexed"
    }

    scraper_sources {
        int id PK
        string name
        string target_url
        string category
        string location_type "default local"
        string schedule_interval "default Every 6 hours"
        datetime last_run_at "nullable"
        enum status "scraperstatus, default ACTIVE"
        int items_scraped_total
        string parser "auto, rss or jsonld"
        string detail_link_pattern "nullable, regex"
        int max_items "default 20"
    }

    scraper_logs {
        int id PK
        string source_name "no FK"
        datetime started_at
        datetime finished_at "nullable"
        string status "default SUCCESS"
        int items_found
        int new_items
        int duplicates
        text error_message "nullable"
    }
```

## Tables

The 10 tables fall into five groups.

| Group | Tables | Model file |
|---|---|---|
| Accounts | `users`, `alert_settings` | `user.py` |
| Listings | `opportunities` | `opportunity.py` |
| Student and teacher activity | `bookmarks`, `application_trackers`, `curated_collections` | `tracking.py` |
| Analytics | `opportunity_views`, `search_logs` | `analytics.py` |
| Crawler | `scraper_sources`, `scraper_logs` | `scraper.py` |

### Accounts

- **`users`**: one row per account. `role` is one of `public`, `student`, `teacher`, `staff`, `admin`. A person who signs up as a teacher or staff member gets the student role and `requested_role` holds the role they asked for until an admin approves it (`backend/app/api/v1/auth.py`). `field_of_study`, `education_level` and `skills` feed the match score.
- **`alert_settings`**: at most one row per user (`user_id` is the primary key). Read by the alert settings screen; the email alerts in Sprint 3 will use it.

### Listings

- **`opportunities`**: every job, internship, upskilling course, scholarship and school-work listing, whether a teacher, staff member or admin posted it or the crawler found it.
  - `created_by` is the poster. `NULL` means the crawler made it (or it is an old row from before Sprint 1). Owner checks on edit and delete use this column.
  - `source_name` and `source_url` say where the listing came from. For crawled rows `source_name` equals `scraper_sources.name`.
  - The crawler treats two listings as the same when `source_url` matches or when `title` + `organization` give the same key (`save_listings` in `backend/app/services/crawler/runner.py`).
  - `is_verified` is `false` for crawled listings. The admin moderation task (Sprint 3) will build on it.

### Student and teacher activity

- **`bookmarks`**: a student saved a listing. One bookmark per user and listing (`uq_bookmark_user_opportunity`).
- **`application_trackers`**: a student's progress on one listing: `saved` → `preparing` → `applied` → `interviewing` → `offered` / `rejected`. The API updates the existing row when the same user tracks the same listing again.
- **`curated_collections`**: a teacher's list of listings for a group of students. The listings are stored as text, e.g. `"6,7,8"`.

### Analytics

- **`opportunity_views`**: one row each time someone opens a listing. `user_id` is `NULL` for visitors who are not signed in.
- **`search_logs`**: one row per keyword search in the public catalogue, with the number of results.

Both tables only grow; the staff analytics count their rows (`backend/app/services/analytics.py`).

### Crawler

- **`scraper_sources`**: a site or feed the crawler reads, and how to read it (`parser`, `detail_link_pattern`, `max_items`).
- **`scraper_logs`**: one row per crawler run, with how many items were found, new and duplicate.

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

Other columns that hold a fixed set of values are plain strings: `users.requested_role`,
`alert_settings.frequency`, `scraper_sources.category`, `scraper_sources.location_type`,
`scraper_sources.parser` and `scraper_logs.status`.

## What happens when a row is deleted

| Deleted | Effect |
|---|---|
| A user | Their alert settings, bookmarks, application trackers and curated collections are deleted. Their listings stay with `created_by = NULL` (they then look crawled). Their views and searches stay with `user_id = NULL`. |
| A listing | Its bookmarks, application trackers and views are deleted. Curated collections still contain its id in `opportunity_ids`. |
| A crawler source | Nothing: its logs and listings keep the old `source_name`. |

`ON DELETE` rules are only applied by PostgreSQL. SQLite ignores them unless `PRAGMA foreign_keys = ON`
is set, and the backend does not set it.

## Conventions

- Table names are plural `snake_case`; each table has an integer `id` primary key, except `alert_settings`.
- Times are `TIMESTAMP WITHOUT TIME ZONE` filled with `datetime.utcnow()`, so every stored time is UTC.
- Index names come from SQLAlchemy: `ix_<table>_<column>`.

## Problems found

These are inputs for the Sprint 1 task "Database indexes, constraints and migration scripts" (2026-12-14 to 2026-12-21). Nothing here has been changed yet.

**Constraints**

1. `application_trackers` has no unique constraint on (`user_id`, `opportunity_id`). The API checks first, but two requests at the same time can make two rows. Add `uq_tracker_user_opportunity` like the one on `bookmarks`.
2. `curated_collections.opportunity_ids` is comma-separated text, so the database cannot check the ids or remove a deleted listing from a collection. Replace it with a `collection_items (collection_id, opportunity_id, position)` table with foreign keys.
3. `scraper_logs.source_name` and `opportunities.source_name` link to a source by its name, and `scraper_sources.name` is not unique. Renaming a source breaks the link. Add a unique constraint on `scraper_sources.name` and a nullable `scraper_source_id` foreign key on `scraper_logs` and `opportunities`.
4. Plain-string columns with fixed values (listed under [Enum types](#enum-types)) accept any text. Add `CHECK` constraints or turn them into enums.
5. Counters (`results`, `items_found`, `new_items`, `duplicates`, `max_items`, `items_scraped_total`) can be negative. Add `CHECK (... >= 0)`.

**Indexes**

6. `application_trackers` has no index on `user_id` or `opportunity_id`. The tracker screen filters by `user_id`, and deleting a listing has to find its trackers. The unique constraint in point 1 covers `user_id`.
7. `bookmarks.opportunity_id` has no index of its own (the unique constraint only helps lookups that start with `user_id`).
8. `curated_collections.teacher_id` has no index.
9. `opportunities.source_url` has no index, although it is the first duplicate check. Today `save_listings` loads every listing into memory instead of querying; that will get slow as the crawler adds rows.
10. Every `id` column has both the primary key index and an extra `ix_<table>_id` index, because the models set `index=True` on primary keys. The extra ones can be dropped.
11. For the catalogue, a composite index such as (`category`, `location_type`, `deadline`) may serve the faceted filters better than the single-column ones. Check with `EXPLAIN ANALYZE` once there are about 1,000 listings (the Sprint 3 performance check).

**Migrations**

12. There is no migration tool. `create_all` only creates missing tables and `_add_missing_columns` only adds nullable columns, so it cannot add constraints, change types or rename anything. Set up Alembic with a first migration that matches today's schema, then add the changes above as separate migrations. `backend/tests/integration/test_migrations.py` should then test the Alembic upgrade.

**Other**

13. `skills` on `users` and `opportunities` is comma-separated text. That is fine for the match score today; a `TEXT[]` column or a tags table would be needed if we ever filter by skill in SQL. Meilisearch may make this unnecessary.
