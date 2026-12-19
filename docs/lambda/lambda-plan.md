# Event-Driven Architecture & AWS Lambda Plan — OpportunityHub

| Item | Details |
|---|---|
| **Course** | GICI5CC — Introduction to Cloud Computing (Week 10 Milestone: Event-Driven & Lambda Plan) |
| **Application** | **OpportunityHub (OppHub)** — Centralized Opportunity Aggregator for Cambodia & Abroad |
| **Repository** | `https://github.com/CheangSeyha/IT-project` |
| **AWS Region** | US East (N. Virginia) `us-east-1` |
| **Team Members** | Cheang Seyha (`e20221098`), Bunarith Soksim, Phorn Sophath, Ty-168, Luy Lyhor |
| **First Lambda Designed** | `opphub-cv-skill-extractor` ([`lambda/cv-skill-extractor/lambda_function.py`](../../lambda/cv-skill-extractor/lambda_function.py)) |
| **Date** | 19 Dec 2026 |

---

## 1. Project Structure & Codebase Review

### 1.1 Current Application Architecture

**OpportunityHub** aggregates jobs, internships, upskilling programs, scholarships, and academic school work for Cambodian students and international applicants. Reviewing the repository reveals a monorepo split between a FastAPI backend, a Next.js 14 frontend, and PostgreSQL + Meilisearch infrastructure:

```text
IT-project/
├── docker-compose.yml                  # PostgreSQL 15 + Meilisearch v1.6 + FastAPI backend
├── backend/
│   ├── alembic/versions/               # 6 schema migrations (0001_baseline .. 0006_alert_last_sent)
│   └── app/
│       ├── main.py                     # FastAPI app + lifespan background loops
│       ├── core/                       # config.py, database.py, rate_limit.py, security.py
│       ├── models/                     # user.py, email_verification.py, opportunity.py,
│       │                               # tracking.py, analytics.py, scraper.py
│       ├── api/v1/                     # auth.py, opportunities.py, tracking.py,
│       │                               # scrapers.py, search.py, alerts.py
│       └── services/
│           ├── cv_skills.py            # In-memory PDF text extraction & skill matching
│           ├── alerts.py               # Scheduled student alert matching & SMTP digest
│           ├── matching.py             # Weighted 60/25/15 profile match scorer
│           ├── search.py               # SQLAlchemy after_commit -> Meilisearch sync
│           ├── email_verification.py   # 6-digit OTP HMAC verification
│           ├── email.py                # Blocking smtplib SMTP/TLS delivery
│           └── crawler/                # fetcher.py, parsers.py, normalize.py, runner.py, scheduler.py
├── frontend/src/                       # Next.js 14 + Tailwind CSS (EN/KM, RBAC dashboards)
├── lambda/cv-skill-extractor/          # AWS Lambda handler, requirements, test event & unit tests
└── docs/                               # design/, flow/, lambda/ (with images/), postman/, progress/, project-management/, testing/
```

### 1.2 Architectural Bottlenecks Found in the Codebase

Inspecting the backend source files and [`docs/flow/backend-audit.md`](../flow/backend-audit.md) exposed five workloads that currently run inside the FastAPI web process, creating scaling, timeout, and reliability risks when deployed behind an Application Load Balancer:

