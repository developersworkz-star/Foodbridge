import { Loader2, MapPin, Phone } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/time";
import { rupees } from "@/lib/food";
import { ApiError, api } from "@/services/api";
import { ReportButton } from "@/components/admin/ReportButton";
import { Fulfilment } from "./Fulfilment";
import type { FoodRequest, PickupInfo } from "@/types";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");

export function RequestCard({ r, view }: { r: FoodRequest; view: "donor" | "requester" }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [pickup, setPickup] = useState<PickupInfo | null>(null);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast.success(ok); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };
  const Btn = ({ k, children, variant = "outline", onClick }: { k: string; children: ReactNode; variant?: "primary" | "outline"; onClick: () => void }) => (
    <Button size="sm" variant={variant} disabled={busy !== null} onClick={onClick}>{busy === k && <Loader2 size={14} className="animate-spin" />}{children}</Button>
  );

  const showPickup = async () => {
    try { setPickup(await api.pickupInfo(r.id)); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <article className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold">{r.listing_name}</h3>
          <p className="text-sm text-muted">
            {view === "donor" ? <>From <strong className="text-ink">{r.requester_name}</strong> ({r.requester_role === "ngo" ? "NGO" : "consumer"})</> : <>Donor: {r.donor_name}</>} · {formatDateTime(r.created_at)}
          </p>
        </div>
        <StatusBadge status={r.status} />
      </div>
      <p className="mt-3 text-sm"><strong>{r.servings}</strong> serving{r.servings !== 1 ? "s" : ""} (~{r.quantity_kg} kg){r.total_price_inr > 0 && <> · <strong>{rupees(r.total_price_inr)}</strong> pay at pickup</>}</p>
      {r.note && <p className="mt-2 rounded-xl bg-bg p-3 text-sm text-muted">“{r.note}”</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {view === "donor" && r.status === "pending" && (<>
          <Btn k="a" variant="primary" onClick={() => run("a", () => api.decideRequest(r.id, "approve"), "Approved. Stock is reserved for them.")}>Approve</Btn>
          <Btn k="r" onClick={() => run("r", () => api.decideRequest(r.id, "reject"), "Request declined.")}>Decline</Btn>
        </>)}
        {view === "requester" && (r.status === "pending" || r.status === "accepted") && !["picked_up", "delivered"].includes(r.fulfilment_status ?? "") && (
          <Btn k="c" onClick={() => run("c", () => api.cancelRequest(r.id), "Cancelled.")}>Cancel {r.status === "accepted" ? "reservation" : "request"}</Btn>
        )}
        <ReportButton targetType="request" targetId={r.id} label={view === "donor" ? "Report this requester" : "Report this donor"} />
        {r.status === "accepted" && !pickup && <Btn k="p" variant={view === "requester" ? "primary" : "outline"} onClick={showPickup}>Pickup details</Btn>}
      </div>

      {pickup && (
        <div className="mt-4 space-y-1.5 rounded-xl border border-brand/30 bg-brand/5 p-4 text-sm">
          <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden /><span><strong>{pickup.address}</strong>{pickup.notes && <><br /><span className="text-muted">{pickup.notes}</span></>}</span></p>
          {pickup.donor_phone && <p className="flex gap-2"><Phone size={16} className="shrink-0 text-brand" aria-hidden />{pickup.donor_name}: <a href={`tel:${pickup.donor_phone}`} className="font-semibold text-brand hover:underline">{pickup.donor_phone}</a></p>}
        </div>
      )}
      {(r.status === "accepted" || r.status === "completed") && r.fulfilment_status && <Fulfilment r={r} view={view} />}
    </article>
  );
}
