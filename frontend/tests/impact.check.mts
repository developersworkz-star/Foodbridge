// Run:  node --experimental-strip-types tests/impact.check.mts   (from the frontend folder)
import { aggregateImpact } from "../src/lib/impact.ts";
const NOW = new Date(Date.UTC(2026, 11, 10, 12));
const rec = (o: object = {}) => ({ id: "x", donor_id: "d1", ngo_id: "n1", recipient_role: "ngo", kg: 10, servings: 30, category: "cooked_meals", city: "Vijayawada", month: "2026-12", created_at: new Date(NOW.getTime() - 2 * 86400_000), ...o });
let failed = 0;
const check = (name: string, ok: boolean) => { console.log(ok ? "PASS" : "FAIL", name); if (!ok) failed++; };

let a = aggregateImpact([rec(), rec({ donor_id: "d2", ngo_id: "n2", kg: 5.5, servings: 12 }), rec({ recipient_role: "consumer", ngo_id: "c1" })], NOW);
check("totals", a.totals.donations === 3 && a.totals.kg_rescued === 25.5 && a.totals.servings === 72);
check("distinct donors / NGOs (a consumer is not an NGO)", a.active_donors === 2 && a.active_ngos === 2 && a.donations_to_ngos === 2 && a.sales_to_consumers === 1);
a = aggregateImpact([rec(), rec({ donor_id: "old", ngo_id: "oldn", created_at: new Date(NOW.getTime() - 200 * 86400_000), month: "2026-05" })], NOW);
check("90-day activity only counts recent", a.active_donors === 2 && a.active_donors_90d === 1 && a.active_ngos_90d === 1);
a = aggregateImpact([rec(), rec({ month: "2026-10", kg: 4, servings: 8 })], NOW, 4);
check("monthly is ordered and zero-filled", a.monthly.map((m) => m.month).join() === "2026-09,2026-10,2026-11,2026-12" && a.monthly.map((m) => m.donations).join() === "0,1,0,1");
check("year boundary", aggregateImpact([], new Date(Date.UTC(2026, 1, 1)), 3).monthly.map((m) => m.month).join() === "2025-12,2026-01,2026-02");
a = aggregateImpact([rec({ category: "bakery", kg: 3 }), rec({ category: "cooked_meals", kg: 20 }), rec({ city: undefined, kg: 1 })], NOW);
check("categories ranked by kg, unknown city kept", a.categories[0].category === "cooked_meals" && a.categories[0].kg === 21 && a.locations.some((l) => l.city === "Unknown"));
a = aggregateImpact([], NOW);
check("empty is safe", a.totals.donations === 0 && a.monthly.length === 12 && a.categories.length === 0);
check("Firestore-style timestamps work", aggregateImpact([rec({ created_at: { toDate: () => new Date(NOW.getTime() - 86400_000) } })], NOW).active_donors_90d === 1);
process.exit(failed ? 1 : 0);
