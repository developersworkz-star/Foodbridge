"""Pure validation tests (no Firebase needed). Run: cd backend && pytest"""
import pytest
from pydantic import ValidationError

from app.schemas.user import RegisterRequest


def test_consumer_minimal_ok():
    r = RegisterRequest(role="consumer", name="Asha Rao", accept_terms=True)
    assert r.role == "consumer"


def test_admin_role_rejected():
    with pytest.raises(ValidationError):
        RegisterRequest(role="admin", name="Mallory", accept_terms=True)


def test_donor_requires_org_fields():
    with pytest.raises(ValidationError):
        RegisterRequest(role="donor", name="Ravi Kumar", accept_terms=True)


def test_donor_valid():
    r = RegisterRequest(role="donor", name="Ravi Kumar", organization_name="Spice Route",
                        organization_type="restaurant", address="MG Road, Vijayawada", city="Vijayawada", accept_terms=True)
    assert r.organization_type == "restaurant"


def test_bad_phone_rejected():
    with pytest.raises(ValidationError):
        RegisterRequest(role="volunteer", name="Sita", phone="abc", accept_terms=True)


def test_phone_formats_ok():
    assert RegisterRequest(role="volunteer", name="Sita", phone="+91 98765 43210", accept_terms=True).phone


def test_terms_must_be_accepted():
    for bad in ({}, {"accept_terms": False}):
        with pytest.raises(ValidationError):
            RegisterRequest(role="consumer", name="Asha Rao", **bad)
