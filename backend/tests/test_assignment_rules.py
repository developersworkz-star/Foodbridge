"""Pickup state-machine tests (pure logic). Run: cd backend && pytest"""
from datetime import datetime, timedelta, timezone

from app.services import assignment_rules as r
from app.utils.errors import DomainError

NOW = datetime(2026, 1, 5, 6, 0, tzinfo=timezone.utc)


def a(**o):
    base = {"mode": "volunteer", "status": "open", "donor_id": "donor", "requester_id": "ngo",
            "requester_role": "ngo", "volunteer_id": None, "expiry_time": NOW + timedelta(hours=3)}
    base.update(o)
    return base


def fails(fn, status):
    try:
        fn()
    except DomainError as e:
        assert e.status_code == status, (e.status_code, e.detail)
        return
    raise AssertionError("expected DomainError")


def test_full_volunteer_flow():
    x = a()
    for action, uid, role, expect in [("accept", "vol", "volunteer", "assigned"), ("pickup", "vol", "volunteer", "picked_up"),
                                      ("deliver", "vol", "volunteer", "delivered"), ("receive", "ngo", "ngo", "completed")]:
        r.check_actor(action, x, uid, role)
        up = r.transition(action, x, NOW)
        x.update(up)
        if action == "accept":
            x["volunteer_id"] = "vol"
        assert x["status"] == expect


def test_self_pickup_flow():
    x = a()
    r.check_actor("self-pickup", x, "ngo", "ngo")
    x.update(r.transition("self-pickup", x, NOW))
    assert x["mode"] == "self" and x["status"] == "awaiting_handover"
    r.check_actor("handover", x, "donor", "donor")
    assert r.transition("handover", x, NOW)["status"] == "completed"


def test_consumer_flow_is_handover_only():
    x = a(mode="self", status="awaiting_handover", requester_role="consumer", requester_id="c1")
    fails(lambda: r.check_actor("self-pickup", x, "c1", "consumer"), 403)
    r.check_actor("handover", x, "donor", "donor")
    assert r.transition("handover", x, NOW)["status"] == "completed"


def test_cannot_skip_steps():
    fails(lambda: r.transition("pickup", a(), NOW), 409)                       # open -> picked_up
    fails(lambda: r.transition("deliver", a(status="assigned"), NOW), 409)
    fails(lambda: r.transition("receive", a(status="picked_up"), NOW), 409)


def test_cannot_repeat_a_step():
    fails(lambda: r.transition("accept", a(status="assigned"), NOW), 409)      # second volunteer too late


def test_wrong_actor_rejected():
    assigned = a(status="assigned", volunteer_id="vol")
    fails(lambda: r.check_actor("pickup", assigned, "other_vol", "volunteer"), 403)
    fails(lambda: r.check_actor("accept", assigned, "ngo", "ngo"), 403)         # only volunteers accept
    fails(lambda: r.check_actor("receive", a(status="delivered"), "donor", "donor"), 403)
    fails(lambda: r.check_actor("handover", a(mode="self", status="awaiting_handover"), "ngo", "ngo"), 403)


def test_cannot_start_collecting_expired_food():
    expired = a(expiry_time=NOW - timedelta(minutes=1))
    fails(lambda: r.transition("accept", expired, NOW), 409)
    fails(lambda: r.transition("pickup", {**expired, "status": "assigned"}, NOW), 409)


def test_withdraw_reopens_and_clears_volunteer():
    up = r.transition("withdraw", a(status="assigned", volunteer_id="vol"), NOW)
    assert up == {"status": "open", "volunteer_id": None, "volunteer_name": None}
    fails(lambda: r.transition("withdraw", a(status="picked_up", volunteer_id="vol"), NOW), 409)


def test_cancellation_only_before_pickup():
    for s in ("open", "assigned", "awaiting_handover"):
        assert r.can_cancel(a(status=s))
    for s in ("picked_up", "delivered", "completed", "cancelled"):
        assert not r.can_cancel(a(status=s))


def test_unknown_action():
    fails(lambda: r.check_actor("teleport", a(), "x", "ngo"), 404)
