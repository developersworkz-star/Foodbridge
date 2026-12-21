from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Path, Request

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.middleware.auth import CurrentUser, require_verified
from app.repositories import assignment_repo

router = APIRouter(prefix="/api/assignments", tags=["assignments"])
ID = Path(pattern=r"^[A-Za-z0-9_\-]{1,200}$")
Action = Literal["accept", "pickup", "deliver", "withdraw", "receive", "handover", "self-pickup"]


@router.post("/{assignment_id}/{action}")
@limiter.limit(get_settings().rate_limit_write)
def act(request: Request, background: BackgroundTasks, action: Action, assignment_id: str = ID,
        user: CurrentUser = Depends(require_verified("volunteer", "ngo", "donor"))):
    """accept/pickup/deliver/withdraw: volunteer. receive/self-pickup: the NGO. handover: the donor.
    Who may do what is enforced in assignment_rules.check_actor."""
    result = assignment_repo.perform(user, assignment_id, action)
    if action == "withdraw":                      # it's open again, so let nearby volunteers know
        background.add_task(assignment_repo.notify_nearby_volunteers, assignment_id)
    return result


@router.get("/{assignment_id}/details")
def details(assignment_id: str = ID, user: CurrentUser = Depends(require_verified("volunteer", "ngo", "donor", "consumer"))):
    return assignment_repo.details(user, assignment_id)
