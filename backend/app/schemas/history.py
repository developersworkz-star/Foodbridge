from datetime import date as Date
from datetime import datetime, timedelta, timezone

from pydantic import BaseModel, Field, model_validator

from app.schemas.listing import Category


class RestaurantDay(BaseModel):
    """One day's real numbers, entered by the donor. Everything here is RECORDED (not estimated)."""
    date: Date
    food_category: Category
    meals_prepared: int = Field(ge=1, le=100000)
    meals_sold: int = Field(ge=0, le=100000)
    meals_donated: int = Field(default=0, ge=0, le=100000)
    meals_discounted: int = Field(default=0, ge=0, le=100000)
    meals_expired: int = Field(default=0, ge=0, le=100000)

    @model_validator(mode="after")
    def check(self):
        today = datetime.now(timezone.utc).date()
        if self.date > today + timedelta(days=1):           # +1 allows for time zones ahead of UTC
            raise ValueError("You can't record a day that hasn't happened yet.")
        if self.date < today - timedelta(days=120):
            raise ValueError("Entries can go back at most 120 days.")
        accounted = self.meals_sold + self.meals_donated + self.meals_discounted + self.meals_expired
        if accounted > self.meals_prepared:
            raise ValueError("Sold + donated + discounted + expired can't be more than the meals prepared.")
        return self


class SurplusRequest(BaseModel):
    meals_prepared: int = Field(ge=1, le=100000)
    food_category: Category
    date: Date | None = None

    @model_validator(mode="after")
    def check(self):
        if self.date:
            today = datetime.now(timezone.utc).date()
            if not (today - timedelta(days=1) <= self.date <= today + timedelta(days=4)):
                raise ValueError("Forecast dates must be between yesterday and 4 days ahead.")
        return self


class DemandRequest(BaseModel):
    days: int = Field(default=7, ge=1, le=7)
    location: str | None = Field(default=None, min_length=2, max_length=80)
    categories: list[Category] | None = Field(default=None, max_length=7)


class RiskRequest(BaseModel):
    listing_id: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_\-]+$")
