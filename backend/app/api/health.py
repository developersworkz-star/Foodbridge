from fastapi import APIRouter

from app.core.firebase_admin import describe

router = APIRouter(tags=["health"])


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/health/config")
def health_config():
    """Which Firebase project the API verifies sign-ins for, and which websites it allows. Contains no secrets."""
    return describe()
