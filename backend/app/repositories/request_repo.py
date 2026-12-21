from datetime import datetime, timezone

from firebase_admin import firestore as fs

from app.core import cache
from app.core.firebase_admin import get_db
from app.middleware.auth import CurrentUser
from app.repositories import assignment_repo, history_repo
from app.repositories.notifications import Outbox
from app.schemas.request import RequestCreate
from app.services import assignment_rules
from app.services import request_rules as rules
from app.utils.errors import DomainError


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _display_name(user_doc: dict) -> str:
    return user_doc.get("organization_name") or user_doc.get("name") or "Someone"


def create_request(user: CurrentUser, body: RequestCreate) -> dict:
    db = get_db()
    listing_ref = db.collection("food_listings").document(body.listing_id)
    # One request per requester per listing; a stable id also makes double-clicks harmless.
    req_ref = db.collection("food_requests").document(f"{body.listing_id}_{user.uid}")
    requester_name = _display_name(db.collection("users").document(user.uid).get().to_dict() or {})
    is_consumer = user.role == "consumer"
    outbox = Outbox()

    @fs.transactional
    def _txn(txn):
        outbox.reset()
        l_snap = listing_ref.get(transaction=txn)
        r_snap = req_ref.get(transaction=txn)
        listing = l_snap.to_dict() if l_snap.exists else None
        rules.ensure_requestable(listing, role=user.role, servings=body.servings, now=_now())

        if r_snap.exists:
            prev = r_snap.to_dict()["status"]
            if prev == "rejected":
                raise DomainError(409, "The donor declined your earlier request for this food.")
            if prev != "cancelled":
                raise DomainError(409, "You already have a request for this food.")

        price = float(listing.get("price_per_serving_inr", 0) or 0)
        status = "accepted" if is_consumer else "pending"   # consumer reservations are instant
        req = {
            "listing_id": body.listing_id, "listing_name": listing["name"],
            "donor_id": listing["donor_id"], "donor_name": listing.get("donor_name"),
            "requester_id": user.uid, "requester_role": user.role, "requester_name": requester_name,
            "servings": body.servings, "quantity_kg": rules.kg_for(listing, body.servings),
            "price_per_serving_inr": price, "total_price_inr": round(price * body.servings, 2),
            "note": body.note, "status": status, "auto_approved": is_consumer,
            "fulfilment_status": None, "fulfilment_mode": None,
        }
        listing_updates = {"request_count": fs.Increment(1), "updated_at": fs.SERVER_TIMESTAMP}
        if is_consumer:
            listing_updates.update(rules.apply_reserve(listing, body.servings))
            a_doc, t_doc, f_status = assignment_repo.new_assignment_docs(
                req_ref.id, listing, body.listing_id, req, "self", None)
            req.update(fulfilment_status=f_status, fulfilment_mode="self")
            txn.set(db.collection("pickup_assignments").document(req_ref.id), a_doc)
            txn.set(db.collection("delivery_tracking").document(req_ref.id), t_doc)
        txn.set(req_ref, {**req, "created_at": fs.SERVER_TIMESTAMP, "updated_at": fs.SERVER_TIMESTAMP})
        txn.set(db.collection("demand_history").document(req_ref.id), history_repo.demand_row(user.uid, user.role, listing, body.servings))
        txn.update(listing_ref, listing_updates)

        title = "New reservation" if is_consumer else "New food request"
        outbox.queue(txn, db, listing["donor_id"], "request_received", title,
                     f"{requester_name} wants {body.servings} serving{'s' if body.servings != 1 else ''} of “{listing['name']}”.",
                     {"request_id": req_ref.id, "listing_id": body.listing_id}, "/app/donor/requests")
        return status

    status = _txn(db.transaction())
    cache.invalidate_live()
    outbox.flush()
    return {"id": req_ref.id, "status": status}


