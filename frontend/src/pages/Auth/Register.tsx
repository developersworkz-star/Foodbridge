import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, HandHeart, Loader2, ShoppingBasket, Truck, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api";
import type { RegisterPayload, SelfServiceRole } from "@/types";
import { AuthShell, Divider, GoogleButton } from "./AuthShell";

const ROLES: { id: SelfServiceRole; label: string; desc: string; icon: LucideIcon }[] = [
  { id: "donor", label: "Food donor", desc: "Restaurant, bakery, hotel, store or event", icon: Building2 },
  { id: "ngo", label: "NGO / charity", desc: "Receive food for the people you serve", icon: HandHeart },
  { id: "volunteer", label: "Volunteer", desc: "Pick up and deliver surplus food", icon: Truck },
  { id: "consumer", label: "Consumer", desc: "Buy discounted surplus nearby", icon: ShoppingBasket },
];
const DONOR_TYPES = [
  ["restaurant", "Restaurant"], ["hotel", "Hotel"], ["supermarket", "Supermarket"], ["bakery", "Bakery"],
  ["event_organizer", "Event organizer"], ["other_food_business", "Other food business"],
] as const;
const NGO_TYPES = [["ngo", "NGO"], ["charity", "Charity"], ["community_kitchen", "Community kitchen"]] as const;

