from datetime import datetime, timedelta

import pytest
import requests

from app.models.opportunity import LocationType, OpportunityCategory, WorkFormat
from app.models.scraper import ScraperSource, ScraperStatus
from app.services.crawler.fetcher import BlockedHost, FetchError, PoliteFetcher, RobotsDisallowed, is_public_ip
from app.services.crawler.normalize import (
    SourceConfig, dedupe_key, deadline_from_text, from_feed_item, from_job_posting, guess_category, html_to_text, parse_date,
)
from app.services.crawler.parsers import extract_job_postings, extract_links, looks_like_feed, parse_feed
from app.services.crawler.runner import CrawlError, crawl, validate_source_settings
from app.services.crawler.scheduler import is_due, parse_interval
from tests.crawler_fakes import ATOM, JOB_PAGE, LISTING_PAGE, RSS, FakeWeb, job_page

JOBS = SourceConfig(id=1, name="Example Jobs", target_url="https://jobs.example/list", category="job",
                    location_type="local", parser="jsonld", detail_link_pattern=r"^/job/[^/]+/\d+$")
FEED = SourceConfig(id=2, name="Example Scholarships", target_url="https://scholarships.example/feed/",
                    category="scholarship", location_type="international", parser="rss")


# --- feeds ---
def test_parse_rss():
    items = parse_feed(RSS)
    assert [i["title"] for i in items] == [
        "Erasmus Mundus Joint Master Scholarship 2027", "Summer Internship at the Example Institute",
        "Data Science Bootcamp for Young Women"]
    assert items[0]["link"] == "https://scholarships.example/erasmus-2027"
    assert "Fully funded" in items[0]["summary_html"]


def test_parse_atom():
    [item] = parse_feed(ATOM)
    assert item["title"] == "Global Leaders Fellowship" and item["link"] == "https://atom.example/fellowship"


def test_parse_feed_rejects_garbage():
    with pytest.raises(ValueError, match="Not a valid RSS/Atom feed"):
        parse_feed("<html><body>not a feed")


@pytest.mark.parametrize("text,ctype,expected", [
    (RSS, "application/xml", True),
    ("anything", "application/rss+xml; charset=UTF-8", True),
    (ATOM, "", True),
    (JOB_PAGE, "text/html", False),
])
def test_looks_like_feed(text, ctype, expected):
    assert looks_like_feed(text, ctype) is expected


# --- JobPosting ---
def test_extract_job_posting_tolerates_real_world_quirks():
    [job] = extract_job_postings(JOB_PAGE)
    assert job["title"] == "Junior Python Developer"  # "Title" lower-cased
    assert "FastAPI" in job["description"]  # raw newline inside the string accepted


def test_extract_job_posting_from_graph_ignores_other_types():
    [job] = extract_job_postings(job_page("Accountant"))
    assert job["title"] == "Accountant"


def test_extract_job_postings_skips_broken_json():
    assert extract_job_postings('<script type="application/ld+json">{not json</script>') == []


def test_from_job_posting_maps_every_field():
    [job] = extract_job_postings(JOB_PAGE)
    item = from_job_posting(job, "https://jobs.example/job/junior-python-developer/101", JOBS)
    assert item.title == "Junior Python Developer" and item.organization == "Example Tech Co., Ltd"
    assert item.location_type == LocationType.LOCAL and item.country == "Cambodia" and item.province_city == "Phnom Penh"
    assert item.deadline == datetime(2027, 1, 24, 9, 53, 39)
    assert item.skills == "Python, FastAPI, SQL"
    assert item.salary_or_funding == "USD 600 - 900 / month"
    assert item.description.startswith("Build APIs with") and "<" not in item.description
    assert item.category == OpportunityCategory.JOB and item.source_name == "Example Jobs"


def test_job_outside_cambodia_is_international():
    [job] = extract_job_postings(job_page("Remote Engineer", country="Singapore"))
    item = from_job_posting(job, "https://jobs.example/x", JOBS)
    assert item.location_type == LocationType.INTERNATIONAL and item.country == "Singapore"


