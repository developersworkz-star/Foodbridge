import { ClipboardList } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import type { FoodRequest } from "@/types";
import { RequestCard } from "./RequestCard";

export function RequesterRequests({ browseTo, noun }: { browseTo: string; noun: string }) {
  const { user } = useAuth();
  const { data, loading, error } = useOwnedCollection<FoodRequest>("food_requests", "requester_id", user?.uid);
  const sum = (st: string) => data.filter((r) => r.status === st).reduce((a, r) => a + r.servings, 0);

  if (loading) return <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-36" />)}</div>;
  if (error) return <ErrorState message={error} />;
  if (data.length === 0) return <EmptyState icon={ClipboardList} title={`No ${noun} yet`} body="Find food near you and it will be tracked here." action={<Button asChild><Link to={browseTo}>Find food</Link></Button>} />;
  return (
    <>
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard label="Waiting" value={sum("pending")} hint="servings" />
        <StatCard label="Approved" value={sum("accepted")} hint="servings" />
        <StatCard label="All" value={data.length} hint={noun} />
      </div>
      <div className="space-y-3">{data.map((r) => <RequestCard key={r.id} r={r} view="requester" />)}</div>
    </>
  );
}
