// Keep TERMS_VERSION in sync with backend/app/core/legal.py. Change it whenever the Terms or Privacy Policy change in a way people must re-accept.
export const TERMS_VERSION = "2026-12-19";
export const LEGAL_UPDATED = "19 December 2026";

const env = import.meta.env;
/** Set these in frontend/.env before launch (see .env.example). Until then the legal pages show a warning. */
export const OPERATOR = (env.VITE_OPERATOR_NAME as string | undefined) || "[operator name not set]";
export const CONTACT = (env.VITE_CONTACT_EMAIL as string | undefined) || "[contact email not set]";
export const LAW = (env.VITE_GOVERNING_LAW as string | undefined) || "[governing law and courts not set]";
export const LEGAL_PLACEHOLDERS_UNSET = [OPERATOR, CONTACT, LAW].some((v) => v.startsWith("["));
