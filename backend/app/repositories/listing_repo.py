import logging
from datetime import datetime, timezone

from firebase_admin import firestore as fs
from google.cloud.firestore_v1.base_query import FieldFilter

from app.core import cache
from app.core.config import get_settings
from app.core.firebase_admin import get_db
from app.repositories import ngo_repo
from app.repositories.notifications import notification_doc
from app.schemas.listing import ListingCreate
from app.services import matching, push
from app.services import request_rules as rules
from app.utils.errors import DomainError
from app.utils.geo import coarse, distance_between

log = logging.getLogger(__name__)
NOTIFY_MIN_SCORE = 60.0      # only strong matches get an unsolicited notification
NOTIFY_TOP_N = 5


def _now() -> datetime:
    return datetime.now(timezone.utc)


def create_listing(uid: str, body: ListingCreate) -> dict:
    db = get_db()
    user = db.collection("users").document(uid).get().to_dict() or {}
    private = db.collection("businesses").document(uid).collection("private").document("details").get()
    city = (private.to_dict() or {}).get("city") if private.exists else None

    ref = db.collection("food_listings").document()
    batch = db.batch()
    batch.set(ref, {
        "donor_id": uid,
        "donor_name": user.get("organization_name") or user.get("name") or "Donor",
        "name": body.name,
        "category": body.category,
        "description": body.description,
        "quantity_kg": body.quantity_kg,
        "quantity_reserved": 0,
        "servings": body.servings,
        "servings_reserved": 0,
        "prepared_at": body.prepared_at,
        "expiry_time": body.expiry_time,
        "storage": body.storage,
        "allergens": body.allergens,
        "price_per_serving_inr": body.price_per_serving_inr,
        "thumb": body.thumb,
        "has_image": body.image is not None,
        "city": city,
        "geo_public": coarse(body.lat, body.lng) if body.lat is not None else None,
        "status": "available",
        "request_count": 0,
        "source": "real",
        "created_at": fs.SERVER_TIMESTAMP,
        "updated_at": fs.SERVER_TIMESTAMP,
    })
    # Exact address & notes are private: shared only with an approved requester.
    batch.set(ref.collection("private").document("pickup"), {
        "address": body.pickup_address, "notes": body.pickup_notes,
        "geo": {"lat": body.lat, "lng": body.lng} if body.lat is not None else None,
        "updated_at": fs.SERVER_TIMESTAMP})
    biz_ref = db.collection("businesses").document(uid)
    biz = biz_ref.get()
    if body.lat is not None and biz.exists and not (biz.to_dict() or {}).get("geo_public"):
        batch.update(biz_ref, {"geo_public": coarse(body.lat, body.lng)})   # first listing places the donor on the map
    if body.image:
        batch.set(ref.collection("media").document("main"), {"data": body.image})
    batch.commit()
    cache.invalidate_live()
    return {"id": ref.id, "status": "available"}


def _public_view(listing_id: str, d: dict, extra: dict | None = None) -> dict:
    geo = d.get("geo_public") or {}
    return {**(extra or {}), "lat": geo.get("lat"), "lng": geo.get("lng"),
        "id": listing_id, "donor_name": d.get("donor_name"), "name": d["name"], "category": d["category"],
        "description": d.get("description"), "servings": d["servings"], "servings_left": rules.servings_left(d),
        "quantity_kg": d["quantity_kg"], "price_per_serving_inr": d.get("price_per_serving_inr", 0),
        "expiry_time": d["expiry_time"], "prepared_at": d.get("prepared_at"), "storage": d.get("storage"),
        "allergens": d.get("allergens", []), "thumb": d.get("thumb"), "has_image": d.get("has_image", False),
        "city": d.get("city"), "request_count": d.get("request_count", 0),
    }


def _live(db, now):
    """Unexpired available listings (cached for a few seconds), plus refs of expired ones for the lazy sweep.
    A malformed document (only possible if something wrote around the API) is skipped, never allowed to break browsing."""
    cached = cache.get_live()
    if cached is not None:
        return [(i, d) for i, d in cached if d["expiry_time"] > now], []
    live, expired = [], []
    for snap in db.collection("food_listings").where(filter=FieldFilter("status", "==", "available")).limit(300).stream():
        d = snap.to_dict()
        exp = d.get("expiry_time")
        if not isinstance(exp, datetime) or not all(k in d for k in ("name", "category", "servings", "quantity_kg")):
            log.warning("skipping malformed listing %s", snap.id)
            continue
        (expired if exp <= now else live).append(snap.reference if exp <= now else (snap.id, d))
    cache.set_live(live)
    return live, expired


def _sweep(db, expired_refs):
    if expired_refs:
        batch = db.batch()
        for r in expired_refs[:50]:
            batch.update(r, {"status": "expired", "updated_at": fs.SERVER_TIMESTAMP})
        batch.commit()


