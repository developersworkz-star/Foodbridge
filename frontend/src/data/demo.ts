// DEMO CONTENT ONLY. Everything here is fictional placeholder copy for the landing page.
// Real numbers come from /api/public/stats; real listings come from Firestore (Phase 2).
export interface DemoListing {
  id: string; name: string; donor: string; category: string; servings: number;
  distanceKm: number; minutesLeft: number; price: "Free" | string; note: string;
}

export const DEMO_LISTINGS: DemoListing[] = [
  { id: "d1", name: "Vegetable biryani", donor: "Demo Spice Kitchen", category: "Cooked meals", servings: 40, distanceKm: 1.8, minutesLeft: 170, price: "Free", note: "Packed in sealed trays, keep below 5°C or reheat above 75°C." },
  { id: "d2", name: "Assorted bread & buns", donor: "Demo Daily Bakery", category: "Bakery", servings: 24, distanceKm: 0.9, minutesLeft: 540, price: "₹40", note: "Baked this morning. Contains wheat, milk." },
  { id: "d3", name: "Mixed fresh fruit", donor: "Demo Fresh Mart", category: "Produce", servings: 30, distanceKm: 3.2, minutesLeft: 1320, price: "Free", note: "Cosmetic blemishes only. Wash before eating." },
];

export const DEMO_TESTIMONIALS = [
  { quote: "We used to bin trays of rice every night. Listing it takes under a minute.", who: "Demo restaurant owner" },
  { quote: "The match tells us why a donation fits, so we can say yes quickly.", who: "Demo NGO coordinator" },
  { quote: "Pickups are short routes near me. I do one on my way home.", who: "Demo volunteer" },
];

export const DEMO_STATS = { kg_rescued: 12480, meals_supported: 31200, donations: 1860, active_donors: 142, active_ngos: 57 };
