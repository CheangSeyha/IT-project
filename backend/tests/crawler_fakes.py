"""Hand-written web pages for crawler tests (no real site content, no network)."""
from app.services.crawler.fetcher import FetchError, Page


class FakeWeb:
    """A Fetcher that serves pages from a dict and records what was requested."""

    def __init__(self):
        self.pages: dict[str, Page | Exception] = {}
        self.requested: list[str] = []

    def add(self, url: str, text: str, content_type: str = "text/html; charset=utf-8", final_url: str | None = None):
        self.pages[url] = Page(url=final_url or url, status=200, content_type=content_type, text=text)

    def fail(self, url: str, message: str = "HTTP 404"):
        self.pages[url] = FetchError(f"{message} for {url}")

    def get(self, url: str) -> Page:
        self.requested.append(url)
        page = self.pages.get(url)
        if page is None:
            raise FetchError(f"HTTP 404 for {url}")
        if isinstance(page, Exception):
            raise page
        return page


RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>Example Scholarships</title>
  <item>
    <title>Erasmus Mundus Joint Master Scholarship 2027</title>
    <link>https://scholarships.example/erasmus-2027</link>
    <description><![CDATA[<p>Fully funded <b>master's</b> programme in Europe.</p>]]></description>
    <pubDate>Mon, 23 Nov 2026 08:00:00 +0000</pubDate>
  </item>
  <item>
    <title>Summer Internship at the Example Institute</title>
    <link>https://scholarships.example/internship</link>
    <description>Paid internship for students.</description>
  </item>
  <item>
    <title>Data Science Bootcamp for Young Women</title>
    <link>https://scholarships.example/bootcamp</link>
    <description>Free 8-week course.</description>
  </item>
</channel>
</rss>"""

ATOM = """<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Example Atom</title>
  <entry>
    <title>Global Leaders Fellowship</title>
    <link rel="alternate" href="https://atom.example/fellowship"/>
    <summary>A one-year fellowship.</summary>
    <updated>2026-11-20T10:00:00Z</updated>
  </entry>
</feed>"""

# JobNet-style quirks on purpose: capitalised keys, a raw newline inside a string, US dates.
JOB_PAGE = """<html><head><script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "JobPosting",
  "Title": "Junior Python Developer",
  "Description": "<p>Build APIs with <b>FastAPI</b>.
Work with a friendly team.</p>",
  "datePosted": "11/26/2026 9:53:39 AM",
  "validThrough": "1/24/2027 9:53:39 AM",
  "hiringOrganization": {"@type": "Organization", "name": "Example Tech Co., Ltd"},
  "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress",
      "addressLocality": "Phnom Penh", "addressCountry": "Cambodia"}},
  "skills": ["Python", "FastAPI", "SQL"],
  "baseSalary": {"@type": "MonetaryAmount", "currency": "USD",
      "value": {"@type": "QuantitativeValue", "minValue": 600, "maxValue": 900, "unitText": "MONTH"}}
}
</script></head><body><h1>Junior Python Developer</h1></body></html>"""


def job_page(title: str, org: str = "Example Tech Co., Ltd", country: str = "Cambodia") -> str:
    return f"""<html><head><script type="application/ld+json">
{{"@context": "https://schema.org", "@graph": [
  {{"@type": "WebPage", "name": "ignore me"}},
  {{"@type": "JobPosting", "title": "{title}", "description": "Details for {title}",
    "hiringOrganization": {{"name": "{org}"}}, "validThrough": "2027-02-01",
    "jobLocation": {{"address": {{"addressCountry": "{country}", "addressLocality": "Siem Reap"}}}}}}
]}}
</script></head><body></body></html>"""


LISTING_PAGE = """<html><body>
  <a href="/job/junior-python-developer/101">Junior Python Developer</a>
  <a href="/job/junior-python-developer/101">(same link twice)</a>
  <a href="/job/accountant/102">Accountant</a>
  <a href="/job/broken-page/103">Broken</a>
  <a href="/login?redirect=/jobs">Login</a>
  <a href="https://elsewhere.example/job/x/1">Other site</a>
</body></html>"""