def test_remote_job():
    item = from_job_posting({"title": "Writer", "joblocationtype": "TELECOMMUTE"}, "https://x.example/1", JOBS)
    assert item.work_format == WorkFormat.REMOTE and item.organization == "Example Jobs"


def test_job_without_title_is_skipped():
    assert from_job_posting({"description": "no title"}, "https://x.example", JOBS) is None


def test_feed_item_mapping():
    item = from_feed_item(parse_feed(RSS)[0], FEED)
    assert item.category == OpportunityCategory.SCHOLARSHIP
    assert item.location_type == LocationType.INTERNATIONAL and item.country == "Various"
    assert item.description == "Fully funded master's programme in Europe."


# --- helpers ---
@pytest.mark.parametrize("raw,expected", [
    ("2027-01-31", datetime(2027, 1, 31)),
    ("2027-01-31T10:00:00Z", datetime(2027, 1, 31, 10)),
    ("2027-01-31T17:00:00+07:00", datetime(2027, 1, 31, 10)),
    ("Mon, 23 Nov 2026 08:00:00 +0000", datetime(2026, 11, 23, 8)),
    ("1/24/2027 9:53:39 PM", datetime(2027, 1, 24, 21, 53, 39)),
    ("12/05/2026", datetime(2026, 12, 5)),
    ("not a date", None),
    (None, None),
])
def test_parse_date(raw, expected):
    assert parse_date(raw) == expected


def test_html_to_text_keeps_inline_words_together_and_blocks_apart():
    assert html_to_text("<p>One <b>bold</b> line</p><ul><li>a</li><li>b</li></ul>Tail<br>end") == "One bold line\na\nb\nTail\nend"


def test_html_to_text_handles_double_escaped_markup():
    assert html_to_text("&lt;p&gt;Hello &amp;bull; world&lt;/p&gt;") == "Hello • world"
    assert html_to_text(None) == ""


@pytest.mark.parametrize("title,default,expected", [
    ("Chevening Scholarship 2027", "job", OpportunityCategory.JOB),  # job boards keep jobs as jobs
    ("Finance Intern (Summer)", "job", OpportunityCategory.INTERNSHIP),
    ("Training Officer", "job", OpportunityCategory.JOB),
    ("Internal Auditor", "job", OpportunityCategory.JOB),
    ("Erasmus Fellowship", "upskilling", OpportunityCategory.SCHOLARSHIP),
    ("AI Bootcamp", "scholarship", OpportunityCategory.UPSKILLING),
    ("Anything", "scholarship", OpportunityCategory.SCHOLARSHIP),
    ("Anything", "not-a-category", OpportunityCategory.JOB),
])
def test_guess_category(title, default, expected):
    assert guess_category(title, default) == expected


def test_dedupe_key_ignores_case_and_punctuation():
    assert dedupe_key("Junior Python Developer!", "Example Tech Co., Ltd") == dedupe_key("junior  python developer", "EXAMPLE TECH CO LTD")
    assert dedupe_key("Junior Python Developer", "A") != dedupe_key("Senior Python Developer", "A")


def test_extract_links_same_site_matching_and_unique():
    links = extract_links(LISTING_PAGE, "https://jobs.example/list", r"^/job/[^/]+/\d+$")
    assert links == ["https://jobs.example/job/junior-python-developer/101",
                     "https://jobs.example/job/accountant/102", "https://jobs.example/job/broken-page/103"]


# --- crawl() ---
def test_crawl_listing_page_follows_detail_links_and_reports_broken_pages():
    web = FakeWeb()
    web.add(JOBS.target_url, LISTING_PAGE)
    web.add("https://jobs.example/job/junior-python-developer/101", JOB_PAGE)
    web.add("https://jobs.example/job/accountant/102", job_page("Accountant"))
    web.add("https://jobs.example/job/broken-page/103", "<html>no data</html>")
    result = crawl(JOBS, web)
    assert [l.title for l in result.listings] == ["Junior Python Developer", "Accountant"]
    assert result.page_errors == ["No JobPosting data on https://jobs.example/job/broken-page/103"]


