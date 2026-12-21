"""Approve a donor/NGO account (temporary stand-in until the Phase 5 admin dashboard).

Usage (from backend/, venv active):
    python -m scripts.verify_user donor@example.com
The user's browser picks up the change automatically within a few seconds.
"""
import sys

from firebase_admin import auth as fb_auth
from firebase_admin import firestore as fs

from app.core.firebase_admin import get_app, get_db
from app.repositories.user_repo import ROLE_COLLECTION


def main(email: str):
    user = fb_auth.get_user_by_email(email, app=get_app())
    claims = dict(user.custom_claims or {})
    role = claims.get("role")
    if role not in ("donor", "ngo"):
        sys.exit(f"{email} has role {role!r}; only donor and ngo accounts need verification.")
    claims["verified"] = True
    fb_auth.set_custom_user_claims(user.uid, claims, app=get_app())
    db = get_db()
    db.collection("users").document(user.uid).update(
        {"verified": True, "verification_status": "approved", "updated_at": fs.SERVER_TIMESTAMP})
    db.collection(ROLE_COLLECTION[role]).document(user.uid).update(
        {"verification_status": "approved", "updated_at": fs.SERVER_TIMESTAMP})
    print(f"Verified {email} ({role}).")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
