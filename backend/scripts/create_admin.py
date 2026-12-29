"""Make an existing account an admin. Admins can't self-register.

    python -m scripts.create_admin you@example.com "Your Name" [--yes]

IMPORTANT: this changes the Firebase project your credentials point at. For the live site that must be the PRODUCTION project,
so set the production key first (the script prints the project and asks you to type its ID to confirm):

    $env:FIREBASE_CREDENTIALS_PATH = "./prod-firebase-adminsdk.json"      # PowerShell; leave FIREBASE_PROJECT_ID unset or set to the prod ID

The person must already exist in that project's Authentication (sign up once on the live site). Afterwards they sign out and in.
"""
import argparse
import sys

from firebase_admin import auth as fb_auth
from firebase_admin import firestore as fs

from app.core.firebase_admin import ConfigError, get_app, get_db


def main(email: str, name: str, assume_yes: bool) -> int:
    try:
        app = get_app()
    except ConfigError as e:
        print(f"Cannot start: {e}")
        return 2
    print(f"Firebase project: {app.project_id}")
    if not assume_yes:
        typed = input(f"Type the project ID ({app.project_id}) to confirm you mean THIS project: ").strip()
        if typed != app.project_id:
            print("Not confirmed. Nothing was changed.")
            return 1
    try:
        user = fb_auth.get_user_by_email(email, app=app)
    except fb_auth.UserNotFoundError:
        print(f"No account with email {email} exists in project {app.project_id}. Sign up on the site first, using that same project, then run this again.")
        return 1
    before = dict(user.custom_claims or {})
    fb_auth.set_custom_user_claims(user.uid, {**before, "role": "admin", "verified": True}, app=app)
    ref = get_db().collection("users").document(user.uid)
    base = {"role": "admin", "name": name, "email": email, "status": "active", "verified": True,
            "verification_status": "not_required", "updated_at": fs.SERVER_TIMESTAMP}
    if not ref.get().exists:                      # don't wipe existing push tokens or the original creation time
        base.update(fcm_tokens=[], created_at=fs.SERVER_TIMESTAMP)
    ref.set(base, merge=True)
    print(f"{email} is now an admin in project {app.project_id} (uid {user.uid}; claims before: {before or 'none'}).")
    print("They must sign out and sign in again, or open Account and press 'Refresh my sign-in'.")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Make an existing account an admin.")
    ap.add_argument("email"); ap.add_argument("name"); ap.add_argument("--yes", action="store_true", help="skip the project confirmation")
    a = ap.parse_args()
    sys.exit(main(a.email, a.name, a.yes))
