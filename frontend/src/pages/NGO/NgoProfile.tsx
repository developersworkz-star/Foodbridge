import { zodResolver } from "@hookform/resolvers/zod";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { LocationSetter } from "@/components/LocationSetter";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { CATEGORIES } from "@/lib/food";
import { db } from "@/services/firebase";

const optNum = (max: number) => z.number().min(0, "Can't be negative.").max(max, `Max ${max.toLocaleString("en-IN")}.`).or(z.nan());
const schema = z.object({
  description: z.string().trim().max(500, "Keep it under 500 characters.").optional(),
  categories_accepted: z.array(z.string()),
  daily_requirement_kg: optNum(100000),
  storage_capacity_kg: optNum(100000),
  people_supported: optNum(10000000),
  window_start: z.string().optional(),
  window_end: z.string().optional(),
}).refine((v) => !!v.window_start === !!v.window_end, { message: "Set both a start and an end time, or leave both empty.", path: ["window_end"] });
type Values = z.infer<typeof schema>;
const orNull = (n: number) => (Number.isNaN(n) ? null : n);

export default function NgoProfile() {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { categories_accepted: [] } });

  useEffect(() => {
    if (!db || !user) { setLoading(false); return; }
    getDoc(doc(db, "ngos", user.uid)).then((s) => {
      const d = s.data() ?? {};
      reset({ description: d.description ?? "", categories_accepted: d.categories_accepted ?? [],
        daily_requirement_kg: d.daily_requirement_kg ?? NaN, storage_capacity_kg: d.storage_capacity_kg ?? NaN, people_supported: d.people_supported ?? NaN,
        window_start: d.pickup_windows?.[0]?.start ?? "", window_end: d.pickup_windows?.[0]?.end ?? "" });
    }).catch(() => toast.error("Couldn't load your organisation details.")).finally(() => setLoading(false));
  }, [user, reset]);

  const onSubmit = async (v: Values) => {
    if (!db || !user) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, "ngos", user.uid), {
        description: v.description || "", categories_accepted: v.categories_accepted,
        daily_requirement_kg: orNull(v.daily_requirement_kg), storage_capacity_kg: orNull(v.storage_capacity_kg),
        people_supported: orNull(v.people_supported), updated_at: serverTimestamp(),
        pickup_windows: v.window_start && v.window_end ? [{ start: v.window_start, end: v.window_end }] : [],
      });
      reset(v); toast.success("Organisation details saved.");
    } catch { toast.error("Couldn't save. Check your connection and try again."); }
    finally { setBusy(false); }
  };

  if (loading) return <Skeleton className="h-96" />;
  return (
    <>
      <PageHeader title="Organisation" sub={`${profile?.organization_name ?? ""}. These details power NGO matching in the next phase.`} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5 rounded-2xl border border-line bg-surface p-5">
        <Field label="About your organisation (optional)" htmlFor="description" error={errors.description?.message}><Input id="description" {...register("description")} /></Field>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Food you can accept</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                <input type="checkbox" value={c.id} className="accent-[#166534]" {...register("categories_accepted")} />{c.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Daily food need (kg)" htmlFor="daily" error={errors.daily_requirement_kg?.message}><Input id="daily" type="number" min={0} {...register("daily_requirement_kg", { valueAsNumber: true })} /></Field>
          <Field label="Storage capacity (kg)" htmlFor="cap" error={errors.storage_capacity_kg?.message}><Input id="cap" type="number" min={0} {...register("storage_capacity_kg", { valueAsNumber: true })} /></Field>
          <Field label="People supported" htmlFor="ppl" error={errors.people_supported?.message}><Input id="ppl" type="number" min={0} {...register("people_supported", { valueAsNumber: true })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pickup hours: from" htmlFor="ws" hint="When you can receive food (India time)."><Input id="ws" type="time" {...register("window_start")} /></Field>
          <Field label="Pickup hours: until" htmlFor="we" error={errors.window_end?.message}><Input id="we" type="time" aria-invalid={!!errors.window_end} {...register("window_end")} /></Field>
        </div>
        <Button type="submit" disabled={busy || !isDirty}>{busy && <Loader2 size={16} className="animate-spin" />}Save details</Button>
      </form>
      <LocationSetter role="ngo" title="Where you are" help="Used to match you with nearby donations and to plan volunteer deliveries. The public map shows only a point rounded to about 1 km." />
    </>
  );
}
