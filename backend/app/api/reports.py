from fastapi import APIRouter, Depends, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import report_repo
from app.schemas.admin import ReportCreate

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.post("", status_code=201)
@limiter.limit(get_settings().rate_limit_write)
def create_report(request: Request, body: ReportCreate, user: CurrentUser = Depends(require_verified("donor", "ngo", "consumer", "volunteer"))):
    """Report a food-safety problem, a complaint or suspicious activity. Admins review it."""
    return report_repo.create_report(user, body)
