import { describe, expect, it } from "vitest";
import { authErrorCode, authErrorMessage } from "../src/lib/authErrors.ts";

const firebaseError = (code: string) => Object.assign(new Error("Firebase: Error (" + code + ")."), { code });

describe("authErrorMessage", () => {
  it("explains the codes people actually hit in production", () => {
    expect(authErrorMessage(firebaseError("auth/unauthorized-domain"))).toContain("Authorized domains");
    expect(authErrorMessage(firebaseError("auth/invalid-api-key"))).toContain("production Firebase project");
    expect(authErrorMessage(firebaseError("auth/internal-error"))).toContain("VITE_FIREBASE_AUTH_DOMAIN");
    expect(authErrorMessage(firebaseError("auth/cancelled-popup-request"))).toContain("already open");
    expect(authErrorMessage(firebaseError("auth/auth-domain-config-required"))).toContain("VITE_FIREBASE_AUTH_DOMAIN");
    expect(authErrorMessage(firebaseError("auth/user-disabled"))).toContain("suspended");
    expect(authErrorMessage(firebaseError("auth/account-exists-with-different-credential"))).toContain("different sign-in method");
  });
  it("keeps the old friendly messages", () => {
    expect(authErrorMessage(firebaseError("auth/invalid-credential"))).toBe("Email or password is incorrect.");
    expect(authErrorMessage(firebaseError("auth/popup-blocked"))).toContain("pop-ups");
  });
  it("never hides an unknown Firebase code behind a generic message", () => {
    const m = authErrorMessage(firebaseError("auth/some-new-code"));
    expect(m).toContain("auth/some-new-code");
    expect(m === "Something went wrong. Try again.").toBe(false);
  });
  it("handles errors without a code", () => {
    expect(authErrorMessage(new Error("The server is down"))).toBe("The server is down");
    expect(authErrorMessage("weird")).toBe("Something went wrong. Try again.");
    expect(authErrorCode(null)).toBe("");
  });
});
