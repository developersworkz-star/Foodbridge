"""Admin operations. Every function is reached only through routes that require the admin role; each change writes an audit entry."""
import logging
import time
from datetime import datetime, timedelta, timezone

from firebase_admin import auth as fb_auth
from firebase_admin import firestore as fs
from google.cloud.firestore_v1.base_query import FieldFilter

from app.core import cache, suspended
from app.core.firebase_admin import get_app, get_db
from app.repositories.notifications import Outbox, notification_doc
from app.repositories.user_repo import ROLE_COLLECTION
from app.services import analytics, push, signals
from app.utils.errors import DomainError

log = logging.getLogger(__name__)
F = FieldFilter
_cache: dict = {}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _count(q) -> int:
    return int(q.count().get()[0][0].value)


def audit(admin_uid: str, action: str, target_type: str, target_id: str, note: str | None = None) -> None:
    get_db().collection("admin_actions").add({"admin_id": admin_uid, "action": action, "target_type": target_type, "target_id": target_id,
                                              "note": note, "created_at": fs.SERVER_TIMESTAMP})


def _notify(items: list[tuple], path: str = "/app") -> None:
    """items: (user_id, type, title, body). Written to Firestore and pushed best-effort."""
    db, pushes = get_db(), []
    for uid, type_, title, body in items:
        db.collection("notifications").add(notification_doc(uid, type_, title, body))
        pushes.append({"user_id": uid, "title": title, "body": body, "path": path})
    push.send_many(pushes)


def _iso(v):
    return v.isoformat() if hasattr(v, "isoformat") else v


# ------------------------------------------------------------------------------------------------- overview
def overview() -> dict:
    db = get_db()
    c = lambda name, *flt: _count(db.collection(name).where(filter=F(*flt)) if flt else db.collection(name))
    return {
        "users": {"total": c("users"), **{r: c("users", "role", "==", r) for r in ("donor", "ngo", "consumer", "volunteer")}},
        "pending_verifications": c("users", "verification_status", "==", "pending"),
        "suspended_users": c("users", "status", "==", "suspended"),
        "open_reports": c("reports", "status", "==", "open"),
        "live_listings": c("food_listings", "status", "==", "available"),
        "pending_requests": c("food_requests", "status", "==", "pending"),
        "open_pickups": c("pickup_assignments", "status", "==", "open"),
        "completed_donations": c("food_requests", "status", "==", "completed"),
    }


# ------------------------------------------------------------------------------------------------- verification
def list_verifications(status: str = "pending") -> list[dict]:
    db, out = get_db(), []
    for s in db.collection("users").where(filter=F("verification_status", "==", status)).limit(100).stream():
        u = s.to_dict()
        if u.get("role") not in ROLE_COLLECTION or u["role"] == "volunteer":
            continue
        ref = db.collection(ROLE_COLLECTION[u["role"]]).document(s.id)
        pub = ref.get().to_dict() or {}
        priv = ref.collection("private").document("details").get().to_dict() or {}
        out.append({"uid": s.id, "role": u["role"], "name": u.get("name"), "email": u.get("email"), "organization_name": u.get("organization_name"),
                    "organization_type": pub.get("type"), "address": priv.get("address"), "city": priv.get("city"), "phone": u.get("phone") or priv.get("phone"),
                    "registration_number": priv.get("registration_number"), "website": priv.get("website"),
                    "has_map_location": bool(pub.get("geo_public")), "created_at": _iso(u.get("created_at")), "verification_status": u.get("verification_status")})
    return sorted(out, key=lambda x: x["created_at"] or "")


def decide_verification(admin_uid: str, uid: str, action: str, note: str | None) -> dict:
    db = get_db()
    snap = db.collection("users").document(uid).get()
    u = snap.to_dict() if snap.exists else None
    if not u or u.get("role") not in ("donor", "ngo"):
        raise DomainError(404, "That donor or NGO account doesn't exist.")
    approve = action == "approve"
    status = "approved" if approve else "rejected"
    claims = dict(fb_auth.get_user(uid, app=get_app()).custom_claims or {})
    claims["verified"] = approve
    fb_auth.set_custom_user_claims(uid, claims, app=get_app())
    batch = db.batch()
    batch.update(db.collection("users").document(uid), {"verified": approve, "verification_status": status, "updated_at": fs.SERVER_TIMESTAMP})
    batch.update(db.collection(ROLE_COLLECTION[u["role"]]).document(uid), {"verification_status": status, "updated_at": fs.SERVER_TIMESTAMP})
    batch.commit()
    audit(admin_uid, f"verification_{status}", u["role"], uid, note)
    _notify([(uid, f"verification_{status}", "Organisation approved" if approve else "Verification not approved",
              "You can now post or request food." if approve else (f"Reason: {note}" if note else "Contact support if you'd like to appeal."))])
    return {"uid": uid, "verification_status": status}


