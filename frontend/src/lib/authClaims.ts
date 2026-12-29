export interface TokenClaims { role?: string; verified?: boolean }

export function readClaims(raw: Record<string, unknown>): TokenClaims {
  return { role: typeof raw.role === "string" ? raw.role : undefined, verified: raw.verified === true };
}

/**
 * The website decides what to show from the profile in the database; the API decides what to allow from the sign-in token.
 * They can disagree for a moment (for example right after an admin is promoted). `null` means "not read yet": don't alarm.
 */
export function claimsMatch(profile: { role: string; verified: boolean }, claims: TokenClaims | null): boolean {
  if (!claims) return true;
  return profile.role === claims.role && Boolean(profile.verified) === Boolean(claims.verified);
}
