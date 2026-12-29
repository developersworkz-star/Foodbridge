import { Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { firebaseDiagnostics } from "@/services/firebase";

const PROJECT = firebaseDiagnostics.projectId ?? "unknown";

function Shell({ title, children }: { title: string; children: ReactNode }) {
  const { signOut, refreshSignIn } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto max-w-xl px-5 py-16" role="alert">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted">{children}</div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={async () => { setBusy(true); try { await refreshSignIn(); window.location.reload(); } catch { toast.error("Couldn't refresh your sign-in. Try signing out and in."); } finally { setBusy(false); } }} disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />}Refresh my sign-in
        </Button>
        <Button variant="outline" onClick={async () => { await signOut(); navigate("/login"); }}>Sign out</Button>
      </div>
    </main>
  );
}

/** The profile document couldn't be read at all. Without this the app would loop to "Finish setting up". */
export function ProfileReadProblem({ kind }: { kind: "permission" | "unavailable" }) {
  return kind === "permission" ? (
    <Shell title="We couldn't open your profile">
      <p>The database refused access (permission denied). You are signed in, but your account details can't be read.</p>
      <p><strong>If you run this site:</strong> publish <code>database/firestore.rules</code> to the Firebase project this site uses (<code>{PROJECT}</code>), and make sure the website and the API both use that same project. Check <code>/login?debug=1</code> for a side-by-side comparison.</p>
    </Shell>
  ) : (
    <Shell title="We couldn't reach the database"><p>Check your connection and try again.</p></Shell>
  );
}

/** Role in the database and role in the sign-in token disagree even after a refresh. */
export function ClaimsProblem() {
  const { profile, claims } = useAuth();
  return (
    <Shell title="Your sign-in needs updating">
      <p>Your account is set up as <strong>{profile?.role}</strong>{profile?.verified ? " (verified)" : ""}, but the permissions in your sign-in say <strong>{claims?.role ?? "no role"}</strong>{claims?.verified ? " (verified)" : ""}. The site can't let you in until they agree.</p>
      <p>Press <strong>Refresh my sign-in</strong>. If this keeps happening: sign out and in again. <strong>Site owner:</strong> if this is an admin, run <code>python -m scripts.create_admin</code> against the Firebase project this site uses (<code>{PROJECT}</code>), not a development project.</p>
    </Shell>
  );
}
