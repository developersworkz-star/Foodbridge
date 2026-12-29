"""Guard tests with Firebase token verification mocked out. Run: cd backend && pytest"""
import pytest
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

from app.middleware import auth as auth_mw


def make_app():
    app = FastAPI()

    @app.get("/admin-check")
    def admin_check(u=Depends(auth_mw.require_verified("admin"))):
        return {"uid": u.uid}

    @app.get("/donor-only")
    def donor_only(u=Depends(auth_mw.require_verified("donor"))):
        return {"uid": u.uid}

    return app


@pytest.fixture
def client(monkeypatch):
    claims = {}
    monkeypatch.setattr(auth_mw, "get_app", lambda: None)
    monkeypatch.setattr(auth_mw.fb_auth, "verify_id_token",
                        lambda token, app=None, **kw: claims[token] if token in claims else (_ for _ in ()).throw(ValueError()))
    c = TestClient(make_app())
    c.claims = claims
    return c


def test_no_token_401(client):
    assert client.get("/donor-only").status_code == 401


def test_bad_token_401(client):
    assert client.get("/donor-only", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_wrong_role_403(client):
    client.claims["t"] = {"uid": "u1", "role": "ngo", "verified": True}
    assert client.get("/donor-only", headers={"Authorization": "Bearer t"}).status_code == 403


def test_unverified_donor_403(client):
    client.claims["t"] = {"uid": "u1", "role": "donor", "verified": False}
    assert client.get("/donor-only", headers={"Authorization": "Bearer t"}).status_code == 403


def test_verified_donor_200(client):
    client.claims["t"] = {"uid": "u1", "role": "donor", "verified": True}
    assert client.get("/donor-only", headers={"Authorization": "Bearer t"}).status_code == 200


def test_admin_role_is_checked_by_claim_not_by_name(client):
    from fastapi import Depends
    client.claims["t"] = {"uid": "u1", "role": "admin", "verified": True}
    assert client.get("/admin-check", headers={"Authorization": "Bearer t"}).status_code == 200
    client.claims["t"] = {"uid": "u1", "role": "consumer", "verified": True, "admin": True}      # a stray 'admin' flag grants nothing
    assert client.get("/admin-check", headers={"Authorization": "Bearer t"}).status_code == 403
