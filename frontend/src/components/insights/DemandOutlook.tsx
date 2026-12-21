import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ErrorState } from "@/components/ui/empty";
import { CATEGORIES, labelOf } from "@/lib/food";
import { ApiError, api } from "@/services/api";
import type { DemandForecast } from "@/types";
import { DataBasisBadge, Pill } from "./Labels";

const tick = { fill: "rgb(100 112 128)", fontSize: 12 };
const tip = { background: "rgb(255 255 255)", border: "1px solid #dfe5dd", borderRadius: 12, color: "#1F2937", fontSize: 13 };

export function DemandOutlook({ days = 7 }: { days?: number }) {
  const [data, setData] = useState<DemandForecast | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.predictDemand({ days })
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e instanceof ApiError ? e.message : "Couldn't load the demand outlook."); });
    return () => { alive = false; };
  }, [days]);

  if (error) return <ErrorState message={error} />;
  if (!data) return <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin" />Estimating demand…</p>;

  const daily = data.horizon.map((h) => ({ day: new Date(h.date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" }), servings: h.total_servings }));
  const cats = data.most_requested_categories.map((c) => ({ name: labelOf(CATEGORIES, c.category), servings: c.servings }));
  const t = data.trend_vs_last_week;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <DataBasisBadge basis={data.data_basis.trained_on} />
        {t && <Pill tone={t.direction === "rising" ? "amber" : "gray"}>{t.direction} ({t.change_pct > 0 ? "+" : ""}{t.change_pct}% vs last week)</Pill>}
        {data.data_basis.cold_start_categories.length > 0 && <Pill tone="amber">typical levels used for {data.data_basis.cold_start_categories.length} categor{data.data_basis.cold_start_categories.length > 1 ? "ies" : "y"} with little history</Pill>}
      </div>
      <p><span className="font-display text-4xl font-extrabold tabular-nums">{Math.round(data.total_servings_expected)}</span> <span className="text-muted">servings expected to be requested in {data.location} over the next {data.days} days</span></p>
      <div className="grid gap-5 lg:grid-cols-2">
        <figure className="rounded-2xl border border-line bg-surface p-4"><figcaption className="mb-2 text-sm font-bold">Expected requests per day</figcaption>
          <div className="h-52"><ResponsiveContainer><LineChart data={daily}><CartesianGrid stroke="#dfe5dd" strokeDasharray="3 3" /><XAxis dataKey="day" tick={tick} /><YAxis tick={tick} width={36} /><Tooltip contentStyle={tip} />
            <Line type="monotone" dataKey="servings" stroke="#166534" strokeWidth={3} dot={{ r: 3 }} name="Servings" /></LineChart></ResponsiveContainer></div></figure>
        <figure className="rounded-2xl border border-line bg-surface p-4"><figcaption className="mb-2 text-sm font-bold">Most requested food</figcaption>
          <div className="h-52"><ResponsiveContainer><BarChart data={cats} layout="vertical"><CartesianGrid stroke="#dfe5dd" strokeDasharray="3 3" /><XAxis type="number" tick={tick} /><YAxis type="category" dataKey="name" tick={tick} width={110} /><Tooltip contentStyle={tip} />
            <Bar dataKey="servings" fill="#10B981" radius={[0, 6, 6, 0]} name="Servings" /></BarChart></ResponsiveContainer></div></figure>
      </div>
      <p className="rounded-xl bg-surface p-3 text-xs text-muted">
        Typical error per category and day: {data.per_category_day_interval_80} (80% of the time). Forecast method: {data.data_basis.forecast_method}. Weather data by Open-Meteo.com. Based on {data.data_basis.history_rows_used} recorded request-days
        {data.data_basis.beats_simple_baseline === false ? "; on test data this model is not clearly better than a plain weekday average" : ""}. {data.disclaimer}
      </p>
    </div>
  );
}