def test_crawl_respects_max_items():
    web = FakeWeb()
    web.add(JOBS.target_url, LISTING_PAGE)
    web.add("https://jobs.example/job/junior-python-developer/101", JOB_PAGE)
    cfg = SourceConfig(**{**JOBS.__dict__, "max_items": 1})
    assert len(crawl(cfg, web).listings) == 1
    assert len(web.requested) == 2  # the list page and one detail page, nothing more


def test_crawl_feed():
    web = FakeWeb()
    web.add(FEED.target_url, RSS, "application/rss+xml")
    assert len(crawl(FEED, web).listings) == 3


def test_crawl_page_with_nothing_usable_is_an_error():
    web = FakeWeb()
    web.add(JOBS.target_url, "<html><body>JavaScript app</body></html>")
    with pytest.raises(CrawlError, match="No RSS/Atom items or schema.org JobPosting data"):
        crawl(JOBS, web)


@pytest.mark.parametrize("args,message", [
    (("ftp://x", "auto", None, 20), "http"),
    (("https://x", "magic", None, 20), "Parser"),
    (("https://x", "jsonld", "([", 20), "regular expression"),
    (("https://x", "jsonld", None, 0), "between 1 and 100"),
])
def test_validate_source_settings(args, message):
    with pytest.raises(ValueError, match=message):
        validate_source_settings(*args)


# --- PoliteFetcher against a fake HTTP session ---
class FakeResponse:
    def __init__(self, status=200, text="", headers=None, url=""):
        self.status_code, self.text, self.url = status, text, url
        self.headers = headers or {"Content-Type": "text/html"}
        self.encoding, self.apparent_encoding = "utf-8", "utf-8"

    def iter_content(self, size):
        data = self.text.encode()
        for i in range(0, len(data), size):
            yield data[i:i + size]

    def close(self):
        pass


class FakeSession:
    def __init__(self, routes):
        self.routes, self.calls = routes, []

    def get(self, url, headers=None, timeout=None, stream=False, allow_redirects=True):
        assert allow_redirects is False, "the fetcher must follow redirects itself"
        self.calls.append((url, headers["User-Agent"]))
        route = self.routes.get(url)
        if callable(route):
            return route()
        if isinstance(route, list):
            route = route.pop(0)
        if isinstance(route, Exception):
            raise route
        if route is None:
            return FakeResponse(404, url=url)
        route.url = route.url or url
        return route


class FakeClock:
    def __init__(self):
        self.now, self.slept = 0.0, []

    def sleep(self, s):
        self.slept.append(round(s, 2))
        self.now += s

    def __call__(self):
        return self.now


PUBLIC_DNS = {"site.example": ["93.184.216.34"], "other.example": ["93.184.216.35"]}


def fake_resolve(host):
    if host not in PUBLIC_DNS and host not in INTERNAL_DNS:
        raise OSError("unknown host")
    return PUBLIC_DNS.get(host) or INTERNAL_DNS[host]


INTERNAL_DNS = {"intranet.example": ["10.0.0.5"], "sneaky.example": ["93.184.216.36", "127.0.0.1"]}


def fetcher(routes, **kw):
    clock = FakeClock()
    kw.setdefault("resolve", fake_resolve)
    f = PoliteFetcher("TestBot/1.0", session=FakeSession(routes), sleep=clock.sleep, clock=clock, **kw)
    return f, clock


ROBOTS = "https://site.example/robots.txt"
PAGE = "https://site.example/jobs"


def test_robots_disallow_is_obeyed():
    f, _ = fetcher({ROBOTS: FakeResponse(text="User-agent: *\nDisallow: /jobs", headers={"Content-Type": "text/plain"})})
    with pytest.raises(RobotsDisallowed):
        f.get(PAGE)


