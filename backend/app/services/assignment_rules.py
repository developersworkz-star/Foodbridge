"""Pure pickup/delivery state machine and permissions.

volunteer mode:  open -> assigned -> picked_up -> delivered -> completed   (NGO confirms receipt)
self mode:       awaiting_handover -> completed                            (donor confirms handover)
Consumers always use self mode. An NGO may switch an `open` pickup to self mode.
"""
from datetime import datetime
from typing import Optional

from app.utils.errors import DomainError

OPEN, ASSIGNED, PICKED_UP, DELIVERED = "open", "assigned", "picked_up", "delivered"
AWAITING, COMPLETED, CANCELLED = "awaiting_handover", "completed", "cancelled"

# action -> (required mode, from status, to status)
TRANSITIONS = {
    "accept": ("volunteer", OPEN, ASSIGNED),
    "pickup": ("volunteer", ASSIGNED, PICKED_UP),
    "deliver": ("volunteer", PICKED_UP, DELIVERED),
    "withdraw": ("volunteer", ASSIGNED, OPEN),
    "receive": ("volunteer", DELIVERED, COMPLETED),
    "self-pickup": ("volunteer", OPEN, AWAITING),
    "handover": ("self", AWAITING, COMPLETED),
}
ACTIONS = tuple(TRANSITIONS)
NEEDS_UNEXPIRED = {"accept", "pickup"}          # you can't start collecting expired food
CANCELLABLE = {OPEN, ASSIGNED, AWAITING}        # once food is picked up the request can't be cancelled

STATUS_LABEL = {
    OPEN: "Looking for a volunteer", ASSIGNED: "Volunteer assigned", PICKED_UP: "Picked up, on the way",
    DELIVERED: "Delivered, awaiting confirmation", AWAITING: "Ready for collection",
    COMPLETED: "Completed", CANCELLED: "Cancelled",
}


def check_actor(action: str, a: dict, uid: str, role: Optional[str]) -> None:
    if action not in TRANSITIONS:
        raise DomainError(404, "Unknown action.")
    ok = False
    if action == "accept":
        ok = role == "volunteer"
    elif action in ("pickup", "deliver", "withdraw"):
        ok = a.get("volunteer_id") == uid
    elif action in ("receive", "self-pickup"):
        ok = a.get("requester_id") == uid and a.get("requester_role") == "ngo"
    elif action == "handover":
        ok = a.get("donor_id") == uid
    if not ok:
        raise DomainError(403, "You can't do that for this pickup.")


def transition(action: str, a: dict, now: datetime) -> dict:
    """Return the field updates for `action`, or raise DomainError if it isn't allowed right now."""
    mode, from_status, to_status = TRANSITIONS[action]
    if a.get("mode") != mode:
        raise DomainError(409, "That step doesn't apply to this kind of pickup.")
    if a.get("status") != from_status:
        raise DomainError(409, f"This pickup is currently: {STATUS_LABEL.get(a.get('status'), a.get('status'))}.")
    if action in NEEDS_UNEXPIRED and a["expiry_time"] <= now:
        raise DomainError(409, "This food has expired, so it can't be collected.")
    updates = {"status": to_status}
    if action == "self-pickup":
        updates["mode"] = "self"
    if action == "withdraw":
        updates["volunteer_id"] = None
        updates["volunteer_name"] = None
    return updates


def can_cancel(a: dict) -> bool:
    return a.get("status") in CANCELLABLE
