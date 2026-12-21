import { Flag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Pill } from "@/components/insights/Labels";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { formatDateTime } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { AdminReport } from "@/types";

const TABS = ["open", "resolved", "dismissed"] as const;
const CAT: Record<string, [string, "red" | "amber" | "gray"]> = { food_safety: ["Food safety", "red"], complaint: ["Complaint", "amber"], suspicious_activity: ["Suspicious activity", "amber"], other: ["Other", "gray"] };
type Action = { kind: "resolve" | "dismiss" | "remove"; report: AdminReport };

export default function AdminReports() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("open");
  const { data, error, loading, reload } = useApi(() => api.adminReports(tab), [tab]);
  const [act, setAct] = useState<Action | null>(null);
  const fail = (e: unknown) => { toast.error(e instanceof ApiError ? e.message : "Failed."); throw e; };

  return (
    <>
      <PageHeader title="Reports and complaints" sub="Food-safety concerns and complaints from users." />
      <div className="mb-5 flex gap-2" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
        className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize ${tab === t ? "bg-brand text-brand-fg" : "border border-line hover:border-brand/50"}`}>{t}</button>)}</div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-40" />}
      {data && data.length === 0 && <EmptyState icon={Flag} title={`No ${tab} reports`} />}
      <div className="space-y-4">
        {data?.map((r) => (
          <article key={r.id} className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center gap-2"><Pill tone={CAT[r.category]?.[1] ?? "gray"}>{CAT[r.category]?.[0] ?? r.category}</Pill><span className="text-xs text-muted">{formatDateTime(r.created_at)} · from {r.reporter_name ?? "someone"} ({r.reporter_role})</span></div>
            <p className="mt-2 text-sm"><span className="text-muted">About: </span><strong>{r.target_summary}</strong></p>
            <p className="mt-2 rounded-xl bg-bg p-3 text-sm">“{r.details}”</p>
            {r.resolution_note && <p className="mt-2 text-xs text-muted">Admin note: {r.resolution_note}</p>}
            {r.status === "open" && (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAct({ kind: "resolve", report: r })}>Resolve</Button>
                <Button size="sm" variant="outline" onClick={() => setAct({ kind: "dismiss", report: r })}>Dismiss</Button>
                {r.target_type === "listing" && <Button size="sm" variant="outline" onClick={() => setAct({ kind: "remove", report: r })}>Remove the listing</Button>}
              </div>
            )}
          </article>
        ))}
      </div>
      <ReasonDialog open={!!act} danger={act?.kind === "remove"} optional={act?.kind !== "remove"}
        confirmLabel={act?.kind === "remove" ? "Remove listing" : act?.kind === "dismiss" ? "Dismiss report" : "Mark resolved"}
        title={act?.kind === "remove" ? "Remove this listing?" : act?.kind === "dismiss" ? "Dismiss this report?" : "Mark this report resolved?"}
        description={act?.kind === "remove" ? "Open requests and pickups for it are cancelled. This does not close the report; resolve it afterwards." : "The person who reported it is told the outcome, with your note."}
        onClose={() => setAct(null)}
        onConfirm={async (reason) => {
          try {
            if (act!.kind === "remove") { await api.adminRemoveListing(act!.report.target_id, reason); toast.success("Listing removed."); }
            else { await api.adminResolveReport(act!.report.id, act!.kind, reason || undefined); toast.success(act!.kind === "resolve" ? "Resolved." : "Dismissed."); }
            reload();
          } catch (e) { fail(e); }
        }} />
    </>
  );
}
