import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useTracking } from "@/hooks/useTracking";
import { EVENT_LABEL, FULFILMENT_LABEL } from "@/lib/fulfilment";
import { formatDateTime } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import type { FoodRequest } from "@/types";

type Act = "self-pickup" | "receive" | "handover";

/** Pickup & delivery status for an approved request, with the step the viewer can take (if any). */
export function Fulfilment({ r, view }: { r: FoodRequest; view: "donor" | "requester" }) {
  const status = r.fulfilment_status ?? "";
  const events = useTracking(r.id);
  const [busy, setBusy] = useState(false);
  const isNgo = r.requester_role === "ngo";
  const mine = view === "requester";

  const act = async (a: Act, ok: string) => {
    setBusy(true);
    try { await api.assignmentAction(r.id, a); toast.success(ok); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't update. Try again."); }
    finally { setBusy(false); }
  };

  const message: Record<string, string> = {
    open: mine ? "Nearby volunteers have been notified. You can also collect it yourselves." : "Waiting for a volunteer to accept.",
    assigned: "A volunteer has accepted and will collect it.",
    picked_up: "Picked up and on its way to the NGO.",
    delivered: mine ? "Delivered. Please confirm that you received it." : "Delivered. Waiting for the NGO to confirm.",
    awaiting_handover: mine ? "Collect it from the donor. They'll confirm the handover." : "Hand over the food, then confirm it here.",
    completed: "Completed. Thank you for helping reduce food waste.",
    cancelled: "This pickup was cancelled.",
  };

  return (
    <div className="mt-4 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">{FULFILMENT_LABEL[status] ?? status}</p>
        <div className="flex flex-wrap gap-2">
          {mine && isNgo && status === "open" && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => act("self-pickup", "Noted. You'll collect it yourselves.")}>
              {busy && <Loader2 size={14} className="animate-spin" />}We'll collect it ourselves
            </Button>
          )}
          {mine && isNgo && status === "delivered" && (
            <Button size="sm" disabled={busy} onClick={() => act("receive", "Thanks for confirming!")}>{busy && <Loader2 size={14} className="animate-spin" />}Confirm received</Button>
          )}
          {!mine && status === "awaiting_handover" && (
            <Button size="sm" disabled={busy} onClick={() => act("handover", "Handover confirmed.")}>{busy && <Loader2 size={14} className="animate-spin" />}Mark handed over</Button>
          )}
        </div>
      </div>
      {message[status] && <p className="mt-1 text-sm text-muted">{message[status]}</p>}

      {events.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Tracking history</summary>
          <ol className="mt-2 space-y-1.5 border-l-2 border-line pl-4">
            {events.map((e, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-accent" aria-hidden />
                {EVENT_LABEL[e.status] ?? e.status} <span className="text-xs text-muted">· {formatDateTime(e.at)}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
