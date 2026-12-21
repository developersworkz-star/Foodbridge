import { describe, expect, it } from "vitest";
import { effectiveStatus } from "../src/lib/listing.ts";

const NOW = Date.UTC(2026, 11, 10, 12);
describe("effectiveStatus", () => {
  it("shows live listings as expired once their expiry has passed", () => {
    expect(effectiveStatus("available", new Date(NOW - 1000), NOW)).toBe("expired");
    expect(effectiveStatus("reserved", new Date(NOW - 1000), NOW)).toBe("expired");
    expect(effectiveStatus("available", new Date(NOW), NOW)).toBe("expired");
  });
  it("keeps future and terminal statuses as they are", () => {
    expect(effectiveStatus("available", new Date(NOW + 60000), NOW)).toBe("available");
    for (const s of ["cancelled", "removed", "completed"]) expect(effectiveStatus(s, new Date(NOW - 1000), NOW)).toBe(s);
  });
  it("copes with a missing expiry", () => {
    expect(effectiveStatus("available", undefined, NOW)).toBe("available");
  });
});
