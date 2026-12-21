from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


class RequestCreate(BaseModel):
    listing_id: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_\-]+$")
    servings: int = Field(ge=1, le=20000)
    note: Optional[str] = Field(default=None, max_length=300)

    @field_validator("note", mode="before")
    @classmethod
    def strip(cls, v):
        return v.strip() or None if isinstance(v, str) else v


class Decision(BaseModel):
    action: Literal["approve", "reject"]
