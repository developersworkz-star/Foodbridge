from typing import Literal, Optional

from fastapi import APIRouter, Depends, Path, Query, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import admin_repo
from app.schemas.admin import ListingRemoval, ReportResolution, UserStatusAction, VerificationDecision

router = APIRouter(prefix="/api/admin", tags=["admin"])
admin_only = require_verified("admin")      # server-side role check; the frontend menu is only a convenience
ID = Path(pattern=r"^[A-Za-z0-9_\-]{1,200}$")
write = get_settings().rate_limit_write


@router.get("/overview")
def overview(_: CurrentUser = Depends(admin_only)):
    return admin_repo.overview()


@router.get("/verifications")
def verifications(status: Literal["pending", "rejected", "approved"] = "pending", _: CurrentUser = Depends(admin_only)):
    return admin_repo.list_verifications(status)


@router.post("/verifications/{uid}")
@limiter.limit(write)
def decide(request: Request, body: VerificationDecision, uid: str = ID, admin: CurrentUser = Depends(admin_only)):
    return admin_repo.decide_verification(admin.uid, uid, body.action, body.note)


@router.get("/users")
def users(role: Optional[Literal["donor", "ngo", "consumer", "volunteer", "admin"]] = None, q: Optional[str] = Query(default=None, max_length=80),
          status: Optional[Literal["active", "suspended"]] = None, _: CurrentUser = Depends(admin_only)):
    return admin_repo.list_users(role, q, status)


@router.post("/users/{uid}/status")
@limiter.limit(write)
def user_status(request: Request, body: UserStatusAction, uid: str = ID, admin: CurrentUser = Depends(admin_only)):
    return admin_repo.set_user_status(admin.uid, uid, body.action, body.reason)


@router.get("/listings")
def listings(status: Optional[Literal["available", "reserved", "expired", "cancelled", "removed"]] = None, q: Optional[str] = Query(default=None, max_length=80),
             _: CurrentUser = Depends(admin_only)):
    return admin_repo.list_listings(status, q)


@router.post("/listings/{listing_id}/remove")
@limiter.limit(write)
def remove_listing(request: Request, body: ListingRemoval, listing_id: str = ID, admin: CurrentUser = Depends(admin_only)):
    return admin_repo.remove_listing(admin.uid, listing_id, body.reason)


@router.get("/pickups")
def pickups(_: CurrentUser = Depends(admin_only)):
    return admin_repo.list_pickups()


@router.get("/reports")
def reports(status: Literal["open", "resolved", "dismissed"] = "open", _: CurrentUser = Depends(admin_only)):
    return admin_repo.list_reports(status)


@router.post("/reports/{report_id}")
@limiter.limit(write)
def resolve(request: Request, body: ReportResolution, report_id: str = ID, admin: CurrentUser = Depends(admin_only)):
    return admin_repo.resolve_report(admin.uid, report_id, body.action, body.note)


@router.get("/signals")
def signals(_: CurrentUser = Depends(admin_only)):
    return admin_repo.safety_signals()


@router.get("/analytics")
def analytics(refresh: bool = False, _: CurrentUser = Depends(admin_only)):
    return admin_repo.platform_analytics(refresh)


@router.get("/audit")
def audit(_: CurrentUser = Depends(admin_only)):
    return admin_repo.audit_log()