const base = z.object({
  role: z.enum(["donor", "ngo", "consumer", "volunteer"], { message: "Choose how you'll use FoodBridge." }),
  name: z.string().trim().min(2, "Enter your full name.").max(100),
  phone: z.string().trim().regex(/^$|^[+\d][\d\s\-()]{6,18}$/, "Enter a valid phone number.").optional(),
  organization_name: z.string().trim().optional(),
  organization_type: z.string().optional(),
  address: z.string().trim().optional(),
  city: z.string().trim().optional(),
  accept_terms: z.boolean().refine((v) => v === true, "You need to accept the Terms and Privacy Policy to continue."),
  registration_number: z.string().trim().max(60, "Keep it under 60 characters.").optional(),
  website: z.string().trim().max(200).optional().refine((v) => !v || !/[\s<>"']/.test(v), "Enter a valid website address."),
  email: z.string().optional(),
  password: z.string().optional(),
});
type Values = z.infer<typeof base>;

function buildSchema(needsAccount: boolean) {
  return base.superRefine((v, ctx) => {
    const add = (path: keyof Values, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (needsAccount) {
      if (!v.email || !z.string().email().safeParse(v.email).success) add("email", "Enter a valid email address.");
      if (!v.password || v.password.length < 8) add("password", "Use at least 8 characters.");
    }
    if (v.role === "donor" || v.role === "ngo") {
      if (!v.organization_name || v.organization_name.length < 2) add("organization_name", "Enter the organisation's name.");
      if (!v.organization_type) add("organization_type", "Choose a type.");
      if (!v.address || v.address.length < 5) add("address", "Enter a street address.");
      if (!v.city) add("city", "Enter the city.");
    }
  });
}

/** mode "new": create the Firebase account + profile. mode "complete": already signed in (e.g. Google), profile only. */
export default function Register({ mode = "new" }: { mode?: "new" | "complete" }) {
  const { user, profile, signUp, signInWithGoogle, registerProfile } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const needsAccount = mode === "new";

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(buildSchema(needsAccount)),
    defaultValues: { name: user?.displayName ?? "", accept_terms: false },
  });
  const role = watch("role");
  const isOrg = role === "donor" || role === "ngo";

  if (mode === "new" && user && profile) return <Navigate to="/app" replace />;

  const onSubmit = async (v: Values) => {
    setBusy(true);
    const payload: RegisterPayload = {
      role: v.role as SelfServiceRole, name: v.name, phone: v.phone || undefined, accept_terms: true,
      ...(isOrg ? { organization_name: v.organization_name, organization_type: v.organization_type, address: v.address, city: v.city, registration_number: v.registration_number || undefined, website: v.website || undefined } : {}),
    };
    try {
      if (needsAccount) await signUp(v.email!, v.password!);
      try {
        await registerProfile(payload);
      } catch (e) {
        // Account exists but the profile call failed: keep them signed in and let them retry.
        toast.error(e instanceof ApiError ? e.message : "Couldn't finish setting up your profile.");
        navigate("/complete-profile");
        return;
      }
      toast.success(isOrg ? "Account created. An admin will verify your organisation before you can post or request food." : "Account created. Welcome to FoodBridge!");
      navigate("/app");
    } catch (e) {
      toast.error(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setBusy(true);
    try { await signInWithGoogle(); navigate("/app"); }
    catch (e) { toast.error(authErrorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell wide title={needsAccount ? "Create your account" : "Finish setting up"}
      subtitle={needsAccount ? "Choose how you'll use FoodBridge. You can't change this later without an admin." : "Tell us how you'll use FoodBridge to finish your profile."}>
      {needsAccount && (<><GoogleButton onClick={google} disabled={busy} /><Divider>or sign up with email</Divider></>)}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">I am a…</legend>
          <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-invalid={!!errors.role}>
            {ROLES.map((r) => {
              const selected = role === r.id;
              return (
                <label key={r.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${selected ? "border-brand bg-brand/5" : "border-line bg-surface hover:border-brand/40"}`}>
                  <input type="radio" value={r.id} className="sr-only"
                    {...register("role", { onChange: () => setValue("organization_type", "") })} />
                  <r.icon size={20} className={selected ? "text-brand" : "text-muted"} aria-hidden />
                  <span><span className="block text-sm font-semibold">{r.label}</span><span className="block text-xs text-muted">{r.desc}</span></span>
                </label>
              );
            })}
          </div>
          {errors.role && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{errors.role.message}</p>}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Your full name" htmlFor="name" error={errors.name?.message}>
            <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
          </Field>
          <Field label="Phone (optional)" htmlFor="phone" error={errors.phone?.message} hint="Shared only after a request is approved.">
            <Input id="phone" type="tel" autoComplete="tel" aria-invalid={!!errors.phone} {...register("phone")} />
          </Field>
        </div>

        {isOrg && (
          <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
            <p className="text-sm text-muted">Organisations are checked by an admin before they can post or request food.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Organisation name" htmlFor="organization_name" error={errors.organization_name?.message}>
                <Input id="organization_name" aria-invalid={!!errors.organization_name} {...register("organization_name")} />
              </Field>
              <Field label="Type" htmlFor="organization_type" error={errors.organization_type?.message}>
                <Select id="organization_type" defaultValue="" aria-invalid={!!errors.organization_type}
                  {...register("organization_type")}>
                  <option value="" disabled>Select…</option>
                  {(role === "donor" ? DONOR_TYPES : NGO_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Street address" htmlFor="address" error={errors.address?.message}>
              <Input id="address" autoComplete="street-address" aria-invalid={!!errors.address} {...register("address")} />
            </Field>
            <Field label="City" htmlFor="city" error={errors.city?.message}>
              <Input id="city" autoComplete="address-level2" aria-invalid={!!errors.city} {...register("city")} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration / licence number (optional)" htmlFor="registration_number" error={errors.registration_number?.message} hint="e.g. FSSAI licence or NGO registration. Helps admins approve you faster.">
                <Input id="registration_number" aria-invalid={!!errors.registration_number} {...register("registration_number")} />
              </Field>
              <Field label="Website or social page (optional)" htmlFor="website" error={errors.website?.message}>
                <Input id="website" aria-invalid={!!errors.website} {...register("website")} />
              </Field>
            </div>
          </div>
        )}

        {needsAccount && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" htmlFor="email" error={errors.email?.message}>
              <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters.">
              <Input id="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register("password")} />
            </Field>
          </div>
        )}

        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input type="checkbox" className="mt-1 accent-[#166534]" aria-invalid={!!errors.accept_terms} {...register("accept_terms")} />
            <span>I am 18 or over and I accept the <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">Terms of Service</a> and the <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">Privacy Policy</a>.</span>
          </label>
          {errors.accept_terms && <p role="alert" className="mt-1.5 text-xs font-medium text-danger">{errors.accept_terms.message}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" size={18} />} {needsAccount ? "Create account" : "Save and continue"}
        </Button>
      </form>
      {needsAccount && (
        <p className="mt-6 text-center text-sm text-muted">
          Already have an account? <Link to="/login" className="font-semibold text-brand hover:underline">Sign in</Link>
        </p>
      )}
    </AuthShell>
  );
}
