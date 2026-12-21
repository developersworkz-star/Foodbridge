import { describe, expect, it } from "vitest";
import { ALLERGENS, CATEGORIES, labelOf, rupees } from "../src/lib/food.ts";

describe("food vocabulary", () => {
  it("looks up labels and falls back to the raw id", () => {
    expect(labelOf(CATEGORIES, "cooked_meals")).toBe("Cooked meals");
    expect(labelOf(CATEGORIES, "mystery")).toBe("mystery");
    expect(labelOf(CATEGORIES, null)).toBe("");
  });
  it("matches the backend vocabularies (7 categories, 8 allergens, no duplicates)", () => {
    expect(CATEGORIES).toHaveLength(7);
    expect(ALLERGENS).toHaveLength(8);
    expect(new Set(CATEGORIES.map((c) => c.id)).size).toBe(7);
  });
  it("formats rupees", () => {
    expect(rupees(0)).toBe("₹0");
    expect(rupees(12.5)).toBe("₹12.5");
  });
});
