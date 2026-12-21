import { describe, expect, it } from "vitest";
import { aggregateImpact } from "../src/lib/impact.ts";

const NOW = new Date(Date.UTC(2026, 11, 10, 12));
const day = 86400_000;
const rec = (o: object = {}) => ({ id: "x", donor_id: "d1", ngo_id: "n1", recipient_role: "ngo", kg: 10, servings: 30, category: "cooked_meals", city: "Vijayawada", month: "2026-12", created_at: new Date(NOW.getTime() - 2 * day), ...o });

describe("aggregateImpact", () => {
  it("adds up totals and counts distinct donors and NGOs (a consumer is not an NGO)", () => {
    const a = aggregateImpact([rec(), rec({ donor_id: "d2", ngo_id: "n2", kg: 5.5, servings: 12 }), rec({ recipient_role: "consumer", ngo_id: "c1" })], NOW);
    expect(a.totals).toEqual({ donations: 3, kg_rescued: 25.5, servings: 72 });
    expect([a.active_donors, a.active_ngos, a.donations_to_ngos, a.sales_to_consumers]).toEqual([2, 2, 2, 1]);
  });
  it("counts 90-day activity separately from all-time", () => {
    const a = aggregateImpact([rec(), rec({ donor_id: "old", ngo_id: "oldn", created_at: new Date(NOW.getTime() - 200 * day), month: "2026-05" })], NOW);
    expect([a.active_donors, a.active_donors_90d, a.active_ngos_90d]).toEqual([2, 1, 1]);
  });
  it("returns a complete, ordered, zero-filled monthly series", () => {
    const a = aggregateImpact([rec(), rec({ month: "2026-10", kg: 4, servings: 8 })], NOW, 4);
    expect(a.monthly.map((m) => m.month)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(a.monthly.map((m) => m.donations)).toEqual([0, 1, 0, 1]);
  });
  it("handles year boundaries", () => {
    expect(aggregateImpact([], new Date(Date.UTC(2026, 1, 1)), 3).monthly.map((m) => m.month)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });
  it("ranks categories by kilograms and keeps an Unknown location bucket", () => {
    const a = aggregateImpact([rec({ category: "bakery", kg: 3 }), rec({ category: "cooked_meals", kg: 20 }), rec({ city: undefined, kg: 1 })], NOW);
    expect(a.categories[0].category).toBe("cooked_meals");
    expect(a.categories[0].kg).toBe(21);
    expect(a.locations.some((l) => l.city === "Unknown")).toBe(true);
  });
  it("is safe with no data, and understands Firestore timestamps", () => {
    const empty = aggregateImpact([], NOW);
    expect(empty.totals.donations).toBe(0);
    expect(empty.monthly).toHaveLength(12);
    expect(aggregateImpact([rec({ created_at: { toDate: () => new Date(NOW.getTime() - day) } })], NOW).active_donors_90d).toBe(1);
  });
});
