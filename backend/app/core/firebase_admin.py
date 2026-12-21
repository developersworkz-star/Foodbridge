"""Firebase Admin SDK initialisation. Credentials come from env vars only."""
import json
import logging
import os
from functools import lru_cache

import firebase_admin
from firebase_admin import credentials, firestore

from app.core.config import get_settings

log = logging.getLogger(__name__)


@lru_cache
def get_app() -> firebase_admin.App:
    s = get_settings()
    options = {"projectId": s.firebase_project_id} if s.firebase_project_id else None
    using_emulator = bool(os.getenv("FIRESTORE_EMULATOR_HOST") or os.getenv("FIREBASE_AUTH_EMULATOR_HOST"))

    if s.firebase_credentials_json:
        cred = credentials.Certificate(json.loads(s.firebase_credentials_json))
    elif s.firebase_credentials_path and os.path.exists(s.firebase_credentials_path):
        cred = credentials.Certificate(s.firebase_credentials_path)
    elif using_emulator:
        cred = credentials.AnonymousCredentials()  # local emulator, no real key needed
    else:
        raise RuntimeError(
            "Firebase credentials not configured. Set FIREBASE_CREDENTIALS_JSON or "
            "FIREBASE_CREDENTIALS_PATH, or run against the emulators. See docs/setup_guide.md."
        )
    return firebase_admin.initialize_app(cred, options)


def get_db():
    return firestore.client(get_app())
