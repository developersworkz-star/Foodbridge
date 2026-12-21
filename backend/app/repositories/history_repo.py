"""Collects REAL, validated records for retraining. Each record says what was recorded vs fetched (estimated)."""
import logging
from datetime import datetime, timezone

from firebase_admin import firestore as fs

from app.core.firebase_admin import get_db
from app.repositories import ai_repo
from app.schemas.history import RestaurantDay
from app.services import weather

log = logging.getLogger(__name__)


def record_restaurant_day(uid: str, body: RestaurantDay) -> dict:
    db = get_db()
    prof = ai_repo.business_profile(uid)
    geo = prof["geo"] or {}
    w = weather.fetch(geo.get("lat"), geo.get("lng"), [body.date]).get(body.date) or {}
    ref = db.collection("restaurant_history").document(f"{uid}_{body.date.isoformat()}")
    existed = ref.get().exists
    doc = {
        "owner_id": uid, "restaurant_id": uid, "restaurant_type": prof["type"], "date": body.date.isoformat(),
        "day_of_week": body.date.weekday(), "food_category": body.food_category,
        "meals_prepared": body.meals_prepared, "meals_sold": body.meals_sold, "meals_donated": body.meals_donated,
        "meals_discounted": body.meals_discounted, "meals_expired": body.meals_expired,
        "surplus_meals": body.meals_prepared - body.meals_sold,
        "temp_c": w.get("temp_c"), "rainfall_mm": w.get("rainfall_mm"), "humidity_pct": None,
        "recorded_fields": ["meals_prepared", "meals_sold", "meals_donated", "meals_discounted", "meals_expired", "food_category"],
        "estimated_fields": [k for k in ("temp_c", "rainfall_mm") if w.get(k) is not None],   # fetched from Open-Meteo, not recorded by the donor
        "weather_source": "open-meteo" if w else None,
        "source": "real", "validated": True, "updated_at": fs.SERVER_TIMESTAMP,
    }
    if not existed:
        doc["created_at"] = fs.SERVER_TIMESTAMP
    ref.set(doc, merge=True)
    return {"id": ref.id, "updated": existed, "weather_attached": bool(w)}


def demand_row(user_id: str, role: str, listing: dict, servings: int) -> dict:
    """Written inside the request transaction. `validated` only when we know where the demand came from."""
    from app.repositories.ai_repo import local_today
    city = listing.get("city")
    return {
        "owner_id": user_id, "requester_role": role, "location_id": city, "food_category": listing["category"],
        "date": local_today().isoformat(), "requested_servings": servings, "fulfilled_servings": 0,
        "source": "real", "validated": bool(city), "created_at": fs.SERVER_TIMESTAMP,
    }


def snapshot_listing(listing_id: str) -> None:
    """Background task after publishing: store the risk-relevant context now; the OUTCOME is added when the listing ends."""
    try:
        db = get_db()
        snap = db.collection("food_listings").document(listing_id).get()
        if not snap.exists:
            return
        l = snap.to_dict()
        inputs = ai_repo.risk_inputs(listing_id, l)
        db.collection("food_listing_history").document(listing_id).set({
            **inputs, "owner_id": l["donor_id"], "listing_id": listing_id, "city": l.get("city"),
            "listed_at": l.get("created_at"), "expiry_time": l["expiry_time"], "servings": l["servings"],
            "outcome": None, "unclaimed_fraction": None, "source": "real", "validated": False,   # becomes True once the outcome is known
            "created_at": fs.SERVER_TIMESTAMP}, merge=True)
    except Exception:
        log.exception("listing snapshot failed (ignored)")


def finalize_listing(listing_id: str, listing: dict, ended_as: str) -> None:
    """Record how it ended. Cancelled listings aren't valid labels (the donor withdrew them)."""
    try:
        servings, reserved = int(listing["servings"]), int(listing.get("servings_reserved", 0))
        if ended_as == "cancelled":
            outcome, frac, ok = "cancelled", None, False
        else:
            frac = round(1 - reserved / servings, 3) if servings else None
            outcome = "fully_claimed" if reserved >= servings else "partially_claimed" if reserved > 0 else "unclaimed"
            ok = True
        get_db().collection("food_listing_history").document(listing_id).set({
            "outcome": outcome, "servings_reserved": reserved, "unclaimed_fraction": frac, "validated": ok,
            "finalized_at": datetime.now(timezone.utc)}, merge=True)
    except Exception:
        log.exception("listing finalize failed (ignored)")
