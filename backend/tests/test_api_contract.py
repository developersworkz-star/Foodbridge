"""API contract and security tests using FastAPI's TestClient with token verification mocked (no Firebase needed).
Run: cd backend && pytest tests/test_api_contract.py"""
import re

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.core import suspended
from app.core.rate_limit import limiter
from app.main import app
from app.middleware import auth as auth_mw

client = TestClient(app, raise_server_exceptions=False)
AUTH = {"Authorization": "Bearer test-token"}
NO_TOKEN_CHECK = {"/health", "/health/config", "/api/public/stats", "/api/maintenance/sweep"}     # public, or protected by a shared secret instead


@pytest.fixture(autouse=True)
def no_rate_limits():
    limiter.enabled = False                       # these tests make many calls from one address
    yield
    limiter.enabled = True


@pytest.fixture
def as_user(monkeypatch):
    def _set(role, verified=True, **extra):
        monkeypatch.setattr(auth_mw, "get_app", lambda: None)
        monkeypatch.setattr(auth_mw.fb_auth, "verify_id_token",
                            lambda token, app=None, **kw: {"uid": "u1", "role": role, "verified": verified, "email": "u@example.com", **extra})
    return _set


def routes():
    for r in app.routes:
        if isinstance(r, APIRoute) and r.path not in NO_TOKEN_CHECK:
            for method in sorted(r.methods - {"HEAD", "OPTIONS"}):
                yield method, re.sub(r"\{[^}]+\}", "x", r.path)


def test_there_are_routes_to_check():
    assert len(list(routes())) >= 30          # currently 35; guards against the route scan silently finding nothing


def test_every_protected_route_rejects_anonymous_requests_with_401():
    bad = [(m, p, client.request(m, p).status_code) for m, p in routes()]
    assert [b for b in bad if b[2] != 401] == []


def test_a_consumer_is_forbidden_from_every_admin_route(as_user):
    as_user("consumer")
    res = [(m, p, client.request(m, p, headers=AUTH).status_code) for m, p in routes() if p.startswith("/api/admin")]
    assert res and [r for r in res if r[2] != 403] == []


@pytest.mark.parametrize("method,path", [("POST", "/api/listings"), ("POST", "/api/ai/predict-surplus"), ("POST", "/api/history/restaurant-day")])
def test_donor_only_routes_refuse_other_roles(as_user, method, path):
    as_user("consumer")
    assert client.request(method, path, headers=AUTH, json={}).status_code == 403


def test_unverified_organisations_cannot_post_food(as_user):
    as_user("donor", verified=False)
    r = client.post("/api/listings", headers=AUTH, json={})
    assert r.status_code == 403 and "verification" in r.json()["detail"].lower()


def test_suspended_accounts_are_locked_out_immediately(as_user):
    as_user("consumer", suspended=True)
    r = client.get("/api/auth/me", headers=AUTH)
    assert r.status_code == 403 and "suspended" in r.json()["detail"].lower()


def test_suspension_set_on_this_server_takes_effect_without_a_token_refresh(as_user):
    as_user("consumer")
    suspended.UIDS.add("u1")
    try:
        assert client.get("/api/auth/me", headers=AUTH).status_code == 403
    finally:
        suspended.UIDS.discard("u1")


def test_cors_preflight_allows_put_for_the_location_save():          # regression: PUT was missing and the app said "can't reach server"
    r = client.options("/api/profile/location", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "PUT",
                                                          "Access-Control-Request-Headers": "authorization,content-type"})
    assert r.status_code == 200 and "PUT" in r.headers["access-control-allow-methods"]
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_cors_does_not_trust_other_origins():
    r = client.options("/api/profile/location", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "PUT"})
    assert "access-control-allow-origin" not in r.headers


def test_security_headers_are_present():
    h = client.get("/health").headers
    assert h["x-content-type-options"] == "nosniff" and h["x-frame-options"] == "DENY" and h["referrer-policy"] == "no-referrer"


