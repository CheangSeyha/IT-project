"""Real crawler: polite fetching, RSS/Atom + schema.org JobPosting parsing, dedup, scheduling."""
from functools import lru_cache

from app.core.config import settings
from app.services.crawler.fetcher import Fetcher, OfflineFetcher, PoliteFetcher


@lru_cache(maxsize=1)
def _shared_fetcher() -> PoliteFetcher:
    # One instance, so robots.txt and per-site delays are shared across runs.
    return PoliteFetcher(
        user_agent=settings.CRAWLER_USER_AGENT,
        delay=settings.CRAWLER_DELAY_SECONDS,
        timeout=settings.CRAWLER_TIMEOUT_SECONDS,
        max_retries=settings.CRAWLER_MAX_RETRIES,
        max_bytes=settings.CRAWLER_MAX_BYTES,
    )


def get_fetcher() -> Fetcher:
    """FastAPI dependency (tests override it with a fake web)."""
    return OfflineFetcher() if settings.CRAWLER_OFFLINE else _shared_fetcher()
