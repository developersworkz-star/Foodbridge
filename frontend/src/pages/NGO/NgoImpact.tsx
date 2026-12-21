import { useMemo } from "react";
import { ImpactDashboard } from "@/components/ImpactDashboard";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { aggregateImpact } from "@/lib/impact";
import type { ImpactRow } from "@/types";

export default function NgoImpact() {
  const { user } = useAuth();
  const { data, loading } = useOwnedCollection<ImpactRow & { created_at?: unknown }>("impact_records", "ngo_id", user?.uid);
  const summary = useMemo(() => aggregateImpact(data), [data]);
  return (<><PageHeader title="Your impact" sub="Food your organisation received, from confirmed pickups." />{loading ? <Skeleton className="h-64" /> : <ImpactDashboard summary={summary} audience="ngo" />}</>);
}
