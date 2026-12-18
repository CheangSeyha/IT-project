# OpportunityHub — Backend

- [1. Requirements](#1-requirements)
- [2. Set up](#2-set-up)
- [3. Run the server](#3-run-the-server)
- [4. Run the tests](#4-run-the-tests)

---

## 1. Requirements

| Tool | Version | Check |
|---|---|---|
| Python | 3.11 or newer (CI uses 3.12) | `python3 --version` |
| pip | any recent | `pip --version` |
| Docker *(optional)* | for PostgreSQL / Meilisearch | `docker --version` |

---

## 2. Set up

Run all commands from the `backend/` folder.

```bash
cd backend

# 1. Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate

# 2. Install the dependencies
pip install --upgrade pip
pip install -r requirements.txt

# 3. Create your local config
cp .env.example .env
```

### Configuration (`.env`)

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `sqlite+aiosqlite:///./opphub.db` | Database connection. For PostgreSQL use `postgresql+asyncpg://postgres:postgres@localhost:5432/opportunity_hub` |
| `SECRET_KEY` | dev value | Key used to sign login tokens (JWT). **Use a long random value in production.** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` (7 days) | How long a login token is valid |
| `MEILI_URL` | empty (off) | Meilisearch address, e.g. `http://localhost:7700`. Empty: keyword search uses the database |
| `MEILI_MASTER_KEY` | empty | Meilisearch key (`masterKey123` for the one in `docker-compose.yml`) |
| `MEILI_INDEX` | `opportunities` | Name of the Meilisearch index |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | empty, `587` | Mail server for sign-up codes. **Required in production.** Empty in development: the code is printed in the server log |
| `CV_MAX_BYTES` | `5000000` | Largest CV upload (PDF) |

> To make a strong key: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`

---

## 3. Run the server

```bash
source venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

| URL | What |
|---|---|
| http://localhost:8000/health | Health check, returns `{"status": "healthy"}` |
| http://localhost:8000/docs | Swagger UI (try every endpoint) |
| http://localhost:8000/redoc | ReDoc API docs |

On every start the database is brought up to date with the migrations in `alembic/versions/`, and on the
first start **demo data is added automatically**
(users, opportunities and three real crawler sources; no crawler runs are faked).

### Demo accounts

All passwords are `password123`.

| Email | Role |
|---|---|
| `student@opphub.kh` | student |
| `teacher@opphub.kh` | teacher |
| `staff@opphub.kh` | staff |
| `admin@opphub.kh` | admin |

To log in from the command line:

```bash
curl -X POST http://localhost:8000/api/v1/auth/login \
  -d "username=student@opphub.kh&password=password123"
```

Then send the token as `Authorization: Bearer <access_token>`.

### Reset the demo data (SQLite)

Stop the server, delete `opphub.db`, and start it again.

### Typo-tolerant search (Meilisearch)

With `MEILI_URL` set, `GET /api/v1/opportunities?q=...` finds listings even with typos
(`pyhton` finds Python) and sorts them by relevance; all other filters, the counts and the
pages work as before. The response says which engine answered: `"search_engine": "meilisearch"`
or `"database"`. The index is rebuilt at every start and updated after every change to a
listing. If Meilisearch is off, still indexing or down, search quietly uses the database.

To try it locally: `docker compose up -d meilisearch` from the project root, then set
`MEILI_URL="http://localhost:7700"` and `MEILI_MASTER_KEY="masterKey123"` in `.env`.
Admins can check it with `GET /api/v1/search/status` and rebuild it with `POST /api/v1/search/reindex`.
How it works: [`docs/design/search.md`](../docs/design/search.md).

### Change the database schema

Never edit tables by hand: change the model in `app/models/`, then add an Alembic migration
(`alembic revision --autogenerate -m "..."` from `backend/`, and read what it wrote).
The steps and the rules are in [`docs/design/database/README.md`](../docs/design/database/README.md#migrations).

### Run with Docker (PostgreSQL)

From the project root (`IT-project/`):

```bash
docker compose up --build
```

This starts PostgreSQL, Meilisearch and the backend on port 8000.

### API overview

All routes start with `/api/v1`.

| Area | Routes | Who can use them |
|---|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/profile`, `GET/PUT /auth/alert-settings` | everyone / logged-in users |
| Email check | `POST /auth/verify-email` (6-digit code), `POST /auth/resend-code` | logged-in users |
| CV | `POST /auth/cv` (PDF → suggested skills; the file is not stored), `DELETE /auth/cv` | verified users |
| User admin | `GET /auth/users` (`?pending=true` = account requests), `PUT /auth/users/{id}/role`, `POST /auth/users/{id}/role-request` (`approve` / `decline`, emails the user) | admin |
| Opportunities | `GET /opportunities` (search, filters, pages, `sort=newest|deadline|title_asc|title_desc`), `GET /opportunities/{id}` | everyone |
| | `POST`, `PUT /{id}`, `DELETE /{id}` (teacher/staff posts and edits wait for admin review; only approved posts are public) | teacher, staff, admin |
| Post review | `GET /opportunities/pending`, `POST /opportunities/{id}/review` (`approve` / `reject` + reason, emails the poster) | admin |
| Tracking | `/tracking/bookmarks` | verified users (403 until the email is confirmed) |
| Analytics | `GET /tracking/analytics` | staff, admin |
| Notifications | `GET /tracking/notifications` (admins also get "account requests" and "posts waiting for review") | everyone |
| Scrapers | `/scrapers/sources` (`GET`, `POST`, `PUT /{id}`, `DELETE /{id}`), `/scrapers/sources/{id}/run` (409 if already running), `/scrapers/schedule`, `/scrapers/logs`, `/scrapers/health-metrics` | admin |

### Crawler

The crawler (`app/services/crawler/`) reads the two open formats sites publish for reuse:

- **RSS / Atom feeds** (`parser: "rss"`), e.g. most WordPress sites at `/feed/`;
- **schema.org JobPosting data** (`parser: "jsonld"`), the data Google Jobs reads. With a
  `detail_link_pattern` it follows links on a listing page to each job page.

It checks `robots.txt` first (a site that forbids crawling is never fetched), waits at least
`CRAWLER_DELAY_SECONDS` between requests to the same site, retries timeouts/429/5xx with backoff,
and identifies itself as `CRAWLER_USER_AGENT`. Listings are de-duplicated by URL and by
title + organization (so the same job from two sources appears once), and a re-crawl refreshes the
deadline and description of listings the source created. Listings posted by staff are never changed.

| Setting | Default | Meaning |
| :--- | :--- | :--- |
| `CRAWLER_SCHEDULE_ENABLED` | `true` | Run sources whose schedule is automatic (`schedule_mode=scheduled`) in the background. Keep it on for **one** instance only; `CRAWLER_OFFLINE` keeps it off. Sources set to manual only run when an admin clicks Retrieve. |
| `CRAWLER_SCHEDULE_CHECK_MINUTES` | `10` | How often the scheduler looks for due sources. |
| `CRAWLER_DELAY_SECONDS` | `2.0` | Minimum gap between requests to one site (longer if robots.txt asks). |
| `CRAWLER_OFFLINE` | `false` | Never touch the network (the tests set this). |

Seeded sources: JobNet Cambodia (local jobs, JobPosting pages), Scholars4Dev and Opportunity Desk
(international scholarships, RSS). Sites that render listings only with JavaScript (e.g. CamHR,
BongThom) can't be read this way; ReliefWeb and UN Jobs forbid crawlers in their robots.txt.

---

## 4. Run the tests

The tests use **pytest**. Each test gets its own new temporary database, so tests
**never touch your real `opphub.db`** and the order of the tests does not matter.

```bash
cd backend
source venv/bin/activate
pytest
```


| Kind | What it checks | Example |
|---|---|---|
| **Unit** | One small function works by itself | A wrong password does not verify |
| **Integration** | Route + auth + database work together | A student calling an admin route gets `403` |
| **End-to-end** | A whole user story over real HTTP | Register → log in → bookmark → track application → offer |

### Useful commands

| Goal | Command |
|---|---|
| Run everything | `pytest` |
| Show each test name and result | `pytest -v` |
| Unit tests only | `pytest tests/unit` |
| Integration tests only | `pytest tests/integration` |
| End-to-end tests only | `pytest -m e2e` |
| Everything except end-to-end | `pytest -m "not e2e"` |
| One file | `pytest tests/unit/test_security.py` |
| One test | `pytest tests/unit/test_security.py::test_verify_wrong_password` |
| Tests whose name contains a word | `pytest -k bookmark` |
| Stop at the first failure | `pytest -x` |
| Re-run only the tests that failed last time | `pytest --lf` |
| List failures and xfails at the end | `pytest -ra` |
| Show `print()` output | `pytest -s` |
