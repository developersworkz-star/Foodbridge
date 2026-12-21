"""Transparent RULE-BASED waste-risk score. This is NOT a trained machine-learning model.

The weights and thresholds below are fixed by hand (they were not fitted to any data). A trained classifier exists
as an experiment (see training/train_waste_risk_model.py) but is only allowed into production once enough REAL,
outcome-labelled listings have been collected.
"""
import math

WEIGHTS = {"coverage_gap": 0.30, "time_pressure": 0.20, "demand_gap": 0.15, "distance": 0.15, "ngo_supply": 0.10, "reliability": 0.10}
MEDIUM_AT, HIGH_AT = 35.0, 60.0


def _num(v):
    try:
        if v is None or (isinstance(v, float) and math.isnan(v)):
            return None
        return float(v)
    except (TypeError, ValueError):
        return None


def _clip(x: float) -> float:
    return max(0.0, min(1.0, x))


def score(f: dict) -> dict:
    """f: quantity_servings, hours_to_expiry, requested_servings_so_far, nearest_ngo_km, ngos_within_10km,
    ngo_fulfilment_rate, local_demand_servings_per_day (any of the last four may be missing)."""
    qty = max(1.0, _num(f.get("quantity_servings")) or 1.0)
    hours = max(0.0, _num(f.get("hours_to_expiry")) or 0.0)
    req = _num(f.get("requested_servings_so_far")) or 0.0
    nearest, within = _num(f.get("nearest_ngo_km")), _num(f.get("ngos_within_10km"))
    fulfil, demand = _num(f.get("ngo_fulfilment_rate")), _num(f.get("local_demand_servings_per_day"))

    comp = {
        "coverage_gap": 1 - _clip(req / qty),
        "time_pressure": 1 - _clip(hours / 12),
        "demand_gap": 0.5 if demand is None else _clip(qty / max(demand, 1.0) / 1.5),
        "distance": 0.6 if nearest is None else _clip(nearest / 15),
        "ngo_supply": 0.6 if within is None else 1 - _clip(within / 4),
        "reliability": 0.4 if fulfil is None else 1 - _clip(fulfil),
    }
    detail = {
        "coverage_gap": f"{req:.0f} of {qty:.0f} servings requested so far",
        "time_pressure": f"{hours:.0f} h left before expiry",
        "demand_gap": "no local demand data yet" if demand is None else f"{qty:.0f} servings vs about {demand:.0f} requested per day nearby",
        "distance": "no NGO location on record" if nearest is None else f"nearest NGO is {nearest:.1f} km away",
        "ngo_supply": "unknown number of nearby NGOs" if within is None else f"{within:.0f} verified NGO(s) within 10 km",
        "reliability": "no fulfilment history yet" if fulfil is None else f"nearby NGOs complete {fulfil:.0%} of accepted pickups",
    }
    contrib = {k: round(100 * WEIGHTS[k] * comp[k], 1) for k in WEIGHTS}
    total = round(sum(contrib.values()), 1)
    label = "high" if total >= HIGH_AT else "medium" if total >= MEDIUM_AT else "low"
    top = sorted(contrib, key=contrib.get, reverse=True)[:3]
    return {
        "method": "rule_based", "is_trained_model": False, "score": total, "label": label,
        "factors": [{"name": k, "points": contrib[k], "detail": detail[k]} for k in sorted(contrib, key=contrib.get, reverse=True)],
        "explanation": f"{label.capitalize()} risk ({total:.0f}/100). Biggest factors: " + "; ".join(detail[k] for k in top) + ".",
    }
