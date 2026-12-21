"""Your data, your call: export everything we hold about you, or delete your account.

Deleting removes your profile, private details, notifications and recorded history. Records that other people also rely on
(listings, requests, pickups, reports) stay but your name is replaced with "Deleted account". Completed-donation impact
records remain (they hold only an opaque id) so everyone's totals stay accurate."""
import logging
from datetime import datetime, timezone

from firebase_admin import auth as fb_auth
from google.cloud.firestore_v1.base_query import FieldFilter

from app.core import cache, suspended
from app.core.firebase_admin import get_app, get_db
from app.repositories.user_repo import ROLE_COLLECTION
from app.utils.batching import ANON, chunked
from app.utils.errors import DomainError

log = logging.getLogger(__name__)
F = FieldFilter
LIVE, IN_PROGRESS, VOLUNTEER_ACTIVE = ("available", "reserved"), ("pending", "accepted"), ("assigned", "picked_up", "delivered")
HISTORY = ("restaurant_history", "demand_history", "food_listing_history")


def _docs(q, limit: int = 2000) -> list:
    return list(q.limit(limit).stream())


def _eq(db, coll: str, field: str, uid: str) -> list:
    return _docs(db.collection(coll).where(filter=F(field, "==", uid)))


def blockers(db, uid: str, role: str) -> list[str]:
    """Things that must finish first so nobody is left waiting on someone who vanished."""
    out = []
    if role == "donor":
        n = sum(1 for s in _eq(db, "food_listings", "donor_id", uid) if s.to_dict().get("status") in LIVE)
        if n: out.append(f"{n} live listing(s): cancel them or let them expire")
        n = sum(1 for s in _eq(db, "food_requests", "donor_id", uid) if s.to_dict().get("status") in IN_PROGRESS)
        if n: out.append(f"{n} open request(s) on your food")
    if role in ("ngo", "consumer"):
        n = sum(1 for s in _eq(db, "food_requests", "requester_id", uid) if s.to_dict().get("status") in IN_PROGRESS)
        if n: out.append(f"{n} open request(s) or reservation(s)")
    if role == "volunteer":
        n = sum(1 for s in _eq(db, "pickup_assignments", "volunteer_id", uid) if s.to_dict().get("status") in VOLUNTEER_ACTIVE)
        if n: out.append(f"{n} pickup(s) you accepted")
    return out


def _apply(db, ops: list[tuple]) -> None:
    for chunk in chunked(ops, 400):
        batch = db.batch()
        for kind, ref, data in chunk:
            batch.update(ref, data) if kind == "update" else batch.delete(ref)
        batch.commit()


def delete_account(uid: str, role: str) -> dict:
    if role == "admin":
        raise DomainError(403, "Admin accounts can't be deleted here.")
    db = get_db()
    problems = blockers(db, uid, role)
    if problems:
        raise DomainError(409, "Before deleting your account, finish or cancel: " + "; ".join(problems) + ".")

    anonymise, delete = [], []
    for s in _eq(db, "food_listings", "donor_id", uid):
        anonymise.append(("update", s.reference, {"donor_name": ANON, "thumb": None, "has_image": False, "description": None}))
        delete += [("delete", s.reference.collection("private").document("pickup"), None), ("delete", s.reference.collection("media").document("main"), None)]
    for s in _eq(db, "food_requests", "donor_id", uid):
        anonymise.append(("update", s.reference, {"donor_name": ANON}))
    for s in _eq(db, "food_requests", "requester_id", uid):
        anonymise.append(("update", s.reference, {"requester_name": ANON, "note": None}))
    for s in _docs(db.collection("pickup_assignments").where(filter=F("participants", "array_contains", uid))):
        a, patch = s.to_dict(), {}
        if a.get("donor_id") == uid: patch["donor_name"] = ANON
        if a.get("requester_id") == uid: patch["requester_name"] = ANON
        if a.get("volunteer_id") == uid: patch["volunteer_name"] = ANON
        if patch: anonymise.append(("update", s.reference, patch))
    for s in _eq(db, "reports", "reporter_id", uid):
        anonymise.append(("update", s.reference, {"reporter_name": ANON}))
    for s in _eq(db, "notifications", "user_id", uid):
        delete.append(("delete", s.reference, None))
    for coll in HISTORY:
        for s in _eq(db, coll, "owner_id", uid):
            delete.append(("delete", s.reference, None))
    role_coll = ROLE_COLLECTION.get(role)
    if role_coll:
        ref = db.collection(role_coll).document(uid)
        delete += [("delete", ref.collection("private").document("details"), None), ("delete", ref, None)]
    delete.append(("delete", db.collection("users").document(uid), None))

    _apply(db, anonymise)
    _apply(db, delete)
    cache.invalidate_live()
    try:                                         # last, so a failure above can be retried while the sign-in still works
        fb_auth.delete_user(uid, app=get_app())
    except fb_auth.UserNotFoundError:
        pass
    suspended.UIDS.discard(uid)
    log.info("account deleted: %s records anonymised, %s removed", len(anonymise), len(delete))
    return {"deleted": True, "records_anonymised": len(anonymise), "records_removed": len(delete)}


def export_data(uid: str, role: str) -> dict:
    db = get_db()
    plain = lambda s, drop=(): {"id": s.id, **{k: v for k, v in s.to_dict().items() if k not in drop}}
    user = db.collection("users").document(uid).get()
    out: dict = {"exported_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "uid": uid, "role": role,
                 "note": "Everything FoodBridge stores about you. Device push tokens and other people's contact details are left out.",
                 "account": plain(user, ("fcm_tokens",)) if user.exists else None}
    coll = ROLE_COLLECTION.get(role)
    if coll:
        ref = db.collection(coll).document(uid)
        prof, priv = ref.get(), ref.collection("private").document("details").get()
        out["organisation_or_volunteer_profile"] = plain(prof) if prof.exists else None
        out["private_details"] = plain(priv) if priv.exists else None
    listings = _eq(db, "food_listings", "donor_id", uid)
    out["listings"] = [plain(s, ("thumb",)) for s in listings]
    out["listing_pickup_details"] = [{"listing_id": s.id, **(s.reference.collection("private").document("pickup").get().to_dict() or {})} for s in listings[:100]]
    seen, reqs = set(), []
    for field in ("requester_id", "donor_id"):
        for s in _eq(db, "food_requests", field, uid):
            if s.id not in seen: seen.add(s.id); reqs.append(plain(s))
    out["requests"] = reqs
    out["pickups"] = [plain(s) for s in _docs(db.collection("pickup_assignments").where(filter=F("participants", "array_contains", uid)))]
    out["notifications"] = [plain(s) for s in _eq(db, "notifications", "user_id", uid)[:300]]
    out["reports_you_filed"] = [plain(s) for s in _eq(db, "reports", "reporter_id", uid)]
    out["recorded_history"] = {c: [plain(s) for s in _eq(db, c, "owner_id", uid)] for c in HISTORY}
    out["completed_donations"] = [plain(s) for f in ("donor_id", "ngo_id") for s in _eq(db, "impact_records", f, uid)]
    return out
