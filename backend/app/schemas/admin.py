from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

Note = Field(default=None, max_length=500)


class VerificationDecision(BaseModel):
    action: Literal["approve", "reject"]
    note: Optional[str] = Note


class UserStatusAction(BaseModel):
    action: Literal["suspend", "reactivate"]
    reason: str = Field(min_length=3, max_length=500)


class ListingRemoval(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class ReportCreate(BaseModel):
    target_type: Literal["listing", "user", "request"]
    target_id: str = Field(min_length=1, max_length=200, pattern=r"^[A-Za-z0-9_\-]+$")
    category: Literal["food_safety", "complaint", "suspicious_activity", "other"]
    details: str = Field(min_length=10, max_length=2000)

    @field_validator("details", mode="before")
    @classmethod
    def strip(cls, v):
        return v.strip() if isinstance(v, str) else v


class ReportResolution(BaseModel):
    action: Literal["resolve", "dismiss"]
    note: Optional[str] = Note
