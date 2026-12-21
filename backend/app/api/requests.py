from fastapi import APIRouter, BackgroundTasks, Depends, Path, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import assignment_repo, request_repo
from app.schemas.request import Decision, RequestCreate

router = APIRouter(prefix="/api/requests", tags=["requests"])
ID = Path(pattern=r"^[A-Za-z0-9_\-]{1,200}$")
write_limit = get_settings().rate_limit_write


@router.post("", status_code=201)
@limiter.limit(write_limit)
def create_request(request: Request, body: RequestCreate,
                   user: CurrentUser = Depends(require_verified("ngo", "consumer"))):
    return request_repo.create_request(user, body)


@router.post("/{request_id}/decision")
@limiter.limit(write_limit)
def decide(request: Request, body: Decision, background: BackgroundTasks, request_id: str = ID,
           user: CurrentUser = Depends(require_verified("donor"))):
    result = request_repo.decide_request(user, request_id, body.action)
    if result.pop("needs_volunteer", False):     # NGO pickups start "open": alert nearby volunteers
        background.add_task(assignment_repo.notify_nearby_volunteers, request_id)
    return result


@router.post("/{request_id}/cancel")
@limiter.limit(write_limit)
def cancel(request: Request, request_id: str = ID,
           user: CurrentUser = Depends(require_verified("ngo", "consumer"))):
    return request_repo.cancel_request(user, request_id)


@router.get("/{request_id}/pickup")
def pickup(request_id: str = ID, user: CurrentUser = Depends(require_verified("ngo", "consumer", "donor"))):
    return request_repo.pickup_info(user, request_id)
