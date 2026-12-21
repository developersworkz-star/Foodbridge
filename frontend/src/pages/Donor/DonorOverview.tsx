import { Boxes, PlusCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader, VerificationGate } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat";
import { useAuth } from "@/context/AuthContext";
import { useNow } from "@/hooks/useNow";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { effectiveStatus } from "@/lib/listing";
import { toMillis } from "@/lib/time";
import type { FoodRequest, OwnListing } from "@/types";
import { RequestCard } from "@/components/requests/RequestCard";

export default function DonorOverview() {
  const { user, profile } = useAuth();
  const listings = useOwnedCollection<OwnListing>("food_listings", "donor_id", user?.uid);
  const requests = useOwnedCollection<FoodRequest>("food_requests", "donor_id", user?.uid);
  const now = useNow(60000);

  if (listings.loading || requests.loading) return <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>;
  if (listings.error || requests.error) return <ErrorState message={(listings.error || requests.error)!} />;

  const kg = (rows: FoodRequest[]) => Math.round(rows.reduce((a, r) => a + r.quantity_kg, 0) * 10) / 10;
  const accepted = requests.data.filter((r) => r.status === "accepted" || r.status === "completed");
  const donated = accepted.filter((r) => r.price_per_serving_inr === 0);
  const sold = accepted.filter((r) => r.price_per_serving_inr > 0);
  const pending = requests.data.filter((r) => r.status === "pending");
  const expiring = listings.data.filter((l) => effectiveStatus(l.status, l.expiry_time, now) === "available" && toMillis(l.expiry_time) - now < 2 * 3600_000);
  const listedKg = Math.round(listings.data.reduce((a, l) => a + l.quantity_kg, 0) * 10) / 10;

  return (
    <>
      <PageHeader title={`Welcome, ${profile?.organization_name ?? profile?.name}`} sub="Here's where your surplus food stands."
        action={<Button asChild><Link to="/app/donor/new"><PlusCircle size={18} />New listing</Link></Button>} />
      <VerificationGate verified={!!profile?.verified}>
        {listings.data.length === 0 ? (
          <EmptyState icon={Boxes} title="List your first surplus food" body="It takes about a minute. NGOs and neighbours nearby will be able to claim it before it expires."
            action={<Button asChild><Link to="/app/donor/new">Create a listing</Link></Button>} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Total listed" value={`${listedKg} kg`} hint={`${listings.data.length} listing${listings.data.length !== 1 ? "s" : ""}`} />
              <StatCard label="Donated" value={`${kg(donated)} kg`} hint="approved free requests" />
              <StatCard label="Sold at a discount" value={`${kg(sold)} kg`} hint="approved reservations" />
              <StatCard label="Successful pickups" value={requests.data.filter((r) => r.status === "completed").length} hint="tracked from Phase 3" />
              <StatCard label="Pending requests" value={pending.length} />
              <StatCard label="Expiring in 2 hours" value={expiring.length} hint="still unclaimed" />
              <StatCard label="Waste prevented (estimate)" value={`${kg(accepted)} kg`} hint="food reserved by others; not independently verified" />
            </div>
            {pending.length > 0 && (
              <section className="mt-8">
                <h2 className="mb-3 text-xl font-bold">Needs your decision</h2>
                <div className="space-y-3">{pending.map((r) => <RequestCard key={r.id} r={r} view="donor" />)}</div>
              </section>
            )}
          </>
        )}
      </VerificationGate>
    </>
  );
}
