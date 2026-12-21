import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api import account, admin, ai, assignments, auth, health, history, listings, maintenance, profile, public, reports, requests
from app.utils.errors import DomainError
from app.core.config import get_settings
from app.core.rate_limit import limiter

logging.basicConfig(level=logging.INFO)
settings = get_settings()

app = FastAPI(
    title="FoodBridge API",
    version="0.1.0",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(GZipMiddleware, minimum_size=1024)          # JSON with thumbnails compresses well


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    h = resp.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Referrer-Policy", "no-referrer")
    if request.url.path.startswith("/api/"):
        h.setdefault("Cache-Control", "no-store")               # personal data must not be cached by browsers or proxies
    if settings.is_production:
        h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return resp


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],   # PUT is used by /api/profile/location
    allow_headers=["Authorization", "Content-Type"],
    max_age=600,
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(public.router)
app.include_router(listings.router)
app.include_router(requests.router)
app.include_router(assignments.router)
app.include_router(ai.router)
app.include_router(history.router)
app.include_router(profile.router)
app.include_router(maintenance.router)
app.include_router(admin.router)
app.include_router(reports.router)
app.include_router(account.router)


@app.exception_handler(DomainError)
async def domain_error(request: Request, exc: DomainError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logging.getLogger("foodbridge").exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on our side. Try again."})
