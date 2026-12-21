from firebase_admin import firestore as fs

from app.core.firebase_admin import get_db
from app.schemas.profile import LocationUpdate
from app.utils.geo import coarse

COLLECTION = {"donor": "businesses", "ngo": "ngos", "volunteer": "volunteers"}


def set_location(uid: str, role: str, body: LocationUpdate) -> dict:
    """Exact coordinates stay private; the public document only gets a ~1 km rounded point."""
    db = get_db()
    ref = db.collection(COLLECTION[role]).document(uid)
    exact = {"lat": body.lat, "lng": body.lng}
    batch = db.batch()
    batch.update(ref, {"geo_public": coarse(body.lat, body.lng), "updated_at": fs.SERVER_TIMESTAMP})
    if role == "volunteer":
        batch.update(ref, {"geo": exact})
    else:
        priv = {"geo": exact, "updated_at": fs.SERVER_TIMESTAMP}
        if body.address:
            priv["address"] = body.address
        if body.city:
            priv["city"] = body.city
        batch.set(ref.collection("private").document("details"), priv, merge=True)
    batch.commit()
    return {"geo_public": coarse(body.lat, body.lng)}
