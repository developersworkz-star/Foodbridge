"""Tiny in-process cache of the live-listings snapshot. Browsing re-reads up to 300 listings per call, which would eat the
free Firestore quota (50,000 reads/day) quickly. 60 seconds of caching bounds that cost (about 1,440 refreshes a day at most) however many people browse.
Anything that changes stock or status invalidates it, and every reservation is re-checked inside a transaction anyway."""
import time

LIVE_TTL_SECONDS = 60
_live: dict = {"at": 0.0, "items": []}


def get_live():
    return _live["items"] if time.time() - _live["at"] < LIVE_TTL_SECONDS else None


def set_live(items: list) -> None:
    _live.update(at=time.time(), items=items)


def invalidate_live() -> None:
    _live["at"] = 0.0
