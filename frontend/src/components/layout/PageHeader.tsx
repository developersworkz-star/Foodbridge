import type { ReactNode } from "react";

export const PageHeader = ({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>{sub && <p className="mt-1 text-muted">{sub}</p>}</div>
    {action}
  </div>
);

/** Shown instead of a feature when an organisation hasn't been approved yet. */
export function VerificationGate({ verified, children }: { verified: boolean; children: ReactNode }) {
  if (verified) return <>{children}</>;
  return (
    <div className="rounded-2xl border border-warn/40 bg-warn/10 p-5 text-sm">
      <p className="font-bold">Waiting for admin approval</p>
      <p className="mt-1 text-muted">This feature unlocks as soon as an admin verifies your organisation. It usually updates here without a reload.</p>
    </div>
  );
}
