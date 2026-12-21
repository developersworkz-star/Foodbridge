from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

from app.utils.geo import valid_latlng

Category = Literal["cooked_meals", "bakery", "produce", "dairy", "packaged", "beverages", "other"]
Storage = Literal["room_temperature", "refrigerated", "frozen", "keep_hot"]
Allergen = Literal["gluten", "dairy", "eggs", "nuts", "soy", "fish", "shellfish", "sesame"]

IMAGE_PREFIXES = ("data:image/webp;base64,", "data:image/jpeg;base64,")
MAX_THUMB_CHARS = 60_000      # ~45 KB
MAX_IMAGE_CHARS = 250_000     # ~187 KB


class ListingCreate(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    category: Category
    description: Optional[str] = Field(default=None, max_length=500)
    quantity_kg: float = Field(gt=0, le=5000)
    servings: int = Field(gt=0, le=20000)
    prepared_at: AwareDatetime
    expiry_time: AwareDatetime
    storage: Storage
    allergens: list[Allergen] = Field(default_factory=list, max_length=8)
    pickup_address: str = Field(min_length=5, max_length=300)
    pickup_notes: Optional[str] = Field(default=None, max_length=300)
    price_per_serving_inr: float = Field(default=0, ge=0, le=100000)   # 0 = free donation
    thumb: Optional[str] = None
    image: Optional[str] = None
    lat: Optional[float] = None      # from browser-side geocoding; stored exactly in private data, coarsely in public
    lng: Optional[float] = None

    @field_validator("name", "description", "pickup_address", "pickup_notes", mode="before")
    @classmethod
    def strip(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("allergens")
    @classmethod
    def unique_allergens(cls, v):
        return sorted(set(v))

    @field_validator("thumb")
    @classmethod
    def check_thumb(cls, v):
        return _check_image(v, MAX_THUMB_CHARS)

    @field_validator("image")
    @classmethod
    def check_image(cls, v):
        return _check_image(v, MAX_IMAGE_CHARS)

    @model_validator(mode="after")
    def check_times(self):
        now = datetime.now(timezone.utc)
        if self.prepared_at > now + timedelta(minutes=5):
            raise ValueError("Preparation time can't be in the future.")
        if self.expiry_time <= now + timedelta(minutes=15):
            raise ValueError("Expiry must be at least 15 minutes from now.")
        if self.expiry_time > now + timedelta(hours=72):
            raise ValueError("Expiry can be at most 72 hours from now.")
        if self.expiry_time <= self.prepared_at:
            raise ValueError("Expiry must be after the preparation time.")
        if (self.thumb is None) != (self.image is None):
            raise ValueError("Send both image versions or neither.")
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Send both latitude and longitude, or neither.")
        if self.lat is not None and not valid_latlng(self.lat, self.lng):
            raise ValueError("That location isn't valid.")
        return self


def _check_image(v: Optional[str], max_chars: int) -> Optional[str]:
    if v is None or v == "":
        return None
    if not v.startswith(IMAGE_PREFIXES):
        raise ValueError("Images must be WebP or JPEG.")
    if len(v) > max_chars:
        raise ValueError("Image is too large. Use a smaller photo.")
    return v
