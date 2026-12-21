"""Read validated REAL records from Firestore for retraining (uses the same credentials as the backend)."""
import json
import os
from pathlib import Path

import pandas as pd

from ai_engine.config import ROOT


def _load_env() -> None:
    env = ROOT / "backend" / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


def get_db():
    _load_env()
    import firebase_admin
    from firebase_admin import credentials, firestore
    if not firebase_admin._apps:
        cred_json, cred_path = os.getenv("FIREBASE_CREDENTIALS_JSON"), os.getenv("FIREBASE_CREDENTIALS_PATH")
        if cred_json:
            cred = credentials.Certificate(json.loads(cred_json))
        elif cred_path and (ROOT / "backend" / cred_path).exists():
            cred = credentials.Certificate(str(ROOT / "backend" / cred_path))
        elif cred_path and Path(cred_path).exists():
            cred = credentials.Certificate(cred_path)
        elif os.getenv("FIRESTORE_EMULATOR_HOST"):
            cred = credentials.AnonymousCredentials()
        else:
            raise RuntimeError("Firebase credentials not found. Set FIREBASE_CREDENTIALS_PATH in backend/.env.")
        firebase_admin.initialize_app(cred, {"projectId": os.getenv("FIREBASE_PROJECT_ID")} if os.getenv("FIREBASE_PROJECT_ID") else None)
    return firestore.client()


def fetch_real(collection: str, limit: int = 50000) -> pd.DataFrame:
    """Only rows marked source == 'real' AND validated == True are ever used for training."""
    from google.cloud.firestore_v1.base_query import FieldFilter
    q = (get_db().collection(collection).where(filter=FieldFilter("source", "==", "real"))
         .where(filter=FieldFilter("validated", "==", True)).limit(limit))
    rows = [{"_id": d.id, **d.to_dict()} for d in q.stream()]
    return pd.DataFrame(rows)


def write_training_metadata(doc: dict) -> None:
    from firebase_admin import firestore
    get_db().collection("model_training_metadata").add({**doc, "created_at": firestore.SERVER_TIMESTAMP})