@pytest.mark.parametrize("robots", [
    None,  # 404: no robots.txt
    FakeResponse(200, "<!DOCTYPE html><html>a normal page</html>", {"Content-Type": "text/html"}),  # like JobNet
])
def test_missing_robots_allows(robots):
    f, _ = fetcher({ROBOTS: robots, PAGE: FakeResponse(text="ok")})
    assert f.get(PAGE).text == "ok"


@pytest.mark.parametrize("robots", [FakeResponse(503), requests.ConnectionError("down")])
def test_unreachable_robots_disallows(robots):
    f, _ = fetcher({ROBOTS: robots, PAGE: FakeResponse(text="ok")})
    with pytest.raises(RobotsDisallowed):
        f.get(PAGE)


def test_identifies_itself_and_waits_between_requests():
    f, clock = fetcher({ROBOTS: None, PAGE: lambda: FakeResponse(text="ok", url=PAGE)}, delay=2.0)
    f.get(PAGE)
    f.get(PAGE)
    assert all(agent == "TestBot/1.0" for _, agent in f.session.calls)
    assert clock.slept == [2.0, 2.0]  # robots → page → page, each 2 s apart


def test_robots_crawl_delay_is_honoured():
    robots = FakeResponse(text="User-agent: *\nCrawl-delay: 5", headers={"Content-Type": "text/plain"})
    f, clock = fetcher({ROBOTS: robots, PAGE: lambda: FakeResponse(text="ok", url=PAGE)}, delay=1.0)
    f.get(PAGE)
    f.get(PAGE)
    assert clock.slept[-1] == 5.0


def test_retries_with_backoff_and_retry_after():
    responses = [FakeResponse(503), FakeResponse(429, headers={"Retry-After": "7"}), FakeResponse(text="finally")]
    f, clock = fetcher({ROBOTS: None, PAGE: responses}, delay=0, max_retries=3)
    assert f.get(PAGE).text == "finally"
    assert clock.slept == [1, 7]  # 2**0 backoff, then Retry-After


def test_gives_up_after_max_retries():
    f, _ = fetcher({ROBOTS: None, PAGE: lambda: FakeResponse(500)}, delay=0, max_retries=2)
    with pytest.raises(FetchError, match="Gave up .* after 3 attempts"):
        f.get(PAGE)


def test_404_is_not_retried():
    f, _ = fetcher({ROBOTS: None}, delay=0)
    with pytest.raises(FetchError, match="HTTP 404"):
        f.get(PAGE)
    assert [u for u, _ in f.session.calls].count(PAGE) == 1


def test_refuses_huge_responses():
    f, _ = fetcher({ROBOTS: None, PAGE: FakeResponse(text="x" * 2000)}, delay=0, max_bytes=1000)
    with pytest.raises(FetchError, match="larger than 1000 bytes"):
        f.get(PAGE)


def test_only_http_urls():
    f, _ = fetcher({})
    with pytest.raises(FetchError, match="Only http"):
        f.get("file:///etc/passwd")


# --- SSRF guard ---
@pytest.mark.parametrize("address,public", [
    ("93.184.216.34", True), ("2606:2800:220:1::1", True),
    ("127.0.0.1", False), ("10.1.2.3", False), ("172.16.0.1", False), ("192.168.1.1", False),
    ("169.254.169.254", False), ("0.0.0.0", False), ("::1", False), ("fd00::1", False),
    ("::ffff:127.0.0.1", False), ("224.0.0.1", False),
])
def test_is_public_ip(address, public):
    assert is_public_ip(address) is public


@pytest.mark.parametrize("url", [
    "http://127.0.0.1/admin", "http://localhost.test/", "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/", "https://intranet.example/jobs", "https://sneaky.example/jobs",
])
def test_refuses_non_public_hosts(url):
    resolve = lambda h: ["127.0.0.1"] if h == "localhost.test" else fake_resolve(h)
    f, _ = fetcher({}, resolve=resolve)
    with pytest.raises(BlockedHost):
        f.get(url)
    assert f.session.calls == []  # nothing was sent


