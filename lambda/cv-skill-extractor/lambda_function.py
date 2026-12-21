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
    if "\\" in relative or "\x00" in relative or any(ord(ch) < 32 for ch in relative):
        raise CvError("invalid_key", "Object key contains disallowed path characters.")
    parts = [p for p in relative.split("/") if p]
    if any(seg in {".", ".."} or ".." in seg or seg != seg.strip() for seg in parts):
        raise CvError("invalid_key", "Object key contains disallowed path segments.")
    if len(parts) >= 2:
        user_id = parts[0]
        filename = parts[-1]
    elif len(parts) == 1:
        user_id = "unknown"
        filename = parts[0]
    else:
        raise CvError("invalid_key", "Object key does not include a filename.")
    upload_id = os.path.splitext(filename)[0] or "upload"
    if user_id in {".", ".."} or upload_id in {".", ".."}:
        raise CvError("invalid_key", "Object key contains disallowed path segments.")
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
            logger.info(
                "cv.callback_sent user_id=%s upload_id=%s status_code=%s",
                payload.get("user_id"),
                payload.get("upload_id"),
                resp.status,
            )
    except urllib.error.URLError as exc:
        logger.warning(
            "cv.callback_failed user_id=%s upload_id=%s reason=%s",
            payload.get("user_id"),
            payload.get("upload_id"),
            type(exc).__name__,
        )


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

    try:
        user_id, upload_id, filename = _parse_upload_key(key, INCOMING_PREFIX)
    except CvError as err:
        if DELETE_SOURCE_OBJECT:
            try:
                s3.delete_object(Bucket=bucket, Key=key)
            except Exception as exc:
                logger.warning("cv.delete_failed request_id=%s error_type=%s", request_id, type(exc).__name__)
        logger.warning("cv.rejected_invalid_key request_id=%s error_reason=%s", request_id, err.reason)
        return {
            "status": "rejected",
            "user_id": "invalid",
            "upload_id": "invalid",
            "output_key": "",
            "skills_count": 0,
            "error_reason": err.reason,
        }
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
                logger.warning(
                    "cv.delete_failed user_id=%s upload_id=%s error_type=%s",
                    user_id,
                    upload_id,
                    type(exc).__name__,
                )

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
