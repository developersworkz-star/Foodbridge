/** Plain-language messages for Firebase sign-in errors. Unknown codes are shown WITH the code instead of hiding it. */
const MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "Email or password is incorrect.",
  "auth/wrong-password": "Email or password is incorrect.",
  "auth/user-not-found": "Email or password is incorrect.",
  "auth/email-already-in-use": "An account with this email already exists. Sign in instead.",
  "auth/weak-password": "Use a password with at least 8 characters.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
  "auth/popup-closed-by-user": "Google sign-in was closed before finishing.",
  "auth/cancelled-popup-request": "Another sign-in window was already open. Close it and try again.",
  "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.",
  "auth/operation-not-allowed": "This sign-in method isn't enabled in the Firebase console yet.",
  "auth/network-request-failed": "Network problem. Check your connection and try again.",
  "auth/unauthorized-domain": "This website isn't authorised for sign-in yet. The site owner must add its address under Firebase, Authentication, Settings, Authorized domains.",
  "auth/invalid-api-key": "This site's Firebase API key is invalid. The site owner should check the Vercel environment variables (they must come from the production Firebase project) and redeploy.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "This site's Firebase API key is invalid. The site owner should check the Vercel environment variables (they must come from the production Firebase project) and redeploy.",
  "auth/configuration-not-found": "Sign-in isn't set up for this Firebase project (Authentication isn't enabled).",
  "auth/account-exists-with-different-credential": "An account with this email already exists using a different sign-in method. Sign in with your email and password instead.",
  "auth/user-disabled": "This account has been suspended. Contact support if you think this is a mistake.",
  "auth/web-storage-unsupported": "Your browser is blocking the storage sign-in needs. Allow cookies and site data for this site, or try another browser.",
  "auth/operation-not-supported-in-this-environment": "This browser can't complete Google sign-in here. Try a different browser, or sign in with email and password.",
  "auth/auth-domain-config-required": "Google sign-in is switched off because this site was built without its Firebase auth domain. The site owner must set VITE_FIREBASE_AUTH_DOMAIN (for example foodbridge-prod.firebaseapp.com) in Vercel's environment variables and redeploy.",
  "auth/internal-error": "Sign-in hit an internal error. The site owner should check that VITE_FIREBASE_AUTH_DOMAIN is <project>.firebaseapp.com, then try again.",
};

export function authErrorCode(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
}

export function authErrorMessage(err: unknown): string {
  const code = authErrorCode(err);
  if (MESSAGES[code]) return MESSAGES[code];
  if (code) return `Sign-in failed (${code}). Try again, and tell the site owner this code if it keeps happening.`;
  return err instanceof Error && err.message ? err.message : "Something went wrong. Try again.";
}
