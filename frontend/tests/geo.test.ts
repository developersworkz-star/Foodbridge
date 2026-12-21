import { describe, expect, it } from "vitest";
import { fallbackQueries, formatMinutes, haversineKm } from "../src/lib/geo.ts";

describe("haversineKm", () => {
  it("matches a known distance (Delhi to Mumbai, about 1,150 km)", () => {
    const d = haversineKm({ lat: 28.6139, lng: 77.209 }, { lat: 19.076, lng: 72.8777 });
    expect(d).toBeGreaterThan(1135);
    expect(d).toBeLessThan(1165);
  });
  it("is zero for the same point and symmetric", () => {
    const a = { lat: 16.5, lng: 80.6 }, b = { lat: 17.4, lng: 78.5 };
    expect(haversineKm(a, a)).toBe(0);
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9);
  });
});

describe("fallbackQueries (address search that degrades to the area)", () => {
  it("drops the first part when a mall or shop name isn't mapped", () => {
    expect(fallbackQueries("Trendset mall ,Benz Circle, Vijayawada")).toEqual(["Trendset mall, Benz Circle, Vijayawada", "Benz Circle, Vijayawada"]);
  });
  it("tries progressively wider areas but never a bare single word fragment", () => {
    expect(fallbackQueries("MG Road, Benz Circle, Labbipet, Vijayawada")).toEqual(["MG Road, Benz Circle, Labbipet, Vijayawada", "Benz Circle, Labbipet, Vijayawada", "Labbipet, Vijayawada"]);
  });
  it("leaves simple queries alone", () => {
    expect(fallbackQueries("Vijayawada")).toEqual(["Vijayawada"]);
    expect(fallbackQueries("Benz Circle, Vijayawada")).toEqual(["Benz Circle, Vijayawada"]);
  });
});

describe("formatMinutes", () => {
  it("formats minutes and hours", () => {
    expect(formatMinutes(0.2)).toBe("1 min");
    expect(formatMinutes(42.4)).toBe("42 min");
    expect(formatMinutes(95)).toBe("1 h 35 min");
  });
});
