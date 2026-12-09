"""Small in-memory sliding-window counters for abuse limits (failed logins, anonymous views).

In-memory means per process: with several workers or replicas each keeps its own counts, so the
real limit is N times higher. That is fine for this project's single instance; move the counters to
Redis or the database before scaling out.
"""
from __future__ import annotations

import threading
import time
from collections import deque
from typing import Callable, Hashable

from fastapi import Request


class SlidingWindow:
    """At most `limit` events per key within `window` seconds."""

    def __init__(self, limit: int, window: float, max_keys: int = 50_000, clock: Callable[[], float] = time.monotonic):
        self.limit, self.window, self.max_keys, self._clock = limit, window, max_keys, clock
        self._events: dict[Hashable, deque[float]] = {}
        self._lock = threading.Lock()

    def _recent(self, key: Hashable, now: float) -> deque[float]:
        events = self._events.get(key)
        if events is None:
            return deque()
        while events and events[0] <= now - self.window:
            events.popleft()
        if not events:
            del self._events[key]
        return events

    def blocked(self, key: Hashable) -> bool:
        with self._lock:
            return len(self._recent(key, self._clock())) >= self.limit

    def retry_after(self, key: Hashable) -> int:
        """Seconds until one more event is allowed (0 if allowed now)."""
        with self._lock:
            now = self._clock()
            events = self._recent(key, now)
            if len(events) < self.limit:
                return 0
            return max(1, int(events[0] + self.window - now) + 1)

    def hit(self, key: Hashable) -> None:
        with self._lock:
            now = self._clock()
            events = self._recent(key, now)
            if not events:
                if len(self._events) >= self.max_keys:
                    # Memory bound: forget the key with the oldest last event.
                    oldest = min(self._events, key=lambda k: self._events[k][-1])
                    del self._events[oldest]
                self._events[key] = events
            events.append(now)

    def reset(self, key: Hashable) -> None:
        with self._lock:
            self._events.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._events.clear()


def client_ip(request: Request) -> str:
    # Behind a reverse proxy, run uvicorn with --proxy-headers so this is the real client address.
    return request.client.host if request.client else "unknown"


# Failed logins: per account from one address, and per address across all accounts.
LOGIN_FAILURES_PER_ACCOUNT = SlidingWindow(limit=5, window=15 * 60)
LOGIN_FAILURES_PER_IP = SlidingWindow(limit=30, window=15 * 60)

# Anonymous listing views: once per address and listing per 30 minutes (the same window as
# signed-in users, see VIEW_DEDUPE_MINUTES), and at most 120 counted views per address per hour.
ANON_VIEWS_PER_LISTING = SlidingWindow(limit=1, window=30 * 60)
ANON_VIEWS_PER_IP = SlidingWindow(limit=120, window=60 * 60)

# Sign-up and email codes. The real guard on code guessing is the attempts column in the
# database (EMAIL_CODE_MAX_ATTEMPTS per code); these windows only slow down floods.
REGISTER_PER_IP = SlidingWindow(limit=20, window=60 * 60)
VERIFY_FAILURES_PER_IP = SlidingWindow(limit=30, window=15 * 60)
RESEND_PER_USER = SlidingWindow(limit=5, window=60 * 60)

# CV uploads: parsing a PDF costs CPU, so cap it per user.
CV_UPLOADS_PER_USER = SlidingWindow(limit=10, window=60 * 60)

ALL = (
    LOGIN_FAILURES_PER_ACCOUNT, LOGIN_FAILURES_PER_IP, ANON_VIEWS_PER_LISTING, ANON_VIEWS_PER_IP,
    REGISTER_PER_IP, VERIFY_FAILURES_PER_IP, RESEND_PER_USER, CV_UPLOADS_PER_USER,
)


def reset_all() -> None:
    """Forget every counter (tests)."""
    for window in ALL:
        window.clear()
