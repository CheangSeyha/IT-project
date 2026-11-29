"""Polite HTTP fetching for the crawler.

- Obeys robots.txt (RFC 9309): a missing robots.txt (4xx, or a normal web page instead of a
  rules file) allows everything; an unreachable one (5xx, network error) disallows everything.
- Waits at least `delay` seconds between requests to the same host (longer if robots.txt asks).
- Retries timeouts, 429 and 5xx with exponential backoff, honouring Retry-After.
- Refuses responses larger than `max_bytes`.
"""
from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Callable, Optional, Protocol
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

import requests

RETRY_STATUSES = {429, 500, 502, 503, 504}
MAX_RETRY_AFTER_SECONDS = 60


class FetchError(Exception):
    """A page could not be fetched (the message is shown to admins in the crawler log)."""


class RobotsDisallowed(FetchError):
    pass


@dataclass
class Page:
    url: str  # final URL after redirects
    status: int
    content_type: str
    text: str


class Fetcher(Protocol):
    def get(self, url: str) -> Page: ...


class OfflineFetcher:
    """Used when CRAWLER_OFFLINE is set (tests, CI): never touches the network."""

    def get(self, url: str) -> Page:
        raise FetchError("Network access is disabled (CRAWLER_OFFLINE is set)")


class _Rules:
    """robots.txt decision for one site."""

    def __init__(self, parser: Optional[RobotFileParser] = None, allow_all: bool = False):
        self.parser, self.allow_all = parser, allow_all

    def can_fetch(self, agent: str, url: str) -> bool:
        if self.allow_all:
            return True
        return self.parser.can_fetch(agent, url) if self.parser else False

    def crawl_delay(self, agent: str) -> Optional[float]:
        if not self.parser:
            return None
        delay = self.parser.crawl_delay(agent)
        return float(delay) if delay is not None else None


class PoliteFetcher:
    def __init__(
        self,
        user_agent: str,
        delay: float = 2.0,
        timeout: float = 20.0,
        max_retries: int = 3,
        max_bytes: int = 5_000_000,
        session: Optional[requests.Session] = None,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.user_agent, self.delay, self.timeout = user_agent, delay, timeout
        self.max_retries, self.max_bytes = max_retries, max_bytes
        self.session = session or requests.Session()
        self._sleep, self._clock = sleep, clock
        self._rules: dict[str, _Rules] = {}
        self._last_request: dict[str, float] = {}

    # --- robots.txt ---
    def _rules_for(self, url: str) -> _Rules:
        parts = urlsplit(url)
        origin = f"{parts.scheme}://{parts.netloc}"
        if origin not in self._rules:
            self._rules[origin] = self._load_rules(origin)
        return self._rules[origin]

    def _load_rules(self, origin: str) -> _Rules:
        try:
            self._wait(origin)
            r = self.session.get(f"{origin}/robots.txt", headers=self._headers(), timeout=self.timeout)
        except requests.RequestException:
            return _Rules(allow_all=False)  # unreachable: assume we may not crawl
        if r.status_code >= 500:
            return _Rules(allow_all=False)
        if r.status_code >= 400:
            return _Rules(allow_all=True)  # no robots.txt: no rules
        if "html" in r.headers.get("Content-Type", "").lower():
            return _Rules(allow_all=True)  # a normal web page, not a rules file
        parser = RobotFileParser()
        parser.parse(r.text.splitlines())
        return _Rules(parser=parser)

    def allowed(self, url: str) -> bool:
        return self._rules_for(url).can_fetch(self.user_agent, url)

    # --- politeness ---
    def _headers(self) -> dict:
        return {"User-Agent": self.user_agent, "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"}

    def _wait(self, url: str) -> None:
        host = urlsplit(url).netloc
        rules = self._rules.get(f"{urlsplit(url).scheme}://{host}")
        delay = max(self.delay, (rules.crawl_delay(self.user_agent) if rules else None) or 0)
        last = self._last_request.get(host)
        if last is not None:
            remaining = delay - (self._clock() - last)
            if remaining > 0:
                self._sleep(remaining)
        self._last_request[host] = self._clock()

    def _backoff(self, attempt: int, retry_after: Optional[str]) -> float:
        if retry_after and retry_after.strip().isdigit():
            return min(float(retry_after), MAX_RETRY_AFTER_SECONDS)
        return min(2 ** attempt, MAX_RETRY_AFTER_SECONDS)

    # --- fetching ---
    def get(self, url: str) -> Page:
        if urlsplit(url).scheme not in ("http", "https"):
            raise FetchError(f"Only http(s) URLs can be crawled: {url}")
        if not self.allowed(url):
            raise RobotsDisallowed(f"robots.txt does not allow crawling {url}")

        last_error = "no attempt made"
        for attempt in range(self.max_retries + 1):
            self._wait(url)
            try:
                r = self.session.get(url, headers=self._headers(), timeout=self.timeout, stream=True)
            except requests.RequestException as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                if attempt < self.max_retries:
                    self._sleep(self._backoff(attempt, None))
                continue
            try:
                if r.status_code in RETRY_STATUSES:
                    last_error = f"HTTP {r.status_code}"
                    if attempt < self.max_retries:
                        self._sleep(self._backoff(attempt, r.headers.get("Retry-After")))
                    continue
                if r.status_code >= 400:
                    raise FetchError(f"HTTP {r.status_code} for {url}")
                body = bytearray()
                for chunk in r.iter_content(64 * 1024):
                    body.extend(chunk)
                    if len(body) > self.max_bytes:
                        raise FetchError(f"Response larger than {self.max_bytes} bytes: {url}")
                encoding = r.encoding or r.apparent_encoding or "utf-8"
                return Page(
                    url=r.url,
                    status=r.status_code,
                    content_type=r.headers.get("Content-Type", ""),
                    text=bytes(body).decode(encoding, errors="replace"),
                )
            finally:
                r.close()
        raise FetchError(f"Gave up on {url} after {self.max_retries + 1} attempts ({last_error})")
