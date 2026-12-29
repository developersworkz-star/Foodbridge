import { describe, expect, it } from "vitest";
import { claimsMatch, readClaims } from "../src/lib/authClaims.ts";

describe("claimsMatch", () => {
  it("is quiet until the token has been read", () => {
    expect(claimsMatch({ role: "admin", verified: true }, null)).toBe(true);
  });
  it("matches when role and verification agree", () => {
    expect(claimsMatch({ role: "admin", verified: true }, { role: "admin", verified: true })).toBe(true);
    expect(claimsMatch({ role: "donor", verified: false }, { role: "donor", verified: false })).toBe(true);
  });
  it("catches an admin whose token still says consumer (the production symptom)", () => {
    expect(claimsMatch({ role: "admin", verified: true }, { role: "consumer", verified: true })).toBe(false);
  });
  it("catches a donor approved in the database but not yet in the token", () => {
    expect(claimsMatch({ role: "donor", verified: true }, { role: "donor", verified: false })).toBe(false);
  });
  it("treats a missing role claim as a mismatch", () => {
    expect(claimsMatch({ role: "consumer", verified: true }, { verified: true })).toBe(false);
  });
});

describe("readClaims", () => {
  it("reads only well-typed values", () => {
    expect(readClaims({ role: "admin", verified: true, extra: 1 })).toEqual({ role: "admin", verified: true });
    expect(readClaims({ role: 5, verified: "yes" })).toEqual({ role: undefined, verified: false });
  });
});
