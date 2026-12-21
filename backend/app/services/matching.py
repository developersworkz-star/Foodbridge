"""Transparent NGO matching: a weighted score, NOT a trained ML model.

Score = 30% distance + 25% food-category fit + 20% capacity + 15% pickup availability + 10% reliability.
Every component is 0..1, the weighted sum is normalised by the total weight and scaled to 0..100.
All inputs are public/coarse data, so distances are approximate (to ~1 km).
"""
from datetime import datetime, timedelta
from typing import Optional
from zoneinfo import ZoneInfo

from app.utils.geo import distance_between

WEIGHTS = {"distance": 0.30, "food": 0.25, "capacity": 0.20, "pickup": 0.15, "reliability": 0.10}
AVG_SPEED_KMH = 20.0       # conservative urban speed used to judge whether food can be reached in time
SAFETY_BUFFER_MIN = 15     # an NGO must be able to arrive this long before expiry
FULL_SCORE_KM = 1.0
MAX_KM = 20.0
UNKNOWN = 0.5              # neutral score when an NGO hasn't provided the information


def distance_component(km: Optional[float], minutes_left: float) -> float:
    if km is None:
        return 0.4
    if km / AVG_SPEED_KMH * 60 + SAFETY_BUFFER_MIN > minutes_left:
        return 0.0                                   # can't arrive before the food expires
    if km <= FULL_SCORE_KM:
        return 1.0
    return max(0.0, 1.0 - (km - FULL_SCORE_KM) / (MAX_KM - FULL_SCORE_KM))


def food_component(category: str, accepted: list[str]) -> float:
    if not accepted:
        return UNKNOWN
    return 1.0 if category in accepted else 0.0


def capacity_component(kg_needed: float, capacity_kg: Optional[float], committed_kg: float) -> float:
    if capacity_kg is None:
        return UNKNOWN
    if kg_needed <= 0:
        return 1.0
    return max(0.0, min(1.0, (capacity_kg - committed_kg) / kg_needed))


def _minutes(hhmm: str) -> Optional[int]:
    try:
        h, m = hhmm.split(":")
        return int(h) * 60 + int(m)
    except (ValueError, AttributeError):
        return None


def pickup_component(windows: list[dict], eta_local: datetime) -> float:
    if not windows:
        return 0.6                                   # no hours given: mild benefit of the doubt
    now_min = eta_local.hour * 60 + eta_local.minute
    for w in windows:
        s, e = _minutes(w.get("start", "")), _minutes(w.get("end", ""))
        if s is None or e is None:
            continue
        if (s <= now_min <= e) if s <= e else (now_min >= s or now_min <= e):   # overnight windows wrap
            return 1.0
    return 0.2


def reliability_component(accepted: int, completed: int) -> float:
    """Completed / accepted, smoothed toward 0.5 so new NGOs aren't punished or over-rewarded."""
    accepted = max(0, accepted)
    completed = min(max(0, completed), accepted)      # corrupt counters can never push the score past 1
    return (completed + 1) / (accepted + 2)


def _num(v, default=None):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return default
    return f if f == f and abs(f) != float("inf") else default       # NaN / infinity count as missing


def clean_ngo(ngo: dict) -> dict:
    """NGO documents are partly user-editable. Coerce every field we use to a safe type so one malformed profile
    can't raise inside the ranking loop."""
    cats = ngo.get("categories_accepted")
    wins = ngo.get("pickup_windows")
    return {
        **ngo,
        "categories_accepted": [c for c in cats if isinstance(c, str)] if isinstance(cats, list) else [],
        "storage_capacity_kg": _num(ngo.get("storage_capacity_kg")),
        "pickup_windows": [w for w in wins if isinstance(w, dict)] if isinstance(wins, list) else [],
        "requests_accepted": int(_num(ngo.get("requests_accepted"), 0) or 0),
        "requests_completed": int(_num(ngo.get("requests_completed"), 0) or 0),
    }


