"""Authentication failure classification and Firebase project checks. Pure logic, no Firebase needed."""
from app.core.auth_errors import MISCONFIGURED, check_project_match, classify_token_error


def make(name, base=Exception):
    return type(name, (base,), {})


def test_expired_is_a_user_session_problem():
    code, msg, _ = classify_token_error(make("ExpiredIdTokenError")("x"))
    assert code == 401 and "expired" in msg.lower()


def test_expired_subclass_of_invalid_is_still_reported_as_expired():           # in firebase_admin, Expired is a subclass of Invalid
    Invalid = make("InvalidIdTokenError"); Expired = type("ExpiredIdTokenError", (Invalid,), {})
    assert classify_token_error(Expired("x"))[1].startswith("Your session has expired")


def test_wrong_project_token_is_not_called_an_expired_session():
    code, msg, reason = classify_token_error(make("InvalidIdTokenError")('Firebase ID token has incorrect "aud" (audience) claim. Expected "a" but got "b".'))
    assert code == 401 and "expired" not in msg.lower() and "isn't valid for this site" in msg
    assert "aud" in reason                         # the reason goes to the SERVER LOG, so the cause can be found


def test_google_certificate_outage_is_a_503():
    assert classify_token_error(make("CertificateFetchError")("net"))[0] == 503


def test_disabled_and_revoked_accounts():
    assert classify_token_error(make("UserDisabledError")("x"))[0] == 403
    assert classify_token_error(make("RevokedIdTokenError")("x"))[0] == 401


def test_empty_or_non_string_token_is_a_401():
    assert classify_token_error(ValueError("ID token must be a non-empty string"))[0] == 401


def test_anything_unexpected_is_a_server_problem_not_the_users():
    code, msg, reason = classify_token_error(RuntimeError("kaboom"))
    assert code == 503 and msg == MISCONFIGURED and "RuntimeError" in reason
    assert "not a problem with your account" in MISCONFIGURED


def test_project_mismatch_is_detected_and_explained():
    assert check_project_match("foodbridge-prod", "foodbridge-prod") is None
    assert check_project_match("", "foodbridge-prod") is None                  # unset env var: the key decides
    assert check_project_match("foodbridge-prod", None) is None                # nothing to compare with
    msg = check_project_match("foodbridge-dev", "foodbridge-prod")
    assert "foodbridge-dev" in msg and "foodbridge-prod" in msg and "same Firebase project" in msg