def test_api_responses_are_not_cacheable():
    assert client.get("/api/auth/me").headers["cache-control"] == "no-store"


def test_maintenance_sweep_is_disabled_without_a_secret():
    assert client.post("/api/maintenance/sweep").status_code in (503, 403)


def test_account_deletion_demands_the_exact_confirmation_word(as_user):
    as_user("consumer")
    assert client.post("/api/account/delete", headers=AUTH, json={"confirm": "yes"}).status_code == 422


def test_openapi_lists_the_privacy_and_admin_endpoints():
    paths = client.get("/openapi.json").json()["paths"]
    for p in ("/api/account/export", "/api/account/delete", "/api/admin/overview", "/api/reports", "/api/ai/predict-surplus"):
        assert p in paths, p


# ----------------------------------------------------------------------------- Phase 6b: authentication diagnostics
def test_a_server_misconfiguration_is_reported_as_503_not_as_an_expired_session(monkeypatch):
    from app.core.firebase_admin import ConfigError
    def boom(): raise ConfigError("FIREBASE_PROJECT_ID is 'a' but the service-account key belongs to 'b'.")
    monkeypatch.setattr(auth_mw, "get_app", boom)
    r = client.get("/api/auth/me", headers=AUTH)
    assert r.status_code == 503 and "expired" not in r.json()["detail"].lower() and "not a problem with your account" in r.json()["detail"]


@pytest.mark.parametrize("exc_name,status,fragment", [("ExpiredIdTokenError", 401, "expired"), ("InvalidIdTokenError", 401, "isn't valid for this site"),
                                                      ("CertificateFetchError", 503, "temporarily unavailable")])
def test_token_failures_get_honest_messages(monkeypatch, exc_name, status, fragment):
    exc = type(exc_name, (Exception,), {})("detail")
    monkeypatch.setattr(auth_mw, "get_app", lambda: None)
    def fail(token, app=None, **kw): raise exc
    monkeypatch.setattr(auth_mw.fb_auth, "verify_id_token", fail)
    r = client.get("/api/auth/me", headers=AUTH)
    assert r.status_code == status and fragment in r.json()["detail"]


def test_health_config_is_public_and_leaks_no_secrets():
    r = client.get("/health/config")
    assert r.status_code == 200
    body = r.text.lower()
    for secret in ("private_key", "begin private", "client_email", "token"):
        assert secret not in body
    assert "credentials" in r.json() and "cors_origins" in r.json()


def test_admin_token_passes_the_admin_guard_but_a_donor_does_not(as_user):
    from fastapi import Depends, FastAPI
    mini = FastAPI()
    @mini.get("/admin-only")
    def admin_only(u=Depends(auth_mw.require_verified("admin"))): return {"uid": u.uid}
    c = TestClient(mini, raise_server_exceptions=False)
    as_user("admin")
    assert c.get("/admin-only", headers=AUTH).status_code == 200
    as_user("donor")
    assert c.get("/admin-only", headers=AUTH).status_code == 403
    as_user("admin", verified=False)                       # an admin claim without 'verified' must not work
    assert c.get("/admin-only", headers=AUTH).status_code == 403


# ----------------------------------------------------------------------------- consent is enforced by the SERVER
def test_registration_without_accepting_the_terms_is_refused_when_the_field_is_omitted(as_user):
    as_user(None)                                  # a brand-new Firebase account has no role yet
    r = client.post("/api/auth/register", headers=AUTH, json={"role": "consumer", "name": "Asha Rao"})
    assert r.status_code == 422 and "accept the terms" in r.text.lower()


def test_registration_with_accept_terms_false_is_refused(as_user):
    as_user(None)
    r = client.post("/api/auth/register", headers=AUTH, json={"role": "consumer", "name": "Asha Rao", "accept_terms": False})
    assert r.status_code == 422