def browse(role: str, *, q: str | None, category: str | None, free_only: bool, discounted_only: bool,
           max_price: float | None, lat: float | None = None, lng: float | None = None,
           max_km: float | None = None, sort: str = "expiry", limit: int = 100) -> list[dict]:
    """Live, unexpired listings. Consumers only ever see discounted (priced) food.
    If the caller supplies a location, results carry an approximate distance_km (coarse data, ~1 km)."""
    db = get_db()
    now = _now()
    if role == "consumer":
        discounted_only = True
    here = {"lat": lat, "lng": lng} if lat is not None and lng is not None else None

    live, expired = _live(db, now)
    out = []
    for lid, d in live:
        try:
            price = float(d.get("price_per_serving_inr", 0) or 0)
            if category and d["category"] != category:
                continue
            if free_only and price > 0:
                continue
            if discounted_only and price <= 0:
                continue
            if max_price is not None and price > max_price:
                continue
            if q and q.lower() not in f"{d['name']} {d.get('donor_name', '')} {d.get('description') or ''}".lower():
                continue
            km = distance_between(here, d.get("geo_public"))
            if max_km is not None and here is not None and (km is None or km > max_km):
                continue
            out.append(_public_view(lid, d, {"distance_km": round(km, 1) if km is not None else None}))
        except (KeyError, TypeError, ValueError):
            log.warning("skipping unreadable listing %s", lid)
    _sweep(db, expired)

    if sort == "distance" and here is not None:
        out.sort(key=lambda x: (x["distance_km"] is None, x["distance_km"] or 0))
    else:
        out.sort(key=lambda x: x["expiry_time"])          # soonest-expiring first
    return out[:limit]


def recommended_for_ngo(uid: str, limit: int = 30) -> list[dict]:
    """Live listings ranked for one NGO with the transparent weighted score (not a trained model)."""
    db = get_db()
    snap = db.collection("ngos").document(uid).get()
    if not snap.exists:
        raise DomainError(404, "Set up your organisation profile first.")
    ngo = snap.to_dict()
    now = _now()
    committed = ngo_repo.committed_kg_by_ngo().get(uid, 0.0)
    live, expired = _live(db, now)
    _sweep(db, expired)
    tz = get_settings().local_timezone
    out = []
    for lid, d in live:
        try:
            m = matching.score_match(d, ngo, now=now, committed_kg=committed, tz=tz)
            out.append(_public_view(lid, d, {"distance_km": m["distance_km"], "match_score": m["score"],
                                             "match_reason": m["explanation"]}))
        except (KeyError, TypeError, ValueError):
            log.warning("skipping unreadable listing %s", lid)
    out.sort(key=lambda x: -x["match_score"])
    return out[:limit]


def notify_matching_ngos(listing_id: str) -> int:
    """After a listing is created, tell the best-matching nearby NGOs. Best effort; never raises."""
    try:
        db = get_db()
        snap = db.collection("food_listings").document(listing_id).get()
        if not snap.exists:
            return 0
        listing = snap.to_dict()
        ranked = matching.rank_ngos(listing, ngo_repo.load_approved_ngos(), now=_now(),
                                    committed_by_ngo=ngo_repo.committed_kg_by_ngo(), limit=NOTIFY_TOP_N,
                                    tz=get_settings().local_timezone)
        picks = [r for r in ranked if r["score"] >= NOTIFY_MIN_SCORE and r["distance_km"] is not None
                 and r["reachable_before_expiry"]]
        items, batch = [], db.batch()
        for r in picks:
            title = "Matching donation available"
            body = f"{listing['donor_name']} listed “{listing['name']}” ({listing['servings']} servings). {r['explanation']}"
            batch.set(db.collection("notifications").document(), notification_doc(
                r["ngo_id"], "matching_listing", title, body, {"listing_id": listing_id}))
            items.append({"user_id": r["ngo_id"], "title": title, "body": body, "path": "/app/ngo"})
        if items:
            batch.commit()
            push.send_many(items)
        return len(items)
    except Exception:
        import logging
        logging.getLogger(__name__).exception("matching notifications failed (ignored)")
        return 0


def cancel_listing(uid: str, listing_id: str) -> dict:
    db = get_db()
    ref = db.collection("food_listings").document(listing_id)

    @fs.transactional
    def _txn(txn):
        snap = ref.get(transaction=txn)
        if not snap.exists or snap.to_dict().get("donor_id") != uid:
            raise DomainError(404, "That listing doesn't exist.")
        d = snap.to_dict()
        if d["status"] not in ("available",) or int(d.get("servings_reserved", 0)) > 0:
            raise DomainError(409, "Some of this food is already reserved, so it can't be cancelled here.")
        reqs = db.collection("food_requests").where(filter=FieldFilter("listing_id", "==", listing_id)).get(transaction=txn)
        txn.update(ref, {"status": "cancelled", "updated_at": fs.SERVER_TIMESTAMP})
        for r in reqs:
            rd = r.to_dict()
            if rd["status"] == "pending":
                txn.update(r.reference, {"status": "rejected", "decision_note": "Listing cancelled by donor",
                                         "updated_at": fs.SERVER_TIMESTAMP})
                txn.set(db.collection("notifications").document(), notification_doc(
                    rd["requester_id"], "request_rejected", "Listing cancelled",
                    f"{d['donor_name']} cancelled “{d['name']}”.", {"request_id": r.id, "listing_id": listing_id}))

    _txn(db.transaction())
    cache.invalidate_live()
    return {"id": listing_id, "status": "cancelled"}
