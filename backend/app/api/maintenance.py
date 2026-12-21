import secrets

from fastapi import APIRouter, Header, HTTPException

from app.core.config import get_settings
from app.repositories import maintenance_repo

router = APIRouter(prefix="/api/maintenance", tags=["maintenance"])


@router.post("/sweep")
def sweep(x_cron_secret: str = Header(default="")):
    """Expire listings and send 'expiring soon' alerts. Call every ~15 min (see .github/workflows/expiry-sweep.yml)."""
    expected = get_settings().cron_secret
    if not expected:
        raise HTTPException(503, "Sweep is disabled. Set CRON_SECRET to enable it.")
    if not secrets.compare_digest(x_cron_secret, expected):
        raise HTTPException(403, "Forbidden.")
    return maintenance_repo.sweep()
