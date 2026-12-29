import { BadgeCheck, Clock, Download, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useAuth } from "@/context/AuthContext";
import { claimsMatch } from "@/lib/authClaims";
import { API, ApiError, api } from "@/services/api";
import { firebaseDiagnostics } from "@/services/firebase";

const ROLE_LABEL = { donor: "Food donor", ngo: "NGO / charity", consumer: "Consumer", volunteer: "Volunteer", admin: "Admin" } as const;

/** Account details, your data (download / delete) and legal links. Available to every role at /app/account. */
export default function Account() {
  const { profile, user, signOut, claims, tokenExpires, refreshSignIn } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  if (!profile) return null;
  const pending = profile.verification_status === "pending";
  const rows: [string, string][] = [
    ["Account type", ROLE_LABEL[profile.role]], ["Name", profile.name], ["Email", user?.email ?? profile.email ?? "—"],
    ...(profile.organization_name ? [["Organisation", profile.organization_name] as [string, string]] : []),
  ];

  const download = async () => {
    setBusy("export");
    try {
      const data = await api.exportMyData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = `foodbridge-my-data-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      URL.revokeObjectURL(url);
      toast.success("Your data was downloaded.");
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't prepare your data. Try again."); } finally { setBusy(null); }
  };

  const remove = async () => {
    setBusy("delete"); setProblem(null);
    try {
      await api.deleteAccount();
      toast.success("Your account was deleted.");
      await signOut();
      navigate("/");
    } catch (e) { setProblem(e instanceof ApiError ? e.message : "Couldn't delete your account. Try again."); } finally { setBusy(null); }
  };

  return (
    <>
      <PageHeader title="Account" />
      <dl className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-5 py-3.5 text-sm"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
          <dt className="text-muted">Verification</dt>
          <dd className={`flex items-center gap-1.5 font-semibold ${pending ? "text-warn" : "text-brand"}`}>
            {pending ? <><Clock size={16} /> Waiting for admin review</> : <><BadgeCheck size={16} /> {profile.verified ? "Verified" : "Not required"}</>}
          </dd>
        </div>
      </dl>

      <details className="mt-6 rounded-2xl border border-line bg-surface p-5 text-sm">
        <summary className="cursor-pointer text-base font-bold">Sign-in details</summary>
        <dl className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          <div><dt className="inline text-muted">Role in the database: </dt><dd className="inline font-semibold">{profile.role}{profile.verified ? " (verified)" : ""}</dd></div>
          <div><dt className="inline text-muted">Role in your sign-in: </dt><dd className="inline font-semibold">{claims ? `${claims.role ?? "none"}${claims.verified ? " (verified)" : ""}` : "reading…"}</dd></div>
          <div><dt className="inline text-muted">Sign-in valid until: </dt><dd className="inline font-semibold">{tokenExpires ? new Date(tokenExpires).toLocaleTimeString() : "…"}</dd></div>
          <div><dt className="inline text-muted">Firebase project: </dt><dd className="inline font-semibold">{firebaseDiagnostics.projectId ?? "not set"}</dd></div>
          <div className="sm:col-span-2"><dt className="inline text-muted">API: </dt><dd className="inline break-all font-semibold">{API.url || "not set"}</dd></div>
        </dl>
        {claims && !claimsMatch(profile, claims) && <p role="alert" className="mt-3 rounded-xl bg-warn/10 p-3">Your sign-in is out of date compared with your account. Press the button below.</p>}
        <Button variant="outline" size="sm" className="mt-3" onClick={async () => { try { await refreshSignIn(); toast.success("Sign-in refreshed."); } catch { toast.error("Couldn't refresh. Sign out and in again."); } }}>Refresh my sign-in</Button>
      </details>

      <section className="mt-8 rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-xl font-bold">Your data</h2>
        <p className="mt-1 text-sm text-muted">Download a copy of everything FoodBridge holds about you, or delete your account. See the <Link to="/privacy" className="font-semibold text-brand hover:underline">Privacy Policy</Link> and <Link to="/terms" className="font-semibold text-brand hover:underline">Terms of Service</Link>.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="outline" onClick={download} disabled={busy !== null}>{busy === "export" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}Download my data</Button>
          {profile.role !== "admin" && <Button variant="outline" onClick={() => { setConfirmOpen(true); setTyped(""); setProblem(null); }} disabled={busy !== null} className="border-danger/40 text-danger"><Trash2 size={16} />Delete my account</Button>}
        </div>
      </section>

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Delete your account?">
        <p className="text-sm text-muted">This can't be undone. We delete your profile, private details, notifications, recorded history and sign-in. Your name on listings, requests, pickups and reports becomes "Deleted account". It's blocked while you have live listings, open requests or accepted pickups.</p>
        <label htmlFor="del" className="mt-4 block text-sm font-semibold">Type <strong>DELETE</strong> to confirm</label>
        <Input id="del" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="mt-1.5" />
        {problem && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{problem}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={busy !== null}>Keep my account</Button>
          <Button onClick={remove} disabled={typed !== "DELETE" || busy !== null} className="bg-danger text-white hover:bg-danger/90">{busy === "delete" && <Loader2 size={16} className="animate-spin" />}Delete permanently</Button>
        </div>
      </Modal>
    </>
  );
}
