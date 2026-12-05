"""Turn feed items and JobPosting data into OpportunityHub listings."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Optional
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from app.models.opportunity import LocationType, OpportunityCategory, WorkFormat

MAX_DESCRIPTION_CHARS = 5000
CAMBODIA_NAMES = {"cambodia", "kh", "khm", "kingdom of cambodia"}


@dataclass
class SourceConfig:
    """Plain copy of a ScraperSource, safe to use outside the database session (crawls run in a thread)."""
    id: int
    name: str
    target_url: str
    category: str
    location_type: str
    parser: str = "auto"
    detail_link_pattern: Optional[str] = None
    max_items: int = 20


@dataclass
class Listing:
    title: str
    organization: str
    category: OpportunityCategory
    location_type: LocationType
    source_url: str
    source_name: str
    description: str
    scraper_source_id: Optional[int] = None
    country: str = "Cambodia"
    province_city: Optional[str] = None
    work_format: WorkFormat = WorkFormat.ON_SITE
    deadline: Optional[datetime] = None
    skills: Optional[str] = None
    salary_or_funding: Optional[str] = None
    education_level: Optional[str] = None
    extra: dict = field(default_factory=dict)

    def columns(self) -> dict:
        return {k: v for k, v in self.__dict__.items() if k != "extra"}


# --- small helpers ------------------------------------------------------------
BLOCK_TAGS = ["p", "div", "li", "ul", "ol", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "blockquote"]


def _text_of(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for br in soup.find_all("br"):
        br.replace_with("\n")
    for tag in soup.find_all(BLOCK_TAGS):
        tag.insert_after("\n")  # blocks start new lines; inline tags like <b> don't
    return soup.get_text()


def html_to_text(html: Optional[str]) -> str:
    """Readable plain text from HTML (handles double-escaped markup like "&lt;p&gt;")."""
    if not html:
        return ""
    text = _text_of(html)
    if "<" in text and ">" in text:  # markup that was escaped once more
        text = _text_of(text)
    lines = [re.sub(r"[ \t ]+", " ", line).strip() for line in text.splitlines()]
    text = "\n".join(line for line in lines if line)
    return text[:MAX_DESCRIPTION_CHARS]


DATE_FORMATS = ("%m/%d/%Y %I:%M:%S %p", "%m/%d/%Y %H:%M:%S", "%m/%d/%Y", "%Y-%m-%d", "%d %B %Y", "%B %d, %Y")


def parse_date(value: Any) -> Optional[datetime]:
    """ISO 8601, RFC 2822 (RSS), or the US month/day/year some job boards use. Naive UTC."""
    if not value or not isinstance(value, str):
        return None
    s = value.strip()
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        dt = None
    if dt is None:
        try:
            dt = parsedate_to_datetime(s)
        except (TypeError, ValueError, IndexError):
            dt = None
    if dt is None:
        for fmt in DATE_FORMATS:
            try:
                dt = datetime.strptime(s, fmt)
                break
            except ValueError:
                continue
    if dt is None:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


_MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
_DEADLINE_IN_TEXT = re.compile(
    r"(?:deadline|closing date|apply by|applications? close[sd]?(?: on)?)\s*[:\-]?\s*"
    rf"((?:{_MONTH}\s+\d{{1,2}}(?:st|nd|rd|th)?,?\s+\d{{4}})|(?:\d{{1,2}}(?:st|nd|rd|th)?\s+{_MONTH},?\s+\d{{4}})|(?:\d{{4}}-\d{{2}}-\d{{2}}))",
    re.I,
)


def deadline_from_text(text: str) -> Optional[datetime]:
    """A deadline stated in prose, e.g. "Deadline: January 16, 2027" (feeds have no deadline field)."""
    m = _DEADLINE_IN_TEXT.search(text or "")
    if not m:
        return None
    raw = re.sub(r"(\d)(st|nd|rd|th)", r"\1", m.group(1), flags=re.I).replace(",", "").replace(".", "")
    for fmt in ("%B %d %Y", "%b %d %Y", "%d %B %Y", "%d %b %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw.title() if fmt != "%Y-%m-%d" else raw, fmt)
        except ValueError:
            continue
    return None


CATEGORY_WORDS = [
    (OpportunityCategory.SCHOLARSHIP, ("scholarship", "fellowship", "bursary", "grant", "phd position", "master's program")),
    (OpportunityCategory.INTERNSHIP, ("internship", "intern ", "intern,", "trainee", "apprentice")),
    (OpportunityCategory.UPSKILLING, ("bootcamp", "course", "training", "workshop", "summer school", "certificate program", "academy")),
]


def guess_category(title: str, default: str) -> OpportunityCategory:
    t = f" {title.lower()} "
    for category, words in CATEGORY_WORDS:
        # On a job board, "Training Officer" or "Grant Manager" is still a job: only internships stand out.
        if default == OpportunityCategory.JOB.value and category != OpportunityCategory.INTERNSHIP:
            continue
        if any(w in t for w in words):
            return category
    try:
        return OpportunityCategory(default)
    except ValueError:
        return OpportunityCategory.JOB


def dedupe_key(title: str, organization: str) -> str:
    """Same listing from two sources: same words in title and organization, ignoring case/punctuation."""
    def norm(s: str) -> str:
        s = unicodedata.normalize("NFKC", s or "").lower()
        return " ".join(re.findall(r"\w+", s))
    return f"{norm(title)}|{norm(organization)}"


def _text(value: Any) -> Optional[str]:
    if isinstance(value, str):
        return value.strip() or None
    if isinstance(value, dict):
        return _text(value.get("name") or value.get("value"))
    if isinstance(value, list) and value:
        return _text(value[0])
    return None


def _first(value: Any) -> Any:
    return value[0] if isinstance(value, list) and value else value


# --- converters -----------------------------------------------------------------
def from_job_posting(job: dict, page_url: str, source: SourceConfig) -> Optional[Listing]:
    title = _text(job.get("title"))
    if not title:
        return None
    organization = _text(job.get("hiringorganization")) or _text(job.get("identifier")) or source.name

    place = _first(job.get("joblocation")) or {}
    address = place.get("address", {}) if isinstance(place, dict) else {}
    if isinstance(address, str):
        address = {"addresslocality": address}
    country = _text(address.get("addresscountry"))
    city = _text(address.get("addresslocality")) or _text(address.get("addressregion"))
    remote = "telecommute" in str(job.get("joblocationtype", "")).lower()

    if country:
        local = country.lower() in CAMBODIA_NAMES
    else:
        local = source.location_type == LocationType.LOCAL.value
    country_name = "Cambodia" if local else (country or "Various")

    url = job.get("url")
    url = urljoin(page_url, url) if isinstance(url, str) and url.strip() else page_url

    skills = job.get("skills")
    if isinstance(skills, list):
        skills = ", ".join(s for s in (_text(x) for x in skills) if s)

    salary = None
    base = job.get("basesalary")
    if isinstance(base, dict):
        value = base.get("value", {})
        currency = base.get("currency") or ""
        if isinstance(value, dict):
            low, high, unit = value.get("minvalue"), value.get("maxvalue"), value.get("unittext")
            amount = f"{low} - {high}" if low and high else str(low or high or value.get("value") or "")
            salary = " ".join(p for p in [currency, amount, f"/ {unit.lower()}" if unit else ""] if p).strip() or None

    education = job.get("educationrequirements")
    education = _text(education.get("credentialcategory")) if isinstance(education, dict) else _text(education)

    return Listing(
        title=title[:300],
        organization=organization[:300],
        category=guess_category(title, source.category),
        location_type=LocationType.LOCAL if local else LocationType.INTERNATIONAL,
        country=country_name,
        province_city=city,
        work_format=WorkFormat.REMOTE if remote else WorkFormat.ON_SITE,
        description=(description := html_to_text(_text(job.get("description"))) or title),
        deadline=parse_date(job.get("validthrough")) or deadline_from_text(description),
        skills=skills if isinstance(skills, str) and skills.strip() else None,
        salary_or_funding=salary,
        education_level=education,
        source_url=url,
        source_name=source.name,
        scraper_source_id=source.id,
        extra={"date_posted": parse_date(job.get("dateposted"))},
    )


def from_feed_item(item: dict, source: SourceConfig) -> Optional[Listing]:
    title = (item.get("title") or "").strip()
    link = (item.get("link") or "").strip()
    if not title or not link:
        return None
    local = source.location_type == LocationType.LOCAL.value
    return Listing(
        title=html_to_text(title)[:300],
        organization=source.name,  # feeds rarely name the offering organisation
        category=guess_category(title, source.category),
        location_type=LocationType.LOCAL if local else LocationType.INTERNATIONAL,
        country="Cambodia" if local else "Various",
        description=(description := html_to_text(item.get("summary_html")) or title),
        deadline=deadline_from_text(description),
        source_url=urljoin(source.target_url, link),
        source_name=source.name,
        scraper_source_id=source.id,
        extra={"date_posted": parse_date(item.get("published"))},
    )
