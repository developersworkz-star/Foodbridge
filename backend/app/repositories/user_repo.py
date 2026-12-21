"""Firestore access for user/profile documents."""
from typing import Optional

from firebase_admin import firestore as fs

from app.core.firebase_admin import get_db
from app.core.legal import TERMS_VERSION

ROLE_COLLECTION = {"donor": "businesses", "ngo": "ngos", "volunteer": "volunteers"}


class UserAlreadyExists(Exception):
    pass


def get_user(uid: str) -> Optional[dict]:
    snap = get_db().collection("users").document(uid).get()
    return snap.to_dict() if snap.exists else None


def create_profile(uid: str, email: Optional[str], data: dict, *, verified: bool,
                   verification_status: str) -> dict:
    """Create users/{uid} (+ role document) atomically. Fails if the profile exists."""
    db = get_db()
    user_ref = db.collection("users").document(uid)
    role = data["role"]

    user_doc = {
        "role": role,
        "name": data["name"],
        "email": email,
        "phone": data.get("phone"),
        "status": "active",
        "verified": verified,
        "verification_status": verification_status,
        "organization_name": data.get("organization_name"),
        "fcm_tokens": [],
        "terms_version": TERMS_VERSION, "terms_accepted_at": fs.SERVER_TIMESTAMP,     # consent record
        "created_at": fs.SERVER_TIMESTAMP,
        "updated_at": fs.SERVER_TIMESTAMP,
    }

    @fs.transactional
    def _txn(txn):
        if user_ref.get(transaction=txn).exists:
            raise UserAlreadyExists()
        txn.set(user_ref, user_doc)
        coll = ROLE_COLLECTION.get(role)
        if coll:
            base = db.collection(coll).document(uid)
            public = {"owner_uid": uid, "name": data.get("organization_name") or data["name"],
                      "verification_status": verification_status,
                      "created_at": fs.SERVER_TIMESTAMP, "updated_at": fs.SERVER_TIMESTAMP}
            if role == "donor":
                public["type"] = data["organization_type"]
            if role == "ngo":
                public.update({"type": data["organization_type"], "categories_accepted": [],
                               "fulfilment_rate": None})
            if role == "volunteer":
                public.update({"availability": [], "completed_count": 0})
            txn.set(base, public)
            if role in ("donor", "ngo"):
                txn.set(base.collection("private").document("details"), {
                    "address": data["address"], "city": data["city"], "phone": data.get("phone"),
                    "registration_number": data.get("registration_number"), "website": data.get("website"),
                    "geo": None,  # filled via geocoding in Phase 2
                    "updated_at": fs.SERVER_TIMESTAMP,
                })

    _txn(db.transaction())
    return user_doc


def _agg(q):
    return q.get()[0][0].value


def public_impact_totals() -> dict:
    """Landing-page totals. Uses Firestore aggregation queries (count/sum), which cost about 1 read per 1,000 documents
    instead of 1 read per document. 'active_*' are VERIFIED donors/NGOs on the platform (cheap to count)."""
    from google.cloud.firestore_v1.base_query import FieldFilter as F
    db = get_db()
    users = db.collection("users")
    try:
        col = db.collection("impact_records")
        n, kg, servings = int(_agg(col.count())), float(_agg(col.sum("kg")) or 0), int(_agg(col.sum("servings")) or 0)
    except Exception:                                   # older client library: fall back to a small bounded scan
        kg = servings = n = 0
        for snap in db.collection("impact_records").limit(500).stream():
            d = snap.to_dict(); kg += float(d.get("kg", 0) or 0); servings += int(d.get("servings", 0) or 0); n += 1
    def verified(role):
        try:
            return int(_agg(users.where(filter=F("role", "==", role)).where(filter=F("verification_status", "==", "approved")).count()))
        except Exception:
            return 0
    return {"donations": n, "kg_rescued": round(kg, 1), "meals_supported": servings,
            "active_donors": verified("donor"), "active_ngos": verified("ngo")}
