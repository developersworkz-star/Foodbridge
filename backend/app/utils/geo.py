"""Pure geo helpers. Public documents only ever carry *coarse* coordinates (~1 km)."""
import math
from typing import Optional

EARTH_RADIUS_KM = 6371.0088


def valid_latlng(lat, lng) -> bool:
    return (isinstance(lat, (int, float)) and isinstance(lng, (int, float))
            and not isinstance(lat, bool) and not isinstance(lng, bool)
            and -90 <= lat <= 90 and -180 <= lng <= 180 and not (lat == 0 and lng == 0))


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi, dlmb = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def coarse(lat: float, lng: float, places: int = 2) -> dict:
    """Round to 2 decimals (~1.1 km) so public data can't reveal an exact address."""
    return {"lat": round(lat, places), "lng": round(lng, places)}


def distance_between(a: Optional[dict], b: Optional[dict]) -> Optional[float]:
    """Distance in km between two {lat,lng} dicts, or None if either is missing."""
    if not a or not b:
        return None
    try:
        return haversine_km(float(a["lat"]), float(a["lng"]), float(b["lat"]), float(b["lng"]))
    except (KeyError, TypeError, ValueError):
        return None
