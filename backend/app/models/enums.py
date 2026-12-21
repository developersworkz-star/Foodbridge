from enum import Enum


class Role(str, Enum):
    DONOR = "donor"
    NGO = "ngo"
    CONSUMER = "consumer"
    VOLUNTEER = "volunteer"
    ADMIN = "admin"


# Roles a person may pick for themselves. Admin is never self-service.
SELF_SERVICE_ROLES = {Role.DONOR, Role.NGO, Role.CONSUMER, Role.VOLUNTEER}

# Roles that must be approved by an admin before they can post / request food.
NEEDS_VERIFICATION = {Role.DONOR, Role.NGO}


class VerificationStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    NOT_REQUIRED = "not_required"
