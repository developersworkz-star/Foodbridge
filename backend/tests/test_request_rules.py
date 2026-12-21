"""Pure-logic tests for reservation rules. Run: cd backend && pytest"""
from datetime import datetime, timedelta, timezone

from app.services import request_rules as r
from app.utils.errors import DomainError

NOW = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)


def listing(**over):
    base = {"status": "available", "servings": 40, "servings_reserved": 0, "quantity_kg": 20.0,
            "quantity_reserved": 0, "expiry_time": NOW + timedelta(hours=3), "price_per_serving_inr": 0}
    base.update(over)
    return base


def fails(fn, status):
    try:
        fn()
    except DomainError as e:
        assert e.status_code == status, (e.status_code, e.detail)
        return
    raise AssertionError("expected DomainError")


def test_ok_request():
    r.ensure_requestable(listing(), role="ngo", servings=10, now=NOW)


def test_missing_listing_404():
    fails(lambda: r.ensure_requestable(None, role="ngo", servings=1, now=NOW), 404)


def test_expired_rejected():
    fails(lambda: r.ensure_requestable(listing(expiry_time=NOW - timedelta(minutes=1)), role="ngo", servings=1, now=NOW), 409)


def test_exactly_at_expiry_rejected():
    fails(lambda: r.ensure_requestable(listing(expiry_time=NOW), role="ngo", servings=1, now=NOW), 409)


def test_not_available_rejected():
    for s in ("reserved", "cancelled", "expired", "completed"):
        fails(lambda s=s: r.ensure_requestable(listing(status=s), role="ngo", servings=1, now=NOW), 409)


def test_cannot_exceed_remaining():
    l = listing(servings_reserved=35)
    r.ensure_requestable(l, role="ngo", servings=5, now=NOW)
    fails(lambda: r.ensure_requestable(l, role="ngo", servings=6, now=NOW), 409)


def test_consumer_cannot_take_free_food():
    fails(lambda: r.ensure_requestable(listing(), role="consumer", servings=1, now=NOW), 403)
    r.ensure_requestable(listing(price_per_serving_inr=25), role="consumer", servings=1, now=NOW)


def test_reserve_partial_keeps_available():
    u = r.apply_reserve(listing(), 10)
    assert u == {"servings_reserved": 10, "quantity_reserved": 5.0, "status": "available"}


def test_reserve_all_marks_reserved():
    assert r.apply_reserve(listing(servings_reserved=30, quantity_reserved=15.0), 10)["status"] == "reserved"


def test_two_sequential_reservations_cannot_oversell():
    """Models what the transaction guarantees: the second claim sees the first one's stock change."""
    l = listing()
    r.ensure_requestable(l, role="ngo", servings=30, now=NOW)
    l.update(r.apply_reserve(l, 30))
    r.ensure_requestable(l, role="ngo", servings=10, now=NOW)
    l.update(r.apply_reserve(l, 10))
    assert l["status"] == "reserved" and l["servings_reserved"] == 40
    fails(lambda: r.ensure_requestable(l, role="ngo", servings=1, now=NOW), 409)


def test_release_reopens_listing():
    l = listing(status="reserved", servings_reserved=40, quantity_reserved=20.0)
    u = r.apply_release(l, 10, NOW)
    assert u == {"servings_reserved": 30, "quantity_reserved": 15.0, "status": "available"}


def test_release_after_expiry_stays_closed():
    l = listing(status="reserved", servings_reserved=40, quantity_reserved=20.0, expiry_time=NOW - timedelta(hours=1))
    assert r.apply_release(l, 10, NOW)["status"] == "reserved"


def test_release_never_goes_negative():
    u = r.apply_release(listing(servings_reserved=5, quantity_reserved=2.5), 10, NOW)
    assert u["servings_reserved"] == 0 and u["quantity_reserved"] == 0.0