def test_redirect_to_internal_host_is_blocked():
    redirect = FakeResponse(302, headers={"Location": "http://169.254.169.254/latest/meta-data/"})
    f, _ = fetcher({ROBOTS: None, PAGE: redirect}, delay=0)
    with pytest.raises(BlockedHost):
        f.get(PAGE)
    assert all("169.254" not in u for u, _ in f.session.calls)


def test_redirect_is_followed_and_robots_checked_again():
    other_robots = "https://other.example/robots.txt"
    target = "https://other.example/jobs/1"
    routes = {
        ROBOTS: None,
        PAGE: FakeResponse(301, headers={"Location": target}),
        other_robots: FakeResponse(text="User-agent: *\nDisallow: /jobs", headers={"Content-Type": "text/plain"}),
    }
    f, _ = fetcher(routes, delay=0)
    with pytest.raises(RobotsDisallowed):
        f.get(PAGE)

    routes[other_robots] = None
    routes[target] = FakeResponse(text="moved here")
    f, _ = fetcher(routes, delay=0)
    page = f.get(PAGE)
    assert (page.text, page.url) == ("moved here", target)


def test_redirect_loop_gives_up():
    loop = lambda: FakeResponse(302, headers={"Location": PAGE})
    f, _ = fetcher({ROBOTS: None, PAGE: loop}, delay=0)
    with pytest.raises(FetchError, match="Too many redirects"):
        f.get(PAGE)


# --- scheduler ---
@pytest.mark.parametrize("text,expected", [
    ("Every 6 hours", timedelta(hours=6)),
    ("every 1 hour", timedelta(hours=1)),
    ("Daily", timedelta(days=1)),
    ("Weekly", timedelta(weeks=1)),
    ("Every 2 days", timedelta(days=2)),
    ("Every 1 minute", timedelta(minutes=15)),  # floor: never hammer a site
    ("Manual", None),
    ("", None),
])
def test_parse_interval(text, expected):
    assert parse_interval(text) == expected


# SR-01 (test plan: docs/testing/scheduled-retrieval-test-plan.md)
def test_is_due():
    now = datetime(2026, 12, 1, 12)
    src = ScraperSource(schedule_interval="Every 6 hours", schedule_mode="scheduled", status=ScraperStatus.ACTIVE,
                        last_run_at=now - timedelta(hours=7))
    assert is_due(src, now)
    src.last_run_at = now - timedelta(hours=1)
    assert not is_due(src, now)
    src.last_run_at = None
    assert is_due(src, now)
    src.status = ScraperStatus.PAUSED
    assert not is_due(src, now)
    src.status = ScraperStatus.ERROR  # a failing source keeps trying on its schedule
    assert is_due(src, now)
    src.schedule_mode = "manual"  # the admin chose manual: never run by the scheduler, whatever the interval
    assert not is_due(src, now)
    src.schedule_mode, src.schedule_interval = "scheduled", "Manual"  # unreadable interval: never runs
    assert not is_due(src, now)


@pytest.mark.parametrize("text,expected", [
    ("Deadline: January 16, 2027 Applications for the programme are open", datetime(2027, 1, 16)),
    ("Application deadline: 3rd March 2027.", datetime(2027, 3, 3)),
    ("Applications close on Feb. 28, 2027", datetime(2027, 2, 28)),
    ("Closing date - 2027-04-30", datetime(2027, 4, 30)),
    ("Deadline: Unspecified Applications are open", None),
    ("Posted on January 16, 2027", None),  # a date that isn't a deadline
])
def test_deadline_from_text(text, expected):
    assert deadline_from_text(text) == expected


def test_feed_item_takes_its_deadline_from_the_text():
    item = from_feed_item({"title": "Leaders Fellowship 2027", "link": "https://x.example/f",
                           "summary_html": "<p>Deadline: January 15, 2027</p><p>Apply now.</p>"}, FEED)
    assert item.deadline == datetime(2027, 1, 15)
