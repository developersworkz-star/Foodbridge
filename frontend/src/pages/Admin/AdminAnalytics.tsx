import { RefreshCw } from "lucide-react";
import { ImpactDashboard } from "@/components/ImpactDashboard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { formatDateTime } from "@/lib/time";
import { api } from "@/services/api";

export default function AdminAnalytics() {
  const { data, error, loading, reload } = useApi(() => api.adminAnalytics());
  return (
    <>
      <PageHeader title="Platform analytics" sub="Sustainability impact from confirmed completed pickups." action={<Button variant="outline" onClick={() => { void api.adminAnalytics(true).then(reload); }}><RefreshCw size={16} aria-hidden />Refresh now</Button>} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && <Skeleton className="h-64" />}
      {data && (<>
        <ImpactDashboard summary={data} audience="admin" note={data.note} />
        <p className="mt-3 text-xs text-muted">Computed {formatDateTime(data.generated_at)} (cached for 5 minutes to protect the free database quota).{data.truncated && " Based on the most recent 5,000 records."}</p>
      </>)}
    </>
  );
}