def _join(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    if len(items) == 2:
        return f"{items[0]} and {items[1]}"
    return ", ".join(items[:-1]) + f", and {items[-1]}"


def explain(c: dict, km: Optional[float], reachable: bool, ngo: dict, capacity_known: bool) -> str:
    good, bad = [], []
    if not reachable:
        bad.append("it's probably too far to reach before the food expires")
    elif km is not None and c["distance"] >= 0.7:
        good.append(f"is nearby ({km:.1f} km)")
    elif km is not None:
        good.append(f"is {km:.1f} km away")
    if c["food"] == 1.0:
        good.append("accepts this food category")
    elif c["food"] == 0.0:
        bad.append("it doesn't list this food category")
    if capacity_known and c["capacity"] >= 0.99:
        good.append("has enough storage capacity")
    elif capacity_known:
        bad.append("it may only have room for part of this quantity")
    if c["pickup"] == 1.0 and ngo.get("pickup_windows"):
        good.append("is open for pickups when the food would arrive")
    elif c["pickup"] <= 0.2:
        bad.append("that may be outside its usual pickup hours")
    if ngo.get("requests_accepted", 0) >= 3 and c["reliability"] >= 0.75:
        good.append("has a strong record of completing pickups")

    text = f"Recommended because this NGO {_join(good)}." if good else "Weaker match."
    if bad:
        text += f" Note: {_join(bad)}."
    return text


def score_match(listing: dict, ngo: dict, *, now: datetime, committed_kg: float = 0.0,
                tz: str = "Asia/Kolkata") -> dict:
    ngo = clean_ngo(ngo)
    km = distance_between(listing.get("geo_public"), ngo.get("geo_public"))
    minutes_left = (listing["expiry_time"] - now).total_seconds() / 60
    travel_min = (km / AVG_SPEED_KMH * 60) if km is not None else 0.0
    reachable = km is None or travel_min + SAFETY_BUFFER_MIN <= minutes_left
    eta_local = (now + timedelta(minutes=travel_min)).astimezone(ZoneInfo(tz))
    kg_left = max(0.0, float(listing["quantity_kg"]) - float(listing.get("quantity_reserved", 0)))

    capacity = ngo.get("storage_capacity_kg")
    c = {
        "distance": distance_component(km, minutes_left),
        "food": food_component(listing["category"], ngo.get("categories_accepted") or []),
        "capacity": capacity_component(kg_left, capacity, committed_kg),
        "pickup": pickup_component(ngo.get("pickup_windows") or [], eta_local),
        "reliability": reliability_component(int(ngo.get("requests_accepted", 0) or 0),
                                             int(ngo.get("requests_completed", 0) or 0)),
    }
    total = sum(WEIGHTS[k] * c[k] for k in WEIGHTS) / sum(WEIGHTS.values())
    return {
        "score": round(total * 100, 1),
        "components": {k: round(v, 3) for k, v in c.items()},
        "distance_km": round(km, 1) if km is not None else None,
        "reachable_before_expiry": reachable,
        "explanation": explain(c, km, reachable, ngo, capacity is not None),
    }


def rank_ngos(listing: dict, ngos: list[dict], *, now: datetime, committed_by_ngo: dict[str, float],
              limit: int = 5, tz: str = "Asia/Kolkata") -> list[dict]:
    """`ngos` items must carry an `id` plus the NGO's public fields."""
    out = []
    for n in ngos:
        try:
            r = score_match(listing, n, now=now, committed_kg=committed_by_ngo.get(n["id"], 0.0), tz=tz)
        except (KeyError, TypeError, ValueError, AttributeError):
            continue                                  # skip an unreadable NGO rather than failing for everyone
        out.append({"ngo_id": n["id"], "name": n.get("name") if isinstance(n.get("name"), str) else None, **r})
    out.sort(key=lambda r: (-r["score"], r["distance_km"] if r["distance_km"] is not None else 1e9))
    return out[:limit]
