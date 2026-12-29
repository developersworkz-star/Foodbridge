import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { AuthDiagnostics } from "@/components/AuthDiagnostics";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { authErrorMessage, useAuth } from "@/context/AuthContext";
import { AuthShell, Divider, GoogleButton } from "./AuthShell";

const schema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});
type Values = z.infer<typeof schema>;

export default function Login() {
  const { user, signIn, signInWithGoogle, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, getValues, trigger, formState: { errors } } =
    useForm<Values>({ resolver: zodResolver(schema) });

  if (user) return <Navigate to="/app" replace />;

  const onSubmit = async (v: Values) => {
    setBusy(true);
    try { await signIn(v.email, v.password); navigate("/app"); }
    catch (e) { toast.error(authErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const google = async () => {
    setBusy(true);
    try { await signInWithGoogle(); navigate("/app"); }
    catch (e) { toast.error(authErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const forgot = async () => {
    if (!(await trigger("email"))) return;
    try { await resetPassword(getValues("email")); toast.success("Reset link sent. Check your inbox."); }
    catch (e) { toast.error(authErrorMessage(e)); }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to manage donations, requests and pickups.">
      <GoogleButton onClick={google} disabled={busy} />
      <Divider>or use email</Divider>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register("email")} />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message}>
          <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register("password")} />
        </Field>
        <button type="button" onClick={forgot} className="text-sm font-medium text-brand hover:underline">Forgot password?</button>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="animate-spin" size={18} />} Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New to FoodBridge? <Link to="/register" className="font-semibold text-brand hover:underline">Create an account</Link>
      </p>
      {params.get("debug") === "1" && <AuthDiagnostics />}
    </AuthShell>
  );
}
