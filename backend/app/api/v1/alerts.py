"""Admin: send the new-listing email alerts now, instead of waiting for the background check."""
from dataclasses import asdict

from fastapi import APIRouter, Depends

from app.api.v1.auth import require_role
from app.core.database import async_session_maker
from app.models.user import User, UserRole
from app.services.alerts import send_due_alerts

router = APIRouter()


@router.post("/run")
async def run_alerts_now(_: User = Depends(require_role([UserRole.ADMIN]))):
    """Email every student whose alert is due and who has new matching listings."""
    return asdict(await send_due_alerts(async_session_maker))
