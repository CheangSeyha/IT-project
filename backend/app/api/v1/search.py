"""Admin view of the Meilisearch index. Searching itself is GET /api/v1/opportunities?q=..."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import require_role
from app.core.database import get_db
from app.models.opportunity import Opportunity
from app.models.user import User, UserRole
from app.services.search import SearchUnavailable, get_search, rebuild_index

router = APIRouter()


@router.get("/status")
async def search_status(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    """Is keyword search typo-tolerant right now, and does the index hold every listing?"""
    listings = (await db.execute(select(func.count(Opportunity.id)))).scalar_one()
    search = get_search()
    out = {"enabled": search is not None, "ready": False, "healthy": False, "documents": None,
           "database_listings": listings, "engine": "database", "error": None}
    if search is None:
        return out
    out["ready"] = search.ready
    try:
        out.update(await search.status())
    except SearchUnavailable as exc:
        out["error"] = str(exc)
    out["engine"] = "meilisearch" if search.usable and out["healthy"] else "database"
    return out


@router.post("/reindex")
async def reindex(current_user: User = Depends(require_role([UserRole.ADMIN]))):
    """Rebuild the index from the database now (it is also rebuilt at every start)."""
    if get_search() is None:
        raise HTTPException(status_code=503, detail="Meilisearch is turned off (MEILI_URL is empty)")
    try:
        count = await rebuild_index()
    except SearchUnavailable as exc:
        raise HTTPException(status_code=503, detail=f"Meilisearch is not available: {exc}")
    return {"message": f"Search index rebuilt with {count} listings", "documents": count}
