"""Polite HTTP fetching for the crawler.

- Obeys robots.txt (RFC 9309): a missing robots.txt (4xx, or a normal web page instead of a
  rules file) allows everything; an unreachable one (5xx, network error) disallows everything.
- Waits at least `delay` seconds between requests to the same host (longer if robots.txt asks).
- Retries timeouts, 429 and 5xx with exponential backoff, honouring Retry-After.
- Refuses responses larger than `max_bytes`.
- Only talks to public hosts: every URL, including each redirect hop, must resolve to public
  IP addresses (no localhost, private networks or cloud metadata), so an admin-entered URL or
  a hostile redirect cannot reach internal services (SSRF). Redirects are followed by hand,
  at most MAX_REDIRECTS, and robots.txt is checked again for every hop.
"""
from __future__ import annotations

import ipaddress
import socket
import time
from dataclasses import dataclass
from typing import Callable, Optional, Protocol
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import requests

RETRY_STATUSES = {429, 500, 502, 503, 504}
MAX_RETRY_AFTER_SECONDS = 60
REDIRECT_STATUSES = {301, 302, 303, 307, 308}
MAX_REDIRECTS = 5
LOCAL_HOSTNAMES = {"localhost", "localhost.localdomain"}


class FetchError(Exception):
    """A page could not be fetched (the message is shown to admins in the crawler log)."""


class RobotsDisallowed(FetchError):
    pass


class BlockedHost(FetchError):
    """The URL points at a non-public address (localhost, private network, metadata service...)."""


def resolve_host(host: str) -> list[str]:
    """Every IP address the host name resolves to."""
    infos = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    return sorted({info[4][0] for info in infos})


def is_public_ip(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])  # drop an IPv6 zone id
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return ip.is_global and not ip.is_multicast


def validate_public_http_url(
    url: str,
    resolve: Callable[[str], list[str]] = resolve_host,
) -> list[str]:
    """Ensure an http(s) URL targets a public internet host (blocks SSRF to loopback/private IPs)."""
    parts = urlsplit(url.strip())
    if parts.scheme.lower() not in ("http", "https"):
        raise ValueError(f"Only http(s) URLs are allowed: {url}")
    host = parts.hostname
    if not host:
        raise ValueError(f"URL has no host: {url}")
    normalized_host = host.rstrip(".").lower()
    if normalized_host in LOCAL_HOSTNAMES or normalized_host.endswith((".localhost", ".local", ".internal")):
        raise BlockedHost(f"Refusing to access {url}: {host} is not a public internet address")
    try:
        addresses = [host] if _is_ip_literal(host) else resolve(host)
    except (OSError, UnicodeError) as exc:
        raise FetchError(f"Cannot resolve {host}: {exc}") from exc
    if not addresses or not all(is_public_ip(a) for a in addresses):
        raise BlockedHost(f"Refusing to access {url}: {host} is not a public internet address")
    return addresses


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
        resolve: Callable[[str], list[str]] = resolve_host,
    ):
        self.user_agent, self.delay, self.timeout = user_agent, delay, timeout
        self.max_retries, self.max_bytes = max_retries, max_bytes
        self.session = session or requests.Session()
        self._sleep, self._clock, self._resolve = sleep, clock, resolve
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
        url = f"{origin}/robots.txt"
        try:
            for _ in range(MAX_REDIRECTS + 1):
                self._check_url(url)
                self._wait(url)
                r = self.session.get(url, headers=self._headers(), timeout=self.timeout, allow_redirects=False)
                location = r.headers.get("Location") if r.status_code in REDIRECT_STATUSES else None
                if not location:
                    break
                url = urljoin(url, location)
            else:
                return _Rules(allow_all=False)  # redirect loop: treat as unreachable
        except BlockedHost:
            return _Rules(allow_all=False)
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

    # --- SSRF guard ---
    def _check_url(self, url: str) -> None:
        """Raise unless the URL is http(s) and its host resolves only to public addresses."""
        try:
            validate_public_http_url(url, resolve=self._resolve)
        except ValueError as exc:
            raise FetchError(str(exc)) from exc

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
        for _ in range(MAX_REDIRECTS + 1):
            self._check_url(url)
            if not self.allowed(url):
                raise RobotsDisallowed(f"robots.txt does not allow crawling {url}")
            r = self._request(url)
            try:
                if r.status_code in REDIRECT_STATUSES:
                    location = r.headers.get("Location")
                    if not location:
                        raise FetchError(f"HTTP {r.status_code} without a Location header for {url}")
                    url = urljoin(url, location)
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
                    url=url,
                    status=r.status_code,
                    content_type=r.headers.get("Content-Type", ""),
                    text=bytes(body).decode(encoding, errors="replace"),
                )
            finally:
                r.close()
        raise FetchError(f"Too many redirects (more than {MAX_REDIRECTS}) starting from {url}")

    def _request(self, url: str):
        """One URL, no redirects followed, retrying timeouts / 429 / 5xx. Returns an open response."""
        last_error = "no attempt made"
        for attempt in range(self.max_retries + 1):
            self._wait(url)
            try:
                r = self.session.get(url, headers=self._headers(), timeout=self.timeout, stream=True, allow_redirects=False)
            except requests.RequestException as exc:
                last_error = f"{type(exc).__name__}: {exc}"
                if attempt < self.max_retries:
                    self._sleep(self._backoff(attempt, None))
                continue
            if r.status_code in RETRY_STATUSES:
                last_error = f"HTTP {r.status_code}"
                retry_after = r.headers.get("Retry-After")
                r.close()
                if attempt < self.max_retries:
                    self._sleep(self._backoff(attempt, retry_after))
                continue
            return r
        raise FetchError(f"Gave up on {url} after {self.max_retries + 1} attempts ({last_error})")


def _is_ip_literal(host: str) -> bool:
    try:
        ipaddress.ip_address(host.split("%")[0])
        return True
    except ValueError:
        return False
