from typing import Optional

from firebase_admin import firestore as fs


def notification_doc(user_id: str, type_: str, title: str, body: str, data: Optional[dict] = None) -> dict:
    """In-app notification record: always written, and the fallback when push isn't available."""
    return {"user_id": user_id, "type": type_, "title": title, "body": body, "read": False,
            "data": data or {}, "created_at": fs.SERVER_TIMESTAMP}


class Outbox:
    """Queues notifications inside a transaction. Push is only sent after the transaction commits
    (a transaction can retry, and we must not push for a write that didn't happen)."""

    def __init__(self):
        self.items: list[dict] = []

    def reset(self):
        self.items.clear()

    def queue(self, txn, db, user_id: Optional[str], type_: str, title: str, body: str,
              data: Optional[dict] = None, path: str = "/app"):
        if not user_id:
            return
        txn.set(db.collection("notifications").document(), notification_doc(user_id, type_, title, body, data))
        self.items.append({"user_id": user_id, "title": title, "body": body, "path": path})

    def flush(self):
        from app.services import push   # local import avoids an import cycle
        push.send_many(self.items)
