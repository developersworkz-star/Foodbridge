import { zodResolver } from "@hookform/resolvers/zod";
import { doc, getDoc } from "firebase/firestore";
import { ImagePlus, Loader2, MapPin, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader, VerificationGate } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { useAuth } from "@/context/AuthContext";
import { ALLERGENS, CATEGORIES, STORAGE } from "@/lib/food";
import { geocode } from "@/lib/geo";
import { toLocalInput } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import { db } from "@/services/firebase";
import { prepareImage, type PreparedImage } from "@/services/uploadService";

const num = (msg: string) => z.number({ invalid_type_error: msg, required_error: msg });
const schema = z.object({
  name: z.string().trim().min(3, "Give the food a name (3+ characters).").max(120),
  category: z.string().min(1, "Choose a category."),
  description: z.string().trim().max(500, "Keep it under 500 characters.").optional(),
  quantity_kg: num("Enter the weight in kg.").positive("Must be more than 0.").max(5000, "Max 5000 kg."),
  servings: num("Enter the number of servings.").int("Use a whole number.").positive("Must be at least 1.").max(20000),
  prepared_at: z.string().min(1, "Enter when it was prepared."),
  expiry_time: z.string().min(1, "Enter when it expires."),
  storage: z.string().min(1, "Choose how it should be stored."),
  allergens: z.array(z.string()),
  pickup_address: z.string().trim().min(5, "Enter the pickup address."),
  pickup_notes: z.string().trim().max(300).optional(),
  pricing: z.enum(["free", "discount"]),
  price: z.number().or(z.nan()).optional(),
}).superRefine((v, ctx) => {
  const add = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  const prep = new Date(v.prepared_at).getTime(), exp = new Date(v.expiry_time).getTime(), now = Date.now();
  if (prep > now + 5 * 60_000) add("prepared_at", "Preparation time can't be in the future.");
  if (exp < now + 15 * 60_000) add("expiry_time", "Expiry must be at least 15 minutes from now.");
  else if (exp > now + 72 * 3600_000) add("expiry_time", "Expiry can be at most 72 hours from now.");
  else if (exp <= prep) add("expiry_time", "Expiry must be after the preparation time.");
  if (v.pricing === "discount" && !(typeof v.price === "number" && v.price > 0 && v.price <= 100000)) add("price", "Enter a price per serving above ₹0.");
});
type Values = z.infer<typeof schema>;

