"""Turn a failed Firebase token check into an HTTP status and a message that is true.

Why this exists: the API used to answer EVERY failure with "Your session has expired", which hid server misconfiguration
(wrong project, bad key, no network to Google's certificates) behind a message that blamed the user. Classification is by
exception CLASS NAME so this module needs no firebase_admin import and can be unit-tested anywhere."""

MISCONFIGURED = ("The server couldn't verify your sign-in because it isn't configured correctly. "
                 "This is not a problem with your account. The site owner should check the API's Firebase settings.")


def check_project_match(configured: str, credential_project: str | None) -> str | None:
    """FIREBASE_PROJECT_ID and the service-account key must name the same project, otherwise tokens are checked against
    one project while data is read from another."""
    if configured and credential_project and configured != credential_project:
        return (f"FIREBASE_PROJECT_ID is '{configured}' but the service-account key belongs to '{credential_project}'. "
                "Both must be the same Firebase project (use foodbridge-prod's ID and key on the production server).")
    return None


def _names(exc: BaseException) -> set[str]:
    return {c.__name__ for c in type(exc).__mro__}


def classify_token_error(exc: BaseException) -> tuple[int, str, str]:
    """-> (http status, message safe to show a user, short reason for the server log)."""
    n = _names(exc)
    if "ExpiredIdTokenError" in n:
        return 401, "Your session has expired. Sign in again.", "token expired"
    if "RevokedIdTokenError" in n:
        return 401, "Your session was ended. Sign in again.", "token revoked"
    if "UserDisabledError" in n:
        return 403, "This account has been disabled. Contact support if you think this is a mistake.", "user disabled"
    if "CertificateFetchError" in n:
        return 503, "Sign-in verification is temporarily unavailable. Try again in a moment.", "could not fetch Google's signing certificates"
    if "InvalidIdTokenError" in n:
        # e.g. wrong audience (token from a different Firebase project), wrong issuer, bad signature, clock problems
        return 401, "Your sign-in isn't valid for this site. Sign out and sign in again.", f"invalid token: {str(exc)[:300]}"
    if isinstance(exc, ValueError):          # empty or non-string token
        return 401, "Your sign-in couldn't be read. Sign out and sign in again.", f"unreadable token: {type(exc).__name__}"
    return 503, MISCONFIGURED, f"unexpected {type(exc).__name__} while verifying"
