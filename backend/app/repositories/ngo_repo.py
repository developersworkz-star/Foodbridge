from datetime import datetime, timedelta, timezone

from google.cloud.firestore_v1.base_query import FieldFilter

from app.core.firebase_admin import get_db


def load_approved_ngos(limit: int = 200) -> list[dict]:
    """Public NGO fields only (coarse location, preferences, reliability counters)."""
    out = []
    for s in get_db().collection("ngos").where(filter=FieldFilter("verification_status", "==", "approved")).limit(limit).stream():
        d = s.to_dict()
        out.append({"id": s.id, **d})
    return out


def committed_kg_by_ngo(hours: int = 24, limit: int = 500) -> dict[str, float]:
    """Food already promised to each NGO in the last `hours` (used for the capacity score)."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    out: dict[str, float] = {}
    q = get_db().collection("food_requests").where(filter=FieldFilter("status", "==", "accepted")).limit(limit)
    for s in q.stream():
        d = s.to_dict()
        created = d.get("created_at")
        if d.get("requester_role") == "ngo" and created and created >= cutoff:
            out[d["requester_id"]] = out.get(d["requester_id"], 0.0) + float(d.get("quantity_kg", 0))
    return out
