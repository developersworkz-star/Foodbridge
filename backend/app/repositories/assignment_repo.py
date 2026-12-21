"""Pickup & delivery tracking. Exact addresses are only ever returned by `details`, to the people involved."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from firebase_admin import firestore as fs

from app.core.config import get_settings
from app.core.firebase_admin import get_db
from app.middleware.auth import CurrentUser
from app.repositories.notifications import Outbox, notification_doc
from app.services import assignment_rules as rules
from app.services import push
from app.utils.errors import DomainError
from app.utils.geo import distance_between

DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def new_assignment_docs(request_id: str, listing: dict, listing_id: str, req: dict, mode: str,
                        dropoff_geo: dict | None) -> tuple[dict, dict, str]:
    """Documents created atomically when a request becomes accepted. Returns (assignment, tracking, status)."""
    now = _now()
    status = rules.OPEN if mode == "volunteer" else rules.AWAITING
    participants = [listing["donor_id"], req["requester_id"]]
    assignment = {
        "request_id": request_id, "listing_id": listing_id, "listing_name": listing["name"],
        "category": listing["category"], "servings": req["servings"], "quantity_kg": req["quantity_kg"],
        "total_price_inr": req.get("total_price_inr", 0),
        "donor_id": listing["donor_id"], "donor_name": listing.get("donor_name"),
        "requester_id": req["requester_id"], "requester_name": req["requester_name"],
        "requester_role": req["requester_role"], "participants": participants,
        "mode": mode, "status": status, "volunteer_id": None, "volunteer_name": None,
        # coarse only: any volunteer can read an open assignment
        "pickup_geo": listing.get("geo_public"), "dropoff_geo": dropoff_geo, "pickup_area": listing.get("city"),
        "expiry_time": listing["expiry_time"], "created_at": fs.SERVER_TIMESTAMP, "updated_at": fs.SERVER_TIMESTAMP,
    }
    tracking = {"assignment_id": request_id, "participants": participants, "status": status,
                "events": [{"status": status, "at": now, "by": "system", "action": "approved"}],
                "created_at": fs.SERVER_TIMESTAMP, "updated_at": fs.SERVER_TIMESTAMP}
    return assignment, tracking, status


def _paths(a: dict) -> tuple[str, str]:
    return "/app/donor/requests", ("/app/ngo/requests" if a["requester_role"] == "ngo" else "/app/consumer/reservations")


def _notices(action: str, a: dict, actor: str) -> list[tuple]:
    n, donor, req, vol = a["listing_name"], a["donor_id"], a["requester_id"], a.get("volunteer_id")
    dp, rp = _paths(a)
    if action == "accept":
        return [(donor, "volunteer_assigned", "Volunteer assigned", f"{actor} will pick up “{n}”.", dp),
                (req, "volunteer_assigned", "Volunteer assigned", f"{actor} will pick up “{n}” for you.", rp)]
    if action == "pickup":
        return [(req, "food_picked_up", "Food picked up", f"“{n}” was picked up and is on its way.", rp),
                (donor, "food_picked_up", "Food picked up", f"{actor} collected “{n}”.", dp)]
    if action == "deliver":
        return [(req, "food_delivered", "Delivered: please confirm", f"“{n}” was delivered. Confirm that you received it.", rp)]
    if action == "receive":
        return [(donor, "donation_completed", "Donation completed", f"{actor} confirmed receiving “{n}”. Thank you!", dp),
                (vol, "donation_completed", "Delivery confirmed", f"{actor} confirmed receiving “{n}”. Thank you!", "/app/volunteer")]
    if action == "handover":
        return [(req, "handover_confirmed", "Handover confirmed", f"{actor} confirmed handing over “{n}”.", rp)]
    if action == "withdraw":
        return [(donor, "volunteer_withdrew", "Volunteer withdrew", f"The volunteer for “{n}” withdrew. It's open again.", dp),
                (req, "volunteer_withdrew", "Volunteer withdrew", f"The volunteer for “{n}” withdrew. We're finding another.", rp)]
    if action == "self-pickup":
        return [(donor, "self_pickup", "NGO will collect", f"{actor} will collect “{n}” themselves.", dp)]
    return []


def perform(user: CurrentUser, assignment_id: str, action: str) -> dict:
    db = get_db()
    a_ref = db.collection("pickup_assignments").document(assignment_id)
    t_ref = db.collection("delivery_tracking").document(assignment_id)
    req_ref = db.collection("food_requests").document(assignment_id)
    me = db.collection("users").document(user.uid).get().to_dict() or {}
    actor = me.get("organization_name") or me.get("name") or "Someone"
    outbox = Outbox()

    @fs.transactional
    def _txn(txn):
        outbox.reset()
        snap = a_ref.get(transaction=txn)
        if not snap.exists:
            raise DomainError(404, "That pickup doesn't exist.")
        a = snap.to_dict()
        if action != "accept" and user.uid not in a.get("participants", []):
            raise DomainError(404, "That pickup doesn't exist.")
        now = _now()
        rules.check_actor(action, a, user.uid, user.role)
        updates = rules.transition(action, a, now)
        new_status = updates["status"]
        mode = updates.get("mode", a["mode"])

        a_update = {**updates, "updated_at": fs.SERVER_TIMESTAMP}
        t_update = {"status": new_status, "updated_at": fs.SERVER_TIMESTAMP,
                    "events": fs.ArrayUnion([{"status": new_status, "at": now, "by": user.role, "action": action}])}
        if action == "accept":
            a_update.update(volunteer_id=user.uid, volunteer_name=actor, participants=fs.ArrayUnion([user.uid]))
            t_update["participants"] = fs.ArrayUnion([user.uid])
        if action == "withdraw":
            a_update["participants"] = fs.ArrayRemove([user.uid])
            t_update["participants"] = fs.ArrayRemove([user.uid])
        txn.update(a_ref, a_update)
        txn.update(t_ref, t_update)

        req_update = {"fulfilment_status": new_status, "fulfilment_mode": mode, "updated_at": fs.SERVER_TIMESTAMP}
        if new_status == rules.COMPLETED:
            req_update["status"] = "completed"
            txn.set(db.collection("impact_records").document(assignment_id), {
                "request_id": assignment_id, "listing_id": a["listing_id"], "donor_id": a["donor_id"],
                "ngo_id": a["requester_id"], "recipient_role": a["requester_role"], "kg": a["quantity_kg"],
                "servings": a["servings"], "category": a.get("category"), "city": a.get("pickup_area"), "month": now.strftime("%Y-%m"),
                "price_total_inr": a.get("total_price_inr", 0), "source": "real", "created_at": fs.SERVER_TIMESTAMP})
            if a["requester_role"] == "ngo":
                txn.update(db.collection("ngos").document(a["requester_id"]), {"requests_completed": fs.Increment(1)})
            # merge=True: older requests (made before Phase 4) have no demand record; that partial doc stays unvalidated and unused
            txn.set(db.collection("demand_history").document(assignment_id), {"fulfilled_servings": a["servings"], "updated_at": fs.SERVER_TIMESTAMP}, merge=True)
        txn.update(req_ref, req_update)
        if action == "deliver":
            txn.update(db.collection("volunteers").document(user.uid), {"completed_count": fs.Increment(1)})

        for uid, type_, title, body, path in _notices(action, a, actor):
            outbox.queue(txn, db, uid, type_, title, body, {"request_id": assignment_id}, path)
        return new_status

    status = _txn(db.transaction())
    outbox.flush()
    return {"id": assignment_id, "status": status, "label": rules.STATUS_LABEL.get(status, status)}


def notify_nearby_volunteers(assignment_id: str, radius_km: float = 15.0, limit: int = 15) -> int:
    """Best effort: tell nearby volunteers (by their coarse location and weekday) that a pickup is open."""
    db = get_db()
    snap = db.collection("pickup_assignments").document(assignment_id).get()
    if not snap.exists or snap.to_dict().get("status") != rules.OPEN:
        return 0
    a = snap.to_dict()
    today = DAYS[datetime.now(ZoneInfo(get_settings().local_timezone)).weekday()]
    found = []
    for v in db.collection("volunteers").limit(300).stream():
        d = v.to_dict()
        km = distance_between(a.get("pickup_geo"), d.get("geo_public"))
        days = d.get("availability") or []
        if km is None or km > radius_km or (days and today not in days):
            continue
        found.append((km, v.id))
    found.sort()
    items = []
    batch = db.batch()
    for km, uid in found[:limit]:
        title, body = "New pickup near you", f"“{a['listing_name']}” ({a['servings']} servings) needs a volunteer, about {km:.1f} km from you."
        batch.set(db.collection("notifications").document(), notification_doc(uid, "pickup_open", title, body, {"request_id": assignment_id}))
        items.append({"user_id": uid, "title": title, "body": body, "path": "/app/volunteer"})
    if items:
        batch.commit()
        push.send_many(items)
    return len(items)


def details(user: CurrentUser, assignment_id: str) -> dict:
    """Exact addresses and phone numbers, only for the people involved (volunteers only after accepting)."""
    db = get_db()
    snap = db.collection("pickup_assignments").document(assignment_id).get()
    a = snap.to_dict() if snap.exists else None
    if not a or user.uid not in a.get("participants", []):
        raise DomainError(404, "That pickup doesn't exist.")
    listing_ref = db.collection("food_listings").document(a["listing_id"])
    pickup = listing_ref.collection("private").document("pickup").get().to_dict() or {}
    donor = db.collection("users").document(a["donor_id"]).get().to_dict() or {}
    out = {"status": a["status"], "mode": a["mode"], "label": rules.STATUS_LABEL.get(a["status"], a["status"]),
           "pickup": {"name": a.get("donor_name"), "address": pickup.get("address"), "notes": pickup.get("notes"),
                      "phone": donor.get("phone"), "geo": pickup.get("geo")},
           "dropoff": None, "volunteer": None}
    if a["mode"] == "volunteer" and a["requester_role"] == "ngo":
        ngo_priv = db.collection("ngos").document(a["requester_id"]).collection("private").document("details").get().to_dict() or {}
        ngo_user = db.collection("users").document(a["requester_id"]).get().to_dict() or {}
        out["dropoff"] = {"name": a["requester_name"], "address": ngo_priv.get("address"), "phone": ngo_user.get("phone"),
                          "geo": ngo_priv.get("geo")}
    if a.get("volunteer_id"):
        vol = db.collection("users").document(a["volunteer_id"]).get().to_dict() or {}
        out["volunteer"] = {"name": a.get("volunteer_name"), "phone": vol.get("phone")}
    return out
