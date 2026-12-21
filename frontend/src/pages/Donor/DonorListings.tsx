import { Boxes, ImageOff, Loader2, PlusCircle } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Countdown } from "@/components/Countdown";
import { PageHeader } from "@/components/layout/PageHeader";
import { WasteRiskInline } from "@/components/insights/WasteRiskInline";
import { SuggestedNgosDialog } from "@/components/listings/SuggestedNgosDialog";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useNow } from "@/hooks/useNow";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { CATEGORIES, labelOf, rupees } from "@/lib/food";
import { effectiveStatus } from "@/lib/listing";
import { toDate } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { OwnListing } from "@/types";

export default function DonorListings() {
  const { user } = useAuth();
  const { data, loading, error } = useOwnedCollection<OwnListing>("food_listings", "donor_id", user?.uid);
  const now = useNow(60000);
  const [target, setTarget] = useState<OwnListing | null>(null);
  const [busy, setBusy] = useState(false);
  const [suggestFor, setSuggestFor] = useState<string | null>(null);

  const cancel = async () => {
    if (!target) return;
    setBusy(true);
    try { await api.cancelListing(target.id); toast.success("Listing cancelled."); setTarget(null); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't cancel. Try again."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="My listings" action={<Button asChild><Link to="/app/donor/new"><PlusCircle size={18} />New listing</Link></Button>} />
      {loading && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
      {error && <ErrorState message={error} />}
      {!loading && !error && data.length === 0 && <EmptyState icon={Boxes} title="No listings yet" body="Surplus food you list will appear here with its live status." action={<Button asChild><Link to="/app/donor/new">Create a listing</Link></Button>} />}
      <div className="space-y-3">
        {data.map((l) => {
          const status = effectiveStatus(l.status, l.expiry_time, now);
          const canCancel = status === "available" && l.servings_reserved === 0;
          return (
            <article key={l.id} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
              <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-line/40">
                {l.thumb ? <img src={l.thumb} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-muted"><ImageOff size={20} aria-hidden /></div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-lg font-bold">{l.name}</h3><StatusBadge status={status} /></div>
                <p className="mt-0.5 text-sm text-muted">{labelOf(CATEGORIES, l.category)} · {l.servings_reserved}/{l.servings} servings reserved · {l.request_count} request{l.request_count !== 1 ? "s" : ""} · {l.price_per_serving_inr > 0 ? `${rupees(l.price_per_serving_inr)}/serving` : "Free"}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {(status === "available" || status === "reserved") && <Countdown expiry={toDate(l.expiry_time)} />}
                  {status === "available" && <Button size="sm" variant="outline" onClick={() => setSuggestFor(l.id)}>Suggested NGOs</Button>}
                  {canCancel && <Button size="sm" variant="outline" onClick={() => setTarget(l)}>Cancel listing</Button>}
                </div>
                {(status === "available" || status === "reserved") && <WasteRiskInline listingId={l.id} />}
              </div>
            </article>
          );
        })}
      </div>
      <Modal open={!!target} onClose={() => setTarget(null)} title="Cancel this listing?">
        <p className="text-sm text-muted">“{target?.name}” will be removed from discovery and any waiting requests will be declined.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setTarget(null)}>Keep listing</Button>
          <Button onClick={cancel} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />}Cancel listing</Button>
        </div>
      </Modal>
      <SuggestedNgosDialog listingId={suggestFor} onClose={() => setSuggestFor(null)} />
    </>
  );
}
