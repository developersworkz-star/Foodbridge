from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Query, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import history_repo, listing_repo
from app.schemas.listing import ListingCreate

router = APIRouter(prefix="/api/listings", tags=["listings"])
ID = Path(pattern=r"^[A-Za-z0-9_\-]{1,100}$")


@router.post("", status_code=201)
@limiter.limit(get_settings().rate_limit_write)
def create_listing(request: Request, body: ListingCreate, background: BackgroundTasks,
                   user: CurrentUser = Depends(require_verified("donor"))):
    result = listing_repo.create_listing(user.uid, body)
    if body.lat is not None:        # matching needs a location; runs after the response is sent
        background.add_task(listing_repo.notify_matching_ngos, result["id"])
    background.add_task(history_repo.snapshot_listing, result["id"])   # context now; the outcome is added when it ends
    return result


@router.get("")
def browse_listings(
    user: CurrentUser = Depends(require_verified("ngo", "consumer", "admin")),
    q: Optional[str] = Query(default=None, max_length=80),
    category: Optional[str] = Query(default=None, max_length=30),
    free_only: bool = False,
    discounted_only: bool = False,
    max_price: Optional[float] = Query(default=None, ge=0),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    max_km: Optional[float] = Query(default=None, gt=0, le=200),
    sort: str = Query(default="expiry", pattern="^(expiry|distance)$"),
    limit: int = Query(default=30, ge=1, le=60),
):
    return listing_repo.browse(user.role, q=q, category=category, free_only=free_only,
                               discounted_only=discounted_only, max_price=max_price,
                               lat=lat, lng=lng, max_km=max_km, sort=sort, limit=limit)


@router.get("/recommended")
def recommended(user: CurrentUser = Depends(require_verified("ngo"))):
    """Listings ranked for this NGO by a transparent weighted score (not a trained ML model)."""
    return listing_repo.recommended_for_ngo(user.uid)


@router.post("/{listing_id}/cancel")
@limiter.limit(get_settings().rate_limit_write)
def cancel_listing(request: Request, background: BackgroundTasks, listing_id: str = ID, user: CurrentUser = Depends(require_verified("donor"))):
    result = listing_repo.cancel_listing(user.uid, listing_id)
    background.add_task(history_repo.finalize_listing, listing_id, {"servings": 1, "servings_reserved": 0}, "cancelled")
    return result
