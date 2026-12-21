import { describe, expect, it } from "vitest";
import { toDate, toLocalInput, toMillis } from "../src/lib/time.ts";

describe("toDate / toMillis", () => {
  it("accepts Dates, ISO strings, Firestore-style timestamps and {seconds}", () => {
    const d = new Date("2026-12-10T08:30:00Z");
    expect(toDate(d)).toBe(d);
    expect(toDate("2026-12-10T08:30:00Z")?.getTime()).toBe(d.getTime());
    expect(toDate({ toDate: () => d })?.getTime()).toBe(d.getTime());
    expect(toDate({ seconds: d.getTime() / 1000 })?.getTime()).toBe(d.getTime());
  });
  it("returns null or 0 for missing or invalid input instead of throwing", () => {
    for (const bad of [null, undefined, "", "not a date", {}, 42]) expect(toDate(bad)).toBeNull();
    expect(toMillis(null)).toBe(0);
  });
});

describe("toLocalInput", () => {
  it("formats a local date-time for <input type=datetime-local>", () => {
    expect(toLocalInput(new Date(2026, 0, 5, 7, 4))).toBe("2026-01-05T07:04");
    expect(toLocalInput(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31T23:59");
  });
});
