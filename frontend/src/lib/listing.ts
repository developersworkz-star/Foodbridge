import { toDate } from "./time.ts";

/** A listing past its expiry is shown as expired even before the server's lazy sweep marks it. */
export function effectiveStatus(status: string, expiry: unknown, now = Date.now()): string {
  const exp = toDate(expiry);
  return exp && exp.getTime() <= now && (status === "available" || status === "reserved") ? "expired" : status;
}
