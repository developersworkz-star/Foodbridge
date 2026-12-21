from typing import Optional

from pydantic import BaseModel, Field, model_validator

from app.utils.geo import valid_latlng


class LocationUpdate(BaseModel):
    lat: float
    lng: float
    address: Optional[str] = Field(default=None, min_length=5, max_length=300)
    city: Optional[str] = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def check(self):
        if not valid_latlng(self.lat, self.lng):
            raise ValueError("That location isn't valid.")
        return self
