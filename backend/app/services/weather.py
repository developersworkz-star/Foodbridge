"""Open-Meteo weather (free, no API key). Used for forecasts at prediction time and to attach weather to recorded days.
Best effort: any failure returns nothing, the model then treats weather as missing, and the response says so."""
import json
import logging
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

log = logging.getLogger(__name__)
FORECAST = "https://api.open-meteo.com/v1/forecast"
ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
_cache: dict = {}
TTL = 6 * 3600


def parse_daily(payload: dict) -> dict[date, dict]:
    """{"daily": {"time": [...], "temperature_2m_mean": [...], "precipitation_sum": [...]}} -> {date: {...}}"""
    daily = (payload or {}).get("daily") or {}
    out = {}
    for i, t in enumerate(daily.get("time") or []):
        try:
            temp = (daily.get("temperature_2m_mean") or [None])[i] if i < len(daily.get("temperature_2m_mean") or []) else None
            rain = (daily.get("precipitation_sum") or [None])[i] if i < len(daily.get("precipitation_sum") or []) else None
            out[date.fromisoformat(t)] = {"temp_c": None if temp is None else float(temp),
                                          "rainfall_mm": None if rain is None else float(rain), "humidity_pct": None}
        except (ValueError, TypeError):
            continue
    return out


def _fetch(url: str, params: dict) -> dict:
    with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode(params)}", timeout=6) as r:   # noqa: S310 (fixed https hosts)
        return json.loads(r.read().decode())


def fetch(lat: float | None, lng: float | None, dates: list[date]) -> dict[date, dict]:
    if lat is None or lng is None or not dates:
        return {}
    lo, hi = min(dates), max(dates)
    key = (round(lat, 2), round(lng, 2), lo, hi)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < TTL:
        return hit[1]
    today = datetime.now(timezone.utc).date()
    try:
        use_forecast = lo >= today - timedelta(days=90) and hi <= today + timedelta(days=15)
        payload = _fetch(FORECAST if use_forecast else ARCHIVE, {
            "latitude": round(lat, 3), "longitude": round(lng, 3), "daily": "temperature_2m_mean,precipitation_sum",
            "start_date": lo.isoformat(), "end_date": hi.isoformat(), "timezone": "auto"})
        result = parse_daily(payload)
    except Exception as e:
        log.warning("Open-Meteo unavailable (%s); continuing without weather", e)
        return {}
    _cache[key] = (time.time(), result)
    return result
