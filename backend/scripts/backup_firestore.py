"""Dump the main collections to JSON-lines files. The Spark (free) plan has no managed export, so use this for periodic backups.

    python -m scripts.backup_firestore            (from backend/, venv active, credentials configured)

Writes backups/YYYY-MM-DD/<collection>.jsonl at the project root. The files contain PERSONAL DATA: store them securely, never
commit them (backups/ is git-ignored), and delete old ones. Each document costs one Firestore read, so run it sparingly.
Large images (listing thumbnails) are left out. Private sub-documents (exact addresses) are not included.
"""
import json
from datetime import datetime, timezone
from pathlib import Path

from app.core.firebase_admin import get_db

COLLECTIONS = ["users", "businesses", "ngos", "volunteers", "food_listings", "food_requests", "pickup_assignments", "delivery_tracking",
               "impact_records", "reports", "notifications", "restaurant_history", "demand_history", "food_listing_history",
               "admin_actions", "model_training_metadata"]
DROP = {"thumb", "fcm_tokens"}


def main() -> None:
    db = get_db()
    out = Path(__file__).resolve().parents[2] / "backups" / datetime.now(timezone.utc).strftime("%Y-%m-%d")
    out.mkdir(parents=True, exist_ok=True)
    for name in COLLECTIONS:
        n = 0
        with open(out / f"{name}.jsonl", "w", encoding="utf-8") as f:
            for snap in db.collection(name).stream():
                f.write(json.dumps({"id": snap.id, **{k: v for k, v in snap.to_dict().items() if k not in DROP}}, default=str, ensure_ascii=False) + "\n")
                n += 1
        print(f"{name}: {n} documents")
    print(f"Saved to {out}. This folder contains personal data; keep it private.")


if __name__ == "__main__":
    main()