# ------------------------------------------------------------------------------------------------- users
def list_users(role: str | None, q: str | None, status: str | None, limit: int = 200) -> list[dict]:
    col = get_db().collection("users")
    query = col.where(filter=F("role", "==", role)) if role else (col.where(filter=F("status", "==", status)) if status else col)
    out, needle = [], (q or "").lower()
    for s in query.limit(limit).stream():
        u = s.to_dict()
        if status and u.get("status") != status:
            continue
        if needle and needle not in f"{u.get('name', '')} {u.get('email', '')} {u.get('organization_name') or ''}".lower():
            continue
        out.append({"uid": s.id, "name": u.get("name"), "email": u.get("email"), "role": u.get("role"), "status": u.get("status"), "verified": u.get("verified"),
                    "verification_status": u.get("verification_status"), "organization_name": u.get("organization_name"), "created_at": _iso(u.get("created_at"))})
    return sorted(out, key=lambda x: x["created_at"] or "", reverse=True)


def set_user_status(admin_uid: str, uid: str, action: str, reason: str) -> dict:
    db = get_db()
    snap = db.collection("users").document(uid).get()
    u = snap.to_dict() if snap.exists else None
    if not u:
        raise DomainError(404, "That account doesn't exist.")
    if uid == admin_uid or u.get("role") == "admin":
        raise DomainError(403, "Admin accounts can't be suspended here.")
    on = action == "suspend"
    claims = dict(fb_auth.get_user(uid, app=get_app()).custom_claims or {})
    claims["suspended"] = on
    fb_auth.set_custom_user_claims(uid, claims, app=get_app())
    fb_auth.update_user(uid, disabled=on, app=get_app())
    if on:
        fb_auth.revoke_refresh_tokens(uid, app=get_app())
        suspended.UIDS.add(uid)
    else:
        suspended.UIDS.discard(uid)
    db.collection("users").document(uid).update({"status": "suspended" if on else "active", "updated_at": fs.SERVER_TIMESTAMP})
    removed = 0
    if on and u.get("role") == "donor":      # a suspended donor's live food must not stay claimable
        for l in db.collection("food_listings").where(filter=F("donor_id", "==", uid)).stream():
            if l.to_dict()["status"] in ("available", "reserved"):
                remove_listing(admin_uid, l.id, f"Donor suspended: {reason}", audit_entry=False)
                removed += 1
    audit(admin_uid, "user_suspended" if on else "user_reactivated", "user", uid, reason)
    return {"uid": uid, "status": "suspended" if on else "active", "listings_removed": removed}


# ------------------------------------------------------------------------------------------------- listings & pickups
def list_listings(status: str | None, q: str | None, limit: int = 200) -> list[dict]:
    col = get_db().collection("food_listings")
    query = col.where(filter=F("status", "==", status)).limit(limit) if status else col.order_by("created_at", direction="DESCENDING").limit(limit)
    out, needle = [], (q or "").lower()
    for s in query.stream():
        d = s.to_dict()
        if needle and needle not in f"{d['name']} {d.get('donor_name', '')}".lower():
            continue
        out.append({"id": s.id, "name": d["name"], "donor_id": d["donor_id"], "donor_name": d.get("donor_name"), "category": d["category"], "status": d["status"],
                    "servings": d["servings"], "servings_reserved": d.get("servings_reserved", 0), "quantity_kg": d["quantity_kg"], "request_count": d.get("request_count", 0),
                    "price_per_serving_inr": d.get("price_per_serving_inr", 0), "city": d.get("city"), "expiry_time": _iso(d["expiry_time"]), "created_at": _iso(d.get("created_at"))})
    return sorted(out, key=lambda x: x["created_at"] or "", reverse=True)


