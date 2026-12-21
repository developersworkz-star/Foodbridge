"""Pure tests for the Phase 6 hardening helpers (no Firebase needed)."""
import time

import pytest

from app.core import cache
from app.utils.batching import ANON, chunked


def test_chunked_splits_without_losing_or_duplicating():
    items = list(range(10))
    parts = list(chunked(items, 4))
    assert [len(p) for p in parts] == [4, 4, 2] and [x for p in parts for x in p] == items
    assert list(chunked([], 5)) == []


def test_chunked_rejects_a_bad_size():
    with pytest.raises(ValueError):
        list(chunked([1], 0))


def test_deleted_accounts_get_a_neutral_label():
    assert ANON == "Deleted account"


def test_live_cache_expires_and_can_be_invalidated(monkeypatch):
    cache.invalidate_live()
    assert cache.get_live() is None
    cache.set_live([("a", {"x": 1})])
    assert cache.get_live() == [("a", {"x": 1})]
    cache.invalidate_live()
    assert cache.get_live() is None
    cache.set_live([("b", {})])
    real = time.time()
    monkeypatch.setattr(cache.time, "time", lambda: real + cache.LIVE_TTL_SECONDS + 1)
    assert cache.get_live() is None            # stale after the TTL
