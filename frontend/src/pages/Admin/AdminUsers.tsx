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
import { formatDateTime } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { AdminUser } from "@/types";

export default function AdminUsers() {
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [target, setTarget] = useState<AdminUser | null>(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 350); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useApi(() => api.adminUsers({ role, status, q: debounced }), [role, status, debounced]);
  const suspending = target?.status !== "suspended";

  return (
    <>
      <PageHeader title="Users" sub="Search accounts, suspend misuse, restore mistakes." />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Input aria-label="Search users" placeholder="Search name, email or organisation" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All roles</option>{["donor", "ngo", "consumer", "volunteer", "admin"].map((r) => <option key={r} value={r}>{r}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option></Select>
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-48" />}
      {data && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-line text-xs text-muted"><tr><th className="px-4 py-3">Account</th><th>Role</th><th>Verification</th><th>Status</th><th>Joined</th><th /></tr></thead>
            <tbody className="divide-y divide-line">{data.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted">No accounts match.</td></tr>}
              {data.map((u) => (
                <tr key={u.uid}><td className="px-4 py-3"><p className="font-semibold">{u.organization_name ?? u.name}</p><p className="text-xs text-muted">{u.email}</p></td>
                  <td className="capitalize">{u.role}</td>
                  <td>{u.verification_status === "pending" ? <Pill tone="amber">pending</Pill> : u.verification_status === "rejected" ? <Pill tone="red">rejected</Pill> : <Pill tone="green">{u.verified ? "verified" : "n/a"}</Pill>}</td>
                  <td>{u.status === "suspended" ? <Pill tone="red">suspended</Pill> : <Pill tone="green">active</Pill>}</td>
                  <td className="text-xs text-muted">{formatDateTime(u.created_at)}</td>
                  <td className="px-4 text-right">{u.role !== "admin" && <Button size="sm" variant="outline" onClick={() => setTarget(u)}>{u.status === "suspended" ? "Reactivate" : "Suspend"}</Button>}</td></tr>))}</tbody></table>
        </div>
      )}
      <ReasonDialog open={!!target} danger={suspending} confirmLabel={suspending ? "Suspend account" : "Reactivate"}
        title={suspending ? `Suspend ${target?.organization_name ?? target?.name}?` : `Reactivate ${target?.organization_name ?? target?.name}?`}
        description={suspending ? "They're signed out and can't sign in. If they're a donor, their live listings are taken down and open requests cancelled." : "They can sign in again. Removed listings stay removed."}
        onClose={() => setTarget(null)}
        onConfirm={async (reason) => { try { const r = await api.adminUserStatus(target!.uid, suspending ? "suspend" : "reactivate", reason); toast.success(suspending ? `Suspended${r.listings_removed ? `, ${r.listings_removed} listing(s) removed` : ""}.` : "Reactivated."); reload(); } catch (e) { toast.error(e instanceof ApiError ? e.message : "Failed."); throw e; } }} />
    </>
  );
}
