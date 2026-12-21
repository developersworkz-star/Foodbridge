import { useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Pill } from "@/components/insights/Labels";
import { ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { FULFILMENT_LABEL } from "@/lib/fulfilment";
import { formatDateTime } from "@/lib/time";
import { api } from "@/services/api";

export default function AdminPickups() {
  const { data, error, loading, reload } = useApi(() => api.adminPickups());
  const [stuckOnly, setStuckOnly] = useState(false);
  const rows = (data ?? []).filter((p) => !stuckOnly || p.stuck);
  return (
    <>
      <PageHeader title="Pickups and deliveries" sub="Every donation in progress. Items that look stuck are flagged." />
      <label className="mb-4 flex w-fit cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={stuckOnly} onChange={(e) => setStuckOnly(e.target.checked)} className="accent-[#166534]" />Only show ones that look stuck ({(data ?? []).filter((p) => p.stuck).length})</label>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-48" />}
      {data && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[780px] text-left text-sm"><thead className="border-b border-line text-xs text-muted"><tr><th className="px-4 py-3">Food</th><th>From → to</th><th>Volunteer</th><th>Servings</th><th>Status</th><th>In status</th></tr></thead>
            <tbody className="divide-y divide-line">{rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">Nothing to show.</td></tr>}
              {rows.map((p) => (
                <tr key={p.id}><td className="px-4 py-3"><p className="font-semibold">{p.listing_name}</p><p className="text-xs text-muted">{formatDateTime(p.created_at)} · {p.mode === "self" ? "self collection" : "volunteer"}</p></td>
                  <td>{p.donor_name} → {p.requester_name}</td><td>{p.volunteer_name ?? "—"}</td><td className="tabular-nums">{p.servings}</td>
                  <td><Pill tone={p.status === "completed" ? "green" : p.status === "cancelled" ? "gray" : "amber"}>{FULFILMENT_LABEL[p.status] ?? p.status}</Pill></td>
                  <td>{p.stuck ? <Pill tone="red">{p.hours_in_status} h: looks stuck</Pill> : <span className="text-xs text-muted">{p.hours_in_status} h</span>}</td></tr>))}</tbody></table>
        </div>
      )}
    </>
  );
}
