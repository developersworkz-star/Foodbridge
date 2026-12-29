"""Token verification and role guards. Roles come from custom claims set server-side."""
import logging
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from firebase_admin import auth as fb_auth

from app.core import suspended
from app.core.auth_errors import MISCONFIGURED, classify_token_error
from app.core.firebase_admin import get_app


log = logging.getLogger(__name__)


@dataclass
class CurrentUser:
    uid: str
    email: Optional[str]
    role: Optional[str]      # None until the profile has been created
    verified: bool


def _verify(token: str, app):
    """Check the token with a little tolerance for clock differences. Older firebase-admin releases don't accept that option."""
    try:
        return fb_auth.verify_id_token(token, app=app, clock_skew_seconds=10)
    except TypeError:
        return fb_auth.verify_id_token(token, app=app)


def get_current_user(request: Request) -> CurrentUser:
    header = request.headers.get("Authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in to continue.")
    try:
        app = get_app()
    except Exception:       # missing/invalid key, project mismatch: a SERVER problem, never reported as the user's expired session
        log.exception("Firebase Admin is misconfigured; cannot verify sign-ins")
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, MISCONFIGURED)
    try:
        decoded = _verify(token, app)
    except Exception as exc:
        code, message, reason = classify_token_error(exc)
        (log.error if code >= 500 else log.warning)("ID token rejected: %s", reason)   # never logs the token itself
        raise HTTPException(code, message)
    if decoded.get("suspended") or decoded["uid"] in suspended.UIDS:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account has been suspended. Contact support if you think this is a mistake.")
    return CurrentUser(
        uid=decoded["uid"],
        email=decoded.get("email"),
        role=decoded.get("role"),
        verified=bool(decoded.get("verified", False)),
    )


def require_role(*roles: str):
    def guard(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your account type can't do this.")
        return user
    return guard


def require_verified(*roles: str):
    """Role check plus admin approval (donors and NGOs must be verified)."""
    def guard(user: CurrentUser = Depends(require_role(*roles))) -> CurrentUser:
        if not user.verified:
            raise HTTPException(status.HTTP_403_FORBIDDEN,
                                "Your account is awaiting verification by an admin.")
        return user
    return guard
