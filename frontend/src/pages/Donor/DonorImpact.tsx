import { useMemo } from "react";
import { ImpactDashboard } from "@/components/ImpactDashboard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { aggregateImpact } from "@/lib/impact";
import type { ImpactRow } from "@/types";

export default function DonorImpact() {
  const { user } = useAuth();
  const { data, loading } = useOwnedCollection<ImpactRow & { created_at?: unknown }>("impact_records", "donor_id", user?.uid);
  const summary = useMemo(() => aggregateImpact(data), [data]);
  return (<><PageHeader title="Your impact" sub="What your donations achieved, from confirmed pickups." />{loading ? <Skeleton className="h-64" /> : <ImpactDashboard summary={summary} audience="donor" />}</>);
}
