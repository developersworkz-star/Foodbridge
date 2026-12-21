from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_role
from app.repositories import account_repo

router = APIRouter(prefix="/api/account", tags=["account"])
anyone = require_role("donor", "ngo", "consumer", "volunteer", "admin")     # roles only; unverified organisations may export or delete too


class DeleteAccount(BaseModel):
    confirm: Literal["DELETE"]


@router.get("/export")
@limiter.limit("6/minute")
def export(request: Request, user: CurrentUser = Depends(anyone)):
    """Download everything we hold about you (privacy: right of access)."""
    return account_repo.export_data(user.uid, user.role)


@router.post("/delete")
@limiter.limit("3/minute")
def delete(request: Request, body: DeleteAccount, user: CurrentUser = Depends(anyone)):
    """Delete your account. Refused while you have live listings, open requests or accepted pickups."""
    return account_repo.delete_account(user.uid, user.role)
