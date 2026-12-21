from firebase_admin import firestore as fs

from app.core.firebase_admin import get_db
from app.middleware.auth import CurrentUser
from app.schemas.admin import ReportCreate
from app.utils.errors import DomainError


def create_report(user: CurrentUser, body: ReportCreate) -> dict:
    """Any signed-in, verified person can report a listing, a user, or a request they're part of."""
    db = get_db()
    target_user = None
    if body.target_type == "listing":
        snap = db.collection("food_listings").document(body.target_id).get()
        if not snap.exists:
            raise DomainError(404, "That listing doesn't exist.")
        target_user = snap.to_dict()["donor_id"]
    elif body.target_type == "user":
        if not db.collection("users").document(body.target_id).get().exists:
            raise DomainError(404, "That account doesn't exist.")
        target_user = body.target_id
    else:
        snap = db.collection("food_requests").document(body.target_id).get()
        r = snap.to_dict() if snap.exists else None
        if not r or user.uid not in (r["donor_id"], r["requester_id"]):
            raise DomainError(404, "That request doesn't exist.")
        target_user = r["requester_id"] if user.uid == r["donor_id"] else r["donor_id"]
    if target_user == user.uid:
        raise DomainError(400, "You can't report your own account or listing.")

    ref = db.collection("reports").document(f"{user.uid}_{body.target_type}_{body.target_id}")   # one report per person per target
    existing = ref.get()
    if existing.exists and existing.to_dict().get("status") == "open":
        raise DomainError(409, "You've already reported this. We'll review it soon.")
    me = db.collection("users").document(user.uid).get().to_dict() or {}
    ref.set({
        "reporter_id": user.uid, "reporter_name": me.get("organization_name") or me.get("name"), "reporter_role": user.role,
        "target_type": body.target_type, "target_id": body.target_id, "target_user_id": target_user,
        "category": body.category, "details": body.details, "status": "open", "created_at": fs.SERVER_TIMESTAMP,
    })
    return {"id": ref.id, "status": "open"}
