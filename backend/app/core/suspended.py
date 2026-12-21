"""Instant effect for suspensions on this server instance. (The `suspended` custom claim and a disabled Firebase account
cover restarts and other instances; an already-issued ID token can stay valid for up to an hour on those.)"""
UIDS: set[str] = set()
