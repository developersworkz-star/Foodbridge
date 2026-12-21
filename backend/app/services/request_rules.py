"""Pure business rules for reserving food. No Firebase imports, so they are unit-testable.

Terminology
- A listing has `servings` total and `servings_reserved` already promised to accepted requests.
- Pending NGO requests do NOT hold stock; stock is held only once the donor approves
  (or immediately for consumer reservations of discounted food).
- Listing status moves available -> reserved when every serving is promised, and back
  to available if a reservation is cancelled before expiry.
"""
from datetime import datetime
from typing import Optional

from app.utils.errors import DomainError


def servings_left(listing: dict) -> int:
    return int(listing["servings"]) - int(listing.get("servings_reserved", 0))


def kg_for(listing: dict, servings: int) -> float:
    return round(float(listing["quantity_kg"]) * servings / int(listing["servings"]), 3)


def ensure_requestable(listing: Optional[dict], *, role: Optional[str], servings: int, now: datetime) -> None:
    """Raise DomainError unless `servings` of this listing can be requested right now."""
    if listing is None:
        raise DomainError(404, "That listing doesn't exist.")
    if listing.get("status") != "available":
        raise DomainError(409, "This food is no longer available.")
    if listing["expiry_time"] <= now:
        raise DomainError(409, "This listing has expired.")
    left = servings_left(listing)
    if servings > left:
        raise DomainError(409, f"Only {left} serving{'s' if left != 1 else ''} left.")
    if role == "consumer" and float(listing.get("price_per_serving_inr", 0) or 0) <= 0:
        raise DomainError(403, "Free food is shared with verified NGOs. Consumers can reserve discounted listings.")


def apply_reserve(listing: dict, servings: int) -> dict:
    new_servings = int(listing.get("servings_reserved", 0)) + servings
    new_kg = round(float(listing.get("quantity_reserved", 0)) + kg_for(listing, servings), 3)
    return {
        "servings_reserved": new_servings,
        "quantity_reserved": new_kg,
        "status": "reserved" if new_servings >= int(listing["servings"]) else "available",
    }


def apply_release(listing: dict, servings: int, now: datetime) -> dict:
    new_servings = max(0, int(listing.get("servings_reserved", 0)) - servings)
    new_kg = max(0.0, round(float(listing.get("quantity_reserved", 0)) - kg_for(listing, servings), 3))
    status = listing.get("status")
    if status == "reserved" and listing["expiry_time"] > now and new_servings < int(listing["servings"]):
        status = "available"
    return {"servings_reserved": new_servings, "quantity_reserved": new_kg, "status": status}
