from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.schemas.history import DemandRequest, RestaurantDay, SurplusRequest

TODAY = datetime.now(timezone.utc).date()


def day(**o):
    base = dict(date=TODAY, food_category="cooked_meals", meals_prepared=200, meals_sold=150, meals_donated=20, meals_discounted=10, meals_expired=5)
    base.update(o)
    return base


def test_valid_day():
    assert RestaurantDay(**day()).meals_sold == 150


def test_cannot_account_for_more_than_prepared():
    with pytest.raises(ValidationError):
        RestaurantDay(**day(meals_sold=190))          # 190 + 20 + 10 + 5 > 200


def test_future_and_ancient_dates_rejected():
    for d in (TODAY + timedelta(days=3), TODAY - timedelta(days=400)):
        with pytest.raises(ValidationError):
            RestaurantDay(**day(date=d))


def test_negative_and_zero_prepared_rejected():
    for bad in ({"meals_sold": -1}, {"meals_prepared": 0}):
        with pytest.raises(ValidationError):
            RestaurantDay(**day(**bad))


def test_surplus_request_dates():
    assert SurplusRequest(meals_prepared=100, food_category="bakery").date is None
    with pytest.raises(ValidationError):
        SurplusRequest(meals_prepared=100, food_category="bakery", date=TODAY + timedelta(days=30))


def test_demand_request_bounds():
    assert DemandRequest().days == 7
    for bad in ({"days": 0}, {"days": 9}, {"categories": ["weapons"]}):
        with pytest.raises(ValidationError):
            DemandRequest(**bad)
