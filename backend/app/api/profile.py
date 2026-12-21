from fastapi import APIRouter, Depends, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_role
from app.repositories import profile_repo
from app.schemas.profile import LocationUpdate

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.put("/location")
@limiter.limit(get_settings().rate_limit_write)
def update_location(request: Request, body: LocationUpdate, user: CurrentUser = Depends(require_role("donor", "ngo", "volunteer"))):
    return profile_repo.set_location(user.uid, user.role, body)
