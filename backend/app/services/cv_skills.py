"""Read a CV PDF in memory and suggest the skills it mentions. Design: docs/flow/student-verify-cv-design.md (B).

Plain keyword matching against a known vocabulary, so every suggestion can be explained:
the curated BASE_SKILLS below, the matching groups in services/matching.py, and the skills
that listings ask for. The student confirms suggestions before they reach the profile.
"""
from __future__ import annotations

import io
import logging
import re
import time
import unicodedata
from typing import Iterable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.services.matching import RELATED_SKILLS, _skills

logger = logging.getLogger(__name__)

MAX_SUGGESTIONS = 40
MIN_TEXT_CHARS = 20  # less than this is a scan or an empty page, not a CV

# Canonical spelling wins: a CV that says "postgresql" is stored as "PostgreSQL".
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

# Other spellings that clearly mean one skill. Keep this list short and unambiguous.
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

# Too short or too common to find in free text without false hits ("go to school", "IT department").
NEVER_MATCH = {"go", "it", "r", "c", "ai", "ui", "ux", "qa", "ml", "bi", "english"}

_VOCAB_TTL_SECONDS = 600
_listing_terms: tuple[float, list[str]] = (0.0, [])


class CvError(Exception):
    def __init__(self, reason: str, detail: str):
        super().__init__(detail)
        self.reason = reason
        self.detail = detail


# --- PDF -> text ---------------------------------------------------------------------------
def extract_text(data: bytes) -> tuple[str, int]:
    """Text of the first CV_MAX_PAGES pages, capped at CV_MAX_TEXT_CHARS. Raises CvError."""
    if not data.startswith(b"%PDF-"):
        raise CvError("not_pdf", "The file must be a PDF.")
    try:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise CvError("encrypted", "Password-protected PDFs are not supported. Remove the password and upload again.")
        page_count = len(reader.pages)
        if page_count == 0:
            raise CvError("parse_error", "We could not read this PDF. Try saving it again as a PDF.")
        parts, size = [], 0
        for page in reader.pages[: settings.CV_MAX_PAGES]:
            chunk = page.extract_text() or ""
            parts.append(chunk)
            size += len(chunk)
            if size >= settings.CV_MAX_TEXT_CHARS:
                break
    except CvError:
        raise
    except Exception:  # pypdf raises many kinds of errors on broken files; all mean "unreadable"
        raise CvError("parse_error", "We could not read this PDF. Try saving it again as a PDF.")

    text = "\n".join(parts)[: settings.CV_MAX_TEXT_CHARS]
    if len(text.strip()) < MIN_TEXT_CHARS:
        raise CvError(
            "no_text",
            "We found no text in this PDF. Scanned PDFs are not supported: upload a PDF made from Word or Google Docs.",
        )
    return text, page_count


# --- text -> skills ------------------------------------------------------------------------
def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text)  # "ﬁ" -> "fi", full-width letters -> normal
    text = re.sub(r"-\s*\n\s*", "", text)  # a word hyphenated across a line break
    return re.sub(r"\s+", " ", text).casefold()


def _vocabulary(extra_terms: Iterable[str]) -> dict[str, str]:
    """lower-case spelling -> canonical spelling. Earlier sources win."""
    vocab: dict[str, str] = {}
    related = sorted({term for group in RELATED_SKILLS for term in group})
    for term in [*BASE_SKILLS, *related, *extra_terms]:
        key = re.sub(r"\s+", " ", term.strip()).casefold()
        if len(key) >= 2 and key not in NEVER_MATCH and key not in vocab:
            vocab[key] = term.strip()
    for alias, canonical in ALIASES.items():
        vocab.setdefault(alias, canonical)
    return vocab


def find_skills(text: str, extra_terms: Iterable[str] = ()) -> list[str]:
    """Known skills named in the text: whole words only ("Java" is not found inside "JavaScript")."""
    vocab = _vocabulary(extra_terms)
    # Longest first, so "javascript" wins over "java" at the same spot.
    alternation = "|".join(re.escape(term) for term in sorted(vocab, key=len, reverse=True))
    pattern = re.compile(rf"(?<![\w+#.])({alternation})(?![\w+#])")
    found = {vocab[m.group(1)] for m in pattern.finditer(_normalize(text))}
    return sorted(found, key=str.lower)[:MAX_SUGGESTIONS]


async def listing_skill_terms(db: AsyncSession) -> list[str]:
    """Distinct skills that listings ask for, cached for a few minutes."""
    global _listing_terms
    loaded_at, terms = _listing_terms
    if time.monotonic() - loaded_at < _VOCAB_TTL_SECONDS and terms:
        return terms
    from app.models.opportunity import Opportunity

    rows = (await db.execute(select(Opportunity.skills).where(Opportunity.skills.isnot(None)))).scalars().all()
    seen: dict[str, str] = {}
    for raw in rows:
        for skill in _skills(raw):
            seen.setdefault(skill.casefold(), skill)
    terms = sorted(seen.values(), key=str.lower)
    _listing_terms = (time.monotonic(), terms)
    return terms
