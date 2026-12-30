from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

OrgType = Literal["restaurant", "hotel", "supermarket", "bakery", "event_organizer", "other_food_business",
                  "ngo", "charity", "community_kitchen"]


class RegisterRequest(BaseModel):
    """Profile details sent after Firebase Auth account creation."""
    role: Literal["donor", "ngo", "consumer", "volunteer"]  # 'admin' is rejected by validation
    name: str = Field(min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=20)
    organization_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    organization_type: Optional[OrgType] = None
    address: Optional[str] = Field(default=None, min_length=5, max_length=300)
    city: Optional[str] = Field(default=None, max_length=80)
    # Must be true. validate_default=True is essential: Pydantic skips validators for omitted fields, which would let a request that
    # simply leaves this out register without consent.
    accept_terms: bool = Field(default=False, validate_default=True)
    registration_number: Optional[str] = Field(default=None, max_length=60)   # e.g. FSSAI licence / NGO registration (optional evidence for admin review)
    website: Optional[str] = Field(default=None, max_length=200)

    @field_validator("name", "organization_name", "address", "city", mode="before")
    @classmethod
    def strip_strings(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("accept_terms")
    @classmethod
    def must_accept(cls, v):
        if v is not True:
            raise ValueError("You need to accept the Terms of Service and Privacy Policy to create an account")
        return v

    @field_validator("registration_number", "website", mode="before")
    @classmethod
    def blank_to_none(cls, v):
        v = v.strip() if isinstance(v, str) else v
        return v or None

    @field_validator("website")
    @classmethod
    def website_ok(cls, v):
        if v and (any(c.isspace() for c in v) or any(c in v for c in "<>\"'")):
            raise ValueError("Enter a valid website address")
        return v

    @field_validator("phone")
    @classmethod
    def phone_format(cls, v):
        if v is None or v == "":
            return None
        digits = [c for c in v if c.isdigit()]
        if not 7 <= len(digits) <= 15 or any(not (c.isdigit() or c in "+-() ") for c in v):
            raise ValueError("Enter a valid phone number")
        return v.strip()

    @model_validator(mode="after")
    def org_fields_required(self):
        if self.role in ("donor", "ngo"):
            missing = [f for f in ("organization_name", "organization_type", "address", "city")
                       if not getattr(self, f)]
            if missing:
                raise ValueError(f"Required for {self.role} accounts: {', '.join(missing)}")
        return self


class ProfileResponse(BaseModel):
    uid: str
    role: str
    name: str
    email: Optional[str] = None
    status: str
    verified: bool
    verification_status: str
    organization_name: Optional[str] = None
