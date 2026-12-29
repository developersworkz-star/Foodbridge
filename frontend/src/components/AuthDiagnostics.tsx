import { useEffect, useState } from "react";
import { API, api } from "@/services/api";
import { firebaseDiagnostics as fb } from "@/services/firebase";
import type { BackendConfig } from "@/types";

const Row = ({ ok, label, value, fix }: { ok: boolean | null; label: string; value: string; fix?: string }) => (
  <li className="py-2.5">
    <p className="flex flex-wrap gap-x-2"><span aria-hidden>{ok === null ? "•" : ok ? "✅" : "❌"}</span><strong>{label}:</strong><span className="break-all text-muted">{value}</span></p>
    {ok === false && fix && <p className="mt-1 pl-6 text-xs text-danger">{fix}</p>}
  </li>
);

/** Open /login?debug=1. Compares what the website is configured for with what the API is configured for. No secrets. */
export function AuthDiagnostics() {
  const [be, setBe] = useState<BackendConfig | "error" | null>(null);
  useEffect(() => { api.backendConfig().then(setBe).catch(() => setBe("error")); }, []);
  const b = be && be !== "error" ? be : null;
  const origin = window.location.origin;
  return (
    <section aria-label="Sign-in diagnostics" className="mt-8 rounded-2xl border border-line bg-surface p-5 text-sm">
      <h2 className="text-base font-bold">Sign-in diagnostics</h2>
      <p className="mt-1 text-xs text-muted">For the site owner. Shows which Firebase project and API this build uses. It contains no secrets.</p>
      <ul className="mt-3 divide-y divide-line">
        <Row ok={null} label="This website" value={origin} />
        <Row ok={API.ok} label="API address" value={API.url || "(not set)"} fix={API.problem} />
        <Row ok={fb.mode === "live" && !fb.emulatorFlagIgnored} label="Firebase mode" value={fb.mode + (fb.emulatorFlagIgnored ? " (VITE_USE_EMULATORS was set in a production build and was ignored; remove it)" : "")} fix="Production must use live Firebase." />
        <Row ok={Boolean(fb.projectId)} label="Website's Firebase project" value={fb.projectId ?? "(not set)"} fix="VITE_FIREBASE_PROJECT_ID is missing in Vercel." />
        <Row ok={fb.authDomainLooksStandard} label="Auth domain" value={fb.authDomain ?? "(not set)"} fix={`Should be ${fb.projectId ?? "<project>"}.firebaseapp.com, not your own site address. Fix VITE_FIREBASE_AUTH_DOMAIN in Vercel and redeploy.`} />
        <Row ok={fb.hasApiKey} label="Firebase API key present" value={fb.hasApiKey ? "yes" : "no"} fix="VITE_FIREBASE_API_KEY is missing in Vercel." />
        {be === null && <li className="py-2.5 text-muted">Checking the API…</li>}
        {be === "error" && <Row ok={false} label="API reachable" value="no" fix="The API didn't answer /health/config. It may be asleep (wait a minute and reload), the address is wrong, or it hasn't been updated to the latest version." />}
        {b && (<>
          <Row ok={b.credentials === "ok"} label="API's Firebase credentials" value={b.credentials === "ok" ? "loaded" : `${b.error}: ${b.detail ?? "see Render logs"}`} fix="Fix FIREBASE_CREDENTIALS_JSON / FIREBASE_PROJECT_ID in Render's Environment tab." />
          <Row ok={b.credentials === "ok" ? b.admin_sdk_project_id === fb.projectId : null} label="API's Firebase project" value={b.admin_sdk_project_id ?? "(unknown)"} fix={`The API verifies sign-ins for '${b.admin_sdk_project_id}' but this website signs people in with '${fb.projectId}'. Every sign-in will be rejected until they match: put the PRODUCTION project's key and ID in Render.`} />
          <Row ok={b.cors_origins.includes(origin)} label="API allows this website" value={b.cors_origins.join(", ") || "(none)"} fix={`Add ${origin} to CORS_ORIGINS in Render (no trailing slash) and let it redeploy.`} />
        </>)}
      </ul>
    </section>
  );
}
