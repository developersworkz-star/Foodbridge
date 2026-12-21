import { ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { RequestCard } from "@/components/requests/RequestCard";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import type { FoodRequest } from "@/types";

export default function DonorRequests() {
  const { user } = useAuth();
  const { data, loading, error } = useOwnedCollection<FoodRequest>("food_requests", "donor_id", user?.uid);
  const sorted = [...data].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));   // pending first (stable)

  return (
    <>
      <PageHeader title="Requests" sub="Approve a request to reserve those servings for the requester." />
      {loading && <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-36" />)}</div>}
      {error && <ErrorState message={error} />}
      {!loading && !error && data.length === 0 && <EmptyState icon={ClipboardList} title="No requests yet" body="When an NGO requests your food, or a neighbour reserves it, it shows up here." />}
      <div className="space-y-3">{sorted.map((r) => <RequestCard key={r.id} r={r} view="donor" />)}</div>
    </>
  );
}
