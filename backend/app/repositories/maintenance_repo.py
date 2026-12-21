"""Expiry management for free hosting (no always-on scheduler): call `sweep` from a cron every ~15 minutes."""
import logging
from datetime import datetime, timedelta, timezone

from firebase_admin import firestore as fs
from google.cloud.firestore_v1.base_query import FieldFilter

from app.core.firebase_admin import get_db
from app.core import cache
from app.repositories import history_repo
from app.repositories.notifications import notification_doc
from app.services import push
from app.services import request_rules as rules

log = logging.getLogger(__name__)
WARN_MINUTES = 60
NOTIFICATION_RETENTION_DAYS = 45


def sweep() -> dict:
    db = get_db()
    now = datetime.now(timezone.utc)
    stats = {"expired": 0, "requests_declined": 0, "expiry_warnings": 0, "old_notifications_deleted": 0}
    items: list[dict] = []

    def notify(uid, type_, title, body, path):
        db.collection("notifications").add(notification_doc(uid, type_, title, body))
        items.append({"user_id": uid, "title": title, "body": body, "path": path})

    q = db.collection("food_listings").where(filter=FieldFilter("status", "in", ["available", "reserved"])).limit(300)
    for snap in q.stream():
        d, lid = snap.to_dict(), snap.id
        left = d["expiry_time"] - now
        reqs = None

        if left.total_seconds() <= 0:
            snap.reference.update({"status": "expired", "updated_at": fs.SERVER_TIMESTAMP})
            history_repo.finalize_listing(lid, d, "expired")        # outcome becomes a validated real label for the risk model
            stats["expired"] += 1
            reqs = db.collection("food_requests").where(filter=FieldFilter("listing_id", "==", lid)).stream()
            for r in reqs:
                rd = r.to_dict()
                if rd["status"] == "pending":
                    r.reference.update({"status": "rejected", "updated_at": fs.SERVER_TIMESTAMP})
                    stats["requests_declined"] += 1
                    path = "/app/ngo/requests" if rd["requester_role"] == "ngo" else "/app/consumer/reservations"
                    notify(rd["requester_id"], "request_rejected", "Listing expired",
                           f"“{d['name']}” expired before it could be approved.", path)
        elif left <= timedelta(minutes=WARN_MINUTES) and not d.get("expiry_notified"):
            mins = max(1, int(left.total_seconds() // 60))
            if rules.servings_left(d) > 0:
                notify(d["donor_id"], "expiring_soon", "Food expiring soon",
                       f"“{d['name']}” expires in {mins} min with {rules.servings_left(d)} servings unclaimed.", "/app/donor/listings")
            for r in db.collection("food_requests").where(filter=FieldFilter("listing_id", "==", lid)).stream():
                rd = r.to_dict()
                if rd["status"] == "accepted" and rd.get("fulfilment_status") in ("open", "assigned", "awaiting_handover"):
                    path = "/app/ngo/requests" if rd["requester_role"] == "ngo" else "/app/consumer/reservations"
                    notify(rd["requester_id"], "expiring_soon", "Collect soon",
                           f"“{d['name']}” expires in {mins} min and hasn't been collected yet.", path)
            snap.reference.update({"expiry_notified": True})
            stats["expiry_warnings"] += 1
    # housekeeping: old in-app notifications are re-read on every page load, so don't let them pile up forever
    old = now - timedelta(days=NOTIFICATION_RETENTION_DAYS)
    stale = list(db.collection("notifications").where(filter=F("created_at", "<", old)).limit(400).stream())
    if stale:
        batch = db.batch()
        for snap in stale:
            batch.delete(snap.reference)
        batch.commit()
    stats["old_notifications_deleted"] = len(stale)
    cache.invalidate_live()
    push.send_many(items)
    log.info("sweep done: %s", stats)
    return stats
