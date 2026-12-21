import type { ImpactBucket, ImpactRow, ImpactSummary } from "@/types";

// Mirrors backend/app/services/analytics.py so donors and NGOs can compute their own dashboards live from Firestore.
const millis = (v: unknown): number => {
  if (v instanceof Date) return v.getTime();
  if (v && typeof v === "object" && "toDate" in v) return (v as { toDate: () => Date }).toDate().getTime();
  return typeof v === "string" ? new Date(v).getTime() || 0 : 0;
};

function monthsBack(now: Date, n: number): string[] {
  let y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (--m === 0) { m = 12; y--; }
  }
  return out.reverse();
}

export function aggregateImpact(rows: ImpactRow[], now: Date = new Date(), months = 12): ImpactSummary {
  const cutoff = now.getTime() - 90 * 86400_000;
  const donors = new Set<string>(), ngos = new Set<string>(), donors90 = new Set<string>(), ngos90 = new Set<string>();
  const byMonth = new Map<string, ImpactBucket>(), byCat = new Map<string, ImpactBucket>(), byCity = new Map<string, ImpactBucket>();
  let kg = 0, servings = 0, toNgos = 0, toConsumers = 0;
  const bump = (m: Map<string, ImpactBucket>, key: string, k: number, s: number) => {
    const b = m.get(key) ?? { kg: 0, servings: 0, donations: 0 };
    b.kg += k; b.servings += s; b.donations += 1; m.set(key, b);
  };
  for (const r of rows) {
    const k = Number(r.kg) || 0, s = Number(r.servings) || 0;
    kg += k; servings += s;
    const recent = millis(r.created_at) >= cutoff && millis(r.created_at) > 0;
    if (r.donor_id) { donors.add(r.donor_id); if (recent) donors90.add(r.donor_id); }
    if ((r.recipient_role ?? "ngo") === "ngo") {
      toNgos++;
      if (r.ngo_id) { ngos.add(r.ngo_id); if (recent) ngos90.add(r.ngo_id); }
    } else toConsumers++;
    bump(byMonth, r.month ?? "unknown", k, s); bump(byCat, r.category ?? "other", k, s); bump(byCity, r.city ?? "Unknown", k, s);
  }
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const empty = { kg: 0, servings: 0, donations: 0 };
  const ranked = <T extends string>(m: Map<string, ImpactBucket>, key: T) =>
    [...m.entries()].map(([name, b]) => ({ [key]: name, kg: r1(b.kg), servings: b.servings, donations: b.donations }) as { [K in T]: string } & ImpactBucket).sort((a, b) => b.kg - a.kg);
  return {
    totals: { donations: rows.length, kg_rescued: r1(kg), servings },
    active_donors: donors.size, active_ngos: ngos.size, active_donors_90d: donors90.size, active_ngos_90d: ngos90.size,
    donations_to_ngos: toNgos, sales_to_consumers: toConsumers,
    monthly: monthsBack(now, months).map((month) => { const b = byMonth.get(month) ?? empty; return { month, kg: r1(b.kg), servings: b.servings, donations: b.donations }; }),
    categories: ranked(byCat, "category"), locations: ranked(byCity, "city").slice(0, 10),
  };
}
