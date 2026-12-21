"""Inference tests on the real saved models. They are skipped (not failed) if the models were saved with a different
scikit-learn than yours; fix with:  python -m ai_engine.training.train_all   (from the project root)"""
from datetime import date, timedelta

import pytest

from app.services import ai_inference as ai
from app.services import weather
from app.utils.errors import DomainError

TODAY = date(2026, 12, 10)


def hist(n=14, sold=170):
    return [{"date": TODAY - timedelta(days=k), "meals_prepared": 190, "meals_sold": sold, "temp_c": 31.0, "rainfall_mm": 0.0} for k in range(1, n + 1)]


def surplus(**kw):
    args = dict(restaurant_type="restaurant", food_category="cooked_meals", meals_prepared=200, target_date=TODAY, history=hist(), weather=None)
    args.update(kw)
    try:
        return ai.predict_surplus(**args)
    except DomainError as e:
        pytest.skip(e.detail)


def test_surplus_output_is_sane_and_complete():
    r = surplus()
    assert 0 <= r["predicted_surplus_meals"] <= 200
    assert r["interval_80"]["low"] <= r["predicted_surplus_meals"] <= r["interval_80"]["high"] <= 200
    assert 0 <= r["recommended_listing_quantity"] <= r["expected_unsold_meals"]
    assert r["confidence"] in ("low", "medium", "high") and r["data_basis"]["history_days_used"] == 14


def test_surplus_ignores_same_day_and_future_rows():
    base = surplus()
    sneaky = hist() + [{"date": TODAY, "meals_prepared": 200, "meals_sold": 1}, {"date": TODAY + timedelta(days=2), "meals_prepared": 9, "meals_sold": 9}]
    assert surplus(history=sneaky)["predicted_surplus_meals"] == base["predicted_surplus_meals"]


def test_surplus_cold_start_is_flagged_and_low_confidence():
    r = surplus(history=[])
    assert r["data_basis"]["cold_start"] is True and r["confidence"] == "low"


def test_surplus_never_exceeds_what_was_prepared():
    assert surplus(meals_prepared=5)["predicted_surplus_meals"] <= 5


def test_demand_forecast_shape_and_cold_start_flag():
    rows = [{"date": TODAY - timedelta(days=k), "food_category": "bakery", "requested_servings": 10 + k % 3, "fulfilled_servings": 6, "donated_servings": 8} for k in range(1, 30)]
    try:
        d = ai.predict_demand(location_id="Vijayawada", categories=["bakery", "dairy"], start=TODAY, days=5, history=rows, weather_by_date={})
    except DomainError as e:
        pytest.skip(e.detail)
    assert len(d["horizon"]) == 5 and all(h["total_servings"] >= 0 for h in d["horizon"])
    assert d["data_basis"]["cold_start_categories"] == ["dairy"]
    assert d["most_requested_categories"][0]["category"] == "bakery"


def test_waste_risk_is_rule_based_and_labelled():
    r = ai.predict_waste_risk({"quantity_servings": 30, "hours_to_expiry": 2, "requested_servings_so_far": 0, "food_category": "bakery"})
    assert r["method"] == "rule_based" and r["is_trained_model"] is False and r["label"] in ("low", "medium", "high")


def test_model_status_reports_every_model():
    names = {m["name"]: m for m in ai.model_status()}
    assert set(names) == {"surplus", "demand", "waste_risk"} and names["waste_risk"]["production_method"] == "rule_based"


def test_weather_parser_handles_missing_values():
    p = {"daily": {"time": ["2026-12-10", "2026-12-11", "bad"], "temperature_2m_mean": [28.4, None, 1], "precipitation_sum": [0.2, 12.5, 2]}}
    out = weather.parse_daily(p)
    assert out[date(2026, 12, 10)]["temp_c"] == 28.4 and out[date(2026, 12, 11)]["temp_c"] is None and len(out) == 2
    assert weather.parse_daily({}) == {} and weather.parse_daily(None) == {}
