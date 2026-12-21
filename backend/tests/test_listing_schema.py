"""Listing payload validation. Run: cd backend && pytest"""
from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.schemas.listing import ListingCreate

NOW = datetime.now(timezone.utc)


def payload(**over):
    base = dict(name="Veg biryani", category="cooked_meals", quantity_kg=10, servings=30,
                prepared_at=NOW - timedelta(hours=1), expiry_time=NOW + timedelta(hours=4),
                storage="keep_hot", pickup_address="12 MG Road, Vijayawada")
    base.update(over)
    return base


def test_valid_listing():
    assert ListingCreate(**payload()).price_per_serving_inr == 0


def test_expiry_in_past_rejected():
    with pytest.raises(ValidationError):
        ListingCreate(**payload(expiry_time=NOW - timedelta(hours=1)))


def test_expiry_too_soon_rejected():
    with pytest.raises(ValidationError):
        ListingCreate(**payload(expiry_time=NOW + timedelta(minutes=5)))


def test_expiry_over_72h_rejected():
    with pytest.raises(ValidationError):
        ListingCreate(**payload(expiry_time=NOW + timedelta(hours=100)))


def test_prep_time_in_future_rejected():
    with pytest.raises(ValidationError):
        ListingCreate(**payload(prepared_at=NOW + timedelta(hours=2)))


def test_bad_quantities_rejected():
    for bad in ({"quantity_kg": 0}, {"quantity_kg": 9999}, {"servings": 0}, {"price_per_serving_inr": -1}):
        with pytest.raises(ValidationError):
            ListingCreate(**payload(**bad))


def test_unknown_category_rejected():
    with pytest.raises(ValidationError):
        ListingCreate(**payload(category="weapons"))


def test_image_must_be_webp_or_jpeg_and_paired():
    ok = "data:image/webp;base64,AAAA"
    assert ListingCreate(**payload(thumb=ok, image=ok)).thumb == ok
    with pytest.raises(ValidationError):
        ListingCreate(**payload(thumb="data:image/svg+xml;base64,AAAA", image=ok))
    with pytest.raises(ValidationError):
        ListingCreate(**payload(thumb=ok))            # thumb without full image
    with pytest.raises(ValidationError):
        ListingCreate(**payload(thumb=ok, image="data:image/webp;base64," + "A" * 300_000))


def test_naive_datetime_rejected():
    with pytest.raises(ValidationError):
        ListingCreate(**payload(expiry_time=datetime.now() + timedelta(hours=3)))


def test_location_must_be_valid_and_paired():
    assert ListingCreate(**payload(lat=16.5, lng=80.6)).lat == 16.5
    for bad in ({"lat": 16.5}, {"lng": 80.6}, {"lat": 95, "lng": 80.6}, {"lat": 0, "lng": 0}):
        with pytest.raises(ValidationError):
            ListingCreate(**payload(**bad))