def remove_listing(admin_uid: str, listing_id: str, reason: str, audit_entry: bool = True) -> dict:
    """Take a listing down (e.g. a food-safety report). Cancels its open requests and pickups and tells everyone affected."""
    db = get_db()
    ref = db.collection("food_listings").document(listing_id)
    outbox = Outbox()

    @fs.transactional
    def _txn(txn):
        outbox.reset()
        snap = ref.get(transaction=txn)
        if not snap.exists:
            raise DomainError(404, "That listing doesn't exist.")
        l = snap.to_dict()
        if l["status"] in ("removed", "cancelled", "expired"):
            raise DomainError(409, f"This listing is already {l['status']}.")
        reqs = db.collection("food_requests").where(filter=F("listing_id", "==", listing_id)).get(transaction=txn)
        open_reqs = [(r, db.collection("pickup_assignments").document(r.id).get(transaction=txn)) for r in reqs if r.to_dict()["status"] in ("pending", "accepted")]
        now = _now()
        txn.update(ref, {"status": "removed", "removed_reason": reason, "updated_at": fs.SERVER_TIMESTAMP})
        outbox.queue(txn, db, l["donor_id"], "listing_removed", "Listing removed by an admin", f"“{l['name']}” was taken down. Reason: {reason}", {"listing_id": listing_id}, "/app/donor/listings")
        for r, a_snap in open_reqs:
            rd = r.to_dict()
            txn.update(r.reference, {"status": "cancelled", "cancelled_by": "admin", "updated_at": fs.SERVER_TIMESTAMP,
                                     "fulfilment_status": "cancelled" if a_snap.exists else None})
            path = "/app/ngo/requests" if rd["requester_role"] == "ngo" else "/app/consumer/reservations"
            outbox.queue(txn, db, rd["requester_id"], "listing_removed", "Food listing removed", f"“{l['name']}” was removed for safety or policy reasons, so your request was cancelled.", {"request_id": r.id}, path)
            if a_snap.exists and a_snap.to_dict()["status"] not in ("completed", "cancelled"):
                a = a_snap.to_dict()
                txn.update(a_snap.reference, {"status": "cancelled", "updated_at": fs.SERVER_TIMESTAMP})
                txn.update(db.collection("delivery_tracking").document(r.id), {"status": "cancelled", "updated_at": fs.SERVER_TIMESTAMP,
                           "events": fs.ArrayUnion([{"status": "cancelled", "at": now, "by": "admin", "action": "listing_removed"}])})
                if a.get("volunteer_id"):
                    outbox.queue(txn, db, a["volunteer_id"], "pickup_cancelled", "Pickup cancelled", f"“{l['name']}” was removed, so this pickup is cancelled.", {"request_id": r.id}, "/app/volunteer")
        return len(open_reqs)

    cancelled = _txn(db.transaction())
    cache.invalidate_live()
    outbox.flush()
    if audit_entry:
        audit(admin_uid, "listing_removed", "listing", listing_id, reason)
    return {"id": listing_id, "status": "removed", "requests_cancelled": cancelled}


def list_pickups(limit: int = 200) -> list[dict]:
    """Recent pickups with 'stuck' flags so an admin can nudge or step in."""
    now, out = _now(), []
    q = get_db().collection("pickup_assignments").order_by("created_at", direction="DESCENDING").limit(limit)
    limits = {"open": 3, "assigned": 6, "awaiting_handover": 24, "delivered": 24, "picked_up": 12}   # hours before something looks stuck
    for s in q.stream():
        a = s.to_dict()
        upd = a.get("updated_at") or a.get("created_at")
        hours = (now - upd).total_seconds() / 3600 if upd else 0
        stuck = a["status"] in limits and hours > limits[a["status"]]
        out.append({"id": s.id, "listing_name": a["listing_name"], "donor_name": a.get("donor_name"), "requester_name": a["requester_name"], "requester_role": a["requester_role"],
                    "volunteer_name": a.get("volunteer_name"), "servings": a["servings"], "quantity_kg": a["quantity_kg"], "mode": a["mode"], "status": a["status"],
                    "hours_in_status": round(hours, 1), "stuck": stuck, "created_at": _iso(a.get("created_at"))})
    return out


