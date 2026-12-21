from fastapi import APIRouter, Depends, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import history_repo
from app.schemas.history import RestaurantDay

router = APIRouter(prefix="/api/history", tags=["history"])


@router.post("/restaurant-day", status_code=201)
@limiter.limit(get_settings().rate_limit_write)
def record_day(request: Request, body: RestaurantDay, user: CurrentUser = Depends(require_verified("donor"))):
    """Record one day's real numbers (prepared, sold, donated, discounted, expired). Recording the same date again updates it."""
    return history_repo.record_restaurant_day(user.uid, body)
