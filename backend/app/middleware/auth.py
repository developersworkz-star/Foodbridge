"""Token verification and role guards. Roles come from custom claims set server-side."""
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, HTTPException, Request, status
from firebase_admin import auth as fb_auth

from app.core import suspended
from app.core.firebase_admin import get_app


@dataclass
class CurrentUser:
    uid: str
    email: Optional[str]
    role: Optional[str]      # None until the profile has been created
    verified: bool


def get_current_user(request: Request) -> CurrentUser:
    header = request.headers.get("Authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in to continue.")
    try:
        decoded = fb_auth.verify_id_token(token, app=get_app())
    except Exception:  # expired, malformed, wrong project, revoked...
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session has expired. Sign in again.")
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
