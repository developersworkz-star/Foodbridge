"""One-time CLI to create/promote an admin. Admins cannot self-register.

Usage (from backend/, with credentials configured):
    python -m scripts.create_admin you@example.com "Your Name"
The user must already exist in Firebase Authentication (sign up once in the app,
or create them in the Firebase console), then run this to grant the admin role.
"""
import sys

from firebase_admin import auth as fb_auth
from firebase_admin import firestore as fs

from app.core.firebase_admin import get_app, get_db


def main(email: str, name: str):
    user = fb_auth.get_user_by_email(email, app=get_app())
    fb_auth.set_custom_user_claims(user.uid, {"role": "admin", "verified": True}, app=get_app())
    get_db().collection("users").document(user.uid).set({
        "role": "admin", "name": name, "email": email, "status": "active", "verified": True,
        "verification_status": "not_required", "fcm_tokens": [],
        "created_at": fs.SERVER_TIMESTAMP, "updated_at": fs.SERVER_TIMESTAMP,
    }, merge=True)
    print(f"{email} is now an admin. They must sign out and in again to refresh their token.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
