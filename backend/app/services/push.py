"""Firebase Cloud Messaging push (free on the Spark plan). Best effort: a failure never breaks the request."""
import logging

from firebase_admin import firestore as fs
from firebase_admin import messaging

from app.core.firebase_admin import get_app, get_db

log = logging.getLogger(__name__)


def send_many(items: list[dict]) -> None:
    if not items:
        return
    try:
        db = get_db()
        for it in items:
            snap = db.collection("users").document(it["user_id"]).get()
            tokens = ((snap.to_dict() or {}).get("fcm_tokens") or []) if snap.exists else []
            tokens = [t for t in tokens if isinstance(t, str)][:10]
            if not tokens:
                continue
            msg = messaging.MulticastMessage(
                tokens=tokens,
                notification=messaging.Notification(title=it["title"], body=it["body"]),
                data={"path": it.get("path", "/app")},
            )
            resp = messaging.send_each_for_multicast(msg, app=get_app())
            dead = [tokens[i] for i, r in enumerate(resp.responses)
                    if not r.success and isinstance(r.exception, (messaging.UnregisteredError, messaging.SenderIdMismatchError))]
            if dead:   # prune tokens for uninstalled/blocked browsers
                db.collection("users").document(it["user_id"]).update({"fcm_tokens": fs.ArrayRemove(dead)})
    except Exception:
        log.exception("Push notification failed (ignored; in-app notification was still saved)")