1. **CPU-bound PDF parsing inside HTTP worker threads ([`backend/app/api/v1/auth.py`](../../backend/app/api/v1/auth.py#L361-L399), [`backend/app/services/cv_skills.py`](../../backend/app/services/cv_skills.py#L82-L113)):**
   - `POST /api/v1/auth/cv` reads up to `CV_MAX_BYTES` (`5 MB`) into API memory and invokes `pypdf.PdfReader` via `asyncio.to_thread(cv_skills.extract_text, data)` inside the web container.
   - As flagged in [`backend-audit.md`](../flow/backend-audit.md#L80), a crafted or dense 30-page PDF can tie up a worker thread that Python cannot cancel mid-parse, degrading API response times for all users.
2. **Single-instance in-process alert loop ([`backend/app/main.py`](../../backend/app/main.py#L24-L25), [`backend/app/services/alerts.py`](../../backend/app/services/alerts.py#L107-L166)):**
   - `alert_loop()` runs inside FastAPI `lifespan()` every `ALERT_CHECK_MINUTES` (`15` min). As noted in [`backend/app/core/config.py`](../../backend/app/core/config.py#L71-L73), enabling `ALERTS_ENABLED=True` on more than one backend instance would send duplicate alert emails to students. Furthermore, `deadline_alerts` (3-day reminders from Sprint 6 `PB-12`) are not yet dispatched ([`alerts.py`](../../backend/app/services/alerts.py#L14)).
3. **Single-instance crawler scheduler & blocking manual crawl endpoint ([`backend/app/services/crawler/scheduler.py`](../../backend/app/services/crawler/scheduler.py#L44-L62), [`backend/app/api/v1/scrapers.py`](../../backend/app/api/v1/scrapers.py#L390-L402)):**
   - `scheduler_loop()` runs in-process with an in-memory `_locks: dict[int, asyncio.Lock]` ([`runner.py`](../../backend/app/services/crawler/runner.py#L116)), which prevents horizontal auto-scaling across multiple EC2/ECS instances.
   - `POST /api/v1/scrapers/sources/{source_id}/run` executes `run_source()` synchronously inside the HTTP request. Crawling up to `100` detail pages with a `2.0 s` polite delay (`CRAWLER_DELAY_SECONDS`) and exponential retries takes >200 seconds and will hit ALB/reverse-proxy timeouts (`504 Gateway Timeout`).
4. **Fire-and-forget Meilisearch sync ([`backend/app/services/search.py`](../../backend/app/services/search.py#L256-L277)):**
   - SQLAlchemy `after_commit` spawns an untracked `asyncio.create_task(sync_listings(ids))`. If the container restarts mid-task or if an external crawler inserts rows directly into PostgreSQL, Meilisearch misses updates until the next full startup rebuild.
5. **Blocking SMTP delivery during sign-up ([`backend/app/services/email_verification.py`](../../backend/app/services/email_verification.py#L101-L116), [`backend/app/services/email.py`](../../backend/app/services/email.py#L27-L48)):**
   - `POST /api/v1/auth/register` and `POST /api/v1/auth/resend-code` open a synchronous `smtplib.SMTP` / `SMTP_SSL` connection (up to `10 s` timeout) before responding to the browser.

---

## 2. Event Discovery: Lambda Candidates vs. Synchronous API Endpoints

### 2.1 How We Defined Event-Driven Functions for OpportunityHub

An **event-driven function** in AWS Lambda is a stateless, single-purpose compute unit that runs only when an **event producer** emits a structured notification through an **event router or queue** (such as Amazon S3, EventBridge, or SQS), rather than waiting inside an always-on HTTP server thread. To separate genuine serverless candidates from ordinary REST endpoints in OpportunityHub, we audited every backend flow in [`docs/flow/backend-audit.md`](../flow/backend-audit.md) against five criteria:

1. **Non-blocking caller experience:** The browser or admin does not need the heavy side effect to finish inside the HTTP request/response cycle (e.g., PDF text extraction, SMTP handshakes, or 200-second crawls).
2. **Spiky or scheduled workload:** Traffic arrives in bursts (career-fair CV uploads) or on fixed cadences (15-minute alerts, 10-minute crawls) where paying for idle web workers is wasteful.
3. **Eliminates single-instance state:** Moves in-process `asyncio` loops and `_locks` out of FastAPI's `lifespan()` so the API tier can scale horizontally behind an ALB without duplicate emails or overlapping crawls.
4. **Idempotent & retry-safe:** Re-delivering the same S3 or SQS event produces the same final state (e.g., overwriting `processed/<user_id>/<upload_id>.json` or upserting by `dedupe_key`).
5. **Bounded execution:** Fits comfortably within AWS Lambda's timeout and memory model (`15 s` for CV parsing; `<= 180 s` per single-source crawl).

Workloads failing these criteria—specifically sub-second JWT auth, faceted SQL/Meilisearch catalogue queries, ACID bookmark/Kanban writes, and analytics aggregations—remain synchronous on FastAPI.

### 2.2 Event Catalog (5 Serverless Event Candidates)

| ID | Event Name | Event Producer | AWS Event Source / Router | Lambda Function | Downstream Consumer / Effect | Expected Frequency | Priority |
|---|---|---|---|---|---|---|---|
| **E1** | `cv.uploaded` | Student browser (via S3 Presigned PUT URL) | **Amazon S3** (`s3:ObjectCreated:Put`, Prefix `incoming/`, Suffix `.pdf`) | `opphub-cv-skill-extractor` | Writes skill JSON to `processed/<user_id>/<upload_id>.json`, optional HMAC callback to FastAPI (`users.cv_skills`), **deletes raw PDF**, logs to CloudWatch | Burst at semester start / career fairs (~500–5,000/mo) | **Build #1 (Full Spec & Code)** |
| **E2** | `alerts.dispatch.due` | Cloud schedule | **Amazon EventBridge Scheduler** (`rate(15 minutes)` + daily `cron(0 1 * * ? *)`) | `opphub-alert-dispatcher` | Queries RDS `alert_settings` + `opportunities` + `bookmarks`, runs 60/25/15 scoring, sends EN/KM digest via **Amazon SES**, updates `last_email_alert_at`; failures → SQS DLQ | 96 invocations/day + 1 daily deadline pass | **Phase 2** |
| **E3** | `crawler.source.due` / `crawler.source.requested` | EventBridge (`rate(10 minutes)`) or Admin `POST /scrapers/sources/{id}/run` | **Amazon SQS** (`opphub-crawl-queue`, Visibility `180 s`, DLQ maxReceive `3`) | `opphub-crawler-worker` | SSRF + `robots.txt` + `2.0 s` polite fetch, RSS/JSON-LD parse, `dedupe_key` merge into RDS `opportunities` & `scraper_logs`, emits `E4` | Every 10 min (due sources) + on-demand admin runs | **Phase 2** |
| **E4** | `opportunity.changed` | FastAPI listing CRUD / `opphub-crawler-worker` | **Amazon SQS** (`opphub-search-sync-queue`, batch size `10`) | `opphub-search-indexer` | Reads fresh rows from RDS and calls Meilisearch `POST /indexes/opportunities/documents` or `delete-batch` | On every listing create, update, delete, or crawl batch | **Phase 3** |
| **E5** | `auth.verification_requested` | FastAPI `POST /auth/register` & `/resend-code` | **Amazon SQS** (`opphub-email-queue`) | `opphub-transactional-mailer` | Sends 6-digit OTP email via **Amazon SES** (`SendEmail`), freeing FastAPI from `10 s` SMTP waits | On new student/staff sign-ups & code resends | **Phase 3** |

### 2.3 What Stays Synchronous on FastAPI (Not Lambda)

| Workload | Reason to Keep in FastAPI (EC2 / ECS behind ALB) |
|---|---|
| `POST /api/v1/auth/login`, `/verify-email`, `/me`, `/profile` | Interactive <100 ms request/reply with JWT validation, per-IP sliding-window rate limiters, and immediate UI feedback. |
| `GET /api/v1/opportunities`, `/counts`, `/{id}` | Sub-second faceted SQL filtering + Meilisearch ranking + per-user dynamic 60/25/15 match score calculation (`score_opportunity`). |
| `POST/PUT/DELETE /api/v1/opportunities`, `/tracking/bookmarks`, `/applications`, `/curated` | Strict RBAC ownership checks, ACID transactions, and immediate UI state updates for Kanban tracking and teacher curation. |
| `GET /api/v1/tracking/analytics` | Aggregation queries across `opportunity_views`, `search_logs`, `bookmarks`, and `application_trackers` for Staff/Admin dashboards. |

### 2.4 Hybrid Architecture Overview

![OpportunityHub Hybrid Event-Driven Architecture](images/hybrid-architecture.png)

---

## 3. Detailed Event Flows Across OpportunityHub

### 3.1 Flow A (Build #1): CV Upload → S3 Event → `opphub-cv-skill-extractor`

This flow moves PDF parsing out of FastAPI's worker pool while preserving OpportunityHub's strict privacy rule: **student CV PDFs and raw CV text are never permanently stored**.

![CV Upload S3-to-Lambda Event Flow](images/cv-upload-sequence.png)

1. Student browser requests a short-lived presigned S3 `PUT` URL from FastAPI (`POST /api/v1/auth/cv/upload-url` with JWT).
2. Browser uploads the PDF directly to `s3://opphub-cv-uploads-<account>/incoming/<user_id>/<upload_id>.pdf` (`<= 5 MB`).
3. Amazon S3 asynchronously fires `s3:ObjectCreated:Put` (`Prefix: incoming/`, `Suffix: .pdf`) to invoke `opphub-cv-skill-extractor`.
4. Lambda validates the key and size, extracts text in memory with `pypdf` (`<= 30` pages), matches `BASE_SKILLS` + `ALIASES` using word-boundary regexes, writes zero-PII skill JSON to `processed/<user_id>/<upload_id>.json`, optionally signs an HMAC-SHA256 callback to FastAPI, deletes the raw PDF in `finally:`, and emits a PII-free metric log line to CloudWatch Logs.

### 3.2 Flows B & C: Scheduled Alerts and Decoupled Crawler / Search Sync

![Scheduled Alerts and Distributed Crawler / Search Sync Flows](images/alerts-and-crawler-flows.png)

- **Flow B — Scheduled Alerts & Deadline Reminders (`opphub-alert-dispatcher`):**
  1. **Producer / Trigger:** EventBridge Scheduler fires two rules: `rate(15 minutes)` (preserving `instant`, `daily`, and `weekly` frequencies in [`alerts.py`](../../backend/app/services/alerts.py#L34)) and a daily `cron(0 1 * * ? *)` (`08:00 ICT`) for `PB-12` 3-day bookmark deadline reminders.
  2. **Processing:** Lambda queries RDS for verified students (`email_verified_at IS NOT NULL`, `email_enabled = TRUE`), evaluates new listings since `last_email_alert_at` using the `60/25/15` scorer (`score >= 60` for jobs/internships; all scholarships when `scholarship_alerts = TRUE`), builds the bilingual EN/KM email (max 10 listings), sends via **Amazon SES**, and commits `last_email_alert_at` per student so crashes never double-send.
  3. **Fault Isolation:** Failed invocations retry with exponential backoff and land in `opphub-alerts-dlq` with a CloudWatch alarm.

- **Flow C — Distributed Crawler & Durable Search Indexer (`opphub-crawler-worker` + `opphub-search-indexer`):**
  1. **Producer / Trigger:** Either EventBridge (`rate(10 minutes)`) checks due `scraper_sources` or an Admin calls `POST /api/v1/scrapers/sources/{id}/run`, which enqueues `{ "source_id": 5, "requested_by": "admin" }` into **Amazon SQS** (`opphub-crawl-queue`) and returns **`202 Accepted`** immediately—eliminating proxy timeouts.
  2. **Crawler Worker:** `opphub-crawler-worker` processes one source per Lambda invocation (scaling cleanly across sources without in-process `_locks`), enforces SSRF IP blocking on redirects, honors `robots.txt` and `2.0 s` delays, normalizes RSS/Atom and schema.org `JobPosting` items, deduplicates via `source_url` and `dedupe_key`, saves to RDS (`opportunities`, `scraper_logs`), and publishes changed listing IDs to `opphub-search-sync-queue`.
  3. **Search Indexer:** `opphub-search-indexer` consumes batches of up to 10 `opportunity.changed` messages from SQS, fetches authoritative rows from RDS, and updates Meilisearch—guaranteeing zero lost updates even if Meilisearch restarts temporarily.

---

## 4. Detailed Build Specification — First Lambda Function (`opphub-cv-skill-extractor`)

### 4.1 Why Build `opphub-cv-skill-extractor` First?

1. **Directly builds on Cloud Lab 6:** Uses the exact **Amazon S3 `PUT` Event → AWS Lambda (Python 3.12) → CloudWatch Logs** pattern practiced in Lab 6, extended to solve a real production bottleneck in OpportunityHub.
2. **Fixes an open audit risk:** Eliminates the un-cancellable PDF parser thread risk documented in [`docs/flow/backend-audit.md`](../flow/backend-audit.md#L80).
3. **Zero VPC / Learner Lab friction:** Requires only S3 + Lambda + CloudWatch Logs (no RDS VPC peering or NAT Gateway needed for the first deployable milestone), making it immediately runnable in AWS Academy Learner Lab using `LabRole`.
4. **Strict privacy preservation:** Enforces OpportunityHub's zero-CV-retention rule (`incoming/` object is deleted in `finally:` right after skill matching).

### 4.2 Function Configuration

| Property | Value |
|---|---|
| **Function Name** | `opphub-cv-skill-extractor` |
| **Function Code Path** | [`lambda/cv-skill-extractor/lambda_function.py`](../../lambda/cv-skill-extractor/lambda_function.py) (with [`requirements.txt`](../../lambda/cv-skill-extractor/requirements.txt), [`test_event.json`](../../lambda/cv-skill-extractor/test_event.json), and [`tests/test_lambda_function.py`](../../lambda/cv-skill-extractor/tests/test_lambda_function.py)) |
| **Dependencies** | `pypdf>=5.0,<8` (`boto3` is preinstalled in the AWS Lambda Python 3.12 runtime) |
| **Runtime & Architecture** | `Python 3.12` · `x86_64` |
| **Handler** | `lambda_function.lambda_handler` |
| **Memory / Timeout** | `256 MB` memory (enough for 5 MB PDFs in RAM) · `15 s` timeout |
| **Concurrency** | Reserved concurrency `10` (prevents burst CV uploads from exhausting account quota) |
| **Execution Role** | `LabRole` (AWS Academy Learner Lab) / Least-privilege custom role (Production, §4.3) |
| **S3 Bucket** | `opphub-cv-uploads-<aws-account-id>` (Private, Block Public Access = ON, Server-Side Encryption SSE-S3) |

**Environment Variables:**

| Variable | Default | Purpose |
|---|---|---|
| `INCOMING_PREFIX` | `incoming/` | Prefix monitored for uploaded PDFs (enforced in S3 trigger and in code) |
| `PROCESSED_PREFIX` | `processed/` | Output prefix for sanitized skill-suggestion JSON files |
| `MAX_PDF_BYTES` | `5000000` | Matches `settings.CV_MAX_BYTES` (`5 MB`) |
| `MAX_PAGES` | `30` | Matches `settings.CV_MAX_PAGES` |
| `MAX_TEXT_CHARS` | `200000` | Matches `settings.CV_MAX_TEXT_CHARS` |
| `MAX_SUGGESTIONS` | `40` | Matches `cv_skills.MAX_SUGGESTIONS` |
| `DELETE_SOURCE_OBJECT` | `true` | Immediately deletes the raw PDF from `incoming/` in `finally:` |
| `CALLBACK_URL` | `""` | Optional FastAPI internal endpoint to persist `cv_skills` in RDS |
| `CALLBACK_HMAC_SECRET` | `""` | Secret used to compute `X-OppHub-Signature: sha256=<hmac>` |

### 4.3 IAM Permissions (Learner Lab vs. Production Least Privilege)

In **AWS Academy Learner Lab**, custom IAM role creation is restricted, so we attach the pre-existing **`LabRole`**, which grants S3 and CloudWatch Logs access. In **Production**, the function uses a dedicated role with the following least-privilege policy scoped strictly to `incoming/*`, `processed/*`, and this function's CloudWatch Log Group:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadAndDeleteIncomingCVs",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::opphub-cv-uploads-<ACCOUNT_ID>/incoming/*"
    },
    {
      "Sid": "WriteProcessedSkillResults",
      "Effect": "Allow",
      "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::opphub-cv-uploads-<ACCOUNT_ID>/processed/*"
    },
    {
      "Sid": "WriteCloudWatchLogs",
      "Effect": "Allow",
      "Action": ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
      "Resource": "arn:aws:logs:us-east-1:<ACCOUNT_ID>:log-group:/aws/lambda/opphub-cv-skill-extractor:*"
    }
  ]
}
```

### 4.4 Trigger Configuration & Anti-Recursion Safeguards

| Setting | Value | Rationale |
|---|---|---|
| **Event Source** | Amazon S3 (`opphub-cv-uploads-<ACCOUNT_ID>`) | Native asynchronous push trigger |
| **Event Type** | `s3:ObjectCreated:Put` (**PUT only**) | Never `All object create events` (`s3:ObjectCreated:*`) so internal `Copy` events cannot re-trigger Lambda (Lab 6 lesson) |
| **Prefix Filter** | `incoming/` | Output JSON is written to `processed/`, completely outside the trigger prefix |
| **Suffix Filter** | `.pdf` | Output files use `.json`, providing a second layer of trigger isolation |
| **Code-Level Guard** | Reject keys not starting with `INCOMING_PREFIX` or ending with `.pdf` | Third defense layer if the function is invoked manually or misconfigured |
| **S3 Lifecycle Rule** | Expire `incoming/*` objects after **1 day** | Failsafe cleanup if an upload is abandoned or `delete_object` encounters a transient error |

### 4.5 Input Event & Output JSON Schemas

**Input S3 Event ([`lambda/cv-skill-extractor/test_event.json`](../../lambda/cv-skill-extractor/test_event.json)):**

```json
{
  "Records": [
    {
      "eventVersion": "2.1",
      "eventSource": "aws:s3",
      "awsRegion": "us-east-1",
      "eventTime": "2026-12-19T08:30:00.000Z",
      "eventName": "ObjectCreated:Put",
      "s3": {
        "bucket": { "name": "opphub-cv-uploads-742264501749" },
        "object": { "key": "incoming/42/cv-20261219.pdf", "size": 102400 }
      }
    }
  ]
}
```

**Output Result written to `s3://<bucket>/processed/42/cv-20261219.json`:**

```json
{
  "status": "ok",
  "user_id": "42",
  "upload_id": "cv-20261219",
  "source_filename": "cv-20261219.pdf",
  "pages": 2,
  "suggested_skills": ["AWS", "Docker", "FastAPI", "PostgreSQL", "Python", "React"],
  "skills_count": 6,
  "error_reason": null,
  "error_detail": null,
  "processed_at": "2026-12-19T08:30:01.142000+00:00",
  "request_id": "a1b2c3d4-5678-90ef-1234-567890abcdef"
}
```

When FastAPI processes the result (via callback or polling), it maps `source_filename` → `users.cv_filename`, `processed_at` → `users.cv_uploaded_at`, and `", ".join(suggested_skills)` → `users.cv_skills` (matching [`backend/app/api/v1/auth.py`](../../backend/app/api/v1/auth.py#L385-L388)).

### 4.6 Handler Execution Logic & Build-Ready Function Code

1. **Parse & Validate Trigger Record (`_process_record`):** URL-decode `record["s3"]["object"]["key"]` via `urllib.parse.unquote_plus`. If the key does not start with `INCOMING_PREFIX` (`incoming/`) or end with `.pdf`, log `cv.skipped` and return immediately.
2. **Derive Identity & Keys (`_parse_upload_key`):** Extract `user_id` and `upload_id` from `incoming/<user_id>/<upload_id>.pdf` (falling back safely to `user_id="unknown"` for flat Learner Lab console test keys like `incoming/sample.pdf`).
3. **Pre-Download Size Gate:** Check `object.size > MAX_PDF_BYTES` (`5,000,000`) before downloading; reject immediately with `error_reason="too_large"` if exceeded.
4. **In-Memory PDF Extraction (`extract_text`):** Download bytes via `s3.get_object()`, re-verify byte length, assert `%PDF-` magic header (`not_pdf`), reject encrypted PDFs (`encrypted`), extract up to `MAX_PAGES` (`30`) and `MAX_TEXT_CHARS` (`200,000`), and reject scanned/image-only PDFs with `< 20` characters (`no_text`).
5. **Skill Vocabulary Matching (`find_skills`):** Normalize Unicode (`NFKC`), rejoin line-break hyphens, collapse whitespace, and match longest-first against OpportunityHub's curated `BASE_SKILLS`, `RELATED_SKILLS`, and `ALIASES` using strict regex word boundaries `(?<![\w+#.])(...)(?![\w+#])` (excluding ambiguous tokens in `NEVER_MATCH` such as `"go"` and `"it"`). Discard raw `text` and `data` bytes immediately via `del text, data`.
6. **Guaranteed Raw PDF Cleanup (`finally:`):** Delete `incoming/<user_id>/<upload_id>.pdf` via `s3.delete_object()` whether extraction succeeded or failed.
7. **Publish Result & Audit Log:** Write sanitized JSON to `processed/<user_id>/<upload_id>.json`, optionally POST signed JSON to `CALLBACK_URL`, and emit a single PII-free structured log line to CloudWatch Logs (`cv.processed user_id=... upload_id=... status=... pages=... skills_found=... error_reason=... duration_ms=...`).

**Complete [`lambda/cv-skill-extractor/lambda_function.py`](../../lambda/cv-skill-extractor/lambda_function.py) (Python 3.12):**

```python
"""AWS Lambda function: opphub-cv-skill-extractor

Triggered asynchronously by Amazon S3 ``s3:ObjectCreated:Put`` events under the
``incoming/`` prefix (suffix ``.pdf``). Downloads the uploaded student CV PDF,
extracts text in memory with ``pypdf``, matches OpportunityHub's canonical skill
vocabulary, writes a sanitized JSON result to ``processed/``, optionally notifies
the FastAPI backend via an HMAC-SHA256 webhook, and immediately deletes the raw
PDF from ``incoming/`` in a ``finally`` block so no student CV file or raw text
is ever retained.
"""
from __future__ import annotations

import hashlib
import hmac
import io
import json
import logging
import os
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Iterable

try:
    import boto3
except ImportError:  # boto3 is preinstalled in AWS Lambda Python 3.12
    boto3 = None  # type: ignore[assignment]

logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

# --- Configuration (overridable via Lambda environment variables) ----------------
INCOMING_PREFIX = os.environ.get("INCOMING_PREFIX", "incoming/")
PROCESSED_PREFIX = os.environ.get("PROCESSED_PREFIX", "processed/")
MAX_PDF_BYTES = int(os.environ.get("MAX_PDF_BYTES", str(5_000_000)))
MAX_PAGES = int(os.environ.get("MAX_PAGES", "30"))
MAX_TEXT_CHARS = int(os.environ.get("MAX_TEXT_CHARS", "200000"))
MAX_SUGGESTIONS = int(os.environ.get("MAX_SUGGESTIONS", "40"))
MIN_TEXT_CHARS = 20
DELETE_SOURCE_OBJECT = os.environ.get("DELETE_SOURCE_OBJECT", "true").lower() == "true"
CALLBACK_URL = os.environ.get("CALLBACK_URL", "").strip()
CALLBACK_HMAC_SECRET = os.environ.get("CALLBACK_HMAC_SECRET", "").strip()
CALLBACK_TIMEOUT_SECONDS = float(os.environ.get("CALLBACK_TIMEOUT_SECONDS", "5.0"))

# --- Canonical Skill Vocabulary (mirrored from backend/app/services/cv_skills.py & matching.py) ---
BASE_SKILLS = [
    # languages
    "Python", "Java", "JavaScript", "TypeScript", "C++", "C#", "PHP", "Kotlin", "Swift", "Dart", "Rust",
    "Ruby", "Golang", "MATLAB", "HTML", "CSS", "Bash",
    # web, mobile, back end
    "React", "Next.js", "Vue.js", "Angular", "Node.js", "Express", "FastAPI", "Django", "Flask", "Laravel",
    "Spring Boot", ".NET", "Flutter", "React Native", "Tailwind CSS", "REST API", "GraphQL",
    # data
    "SQL", "PostgreSQL", "MySQL", "SQLite", "MongoDB", "Redis", "BigQuery", "Database", "Excel", "Power BI",
    "Tableau", "Pandas", "NumPy", "ETL", "Airflow", "Spark", "Data Analysis", "Statistics",
    # AI
    "Machine Learning", "Deep Learning", "NLP", "PyTorch", "TensorFlow", "scikit-learn", "Computer Vision",
    # cloud, ops, security
    "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes", "Terraform", "Linux", "Git", "GitHub", "CI/CD",
    "Networking", "Network Security", "Cybersecurity",
    # design, business, soft skills
    "Figma", "UI/UX", "Photoshop", "Project Management", "Agile", "Scrum", "Digital Marketing", "SEO",
    "Content Writing", "Accounting", "Communication", "Leadership", "Teamwork", "Public Speaking",
]

RELATED_SKILLS = [
    {"sql", "postgresql", "mysql", "sqlite", "bigquery", "database"},
    {"javascript", "typescript", "react", "next.js", "node.js"},
    {"python", "fastapi", "django", "flask"},
    {"machine learning", "pytorch", "tensorflow", "nlp", "deep learning"},
    {"linux", "network security", "networking"},
    {"git", "github"},
]

ALIASES = {
    "postgres": "PostgreSQL",
    "js": "JavaScript",
    "ts": "TypeScript",
    "k8s": "Kubernetes",
    "nodejs": "Node.js",
    "node js": "Node.js",
    "reactjs": "React",
    "react.js": "React",
    "nextjs": "Next.js",
    "vue": "Vue.js",
    "sklearn": "scikit-learn",
    "gcp": "Google Cloud",
    "ms excel": "Excel",
    "microsoft excel": "Excel",
    "golang": "Golang",
}

# Too short or ambiguous in free text ("go to school", "IT department").
NEVER_MATCH = {"go", "it", "r", "c", "ai", "ui", "ux", "qa", "ml", "bi", "english"}

_s3_client: Any = None


class CvError(Exception):
    """Typed CV validation/extraction error mapped to sanitized output status."""

    def __init__(self, reason: str, detail: str):
        super().__init__(detail)
        self.reason = reason
        self.detail = detail


def get_s3_client(override: Any = None) -> Any:
    """Return the injected S3 client (tests) or a cached boto3 S3 client (AWS runtime)."""
    global _s3_client
    if override is not None:
        return override
    if _s3_client is None:
        if boto3 is None:
            raise RuntimeError("boto3 is required when no S3 client override is provided")
        _s3_client = boto3.client("s3")
    return _s3_client


def extract_text(
    data: bytes,
    max_pages: int = MAX_PAGES,
    max_text_chars: int = MAX_TEXT_CHARS,
) -> tuple[str, int]:
    """Extract text from the first ``max_pages`` PDF pages in memory. Raises ``CvError``."""
    if not data.startswith(b"%PDF-"):
        raise CvError("not_pdf", "The file must be a PDF.")
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise CvError(
                "encrypted",
                "Password-protected PDFs are not supported. Remove the password and upload again.",
            )
        page_count = len(reader.pages)
        if page_count == 0:
            raise CvError("parse_error", "We could not read this PDF. Try saving it again as a PDF.")
        parts: list[str] = []
        size = 0
        for page in reader.pages[:max_pages]:
            chunk = page.extract_text() or ""
            parts.append(chunk)
            size += len(chunk)
            if size >= max_text_chars:
                break
    except CvError:
        raise
    except Exception:
        raise CvError("parse_error", "We could not read this PDF. Try saving it again as a PDF.")

    text = "\n".join(parts)[:max_text_chars]
    if len(text.strip()) < MIN_TEXT_CHARS:
        raise CvError(
            "no_text",
            "We found no text in this PDF. Scanned PDFs are not supported: upload a PDF made from Word or Google Docs.",
        )
    return text, page_count


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)
    text = re.sub(r"-\s*\n\s*", "", text)
    return re.sub(r"\s+", " ", text).casefold()


def _vocabulary(extra_terms: Iterable[str] = ()) -> dict[str, str]:
    """Map lower-case term -> canonical spelling. Curated spellings take precedence."""
    vocab: dict[str, str] = {}
    related = sorted({term for group in RELATED_SKILLS for term in group})
    for term in [*BASE_SKILLS, *related, *extra_terms]:
        key = re.sub(r"\s+", " ", term.strip()).casefold()
        if len(key) >= 2 and key not in NEVER_MATCH and key not in vocab:
            vocab[key] = term.strip()
    for alias, canonical in ALIASES.items():
        vocab.setdefault(alias, canonical)
    return vocab


def find_skills(text: str, extra_terms: Iterable[str] = (), max_suggestions: int = MAX_SUGGESTIONS) -> list[str]:
    """Find whole-word skill matches using longest-first alternation."""
    vocab = _vocabulary(extra_terms)
    alternation = "|".join(re.escape(term) for term in sorted(vocab, key=len, reverse=True))
    pattern = re.compile(rf"(?<![\w+#.])({alternation})(?![\w+#])")
    found = {vocab[m.group(1)] for m in pattern.finditer(_normalize(text))}
    return sorted(found, key=str.lower)[:max_suggestions]


def _parse_upload_key(key: str, incoming_prefix: str = INCOMING_PREFIX) -> tuple[str, str, str]:
    """Parse ``incoming/<user_id>/<upload_id>.pdf`` or flat ``incoming/<upload_id>.pdf``."""
    relative = key[len(incoming_prefix):].lstrip("/")
    parts = [p for p in relative.split("/") if p]
    if len(parts) >= 2:
        user_id = parts[0]
        filename = parts[-1]
    elif len(parts) == 1:
        user_id = "unknown"
        filename = parts[0]
    else:
        raise CvError("invalid_key", "Object key does not include a filename.")
    upload_id = os.path.splitext(filename)[0] or "upload"
    return user_id, upload_id, filename


def _output_key(processed_prefix: str, user_id: str, upload_id: str) -> str:
    prefix = processed_prefix.rstrip("/")
    return f"{prefix}/{user_id}/{upload_id}.json"


def _post_callback(payload: dict[str, Any]) -> None:
    """Optionally notify FastAPI backend using an HMAC-SHA256 signature."""
    if not CALLBACK_URL:
        return
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    headers = {"Content-Type": "application/json"}
    if CALLBACK_HMAC_SECRET:
        sig = hmac.new(CALLBACK_HMAC_SECRET.encode("utf-8"), body, hashlib.sha256).hexdigest()
        headers["X-OppHub-Signature"] = f"sha256={sig}"
    req = urllib.request.Request(CALLBACK_URL, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=CALLBACK_TIMEOUT_SECONDS) as resp:
            logger.info("cv.callback_sent user_id=%s upload_id=%s status_code=%s",
                        payload.get("user_id"), payload.get("upload_id"), resp.status)
    except urllib.error.URLError as exc:
        logger.warning("cv.callback_failed user_id=%s upload_id=%s reason=%s",
                       payload.get("user_id"), payload.get("upload_id"), type(exc).__name__)


def _process_record(record: dict[str, Any], s3: Any, request_id: str) -> dict[str, Any]:
    started = time.perf_counter()
    bucket = record["s3"]["bucket"]["name"]
    raw_key = record["s3"]["object"]["key"]
    key = urllib.parse.unquote_plus(raw_key)
    reported_size = record["s3"]["object"].get("size")

    # Anti-recursion guard: ignore anything outside incoming/ or non-PDF keys.
    if not key.startswith(INCOMING_PREFIX) or not key.lower().endswith(".pdf"):
        logger.info("cv.skipped key_prefix_mismatch=true request_id=%s", request_id)
        return {"status": "skipped", "key": key}

    user_id, upload_id, filename = _parse_upload_key(key, INCOMING_PREFIX)
    out_key = _output_key(PROCESSED_PREFIX, user_id, upload_id)
    now_iso = datetime.now(timezone.utc).isoformat()

    result: dict[str, Any] = {
        "status": "rejected",
        "user_id": user_id,
        "upload_id": upload_id,
        "source_filename": filename,
        "pages": 0,
        "suggested_skills": [],
        "skills_count": 0,
        "error_reason": None,
        "error_detail": None,
        "processed_at": now_iso,
        "request_id": request_id,
    }

    try:
        if reported_size is not None and int(reported_size) > MAX_PDF_BYTES:
            raise CvError("too_large", f"The CV must be {MAX_PDF_BYTES // 1_000_000} MB or smaller.")

        obj = s3.get_object(Bucket=bucket, Key=key)
        data: bytes = obj["Body"].read()
        if len(data) > MAX_PDF_BYTES:
            raise CvError("too_large", f"The CV must be {MAX_PDF_BYTES // 1_000_000} MB or smaller.")

        text, pages = extract_text(data)
        skills = find_skills(text)
        del text, data  # Never keep raw CV bytes or extracted text beyond skill matching.

        result.update({
            "status": "ok",
            "pages": pages,
            "suggested_skills": skills,
            "skills_count": len(skills),
        })
    except CvError as err:
        result["error_reason"] = err.reason
        result["error_detail"] = err.detail
    finally:
        if DELETE_SOURCE_OBJECT:
            try:
                s3.delete_object(Bucket=bucket, Key=key)
            except Exception as exc:  # Do not mask extraction result; 1-day lifecycle covers fallback
                logger.warning("cv.delete_failed user_id=%s upload_id=%s error_type=%s",
                               user_id, upload_id, type(exc).__name__)

    s3.put_object(
        Bucket=bucket,
        Key=out_key,
        Body=json.dumps(result, indent=2).encode("utf-8"),
        ContentType="application/json",
    )
    _post_callback(result)

    duration_ms = int((time.perf_counter() - started) * 1000)
    logger.info(
        "cv.processed user_id=%s upload_id=%s status=%s pages=%d skills_found=%d error_reason=%s duration_ms=%d",
        user_id,
        upload_id,
        result["status"],
        result["pages"],
        result["skills_count"],
        result["error_reason"],
        duration_ms,
    )
    return {
        "status": result["status"],
        "user_id": user_id,
        "upload_id": upload_id,
        "output_key": out_key,
        "skills_count": result["skills_count"],
        "error_reason": result["error_reason"],
    }


def lambda_handler(event: dict[str, Any], context: Any = None, *, s3_client: Any = None) -> dict[str, Any]:
    """AWS Lambda entrypoint for S3 CV upload events."""
    s3 = get_s3_client(s3_client)
    request_id = getattr(context, "aws_request_id", "local")
    records = event.get("Records") or []
    results = [_process_record(record, s3, request_id) for record in records]
    return {"processed": len(results), "results": results}
```

### 4.7 Failure Modes, Privacy & Retry Matrix

| Scenario | Error Reason / Behavior | Raw PDF Deleted? | Lambda Retry? |
|---|---|---|---|
| Non-PDF file uploaded with `.pdf` extension | `status="rejected"`, `error_reason="not_pdf"` | Yes (`finally:`) | No (handled cleanly) |
| File larger than `5 MB` | `status="rejected"`, `error_reason="too_large"` (blocked before `get_object`) | Yes (`finally:`) | No (handled cleanly) |
| Password-protected PDF | `status="rejected"`, `error_reason="encrypted"` | Yes (`finally:`) | No (handled cleanly) |
| Scanned image-only PDF (`< 20` text chars) | `status="rejected"`, `error_reason="no_text"` | Yes (`finally:`) | No (handled cleanly) |
| Corrupted PDF structure | `status="rejected"`, `error_reason="parse_error"` | Yes (`finally:`) | No (handled cleanly) |
| Duplicate S3 delivery (at-least-once) | Idempotent overwrite of `processed/<user_id>/<upload_id>.json` | Yes | Safe |
| Transient S3/network outage | Uncaught client exception → AWS Lambda retries twice asynchronously → DLQ | 1-day S3 Lifecycle cleans up | Yes (2 retries) |
| Privacy leak check in CloudWatch Logs | Logs contain **zero** student names, emails, filenames-with-PII, or CV text | Always | N/A |

---

## 5. AWS Setup, Deployment, Testing & Cost Estimation

### 5.1 Deployment Steps (AWS Academy Learner Lab / Terraform)

1. **Package `pypdf` and the Lambda handler:**
   ```bash
   cd lambda/cv-skill-extractor
   mkdir -p build
   pip install -r requirements.txt -t build/
   cp lambda_function.py build/
   cd build && zip -r ../opphub-cv-skill-extractor.zip .
   ```
2. **Provision with Terraform (aligned with Cloud Lab 10):**
   ```hcl
   data "aws_caller_identity" "current" {}
   data "aws_iam_role" "lab_role" { name = "LabRole" }

   resource "aws_s3_bucket" "cv_uploads" {
     bucket = "opphub-cv-uploads-${data.aws_caller_identity.current.account_id}"
   }

   resource "aws_s3_bucket_public_access_block" "cv_uploads" {
     bucket                  = aws_s3_bucket.cv_uploads.id
     block_public_acls       = true
     block_public_policy     = true
     ignore_public_acls      = true
     restrict_public_buckets = true
   }

   resource "aws_s3_bucket_lifecycle_configuration" "cv_incoming_ttl" {
     bucket = aws_s3_bucket.cv_uploads.id
     rule {
       id     = "expire-incoming-pdfs"
       status = "Enabled"
       filter { prefix = "incoming/" }
       expiration { days = 1 }
     }
   }

   resource "aws_lambda_function" "cv_skill_extractor" {
     filename         = "opphub-cv-skill-extractor.zip"
     function_name    = "opphub-cv-skill-extractor"
     role             = data.aws_iam_role.lab_role.arn
     handler          = "lambda_function.lambda_handler"
     runtime          = "python3.12"
     memory_size      = 256
     timeout          = 15
     source_code_hash = filebase64sha256("opphub-cv-skill-extractor.zip")
   }

   resource "aws_lambda_permission" "allow_s3" {
     statement_id  = "AllowS3Invoke"
     action        = "lambda:InvokeFunction"
     function_name = aws_lambda_function.cv_skill_extractor.function_name
     principal     = "s3.amazonaws.com"
     source_arn    = aws_s3_bucket.cv_uploads.arn
   }

   resource "aws_s3_bucket_notification" "cv_put_trigger" {
     bucket     = aws_s3_bucket.cv_uploads.id
     depends_on = [aws_lambda_permission.allow_s3]
     lambda_function {
       lambda_function_arn = aws_lambda_function.cv_skill_extractor.arn
       events              = ["s3:ObjectCreated:Put"]
       filter_prefix       = "incoming/"
       filter_suffix       = ".pdf"
     }
   }
   ```

### 5.2 Verification & Automated Unit Tests

Automated unit tests covering all six scenarios below live in [`lambda/cv-skill-extractor/tests/test_lambda_function.py`](../../lambda/cv-skill-extractor/tests/test_lambda_function.py) and run locally via `pytest lambda/cv-skill-extractor/tests/test_lambda_function.py`:

| Test Case | Input | Expected S3 State & Output | Expected CloudWatch Log |
|---|---|---|---|
| **T1: Valid CV PDF** | `incoming/42/cv-20261219.pdf` containing `Python, postgres, React.js, Docker, AWS` | `incoming/...` deleted; `processed/42/cv-20261219.json` has `status="ok"`, `suggested_skills=["AWS","Docker","PostgreSQL","Python","React"]`, zero PII | `cv.processed user_id=42 upload_id=cv-20261219 status=ok pages=1 skills_found=5` |
| **T2: Word Boundary Guard** | PDF containing `"JavaScript"` and `"go to school in IT department"` | Matches `["JavaScript"]` only (`"Java"` and `"Go"` excluded) | `skills_found=1` |
| **T3: Non-PDF Payload** | `incoming/99/bad.pdf` with plain text bytes | `incoming/...` deleted; `processed/99/bad.json` has `status="rejected"`, `error_reason="not_pdf"` | `status=rejected error_reason=not_pdf` |
| **T4: Oversized File** | Event `size = 5,000,001` bytes | Rejected before `s3.get_object()`; source deleted; `error_reason="too_large"` | `status=rejected error_reason=too_large` |
| **T5: Anti-Recursion Guard** | Event key `processed/42/cv-20261219.json` | Returns `status="skipped"`; zero S3 `get`/`put`/`delete` calls | `cv.skipped key_prefix_mismatch=true` |
| **T6: Flat Learner Lab Key** | `incoming/sample+cv.pdf` (console upload test) | URL-decoded properly; writes `processed/unknown/sample cv.json` | `user_id=unknown status=ok` |

### 5.3 Cost Estimation (`opphub-cv-skill-extractor` in `us-east-1`)

Assuming `256 MB` (`0.25 GB`) memory and an average execution duration of `350 ms` (`0.35 s`) per CV upload:

| Monthly Volume | Requests | Compute (GB-seconds) | S3 Operations (`PUT`+`GET`+`PUT`+`DEL`) | AWS Free Tier Coverage | Estimated Monthly Cost |
|---|---|---|---|---|---|
| **500 CVs / month** (Campus Pilot) | `500` | `500 × 0.25 × 0.35 = 43.75 GB-s` | `2,000` requests (`~0 GB` retained) | 1M requests + 400,000 GB-s Free Tier | **`$0.00 / month`** |
| **5,000 CVs / month** (Peak Career Fair) | `5,000` | `5,000 × 0.25 × 0.35 = 437.5 GB-s` | `20,000` requests (`~5 MB` JSON) | 1M requests + 400,000 GB-s Free Tier | **`$0.00 / month`** (post-free-tier: `~$0.02/mo`) |

---

## 6. Team Role Distribution & Pull Request Submission Checklist

| Member | Track (from `README.md`) | Lambda Milestone Responsibility |
|---|---|---|
| **Cheang Seyha** (`e20221098`) | Backend API & Cloud Infrastructure | Design & build `opphub-cv-skill-extractor` (§4.6), Terraform config, and Learner Lab S3 trigger verification |
| **Phorn Sophath** | Data Cleaning, Search & Database | Design `opportunity.changed` → `opphub-search-indexer` Meilisearch sync flow & DB schema alignment |
| **Bunarith Soksim** | Backend Matching & Alerts | Design `alerts.dispatch.due` → `opphub-alert-dispatcher` flow (60/25/15 scoring + `PB-12` deadline reminders) |
| **Ty-168** | Web Crawling & Frontend UI | Design `opphub-crawler-worker` SQS pipeline and frontend presigned-PUT CV upload integration |
| **Luy Lyhor** | QA, Testing & Project Management | Author unit test cases, verify privacy/anti-recursion invariants, and review & merge the milestone PR |

### Submission Workflow Checklist

- [x] Write the complete event-driven plan in [`docs/lambda/lambda-plan.md`](lambda-plan.md)
- [x] Place architecture and flow diagram images in [`docs/lambda/images/`](images/)
- [x] Place the first Lambda function code and unit tests in [`lambda/cv-skill-extractor/lambda_function.py`](../../lambda/cv-skill-extractor/lambda_function.py)
- [ ] Push to a feature branch (e.g., `docs/lambda-plan`), open a Pull Request, and have another team member review and merge before submitting
- [ ] Team leader opens **Team → Milestones → Lambda plan** on the course website and presses **Send** after the PR is merged
