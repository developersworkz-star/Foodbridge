from firebase_admin import auth as fb_auth

from app.core.firebase_admin import get_app
from app.models.enums import NEEDS_VERIFICATION, Role
from app.repositories import user_repo
from app.schemas.user import RegisterRequest


def register_user(uid: str, email: str | None, req: RegisterRequest) -> dict:
    role = Role(req.role)
    needs_review = role in NEEDS_VERIFICATION
    verified = not needs_review
    vstatus = "pending" if needs_review else "not_required"

    doc = user_repo.create_profile(uid, email, req.model_dump(), verified=verified,
                                   verification_status=vstatus)
    # Custom claims are the source of truth for Firestore rules and API guards.
    fb_auth.set_custom_user_claims(uid, {"role": role.value, "verified": verified}, app=get_app())
    return {"uid": uid, **{k: doc[k] for k in ("role", "name", "email", "status", "verified",
                                                 "verification_status", "organization_name")}}
