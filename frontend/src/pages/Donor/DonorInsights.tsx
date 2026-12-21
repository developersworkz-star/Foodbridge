import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { DataBasisBadge, Pill } from "@/components/insights/Labels";
import { DemandOutlook } from "@/components/insights/DemandOutlook";
import { ModelStatusPanel } from "@/components/insights/ModelStatusPanel";
import { PageHeader, VerificationGate } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { CATEGORIES, labelOf } from "@/lib/food";
import { toLocalInput } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { RestaurantDayRow, SurplusPrediction } from "@/types";

const CONF = { high: "green", medium: "amber", low: "gray" } as const;

function SurplusForecast() {
  const [prepared, setPrepared] = useState("");
  const [category, setCategory] = useState("cooked_meals");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<SurplusPrediction | null>(null);
  const n = Number(prepared);
  const valid = Number.isInteger(n) && n >= 1 && n <= 100000;

  const run = async () => {
    if (!valid) return;
    setBusy(true);
    try { setRes(await api.predictSurplus({ meals_prepared: n, food_category: category })); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't make a forecast."); }
    finally { setBusy(false); }
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Sparkles size={18} className="text-brand" aria-hidden />How much will be left over today?</h2>
      <p className="mt-1 text-sm text-muted">Enter what you're preparing. We use your weekday, the weather and your own recorded days.</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="Meals / servings prepared" htmlFor="prep"><Input id="prep" type="number" min={1} className="w-44" value={prepared} onChange={(e) => setPrepared(e.target.value)} aria-invalid={prepared !== "" && !valid} /></Field>
        <Field label="Main food" htmlFor="cat"><Select id="cat" value={category} onChange={(e) => setCategory(e.target.value)} className="w-52">{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
        <Button onClick={run} disabled={!valid || busy}>{busy && <Loader2 size={16} className="animate-spin" />}Forecast</Button>
      </div>
      {res && (
        <div className="mt-5 space-y-3 border-t border-line pt-5">
          <div className="flex flex-wrap items-center gap-2"><DataBasisBadge basis={res.data_basis.trained_on} /><Pill tone={CONF[res.confidence]}>{res.confidence} confidence</Pill>
            {res.data_basis.cold_start && <Pill tone="amber">fewer than 7 recorded days: mostly a typical estimate</Pill>}</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-bg p-4"><p className="text-sm text-muted">Expected left over</p><p className="font-display text-3xl font-extrabold tabular-nums">{res.expected_unsold_meals}</p><p className="text-xs text-muted">likely {Math.round(res.interval_80.low)} to {Math.round(res.interval_80.high)}</p></div>
            <div className="rounded-xl bg-brand/10 p-4"><p className="text-sm text-muted">Cautious amount to list</p><p className="font-display text-3xl font-extrabold tabular-nums text-brand">{res.recommended_listing_quantity}</p>
              {res.recommended_listing_quantity > 0 && <Link to={`/app/donor/new?servings=${res.recommended_listing_quantity}&category=${category}`} className="text-xs font-semibold text-brand hover:underline">Start a listing with this</Link>}</div>
            <div className="rounded-xl bg-bg p-4"><p className="text-sm text-muted">Typical error</p><p className="font-display text-3xl font-extrabold tabular-nums">±{Math.round(res.data_basis.typical_error_meals)}</p><p className="text-xs text-muted">meals on test data</p></div>
          </div>
          <p className="text-sm">{res.explanation}</p>
          <p className="text-xs text-muted">Based on {res.data_basis.history_days_used} recorded day(s). Weather: {res.data_basis.weather_source} (weather data by Open-Meteo.com). Model: {res.data_basis.model} {res.data_basis.model_version}. {res.disclaimer}</p>
        </div>
      )}
    </section>
  );
}

const num = (m: string) => z.number({ invalid_type_error: m, required_error: m }).int("Whole numbers only.").min(0, "Can't be negative.").max(100000, "Too large.");
const schema = z.object({
  date: z.string().min(1, "Pick a date."), food_category: z.string().min(1, "Choose a category."),
  meals_prepared: num("Enter meals prepared.").min(1, "At least 1."), meals_sold: num("Enter meals sold."),
  meals_donated: num("Enter 0 if none."), meals_discounted: num("Enter 0 if none."), meals_expired: num("Enter 0 if none."),
}).superRefine((v, ctx) => {
  if (v.date > toLocalInput(new Date()).slice(0, 10)) ctx.addIssue({ code: "custom", path: ["date"], message: "That day hasn't happened yet." });
  if (v.meals_sold + v.meals_donated + v.meals_discounted + v.meals_expired > v.meals_prepared)
    ctx.addIssue({ code: "custom", path: ["meals_sold"], message: "Sold + donated + discounted + expired can't exceed meals prepared." });
});
type Values = z.infer<typeof schema>;

function RecordDay() {
  const { user } = useAuth();
  const { data } = useOwnedCollection<RestaurantDayRow>("restaurant_history", "owner_id", user?.uid);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, reset, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { date: toLocalInput(new Date()).slice(0, 10), food_category: "cooked_meals", meals_donated: 0, meals_discounted: 0, meals_expired: 0 },
  });
  const recent = [...data].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14);

  const onSubmit = async (v: Values) => {
    setBusy(true);
    try {
      const r = await api.recordRestaurantDay(v);
      toast.success(`${r.updated ? "Updated" : "Saved"} ${v.date}.${r.weather_attached ? " Weather was added automatically." : ""}`);
      reset({ ...v, meals_prepared: undefined, meals_sold: undefined, meals_donated: 0, meals_discounted: 0, meals_expired: 0 });
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't save that day."); } finally { setBusy(false); }
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-bold">Record a day (optional)</h2>
      <p className="mt-1 text-sm text-muted">Real numbers are what let forecasts learn your restaurant. You've recorded <strong>{data.length}</strong> day{data.length !== 1 ? "s" : ""}; forecasts start personalising after about a week. Recording the same date again updates it.</p>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" htmlFor="rd" error={errors.date?.message}><Input id="rd" type="date" {...register("date")} /></Field>
          <Field label="Main food that day" htmlFor="rc" error={errors.food_category?.message}><Select id="rc" {...register("food_category")}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {([["meals_prepared", "Prepared"], ["meals_sold", "Sold"], ["meals_donated", "Donated"], ["meals_discounted", "Discounted"], ["meals_expired", "Expired / thrown away"]] as const).map(([k, label]) => (
            <Field key={k} label={label} htmlFor={k} error={errors[k]?.message}><Input id={k} type="number" min={0} aria-invalid={!!errors[k]} {...register(k, { valueAsNumber: true })} /></Field>
          ))}
        </div>
        <Button type="submit" disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />}Save this day</Button>
      </form>
      {recent.length > 0 && (
        <div className="mt-5 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-muted"><tr><th className="py-2 pr-3">Date</th><th className="pr-3">Food</th><th className="pr-3">Prepared</th><th className="pr-3">Sold</th><th>Left over</th></tr></thead>
          <tbody className="divide-y divide-line">{recent.map((r) => <tr key={r.id}><td className="py-2 pr-3">{r.date}</td><td className="pr-3">{labelOf(CATEGORIES, r.food_category)}</td><td className="pr-3 tabular-nums">{r.meals_prepared}</td><td className="pr-3 tabular-nums">{r.meals_sold}</td><td className="tabular-nums">{r.surplus_meals}</td></tr>)}</tbody></table></div>
      )}
    </section>
  );
}

export default function DonorInsights() {
  const { profile } = useAuth();
  return (
    <>
      <PageHeader title="Insights" sub="Forecasts to help you prepare and list the right amount." />
      <p className="mb-6 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm">
        These forecasts come from models trained on <strong>synthetic (simulated) data</strong> until restaurants record enough real numbers. Treat them as a guide, not a guarantee. Each result shows what it was trained on.
      </p>
      <VerificationGate verified={!!profile?.verified}>
        <div className="space-y-6">
          <SurplusForecast />
          <RecordDay />
          <section><h2 className="mb-3 text-xl font-bold">Demand in your area</h2><DemandOutlook /></section>
        </div>
      </VerificationGate>
      <ModelStatusPanel />
    </>
  );
}
