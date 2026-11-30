"""Read listings from the two open formats sites publish for reuse: RSS/Atom feeds and
schema.org JobPosting data (JSON-LD). Lenient on purpose: real sites get details wrong."""
from __future__ import annotations

import json
import re
import xml.etree.ElementTree as ET
from typing import Any, Iterable, Optional
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup


# --- RSS / Atom -------------------------------------------------------------
def looks_like_feed(text: str, content_type: str = "") -> bool:
    ct = content_type.lower()
    if "rss" in ct or "atom" in ct:
        return True
    head = text.lstrip()[:500].lower()
    return head.startswith("<?xml") and ("<rss" in head or "<feed" in head) or head.startswith("<rss")


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def _child_text(el: ET.Element, *names: str) -> Optional[str]:
    for child in el:
        if _local(child.tag) in names and (child.text or "").strip():
            return child.text.strip()
    return None


def parse_feed(text: str) -> list[dict]:
    """Items of an RSS 2.0 or Atom feed: title, link, summary_html, published."""
    try:
        root = ET.fromstring(text.encode("utf-8") if isinstance(text, str) else text)
    except ET.ParseError as exc:
        raise ValueError(f"Not a valid RSS/Atom feed: {exc}") from exc

    items = []
    for el in root.iter():
        kind = _local(el.tag)
        if kind not in ("item", "entry"):
            continue
        link = _child_text(el, "link")
        if not link:  # Atom: <link href="..."/>
            for child in el:
                if _local(child.tag) == "link" and child.get("href") and child.get("rel", "alternate") == "alternate":
                    link = child.get("href")
                    break
        items.append({
            "title": _child_text(el, "title"),
            "link": link,
            "summary_html": _child_text(el, "description", "summary", "encoded", "content"),
            "published": _child_text(el, "pubdate", "published", "updated", "date"),
        })
    return [i for i in items if i["title"] and i["link"]]


# --- schema.org JobPosting (JSON-LD) ----------------------------------------
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def _lower_keys(value: Any) -> Any:
    """Some sites write "Title" instead of "title"; schema.org keys are case-sensitive, we aren't."""
    if isinstance(value, dict):
        return {k.lower() if isinstance(k, str) and not k.startswith("@") else k: _lower_keys(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_lower_keys(v) for v in value]
    return value


def _is_job_posting(obj: dict) -> bool:
    kind = obj.get("@type")
    kinds = kind if isinstance(kind, list) else [kind]
    return any(isinstance(k, str) and k.lower() == "jobposting" for k in kinds)


def _walk(obj: Any) -> Iterable[dict]:
    if isinstance(obj, list):
        for v in obj:
            yield from _walk(v)
    elif isinstance(obj, dict):
        yield obj
        if "@graph" in obj:
            yield from _walk(obj["@graph"])


def extract_job_postings(html: str) -> list[dict]:
    """Every JobPosting object in a page's <script type="application/ld+json"> blocks (keys lower-cased)."""
    soup = BeautifulSoup(html, "html.parser")
    found = []
    for script in soup.find_all("script", attrs={"type": re.compile(r"application/ld\+json", re.I)}):
        raw = script.string or script.get_text() or ""
        try:
            data = json.loads(raw, strict=False)  # tolerate raw newlines/tabs inside strings
        except json.JSONDecodeError:
            try:
                data = json.loads(_CONTROL.sub(" ", raw), strict=False)
            except json.JSONDecodeError:
                continue
        found += [_lower_keys(o) for o in _walk(data) if _is_job_posting(o)]
    return found


# --- links from a listing page to detail pages ------------------------------
def extract_links(html: str, base_url: str, pattern: str) -> list[str]:
    """Absolute same-site links whose path (and query) match `pattern`, in page order, without repeats."""
    regex = re.compile(pattern)
    base_host = urlsplit(base_url).netloc
    seen, links = set(), []
    for a in BeautifulSoup(html, "html.parser").find_all("a", href=True):
        url = urljoin(base_url, a["href"]).split("#", 1)[0]
        parts = urlsplit(url)
        if parts.netloc != base_host:
            continue
        target = parts.path + (f"?{parts.query}" if parts.query else "")
        if regex.search(target) and url not in seen:
            seen.add(url)
            links.append(url)
    return links
