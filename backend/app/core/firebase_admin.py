"""Firebase Admin SDK initialisation. Credentials come from env vars only."""
import json
import logging
import os
from functools import lru_cache

import firebase_admin
from firebase_admin import credentials, firestore

from app.core.auth_errors import check_project_match
from app.core.config import get_settings

log = logging.getLogger(__name__)


class ConfigError(RuntimeError):
    """The server's Firebase settings are wrong. The message is safe to show: it never contains key material."""


@lru_cache
def get_app() -> firebase_admin.App:
    s = get_settings()
    using_emulator = bool(os.getenv("FIRESTORE_EMULATOR_HOST") or os.getenv("FIREBASE_AUTH_EMULATOR_HOST"))

    if s.firebase_credentials_json:
        try:
            info = json.loads(s.firebase_credentials_json)
        except json.JSONDecodeError as e:
            raise ConfigError(f"FIREBASE_CREDENTIALS_JSON isn't valid JSON ({e.msg} at line {e.lineno} column {e.colno}). Paste the whole key file exactly as downloaded.") from None
        try:
            cred = credentials.Certificate(info)
        except Exception as e:
            raise ConfigError(f"FIREBASE_CREDENTIALS_JSON was rejected as a service-account key ({type(e).__name__}). Download a fresh key from Firebase, Project settings, Service accounts.") from None
    elif s.firebase_credentials_path and os.path.exists(s.firebase_credentials_path):
        try:
            cred = credentials.Certificate(s.firebase_credentials_path)
        except Exception as e:
            raise ConfigError(f"The key file at FIREBASE_CREDENTIALS_PATH was rejected ({type(e).__name__}).") from None
    elif using_emulator:
        cred = credentials.AnonymousCredentials()      # local emulator, no real key needed
    else:
        raise ConfigError("Firebase credentials not configured. Set FIREBASE_CREDENTIALS_JSON (hosting) or FIREBASE_CREDENTIALS_PATH (local), or use the emulators. See docs/setup_guide.md.")

    options = None
    if isinstance(cred, credentials.Certificate):
        problem = check_project_match(s.firebase_project_id, cred.project_id)
        if problem:
            raise ConfigError(problem)
        # the key itself names the project; no override that could point token checks at a different one
    elif s.firebase_project_id:
        options = {"projectId": s.firebase_project_id}
    return firebase_admin.initialize_app(cred, options)


def describe() -> dict:
    """Public, secret-free summary used by GET /health/config to compare the API with the website's Firebase project."""
    s = get_settings()
    info: dict = {"environment": s.app_env, "configured_project_id": s.firebase_project_id or None, "cors_origins": s.cors_origin_list}
    try:
        app = get_app()
        info.update(admin_sdk_project_id=app.project_id, credentials="ok",
                    project_match=(not s.firebase_project_id) or s.firebase_project_id == app.project_id)
    except ConfigError as e:
        info.update(credentials="error", error="ConfigError", detail=str(e))
    except Exception as e:
        info.update(credentials="error", error=type(e).__name__)
    return info


def get_db():
    return firestore.client(get_app())
