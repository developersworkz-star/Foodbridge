from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, get_current_user
from app.repositories import user_repo
from app.schemas.user import ProfileResponse, RegisterRequest
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=ProfileResponse, status_code=201)
@limiter.limit(get_settings().rate_limit_write)
def register(request: Request, body: RegisterRequest, user: CurrentUser = Depends(get_current_user)):
    # Duplicates are refused inside create_profile's transaction (the profile document already exists -> 409). We deliberately do
    # NOT refuse on the role claim alone: after a database wipe the sign-in still carries an old role but has no profile, and that
    # account must be able to register again. Registering always resets the claims (donors/NGOs back to unverified), so this
    # can't be used to gain privileges, and 'admin' can't be chosen here.
    try:
        return auth_service.register_user(user.uid, user.email, body)
    except user_repo.UserAlreadyExists:
        raise HTTPException(status.HTTP_409_CONFLICT, "This account already has a profile.")


@router.get("/me", response_model=ProfileResponse)
def me(user: CurrentUser = Depends(get_current_user)):
    profile = user_repo.get_user(user.uid)
    if not profile:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found. Complete registration first.")
    return {"uid": user.uid, **{k: profile.get(k) for k in (
        "role", "name", "email", "status", "verified", "verification_status", "organization_name")}}
