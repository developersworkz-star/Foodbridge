import time

from fastapi import APIRouter, Response

from app.repositories import user_repo

router = APIRouter(prefix="/api/public", tags=["public"])
_cache: dict = {"at": 0.0, "data": None}


@router.get("/stats")
def public_stats(response: Response):
    """Real platform totals for the landing page, cached 5 min to protect the Firestore free quota."""
    if _cache["data"] is None or time.time() - _cache["at"] > 300:
        _cache["data"] = user_repo.public_impact_totals()
        _cache["at"] = time.time()
    response.headers["Cache-Control"] = "public, max-age=60"
    return {**_cache["data"], "source": "real"}
