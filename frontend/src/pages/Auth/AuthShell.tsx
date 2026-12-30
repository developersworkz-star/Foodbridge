import type { ReactNode } from "react";
import { Logo } from "@/components/layout/Logo";
import { firebaseConfigured, firebaseDiagnostics } from "@/services/firebase";

export function AuthShell({ title, subtitle, children, wide }: {
  title: string; subtitle?: string; children: ReactNode; wide?: boolean;
}) {
  return (
    <main className="min-h-screen bg-bg px-5 py-8">
      <div className={`mx-auto ${wide ? "max-w-xl" : "max-w-md"}`}>
        <Logo />
        <h1 className="mt-8 text-3xl font-extrabold">{title}</h1>
        {subtitle && <p className="mt-2 text-muted">{subtitle}</p>}
        {!firebaseConfigured && (
          <p role="alert" className="mt-5 rounded-xl border border-warn/40 bg-warn/10 p-3.5 text-sm">
            Firebase isn't configured yet, so sign-in is off. Copy <code>frontend/.env.example</code> to{" "}
            <code>frontend/.env</code> and fill in your project values (see <code>docs/setup_guide.md</code>).
          </p>
        )}
        {firebaseConfigured && !firebaseDiagnostics.authDomain && (
          <p role="alert" className="mt-5 rounded-xl border border-warn/40 bg-warn/10 p-3.5 text-sm">
            Google sign-in is off on this site: <code>VITE_FIREBASE_AUTH_DOMAIN</code> is missing from the build. Email and password still work.
            Site owner: add it in Vercel (value <code>{firebaseDiagnostics.projectId ?? "<project>"}.firebaseapp.com</code>) and redeploy. Open <code>/login?debug=1</code> to check.
          </p>
        )}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export function GoogleButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-surface text-[15px] font-semibold hover:border-brand/50 disabled:opacity-50">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/>
        <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/>
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
      </svg>
      Continue with Google
    </button>
  );
}

export const Divider = ({ children }: { children: ReactNode }) => (
  <div className="my-5 flex items-center gap-3 text-xs text-muted">
    <span className="h-px flex-1 bg-line" />{children}<span className="h-px flex-1 bg-line" />
  </div>
);
