import { BadgeCheck, Loader2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { formatDateTime } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { VerificationItem } from "@/types";

const TABS = ["pending", "rejected", "approved"] as const;
const msg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong.");

export default function AdminVerifications() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const { data, error, loading, reload } = useApi(() => api.adminVerifications(tab), [tab]);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<VerificationItem | null>(null);

  const approve = async (v: VerificationItem) => {
    setBusy(v.uid);
    try { await api.adminDecide(v.uid, "approve"); toast.success(`${v.organization_name ?? v.name} approved.`); reload(); }
    catch (e) { toast.error(msg(e)); } finally { setBusy(null); }
  };

  return (
    <>
      <PageHeader title="Verifications" sub="Check donors and NGOs before they can post or request food." />
      <div className="mb-5 flex gap-2" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
        className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize ${tab === t ? "bg-brand text-brand-fg" : "border border-line hover:border-brand/50"}`}>{t}</button>)}</div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-40" />}
      {data && data.length === 0 && <EmptyState icon={BadgeCheck} title={`No ${tab} accounts`} body={tab === "pending" ? "New donor and NGO sign-ups that need review appear here." : undefined} />}
      <div className="space-y-4">
        {data?.map((v) => {
          const evidence = !!(v.registration_number || v.website);
          return (
            <article key={v.uid} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3 className="text-lg font-bold">{v.organization_name ?? v.name}</h3><p className="text-sm text-muted">{v.role === "donor" ? "Food donor" : "NGO / charity"} · {v.organization_type?.replaceAll("_", " ")} · registered {formatDateTime(v.created_at)}</p></div>
              </div>
              <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                <div><dt className="inline text-muted">Contact: </dt><dd className="inline font-semibold">{v.name}</dd></div>
                <div><dt className="inline text-muted">Email: </dt><dd className="inline font-semibold">{v.email}</dd></div>
                <div><dt className="inline text-muted">Phone: </dt><dd className="inline font-semibold">{v.phone ?? "not given"}</dd></div>
                <div><dt className="inline text-muted">City: </dt><dd className="inline font-semibold">{v.city}</dd></div>
                <div className="sm:col-span-2"><dt className="inline text-muted">Address: </dt><dd className="inline font-semibold">{v.address}</dd></div>
                <div><dt className="inline text-muted">Registration / licence no.: </dt><dd className="inline font-semibold">{v.registration_number ?? "not provided"}</dd></div>
                <div><dt className="inline text-muted">Website: </dt><dd className="inline font-semibold">{v.website ? <a href={/^https?:\/\//.test(v.website) ? v.website : `https://${v.website}`} target="_blank" rel="noreferrer noopener" className="text-brand hover:underline">{v.website}</a> : "not provided"}</dd></div>
              </dl>
              {!evidence && <p className="mt-3 flex items-center gap-2 rounded-xl bg-warn/10 p-2.5 text-xs"><TriangleAlert size={14} className="shrink-0 text-warn" aria-hidden />No registration number or website was provided, so there is nothing to cross-check. Consider contacting them before approving.</p>}
              {tab !== "approved" && (
                <div className="mt-4 flex gap-2">
                  <Button onClick={() => approve(v)} disabled={busy !== null}>{busy === v.uid && <Loader2 size={16} className="animate-spin" />}Approve</Button>
                  {tab === "pending" && <Button variant="outline" onClick={() => setRejecting(v)} disabled={busy !== null}>Reject</Button>}
                </div>
              )}
            </article>
          );
        })}
      </div>
      <ReasonDialog open={!!rejecting} title={`Reject ${rejecting?.organization_name ?? ""}?`} description="They'll be told it wasn't approved and shown your reason." confirmLabel="Reject" optional danger
        onClose={() => setRejecting(null)} onConfirm={async (reason) => { try { await api.adminDecide(rejecting!.uid, "reject", reason || undefined); toast.success("Rejected."); reload(); } catch (e) { toast.error(msg(e)); throw e; } }} />
    </>
  );
}