export default function DonorNewListing() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();   // /app/donor/new?servings=..&category=.. from the surplus forecast
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [imgBusy, setImgBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [geo, setGeo] = useState<{ lat: number; lng: number; for: string } | null>(null);
  const [locating, setLocating] = useState(false);

  const { register, handleSubmit, watch, setValue, getValues, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      allergens: [], pricing: "free",
      servings: Number(params.get("servings")) > 0 ? Number(params.get("servings")) : undefined,
      category: CATEGORIES.some((c) => c.id === params.get("category")) ? (params.get("category") as string) : undefined,
      prepared_at: toLocalInput(new Date()), expiry_time: toLocalInput(new Date(Date.now() + 4 * 3600_000)),
    },
  });
  const pricing = watch("pricing");
  const addressNow = watch("pickup_address");
  const located = !!geo && geo.for === addressNow;

  const locate = async () => {
    setLocating(true);
    try {
      const addr = getValues("pickup_address");
      const p = await geocode(addr);
      if (p) { setGeo({ lat: p.lat, lng: p.lng, for: addr }); toast.success("Found it on the map."); }
      else toast.error("Couldn't find that address. Add the area and city, e.g. “MG Road, Vijayawada”.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Map search failed."); }
    finally { setLocating(false); }
  };

  useEffect(() => {   // prefill the pickup address from the business profile
    if (!db || !user) return;
    getDoc(doc(db, "businesses", user.uid, "private", "details"))
      .then((s) => { const a = s.data()?.address; if (a) setValue("pickup_address", a); })
      .catch(() => undefined);
  }, [user, setValue]);

  const onPick = async (file?: File) => {
    if (!file) return;
    setImgBusy(true);
    try { setImage(await prepareImage(file)); } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't use that image."); }
    finally { setImgBusy(false); }
  };

  const onSubmit = async (v: Values) => {
    setBusy(true);
    try {
      let point = geo && geo.for === v.pickup_address ? geo : null;
      if (!point) {
        try { const p = await geocode(v.pickup_address); if (p) point = { lat: p.lat, lng: p.lng, for: v.pickup_address }; } catch { /* publish without a map location */ }
      }
      if (!point) toast.info("Couldn't place that address on the map, so this listing won't appear on the map or be matched by distance.");
      await api.createListing({
        name: v.name, category: v.category, description: v.description || undefined,
        quantity_kg: v.quantity_kg, servings: v.servings,
        prepared_at: new Date(v.prepared_at).toISOString(), expiry_time: new Date(v.expiry_time).toISOString(),
        storage: v.storage, allergens: v.allergens, pickup_address: v.pickup_address, pickup_notes: v.pickup_notes || undefined,
        price_per_serving_inr: v.pricing === "discount" ? (v.price as number) : 0,
        thumb: image?.thumb, image: image?.full, lat: point?.lat, lng: point?.lng,
      });
      toast.success("Listed. Nearby NGOs and neighbours can now see it.");
      navigate("/app/donor/listings");
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't create the listing."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="New listing" sub="Describe the surplus food accurately. Recipients rely on these details." />
      <VerificationGate verified={!!profile?.verified}>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Food name" htmlFor="name" error={errors.name?.message}><Input id="name" placeholder="e.g. Vegetable biryani" aria-invalid={!!errors.name} {...register("name")} /></Field>
              <Field label="Category" htmlFor="category" error={errors.category?.message}>
                <Select id="category" defaultValue="" aria-invalid={!!errors.category} {...register("category")}><option value="" disabled>Select…</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
              </Field>
            </div>
            <Field label="Description (optional)" htmlFor="description" error={errors.description?.message}><Input id="description" placeholder="Ingredients, how it was packed…" {...register("description")} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Total weight (kg)" htmlFor="quantity_kg" error={errors.quantity_kg?.message}><Input id="quantity_kg" type="number" step="0.1" aria-invalid={!!errors.quantity_kg} {...register("quantity_kg", { valueAsNumber: true })} /></Field>
              <Field label="Number of servings" htmlFor="servings" error={errors.servings?.message}><Input id="servings" type="number" aria-invalid={!!errors.servings} {...register("servings", { valueAsNumber: true })} /></Field>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prepared at" htmlFor="prepared_at" error={errors.prepared_at?.message}><Input id="prepared_at" type="datetime-local" aria-invalid={!!errors.prepared_at} {...register("prepared_at")} /></Field>
              <Field label="Expires at" htmlFor="expiry_time" error={errors.expiry_time?.message} hint="Up to 72 hours from now. Expired food can't be requested."><Input id="expiry_time" type="datetime-local" aria-invalid={!!errors.expiry_time} {...register("expiry_time")} /></Field>
            </div>
            <Field label="Storage requirement" htmlFor="storage" error={errors.storage?.message}>
              <Select id="storage" defaultValue="" aria-invalid={!!errors.storage} {...register("storage")}><option value="" disabled>Select…</option>{STORAGE.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select>
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Allergens present</legend>
              <div className="flex flex-wrap gap-2">
                {ALLERGENS.map((a) => (
                  <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                    <input type="checkbox" value={a.id} className="accent-[#166534]" {...register("allergens")} />{a.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <Field label="Pickup address" htmlFor="pickup_address" error={errors.pickup_address?.message} hint="Only shared with the requester after you approve.">
              <Input id="pickup_address" autoComplete="street-address" aria-invalid={!!errors.pickup_address} {...register("pickup_address")} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" size="sm" onClick={locate} disabled={locating || addressNow?.trim().length < 5}>
                {locating ? <Loader2 size={14} className="animate-spin" /> : <MapPin size={14} />}Locate on map
              </Button>
              <p className="text-xs text-muted">{located ? "Located. Nearby NGOs can be matched to this listing." : "Adds a map location so nearby NGOs can be matched. We'll try this automatically when you publish."}</p>
            </div>
            <Field label="Pickup instructions (optional)" htmlFor="pickup_notes" error={errors.pickup_notes?.message}><Input id="pickup_notes" placeholder="e.g. Use the back entrance, ask for Ravi" {...register("pickup_notes")} /></Field>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Pricing</legend>
              <div className="flex flex-wrap gap-2">
                {([["free", "Free donation"], ["discount", "Discounted sale"]] as const).map(([v, l]) => (
                  <label key={v} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                    <input type="radio" value={v} className="accent-[#166534]" {...register("pricing")} />{l}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Free listings go to verified NGOs. Discounted listings can also be reserved by consumers.</p>
            </fieldset>
            {pricing === "discount" && (
              <Field label="Price per serving (₹)" htmlFor="price" error={errors.price?.message}><Input id="price" type="number" step="0.5" min={0} className="sm:w-48" aria-invalid={!!errors.price} {...register("price", { valueAsNumber: true })} /></Field>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-sm font-semibold">Photo (optional)</p>
            <p className="mt-1 text-xs text-muted">Compressed in your browser before upload.</p>
            {image ? (
              <div className="relative mt-3 w-fit"><img src={image.thumb} alt="Preview" className="h-32 rounded-xl object-cover" />
                <button type="button" onClick={() => setImage(null)} aria-label="Remove photo" className="absolute -right-2 -top-2 rounded-full border border-line bg-surface p-1"><X size={14} /></button></div>
            ) : (
              <label className="mt-3 flex h-28 w-full max-w-xs cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line text-sm text-muted hover:border-brand/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                {imgBusy ? <Loader2 className="animate-spin" size={20} /> : <ImagePlus size={20} aria-hidden />}{imgBusy ? "Processing…" : "Choose a photo"}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => onPick(e.target.files?.[0])} />
              </label>
            )}
          </section>

          <p className="rounded-xl bg-bg p-3 text-xs text-muted">By listing, you confirm the food was prepared and stored safely and the details above are accurate. FoodBridge doesn't certify food safety; the donor is responsible for it.</p>
          <Button type="submit" size="lg" disabled={busy || imgBusy}>{busy && <Loader2 className="animate-spin" size={18} />}Publish listing</Button>
        </form>
      </VerificationGate>
    </>
  );
}
