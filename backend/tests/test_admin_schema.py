import pytest
from pydantic import ValidationError

from app.schemas.admin import ListingRemoval, ReportCreate, ReportResolution, UserStatusAction, VerificationDecision
from app.schemas.user import RegisterRequest


def test_report_valid_and_trimmed():
    r = ReportCreate(target_type="listing", target_id="abc123", category="food_safety", details="  The rice smelled sour and looked old.  ")
    assert r.details.startswith("The rice")


def test_report_rejects_bad_input():
    base = dict(target_type="listing", target_id="abc123", category="food_safety", details="Long enough details here.")
    for bad in ({"details": "short"}, {"category": "revenge"}, {"target_type": "planet"}, {"target_id": "a/b"}, {"target_id": ""}):
        with pytest.raises(ValidationError):
            ReportCreate(**{**base, **bad})


def test_admin_actions_need_valid_action_and_reason():
    assert VerificationDecision(action="approve").note is None
    with pytest.raises(ValidationError):
        VerificationDecision(action="delete")
    with pytest.raises(ValidationError):
        UserStatusAction(action="suspend", reason="")          # reasons are mandatory for suspensions
    with pytest.raises(ValidationError):
        ListingRemoval(reason="x")
    assert ReportResolution(action="dismiss").action == "dismiss"
    with pytest.raises(ValidationError):
        UserStatusAction(action="ban", reason="because")


def test_registration_evidence_fields_are_optional_and_cleaned():
    base = dict(accept_terms=True, role="donor", name="Ravi Kumar", organization_name="Spice Route", organization_type="restaurant", address="MG Road, Vijayawada", city="Vijayawada")
    r = RegisterRequest(**base, registration_number="  10020030004005  ", website="  spiceroute.example ")
    assert r.registration_number == "10020030004005" and r.website == "spiceroute.example"
    assert RegisterRequest(**base, registration_number="", website="").website is None


def test_website_rejects_spaces_and_markup():
    base = dict(accept_terms=True, role="ngo", name="Asha", organization_name="Hope Trust", organization_type="ngo", address="Benz Circle, Vijayawada", city="Vijayawada")
    for bad in ("my site.com", "<script>x</script>", 'a"b.com'):
        with pytest.raises(ValidationError):
            RegisterRequest(**base, website=bad)
