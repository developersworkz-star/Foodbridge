import { Link } from "react-router-dom";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat";
import { useApi } from "@/hooks/useApi";
import { formatDateTime } from "@/lib/time";
import { api } from "@/services/api";

export default function AdminOverview() {
  const ov = useApi(() => api.adminOverview());
  const audit = useApi(() => api.adminAudit());
  const o = ov.data;
  const card = (to: string, label: string, value: number | string, hint?: string, urgent?: boolean) => (
    <Link to={to} className={`rounded-2xl outline-offset-2 ${urgent ? "ring-2 ring-warn/60" : ""}`}><StatCard label={label} value={value} hint={hint} /></Link>
  );
  return (
    <>
      <PageHeader title="Admin overview" sub="What needs attention on the platform right now." />
      {ov.error && <ErrorState message={ov.error} onRetry={ov.reload} />}
      {ov.loading && <div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>}
      {o && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {card("/app/admin/verifications", "Pending verifications", o.pending_verifications, "donors and NGOs waiting", o.pending_verifications > 0)}
          {card("/app/admin/reports", "Open reports", o.open_reports, "safety and complaints", o.open_reports > 0)}
          {card("/app/admin/listings", "Live listings", o.live_listings, `${o.pending_requests} requests waiting`)}
          {card("/app/admin/pickups", "Open pickups", o.open_pickups, "waiting for a volunteer")}
          {card("/app/admin/users", "Users", o.users.total, `${o.users.donor} donors · ${o.users.ngo} NGOs · ${o.users.consumer} consumers · ${o.users.volunteer} volunteers`)}
          {card("/app/admin/users", "Suspended", o.suspended_users)}
          {card("/app/admin/analytics", "Completed donations", o.completed_donations, "see analytics")}
        </div>
      )}
      <section className="mt-10"><h2 className="text-xl font-bold">Recent admin actions</h2>
        {audit.data && audit.data.length === 0 && <p className="mt-2 text-sm text-muted">Nothing yet. Every approval, suspension, takedown and report decision is recorded here.</p>}
        {audit.data && audit.data.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface text-sm">{audit.data.slice(0, 15).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"><span><strong>{a.action.replaceAll("_", " ")}</strong> · {a.target_type} {a.target_id.slice(0, 8)}…{a.note && <span className="text-muted"> · “{a.note}”</span>}</span>
              <span className="text-xs text-muted">{formatDateTime(a.created_at)}</span></li>))}</ul>
        )}
      </section>
    </>
  );
}