def decide_request(user: CurrentUser, request_id: str, action: str) -> dict:
    db = get_db()
    req_ref = db.collection("food_requests").document(request_id)
    outbox = Outbox()

    @fs.transactional
    def _txn(txn):
        outbox.reset()
        r_snap = req_ref.get(transaction=txn)
        if not r_snap.exists or r_snap.to_dict().get("donor_id") != user.uid:
            raise DomainError(404, "That request doesn't exist.")
        req = r_snap.to_dict()
        if req["status"] != "pending":
            raise DomainError(409, f"This request was already {req['status']}.")
        listing_ref = db.collection("food_listings").document(req["listing_id"])
        l_snap = listing_ref.get(transaction=txn)
        listing = l_snap.to_dict() if l_snap.exists else None
        ngo_ref = db.collection("ngos").document(req["requester_id"])
        ngo = (ngo_ref.get(transaction=txn).to_dict() or {}) if req["requester_role"] == "ngo" else {}
        now = _now()
        notice_path = "/app/ngo/requests" if req["requester_role"] == "ngo" else "/app/consumer/reservations"

        if action == "approve":
            # Re-check stock inside the transaction so two approvals can't over-allocate.
            rules.ensure_requestable(listing, role=None, servings=req["servings"], now=now)
            txn.update(listing_ref, {**rules.apply_reserve(listing, req["servings"]), "updated_at": fs.SERVER_TIMESTAMP})
            mode = "volunteer" if req["requester_role"] == "ngo" else "self"
            a_doc, t_doc, f_status = assignment_repo.new_assignment_docs(
                request_id, listing, req["listing_id"], req, mode, ngo.get("geo_public"))
            txn.set(db.collection("pickup_assignments").document(request_id), a_doc)
            txn.set(db.collection("delivery_tracking").document(request_id), t_doc)
            if req["requester_role"] == "ngo":
                txn.update(ngo_ref, {"requests_accepted": fs.Increment(1)})   # feeds the reliability score
            txn.update(req_ref, {"status": "accepted", "fulfilment_status": f_status, "fulfilment_mode": mode,
                                 "updated_at": fs.SERVER_TIMESTAMP})
            new_status, ntype, title = "accepted", "request_approved", "Request approved"
            body = f"{req['donor_name']} approved your request for “{req['listing_name']}”. Pickup details are now available."
        else:
            txn.update(req_ref, {"status": "rejected", "updated_at": fs.SERVER_TIMESTAMP})
            new_status, ntype, title = "rejected", "request_rejected", "Request declined"
            body = f"{req['donor_name']} couldn't fulfil your request for “{req['listing_name']}”."

        outbox.queue(txn, db, req["requester_id"], ntype, title, body,
                     {"request_id": request_id, "listing_id": req["listing_id"]}, notice_path)
        return new_status, (req["requester_role"] == "ngo" and action == "approve")

    status, needs_volunteer = _txn(db.transaction())
    cache.invalidate_live()
    outbox.flush()
    return {"id": request_id, "status": status, "needs_volunteer": needs_volunteer}


def cancel_request(user: CurrentUser, request_id: str) -> dict:
    db = get_db()
    req_ref = db.collection("food_requests").document(request_id)
    a_ref = db.collection("pickup_assignments").document(request_id)
    t_ref = db.collection("delivery_tracking").document(request_id)
    outbox = Outbox()

    @fs.transactional
    def _txn(txn):
        outbox.reset()
        r_snap = req_ref.get(transaction=txn)
        if not r_snap.exists or r_snap.to_dict().get("requester_id") != user.uid:
            raise DomainError(404, "That request doesn't exist.")
        req = r_snap.to_dict()
        if req["status"] not in ("pending", "accepted"):
            raise DomainError(409, f"A {req['status']} request can't be cancelled.")
        listing_ref = db.collection("food_listings").document(req["listing_id"])
        l_snap = listing_ref.get(transaction=txn)
        a_snap = a_ref.get(transaction=txn)
        a = a_snap.to_dict() if a_snap.exists else None
        now = _now()

        if req["status"] == "accepted":
            if a and not assignment_rules.can_cancel(a):
                raise DomainError(409, "The food has already been picked up, so this can't be cancelled.")
            if l_snap.exists:
                txn.update(listing_ref, {**rules.apply_release(l_snap.to_dict(), req["servings"], now),
                                         "updated_at": fs.SERVER_TIMESTAMP})
            if a:
                txn.update(a_ref, {"status": assignment_rules.CANCELLED, "updated_at": fs.SERVER_TIMESTAMP})
                txn.update(t_ref, {"status": assignment_rules.CANCELLED, "updated_at": fs.SERVER_TIMESTAMP,
                                   "events": fs.ArrayUnion([{"status": "cancelled", "at": now, "by": user.role, "action": "cancel"}])})
                if a.get("volunteer_id"):
                    outbox.queue(txn, db, a["volunteer_id"], "pickup_cancelled", "Pickup cancelled",
                                 f"The pickup of “{req['listing_name']}” was cancelled.", {"request_id": request_id}, "/app/volunteer")
        txn.update(req_ref, {"status": "cancelled", "fulfilment_status": assignment_rules.CANCELLED if a else None,
                             "updated_at": fs.SERVER_TIMESTAMP})
        outbox.queue(txn, db, req["donor_id"], "request_cancelled", "Request cancelled",
                     f"{req['requester_name']} cancelled their request for “{req['listing_name']}”.",
                     {"request_id": request_id, "listing_id": req["listing_id"]}, "/app/donor/requests")

    _txn(db.transaction())
    cache.invalidate_live()
    outbox.flush()
    return {"id": request_id, "status": "cancelled"}


def pickup_info(user: CurrentUser, request_id: str) -> dict:
    """Exact address + donor phone, only to the two parties and only once approved."""
    db = get_db()
    snap = db.collection("food_requests").document(request_id).get()
    req = snap.to_dict() if snap.exists else None
    if not req or user.uid not in (req["requester_id"], req["donor_id"]):
        raise DomainError(404, "That request doesn't exist.")
    if req["status"] not in ("accepted", "completed"):
        raise DomainError(403, "Pickup details are shared once the donor approves the request.")
    listing_ref = db.collection("food_listings").document(req["listing_id"])
    pickup = listing_ref.collection("private").document("pickup").get().to_dict() or {}
    listing = listing_ref.get().to_dict() or {}
    donor = db.collection("users").document(req["donor_id"]).get().to_dict() or {}
    return {"address": pickup.get("address"), "notes": pickup.get("notes"), "donor_name": req.get("donor_name"),
            "donor_phone": donor.get("phone"), "expiry_time": listing.get("expiry_time")}
