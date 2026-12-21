import { RefreshCw, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Pill } from "@/components/insights/Labels";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { formatDateTime } from "@/lib/time";
import { api } from "@/services/api";

const TONE = { high: "red", medium: "amber", low: "gray" } as const;
const TITLE: Record<string, string> = {
  frequent_listing_cancellations: "Frequent listing cancellations", frequent_request_cancellations: "Frequent request cancellations",
  listing_burst: "Many listings in 24 hours", multiple_reports: "Reported by several people", unusually_large_listing: "Unusually large listing",
};

export default function AdminSignals() {
  const { data, error, loading, reload } = useApi(() => api.adminSignals());
  return (
    <>
      <PageHeader title="Suspicious activity" sub="Rule-based signals that suggest a closer look." action={<Button variant="outline" onClick={reload}><RefreshCw size={16} aria-hidden />Refresh</Button>} />
      <p className="mb-5 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm">{data?.disclaimer ?? "These are rule-based prompts for human review, not proof of wrongdoing."}</p>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-40" />}
      {data && data.signals.length === 0 && <EmptyState icon={ShieldCheck} title="Nothing unusual" body={`No signals in the ${data.window}.`} />}
      <ul className="space-y-3">{data?.signals.map((s, i) => (
        <li key={i} className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2"><Pill tone={TONE[s.severity]}>{s.severity}</Pill><strong>{TITLE[s.type] ?? s.type}</strong><span className="text-sm text-muted">· {s.subject_name ?? s.subject_id}</span></div>
          <p className="mt-1.5 text-sm">{s.evidence}</p><p className="mt-1 text-xs text-muted">Account id: {s.subject_id}. Use Users to review or suspend.</p>
        </li>))}</ul>
      {data && <p className="mt-4 text-xs text-muted">Computed {formatDateTime(data.generated_at)} over the {data.window}.</p>}
    </>
  );
}