# ------------------------------------------------------------------------------------------------- reports
def _target_summary(db, r: dict) -> str:
    try:
        if r["target_type"] == "listing":
            l = db.collection("food_listings").document(r["target_id"]).get().to_dict() or {}
            return f"Listing “{l.get('name', '?')}” by {l.get('donor_name', '?')} ({l.get('status', '?')})"
        if r["target_type"] == "user":
            u = db.collection("users").document(r["target_id"]).get().to_dict() or {}
            return f"{u.get('organization_name') or u.get('name', '?')} ({u.get('role', '?')}, {u.get('status', '?')})"
        q = db.collection("food_requests").document(r["target_id"]).get().to_dict() or {}
        return f"Request for “{q.get('listing_name', '?')}” ({q.get('status', '?')})"
    except Exception:
        return "(unavailable)"


def list_reports(status: str = "open") -> list[dict]:
    db, out = get_db(), []
    for s in db.collection("reports").where(filter=F("status", "==", status)).limit(200).stream():
        r = s.to_dict()
        out.append({"id": s.id, "category": r["category"], "details": r["details"], "target_type": r["target_type"], "target_id": r["target_id"], "target_user_id": r.get("target_user_id"),
                    "target_summary": _target_summary(db, r), "reporter_id": r["reporter_id"], "reporter_name": r.get("reporter_name"), "reporter_role": r.get("reporter_role"),
                    "status": r["status"], "resolution_note": r.get("resolution_note"), "created_at": _iso(r.get("created_at"))})
    return sorted(out, key=lambda x: x["created_at"] or "", reverse=True)


def resolve_report(admin_uid: str, report_id: str, action: str, note: str | None) -> dict:
    db = get_db()
    ref = db.collection("reports").document(report_id)
    snap = ref.get()
    if not snap.exists:
        raise DomainError(404, "That report doesn't exist.")
    r = snap.to_dict()
    if r["status"] != "open":
        raise DomainError(409, f"This report was already {r['status']}.")
    status = "resolved" if action == "resolve" else "dismissed"
    ref.update({"status": status, "resolution_note": note, "resolved_by": admin_uid, "resolved_at": fs.SERVER_TIMESTAMP})
    audit(admin_uid, f"report_{status}", "report", report_id, note)
    _notify([(r["reporter_id"], "report_update", "Your report was reviewed", f"Status: {status}." + (f" {note}" if note else ""))])
    return {"id": report_id, "status": status}


# ------------------------------------------------------------------------------------------------- signals, analytics, audit
def safety_signals() -> dict:
    db, now = get_db(), _now()
    week = now - timedelta(days=7)
    listings = [{"id": s.id, **s.to_dict()} for s in db.collection("food_listings").order_by("created_at", direction="DESCENDING").limit(500).stream()]
    requests = [{"id": s.id, **s.to_dict()} for s in db.collection("food_requests").order_by("created_at", direction="DESCENDING").limit(1000).stream()]
    reports = [s.to_dict() for s in db.collection("reports").where(filter=F("status", "==", "open")).limit(300).stream()]
    return {"signals": signals.compute(listings, requests, reports, now), "generated_at": now.isoformat(timespec="seconds"),
            "window": "last 7 days (24 hours for listing bursts)",
            "disclaimer": "These are rule-based prompts for human review (frequent cancellations, listing bursts, repeated reports, very large listings). They are not proof of wrongdoing."}


def platform_analytics(refresh: bool = False, limit: int = 5000) -> dict:
    hit = _cache.get("analytics")
    if hit and not refresh and time.time() - hit[0] < 300:     # 5 min cache protects the free read quota
        return hit[1]
    rows = [s.to_dict() for s in get_db().collection("impact_records").order_by("created_at", direction="DESCENDING").limit(limit).stream()]
    result = {**analytics.aggregate(rows, _now()), "truncated": len(rows) >= limit, "generated_at": _now().isoformat(timespec="seconds"),
              "note": ("Counted only from pickups confirmed as completed. 'Estimated food waste prevented' assumes that food would otherwise have been thrown away; "
                       "that is an assumption, not an independently verified measurement.")}
    _cache["analytics"] = (time.time(), result)
    return result


def audit_log(limit: int = 100) -> list[dict]:
    out = []
    for s in get_db().collection("admin_actions").order_by("created_at", direction="DESCENDING").limit(limit).stream():
        d = s.to_dict()
        out.append({"id": s.id, **{k: d.get(k) for k in ("admin_id", "action", "target_type", "target_id", "note")}, "created_at": _iso(d.get("created_at"))})
    return out
