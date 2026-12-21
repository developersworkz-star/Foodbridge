import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ReasonDialog } from "@/components/admin/ReasonDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { Pill } from "@/components/insights/Labels";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { CATEGORIES, labelOf, rupees } from "@/lib/food";
import { formatDateTime } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { AdminListing } from "@/types";

const TONE: Record<string, "green" | "amber" | "red" | "gray"> = { available: "green", reserved: "amber", removed: "red", cancelled: "gray", expired: "gray" };

export default function AdminListings() {
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [target, setTarget] = useState<AdminListing | null>(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 350); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useApi(() => api.adminListings({ status, q: debounced }), [status, debounced]);

  return (
    <>
      <PageHeader title="Food listings" sub="Monitor what's being offered. Remove anything unsafe or against the rules." />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto]">
        <Input aria-label="Search listings" placeholder="Search food or donor" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{["available", "reserved", "expired", "cancelled", "removed"].map((s) => <option key={s} value={s}>{s}</option>)}</Select>
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-48" />}
      {data && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-line text-xs text-muted"><tr><th className="px-4 py-3">Listing</th><th>Donor</th><th>Servings</th><th>Price</th><th>Expires</th><th>Status</th><th /></tr></thead>
            <tbody className="divide-y divide-line">{data.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-muted">No listings match.</td></tr>}
              {data.map((l) => (
                <tr key={l.id}><td className="px-4 py-3"><p className="font-semibold">{l.name}</p><p className="text-xs text-muted">{labelOf(CATEGORIES, l.category)}{l.city ? ` · ${l.city}` : ""} · {l.request_count} request{l.request_count !== 1 ? "s" : ""}</p></td>
                  <td>{l.donor_name}</td><td className="tabular-nums">{l.servings_reserved}/{l.servings}</td><td>{l.price_per_serving_inr > 0 ? rupees(l.price_per_serving_inr) : "Free"}</td>
                  <td className="text-xs text-muted">{formatDateTime(l.expiry_time)}</td><td><Pill tone={TONE[l.status] ?? "gray"}>{l.status}</Pill></td>
                  <td className="px-4 text-right">{(l.status === "available" || l.status === "reserved") && <Button size="sm" variant="outline" onClick={() => setTarget(l)}>Remove</Button>}</td></tr>))}</tbody></table>
        </div>
      )}
      <ReasonDialog open={!!target} danger confirmLabel="Remove listing" title={`Remove “${target?.name}”?`}
        description="It disappears from discovery. Open requests and pickups for it are cancelled and everyone affected is notified. The donor sees your reason."
        onClose={() => setTarget(null)}
        onConfirm={async (reason) => { try { const r = await api.adminRemoveListing(target!.id, reason); toast.success(`Removed. ${r.requests_cancelled} request(s) cancelled.`); reload(); } catch (e) { toast.error(e instanceof ApiError ? e.message : "Failed."); throw e; } }} />
    </>
  );
}
