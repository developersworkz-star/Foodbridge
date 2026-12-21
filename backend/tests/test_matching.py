"""Matching engine tests (pure logic). Run: cd backend && pytest"""
from datetime import datetime, timedelta, timezone

from app.services import matching as m

NOW = datetime(2026, 1, 5, 6, 0, tzinfo=timezone.utc)      # 11:30 in India
VJA = {"lat": 16.51, "lng": 80.65}
NEAR = {"lat": 16.52, "lng": 80.66}       # ~1.5 km
FAR = {"lat": 16.31, "lng": 80.44}        # ~30 km (Guntur)


def listing(**o):
    base = {"category": "cooked_meals", "quantity_kg": 20.0, "quantity_reserved": 0.0,
            "expiry_time": NOW + timedelta(hours=4), "geo_public": VJA}
    base.update(o)
    return base


def ngo(**o):
    base = {"id": "n1", "name": "Annapurna", "geo_public": NEAR, "categories_accepted": ["cooked_meals"],
            "storage_capacity_kg": 100, "pickup_windows": [], "requests_accepted": 0, "requests_completed": 0}
    base.update(o)
    return base


def test_weights_sum_to_one():
    assert abs(sum(m.WEIGHTS.values()) - 1.0) < 1e-9
    assert m.WEIGHTS == {"distance": 0.30, "food": 0.25, "capacity": 0.20, "pickup": 0.15, "reliability": 0.10}


def test_score_is_within_0_100():
    for n in (ngo(), ngo(geo_public=FAR, categories_accepted=["bakery"], storage_capacity_kg=1)):
        assert 0 <= m.score_match(listing(), n, now=NOW)["score"] <= 100


def test_nearby_matching_ngo_beats_far_mismatched_one():
    good = m.score_match(listing(), ngo(), now=NOW)
    bad = m.score_match(listing(), ngo(geo_public=FAR, categories_accepted=["bakery"]), now=NOW)
    assert good["score"] > bad["score"]


def test_distance_component_shape():
    assert m.distance_component(0.5, 240) == 1.0
    assert 0 < m.distance_component(10, 240) < 1
    assert m.distance_component(25, 600) == 0.0                  # beyond max radius
    assert m.distance_component(None, 240) == 0.4                # unknown location


def test_too_far_to_reach_before_expiry():
    r = m.score_match(listing(expiry_time=NOW + timedelta(minutes=40)), ngo(geo_public=FAR), now=NOW)
    assert r["components"]["distance"] == 0.0 and r["reachable_before_expiry"] is False
    assert "too far" in r["explanation"]


def test_food_component_unknown_vs_mismatch():
    assert m.food_component("bakery", []) == 0.5
    assert m.food_component("bakery", ["bakery"]) == 1.0
    assert m.food_component("bakery", ["dairy"]) == 0.0


def test_capacity_component():
    assert m.capacity_component(20, None, 0) == 0.5
    assert m.capacity_component(20, 100, 0) == 1.0
    assert m.capacity_component(20, 100, 90) == 0.5              # only 10 kg free of 20 needed
    assert m.capacity_component(20, 100, 200) == 0.0             # never negative


def test_reliability_is_smoothed_and_bounded():
    assert m.reliability_component(0, 0) == 0.5
    assert m.reliability_component(10, 10) > 0.9
    assert m.reliability_component(10, 0) < 0.1
    assert 0 <= m.reliability_component(5, 99) <= 1              # corrupt counters can't exceed 1
    assert m.reliability_component(-3, -1) == 0.5


def test_pickup_windows_including_overnight():
    t = datetime(2026, 1, 5, 11, 30)
    assert m.pickup_component([], t) == 0.6
    assert m.pickup_component([{"start": "09:00", "end": "21:00"}], t) == 1.0
    assert m.pickup_component([{"start": "14:00", "end": "18:00"}], t) == 0.2
    night = datetime(2026, 1, 5, 1, 0)
    assert m.pickup_component([{"start": "22:00", "end": "05:00"}], night) == 1.0


def test_explanation_matches_the_spec_style():
    r = m.score_match(listing(), ngo(), now=NOW)
    e = r["explanation"]
    assert e.startswith("Recommended because this NGO")
    assert "nearby" in e and "accepts this food category" in e and "enough storage capacity" in e


def test_explanation_notes_problems():
    r = m.score_match(listing(), ngo(categories_accepted=["bakery"], storage_capacity_kg=5), now=NOW)
    assert "Note:" in r["explanation"] and "food category" in r["explanation"] and "part of this quantity" in r["explanation"]


def test_committed_capacity_lowers_score():
    free = m.score_match(listing(), ngo(storage_capacity_kg=30), now=NOW, committed_kg=0)
    full = m.score_match(listing(), ngo(storage_capacity_kg=30), now=NOW, committed_kg=28)
    assert full["score"] < free["score"]


def test_rank_orders_and_limits():
    ngos = [ngo(id="a", geo_public=FAR), ngo(id="b"), ngo(id="c", categories_accepted=["bakery"])]
    ranked = m.rank_ngos(listing(), ngos, now=NOW, committed_by_ngo={}, limit=2)
    assert [r["ngo_id"] for r in ranked][0] == "b" and len(ranked) == 2
    assert ranked[0]["score"] >= ranked[1]["score"]


def test_remaining_stock_not_total_is_used():
    full = m.score_match(listing(quantity_reserved=0), ngo(storage_capacity_kg=15), now=NOW)
    part = m.score_match(listing(quantity_reserved=10), ngo(storage_capacity_kg=15), now=NOW)
    assert part["components"]["capacity"] > full["components"]["capacity"]


# ---------------------------------------------------------------- robustness against user-editable NGO documents
BAD_NGO = {"id": "bad", "name": 12345, "geo_public": NEAR, "categories_accepted": "bakery", "storage_capacity_kg": "lots",
           "pickup_windows": "9-5", "requests_accepted": "many", "requests_completed": None}


def test_malformed_ngo_document_cannot_crash_scoring():
    r = m.score_match(listing(), BAD_NGO, now=NOW)
    assert 0 <= r["score"] <= 100 and r["components"]["capacity"] == 0.5 and r["components"]["food"] == 0.5


def test_clean_ngo_coerces_types_and_drops_nan_and_infinity():
    c = m.clean_ngo({"storage_capacity_kg": float("nan"), "categories_accepted": ["a", 5, None], "pickup_windows": [{"start": "1:00"}, "x"],
                     "requests_accepted": "7", "requests_completed": float("inf")})
    assert c["storage_capacity_kg"] is None and c["categories_accepted"] == ["a"] and c["pickup_windows"] == [{"start": "1:00"}]
    assert c["requests_accepted"] == 7 and c["requests_completed"] == 0


def test_one_bad_ngo_never_removes_the_good_ones_from_the_ranking():
    ranked = m.rank_ngos(listing(), [BAD_NGO, ngo(id="good"), {"id": "worse"}], now=NOW, committed_by_ngo={})
    assert "good" in [r["ngo_id"] for r in ranked]
    assert all(r["name"] is None or isinstance(r["name"], str) for r in ranked)
