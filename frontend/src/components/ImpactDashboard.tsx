import { Leaf } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/ui/empty";
import { StatCard } from "@/components/ui/stat";
import { CATEGORIES, labelOf } from "@/lib/food";
import type { ImpactSummary } from "@/types";

const tick = { fill: "rgb(100 112 128)", fontSize: 12 };
const tip = { background: "rgb(255 255 255)", border: "1px solid #dfe5dd", borderRadius: 12, color: "#1F2937", fontSize: 13 };
const monthLabel = (m: string) => { const [y, mo] = m.split("-").map(Number); return y ? new Date(y, mo - 1).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : m; };

/** Sustainability numbers from CONFIRMED completed pickups. Estimates are labelled as estimates. */
export function ImpactDashboard({ summary: s, audience, note }: { summary: ImpactSummary; audience: "donor" | "ngo" | "admin"; note?: string }) {
  if (s.totals.donations === 0) {
    return <EmptyState icon={Leaf} title="No completed donations yet" body="Numbers appear here once a pickup is confirmed as completed. Nothing is estimated before then." />;
  }
  const month = s.monthly.map((m) => ({ name: monthLabel(m.month), kg: m.kg }));
  const cats = s.categories.map((c) => ({ name: labelOf(CATEGORIES, c.category), kg: c.kg }));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Food rescued" value={`${s.totals.kg_rescued} kg`} hint="from completed pickups" />
        <StatCard label="Meals supported" value={s.totals.servings.toLocaleString("en-IN")} hint="servings handed over" />
        <StatCard label="Successful pickups" value={s.totals.donations} hint={`${s.donations_to_ngos} to NGOs, ${s.sales_to_consumers} to consumers`} />
        <StatCard label="Waste prevented (estimate)" value={`${s.totals.kg_rescued} kg`} hint="assumes it would otherwise be thrown away; not verified" />
        {audience === "admin" && (<>
          <StatCard label="Active donors" value={s.active_donors_90d} hint={`${s.active_donors} all time (active = donated in last 90 days)`} />
          <StatCard label="Active NGOs" value={s.active_ngos_90d} hint={`${s.active_ngos} all time`} />
        </>)}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <figure className="rounded-2xl border border-line bg-surface p-4"><figcaption className="mb-2 text-sm font-bold">Food rescued per month (kg)</figcaption>
          <div className="h-56"><ResponsiveContainer><BarChart data={month}><CartesianGrid stroke="#dfe5dd" strokeDasharray="3 3" /><XAxis dataKey="name" tick={tick} /><YAxis tick={tick} width={36} /><Tooltip contentStyle={tip} />
            <Bar dataKey="kg" fill="#166534" radius={[6, 6, 0, 0]} name="kg" /></BarChart></ResponsiveContainer></div></figure>
        <figure className="rounded-2xl border border-line bg-surface p-4"><figcaption className="mb-2 text-sm font-bold">Most donated food (kg)</figcaption>
          <div className="h-56"><ResponsiveContainer><BarChart data={cats} layout="vertical"><CartesianGrid stroke="#dfe5dd" strokeDasharray="3 3" /><XAxis type="number" tick={tick} /><YAxis type="category" dataKey="name" tick={tick} width={110} /><Tooltip contentStyle={tip} />
            <Bar dataKey="kg" fill="#10B981" radius={[0, 6, 6, 0]} name="kg" /></BarChart></ResponsiveContainer></div></figure>
      </div>
      {audience === "admin" && s.locations.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-4"><h3 className="mb-3 text-sm font-bold">Activity by location</h3>
          <ul className="space-y-2">{s.locations.map((l) => (
            <li key={l.city} className="grid grid-cols-[8rem_1fr_auto] items-center gap-3 text-sm"><span className="truncate">{l.city}</span>
              <span className="h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(4, (l.kg / s.locations[0].kg) * 100)}%` }} /></span>
              <span className="tabular-nums text-muted">{l.kg} kg · {l.donations}</span></li>))}</ul></section>
      )}
      <p className="rounded-xl bg-surface p-3 text-xs text-muted">{note ?? "Counted only from pickups confirmed as completed. “Waste prevented” is an estimate that assumes this food would otherwise have been thrown away; it is not an independently verified measurement."}</p>
    </div>
  );
}
