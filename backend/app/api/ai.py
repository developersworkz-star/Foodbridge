from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.firebase_admin import get_db
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import ai_repo, ngo_repo
from app.schemas.history import DemandRequest, RiskRequest, SurplusRequest
from app.services import ai_inference, matching, weather
from app.utils.errors import DomainError

router = APIRouter(prefix="/api/ai", tags=["ai"])


class RecommendRequest(BaseModel):
    listing_id: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_\-]+$")
    limit: int = Field(default=5, ge=1, le=10)


@router.post("/recommend-ngos")
def recommend_ngos(body: RecommendRequest, user: CurrentUser = Depends(require_verified("donor"))):
    snap = get_db().collection("food_listings").document(body.listing_id).get()
    listing = snap.to_dict() if snap.exists else None
    if not listing or listing.get("donor_id") != user.uid:
        raise DomainError(404, "That listing doesn't exist.")
    now = datetime.now(timezone.utc)
    if listing["expiry_time"] <= now:
        raise DomainError(409, "This listing has expired.")
    results = matching.rank_ngos(listing, ngo_repo.load_approved_ngos(), now=now,
                                 committed_by_ngo=ngo_repo.committed_kg_by_ngo(), limit=body.limit,
                                 tz=get_settings().local_timezone)
    return {
        "listing_id": body.listing_id,
        "method": "weighted_scoring",          # honesty label: this is not a trained ML model
        "is_trained_model": False,
        "weights": matching.WEIGHTS,
        "note": "Distances use rounded locations (about 1 km accuracy).",
        "results": results,
    }


@router.post("/predict-surplus")
def predict_surplus(body: SurplusRequest, user: CurrentUser = Depends(require_verified("donor"))):
    """How many meals will probably be left over, and a cautious number to list. Uses YOUR recorded days + weather."""
    prof = ai_repo.business_profile(user.uid)
    target = body.date or ai_repo.local_today()
    geo = prof["geo"] or {}
    w = weather.fetch(geo.get("lat"), geo.get("lng"), [target]).get(target)
    return ai_inference.predict_surplus(
        restaurant_type=prof["type"], food_category=body.food_category, meals_prepared=body.meals_prepared, target_date=target,
        history=ai_repo.restaurant_history(user.uid), weather=w)


@router.post("/predict-demand")
def predict_demand(body: DemandRequest, user: CurrentUser = Depends(require_verified("ngo", "donor", "admin"))):
    """Expected requested servings per category for the next few days in a location (defaults to your city)."""
    loc = ai_repo.org_location(user.uid, user.role) if user.role != "admin" else {"city": None, "geo": None}
    place = body.location or loc["city"]
    if not place:
        raise DomainError(400, "Add your city in your organisation profile (or enter a location) to see a demand outlook.")
    start = ai_repo.local_today()
    geo = loc["geo"] or {}
    wx = weather.fetch(geo.get("lat"), geo.get("lng"), [start + timedelta(days=k) for k in range(body.days)])
    return ai_inference.predict_demand(location_id=place, categories=body.categories, start=start, days=body.days,
                                       history=ai_repo.demand_rows(place), weather_by_date=wx)


@router.post("/predict-waste-risk")
def predict_waste_risk(body: RiskRequest, user: CurrentUser = Depends(require_verified("donor"))):
    """Low / medium / high chance this listing goes unclaimed. Transparent RULE-BASED score, not machine learning."""
    snap = get_db().collection("food_listings").document(body.listing_id).get()
    listing = snap.to_dict() if snap.exists else None
    if not listing or listing.get("donor_id") != user.uid:
        raise DomainError(404, "That listing doesn't exist.")
    if listing["status"] not in ("available", "reserved") or listing["expiry_time"] <= datetime.now(timezone.utc):
        raise DomainError(409, "This listing is no longer live.")
    inputs = ai_repo.risk_inputs(body.listing_id, listing)
    return {"listing_id": body.listing_id, "inputs": inputs, **ai_inference.predict_waste_risk(inputs)}


@router.get("/model-status")
def model_status(user: CurrentUser = Depends(require_verified("donor", "ngo", "consumer", "volunteer", "admin"))):
    """What each model is, when it was trained, on what kind of data, and how well it did."""
    return {"models": ai_inference.model_status()}
