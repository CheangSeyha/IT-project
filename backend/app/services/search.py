"""Typo-tolerant keyword search with Meilisearch, kept in sync with the database.

The database stays the source of truth. Meilisearch only answers one question: "which listings
match these words, best first?", with typo tolerance ("pyhton" finds Python). Every other filter,
the category counts and the pages are still worked out in SQL (app/api/v1/opportunities.py).

Keyword search falls back to the database's ILIKE matching when Meilisearch is
- turned off (MEILI_URL is empty, the default, e.g. in the tests),
- still building its index after a start, or
- not answering (then it is skipped for DOWN_SECONDS, so the catalogue does not wait on it).

Keeping it in sync:
- every commit that adds, changes or deletes a listing (API, crawler, seed, anything using the
  ORM) sends those listings to Meilisearch right after the commit (`_after_commit` below);
- every start rebuilds the whole index from the database, to repair anything missed while
  Meilisearch was down; admins can also rebuild it with POST /api/v1/search/reindex.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Iterable, Optional

import httpx
from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.opportunity import Opportunity

log = logging.getLogger(__name__)

# Fields people search in, most important first (Meilisearch ranks a match in `title` above one in `description`).
SEARCHABLE = ["title", "organization", "skills", "field_of_study", "description", "province_city", "country", "source_name"]
MAX_HITS = 1000  # Meilisearch's default pagination.maxTotalHits: the most results one search can return
BATCH_SIZE = 500
DOWN_SECONDS = 30.0


class SearchUnavailable(Exception):
    """Meilisearch did not answer, or answered with an error."""


def to_document(opp: Opportunity) -> dict:
    return {
        "id": opp.id,
        "title": opp.title,
        "organization": opp.organization,
        "category": opp.category.value if opp.category else None,
        "skills": opp.skills,
        "field_of_study": opp.field_of_study,
        "description": opp.description,
        "province_city": opp.province_city,
        "country": opp.country,
        "source_name": opp.source_name,
    }


class MeiliSearch:
    def __init__(self, url: str, api_key: str = "", index: str = "opportunities", timeout: float = 2.0,
                 transport: Optional[httpx.AsyncBaseTransport] = None):
        self.index = index
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        self._client = httpx.AsyncClient(base_url=url.rstrip("/"), headers=headers, timeout=timeout, transport=transport)
        self.ready = False  # True after the first full rebuild; until then searches use the database
        self.rebuilding = False
        self._changed_while_rebuilding: set[int] = set()
        self._down_until = 0.0

    async def close(self) -> None:
        await self._client.aclose()

    # --- HTTP ------------------------------------------------------------------------------
    async def _request(self, method: str, path: str, missing_ok: bool = False, **kwargs):
        try:
            res = await self._client.request(method, path, **kwargs)
        except httpx.HTTPError as exc:
            raise SearchUnavailable(f"{method} {path}: {type(exc).__name__}: {exc}") from exc
        if missing_ok and res.status_code == 404:
            return None
        if res.status_code >= 400:
            raise SearchUnavailable(f"{method} {path}: HTTP {res.status_code} {res.text[:300]}")
        return res.json() if res.content else {}

    async def _wait(self, task: dict, timeout: float = 120.0) -> None:
        """Meilisearch applies writes in the background; wait until this one is done."""
        uid = task["taskUid"]
        give_up = time.monotonic() + timeout
        while True:
            info = await self._request("GET", f"/tasks/{uid}")
            if info["status"] == "succeeded":
                return
            if info["status"] in ("failed", "canceled"):
                raise SearchUnavailable(f"Meilisearch task {uid} {info['status']}: {info.get('error')}")
            if time.monotonic() > give_up:
                raise SearchUnavailable(f"Meilisearch task {uid} still {info['status']} after {timeout:.0f}s")
            await asyncio.sleep(0.05)

    # --- reading ----------------------------------------------------------------------------
    @property
    def usable(self) -> bool:
        return self.ready and time.monotonic() >= self._down_until

    async def search_ids(self, q: str) -> list[int]:
        """Ids of the listings matching `q`, best match first."""
        try:
            data = await self._request(
                "POST", f"/indexes/{self.index}/search",
                json={"q": q, "limit": MAX_HITS, "attributesToRetrieve": ["id"]},
            )
        except SearchUnavailable:
            self._down_until = time.monotonic() + DOWN_SECONDS
            raise
        return [hit["id"] for hit in data["hits"]]

    async def status(self) -> dict:
        health = await self._request("GET", "/health")
        stats = await self._request("GET", f"/indexes/{self.index}/stats", missing_ok=True)
        return {"healthy": health.get("status") == "available",
                "documents": stats["numberOfDocuments"] if stats else 0}

    # --- writing ----------------------------------------------------------------------------
    async def upsert(self, docs: list[dict]) -> None:
        if docs:
            await self._request("POST", f"/indexes/{self.index}/documents", params={"primaryKey": "id"}, json=docs)

    async def delete(self, ids: Iterable[int]) -> None:
        ids = list(ids)
        if ids:
            await self._request("POST", f"/indexes/{self.index}/documents/delete-batch", json=ids)

    async def _create_index(self, uid: str) -> None:
        if await self._request("GET", f"/indexes/{uid}", missing_ok=True) is None:
            await self._wait(await self._request("POST", "/indexes", json={"uid": uid, "primaryKey": "id"}))

    async def _drop_index(self, uid: str) -> None:
        if await self._request("GET", f"/indexes/{uid}", missing_ok=True) is not None:
            await self._wait(await self._request("DELETE", f"/indexes/{uid}"))

    async def rebuild(self, docs: list[dict]) -> None:
        """Fill a new index, then swap it in, so searches never see a half-built index."""
        tmp = f"{self.index}_rebuild"
        await self._drop_index(tmp)  # left over from a rebuild that stopped half-way
        await self._create_index(tmp)
        await self._wait(await self._request("PATCH", f"/indexes/{tmp}/settings", json={
            "searchableAttributes": SEARCHABLE,
            "typoTolerance": {"enabled": True},
        }))
        for start in range(0, len(docs), BATCH_SIZE):
            await self._wait(await self._request(
                "POST", f"/indexes/{tmp}/documents", params={"primaryKey": "id"}, json=docs[start:start + BATCH_SIZE]
            ))
        await self._create_index(self.index)  # swapping needs both indexes to exist
        await self._wait(await self._request("POST", "/swap-indexes", json=[{"indexes": [self.index, tmp]}]))
        await self._drop_index(tmp)  # now holds the old index
        self.ready = True
        self._down_until = 0.0


# --- the shared instance ---------------------------------------------------------------------
_search: Optional[MeiliSearch] = None
_configured = False


def get_search() -> Optional[MeiliSearch]:
    """The Meilisearch client, or None when MEILI_URL is not set."""
    global _search, _configured
    if not _configured:
        _configured = True
        if settings.MEILI_URL:
            _search = MeiliSearch(settings.MEILI_URL, settings.MEILI_MASTER_KEY, settings.MEILI_INDEX,
                                  settings.MEILI_TIMEOUT_SECONDS)
    return _search


def set_search(search: Optional[MeiliSearch]) -> None:
    """Use this client instead of the one from the settings (tests pass a fake one)."""
    global _search, _configured
    _search, _configured = search, True


async def keyword_ids(q: str) -> Optional[list[int]]:
    """Ranked ids matching `q`, or None when the database should do the keyword search instead."""
    search = get_search()
    if search is None or not search.usable:
        return None
    try:
        return await search.search_ids(q)
    except SearchUnavailable as exc:
        log.warning("Meilisearch search failed, using the database for %ss: %s", DOWN_SECONDS, exc)
        return None


async def sync_listings(ids: Iterable[int], session_maker=None) -> None:
    """Make Meilisearch match the database for these listings: send the ones that exist, remove the rest."""
    search = get_search()
    ids = set(ids)
    if search is None or not ids:
        return
    if search.rebuilding:
        search._changed_while_rebuilding |= ids  # sent again after the new index is swapped in
    if session_maker is None:
        from app.core.database import async_session_maker as session_maker
    async with session_maker() as db:
        rows = (await db.execute(select(Opportunity).where(Opportunity.id.in_(ids)))).scalars().all()
    try:
        await search.upsert([to_document(o) for o in rows])
        await search.delete(ids - {o.id for o in rows})
    except SearchUnavailable as exc:
        log.warning("Could not update Meilisearch for listings %s (the next rebuild will): %s", sorted(ids), exc)


async def rebuild_index(session_maker=None) -> int:
    """Rebuild the whole index from the database. Returns the number of listings indexed."""
    search = get_search()
    if search is None:
        raise SearchUnavailable("Meilisearch is turned off (MEILI_URL is empty)")
    if session_maker is None:
        from app.core.database import async_session_maker as session_maker
    search.rebuilding = True
    try:
        async with session_maker() as db:
            docs = [to_document(o) for o in (await db.execute(select(Opportunity))).scalars().all()]
        await search.rebuild(docs)
    finally:
        search.rebuilding = False
        changed, search._changed_while_rebuilding = search._changed_while_rebuilding, set()
    if changed:
        await sync_listings(changed, session_maker)
    return len(docs)


async def rebuild_on_start(attempts: int = 10) -> None:
    """Start-up: rebuild the index, waiting for Meilisearch if it starts after the backend."""
    delay = 2.0
    for attempt in range(1, attempts + 1):
        try:
            count = await rebuild_index()
            log.info("Meilisearch index '%s' rebuilt with %d listings", get_search().index, count)
            return
        except SearchUnavailable as exc:
            if attempt == attempts:
                log.error("Meilisearch index not built, keyword search uses the database: %s", exc)
                return
            log.warning("Meilisearch not ready (attempt %d/%d), retrying in %.0fs: %s", attempt, attempts, delay, exc)
            await asyncio.sleep(delay)
            delay = min(delay * 2, 30.0)


# --- keep the index in sync with every commit ---------------------------------------------------
_pending: set[asyncio.Task] = set()
INFO_KEY = "search_sync_ids"


@event.listens_for(Session, "after_flush")
def _collect_changed_listings(session: Session, flush_context) -> None:
    if get_search() is None:
        return
    changed = session.info.setdefault(INFO_KEY, set())
    for obj in (*session.new, *session.dirty, *session.deleted):
        if isinstance(obj, Opportunity) and obj.id is not None:
            changed.add(obj.id)


@event.listens_for(Session, "after_commit")
def _after_commit(session: Session) -> None:
    ids = session.info.pop(INFO_KEY, None)
    if not ids:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return  # not inside the server (e.g. a script); the next rebuild picks it up
    task = loop.create_task(sync_listings(ids))
    _pending.add(task)
    task.add_done_callback(_pending.discard)


@event.listens_for(Session, "after_rollback")
def _after_rollback(session: Session) -> None:
    session.info.pop(INFO_KEY, None)


async def wait_for_sync() -> None:
    """Wait until the updates started by earlier commits are sent (used by tests)."""
    while True:
        # Only tasks still running: a finished task leaves _pending one loop turn later, and
        # gathering finished tasks returns without giving the loop that turn (an endless loop).
        running = [t for t in _pending if not t.done()]
        if not running:
            return
        await asyncio.wait(running)
