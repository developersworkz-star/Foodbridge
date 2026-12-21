"""Reads from Firestore for the AI endpoints: the donor's recorded days, demand history, NGO context for risk."""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from google.cloud.firestore_v1.base_query import FieldFilter

from app.core.config import get_settings
from app.core.firebase_admin import get_db
from app.repositories import ngo_repo
from app.services import matching
from app.utils.geo import distance_between


def local_today() -> date:
    return datetime.now(ZoneInfo(get_settings().local_timezone)).date()


def _iso_cutoff(days: int) -> str:
    return (local_today() - timedelta(days=days)).isoformat()


def business_profile(uid: str) -> dict:
    db = get_db()
    ref = db.collection("businesses").document(uid)
    biz = ref.get().to_dict() or {}
    priv = ref.collection("private").document("details").get().to_dict() or {}
    return {"type": biz.get("type") or "restaurant", "geo": biz.get("geo_public"), "city": priv.get("city")}


def org_location(uid: str, role: str) -> dict:
    db = get_db()
    ref = db.collection("ngos" if role == "ngo" else "businesses").document(uid)
    pub = ref.get().to_dict() or {}
    priv = ref.collection("private").document("details").get().to_dict() or {}
    return {"city": priv.get("city"), "geo": pub.get("geo_public")}


def restaurant_history(uid: str, days: int = 60) -> list[dict]:
    q = get_db().collection("restaurant_history").where(filter=FieldFilter("owner_id", "==", uid)).limit(400)
    cutoff, rows = _iso_cutoff(days), []
    for s in q.stream():
        d = s.to_dict()
        if d.get("date", "") >= cutoff and d.get("meals_prepared") is not None and d.get("meals_sold") is not None:
            rows.append({"date": date.fromisoformat(d["date"]), "meals_prepared": d["meals_prepared"], "meals_sold": d["meals_sold"],
                         "temp_c": d.get("temp_c"), "rainfall_mm": d.get("rainfall_mm"), "humidity_pct": d.get("humidity_pct")})
    return sorted(rows, key=lambda r: r["date"])


def demand_rows(location: str, days: int = 60) -> list[dict]:
    """demand_history is one row per request; aggregate to daily totals per category (what the model expects)."""
    q = get_db().collection("demand_history").where(filter=FieldFilter("location_id", "==", location)).limit(3000)
    cutoff, agg = _iso_cutoff(days), {}
    for s in q.stream():
        d = s.to_dict()
        if d.get("validated") is not True or d.get("source") != "real" or d.get("date", "") < cutoff:
            continue
        k = (d["date"], d["food_category"])
        a = agg.setdefault(k, {"requested_servings": 0.0, "fulfilled_servings": 0.0})
        a["requested_servings"] += d.get("requested_servings", 0)
        a["fulfilled_servings"] += d.get("fulfilled_servings", 0) or 0
    return sorted(({"date": date.fromisoformat(dt), "food_category": cat, **v, "donated_servings": None} for (dt, cat), v in agg.items()),
                  key=lambda r: r["date"])


def local_demand_per_day(city: str | None, days: int = 14) -> float | None:
    if not city:
        return None
    rows = demand_rows(city, days)
    return round(sum(r["requested_servings"] for r in rows) / days, 1) if rows else None


def risk_inputs(listing_id: str, listing: dict) -> dict:
    """The snapshot used by the waste-risk score (and recorded at publish time as a future training label)."""
    db = get_db()
    now = datetime.now(timezone.utc)
    requested, count = 0, 0
    for r in db.collection("food_requests").where(filter=FieldFilter("listing_id", "==", listing_id)).stream():
        d = r.to_dict()
        if d["status"] in ("pending", "accepted", "completed"):
            requested += d["servings"]; count += 1
    ngos = [n for n in ngo_repo.load_approved_ngos() if n.get("geo_public")]
    dists = sorted((distance_between(listing.get("geo_public"), n["geo_public"]), n) for n in ngos
                   if distance_between(listing.get("geo_public"), n["geo_public"]) is not None) if listing.get("geo_public") else []
    nearest = round(dists[0][0], 1) if dists else None
    near = [n for km, n in dists if km <= 10] or [n for _, n in dists[:3]]
    rates = []
    for n in near:
        c = matching.clean_ngo(n)
        rates.append(matching.reliability_component(c["requests_accepted"], c["requests_completed"]))
    local = ZoneInfo(get_settings().local_timezone)
    listed = (listing.get("created_at") or now).astimezone(local) if hasattr(listing.get("created_at") or now, "astimezone") else now.astimezone(local)
    return {
        "food_category": listing["category"], "quantity_servings": listing["servings"],
        "hours_to_expiry": max(0.0, round((listing["expiry_time"] - now).total_seconds() / 3600, 1)),
        "request_count": count, "requested_servings_so_far": requested,
        "nearest_ngo_km": nearest, "ngos_within_10km": sum(1 for km, _ in dists if km <= 10) if dists else None,
        "ngo_fulfilment_rate": round(sum(rates) / len(rates), 2) if rates else None,
        "local_demand_servings_per_day": local_demand_per_day(listing.get("city")),
        "listed_hour": listed.hour, "is_weekend": int(listed.weekday() >= 5),
    }
