import { doc, getDoc } from "firebase/firestore";
import { Loader2, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Countdown } from "@/components/Countdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ReportButton } from "@/components/admin/ReportButton";
import { Modal } from "@/components/ui/modal";
import { ALLERGENS, CATEGORIES, STORAGE, labelOf, rupees } from "@/lib/food";
import { formatDateTime } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import { db } from "@/services/firebase";
import type { Listing } from "@/types";

export function ListingDialog({ listing, mode, onClose, onRequested }: {
  listing: Listing | null; mode: "ngo" | "consumer"; onClose: () => void; onRequested: () => void;
}) {
  const [image, setImage] = useState<string | null>(null);
  const [servings, setServings] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setImage(null); setServings(1); setNote("");
    if (!listing?.has_image || !db) return;
    let alive = true;
    getDoc(doc(db, "food_listings", listing.id, "media", "main"))
      .then((s) => { if (alive && s.exists()) setImage(s.data().data as string); })
      .catch(() => undefined);   // the thumbnail is still shown
    return () => { alive = false; };
  }, [listing]);

  if (!listing) return <Modal open={false} onClose={onClose} title="" children={null} />;
  const l = listing;
  const price = l.price_per_serving_inr;
  const isConsumer = mode === "consumer";
  const valid = Number.isInteger(servings) && servings >= 1 && servings <= l.servings_left;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      await api.createRequest({ listing_id: l.id, servings, note: note.trim() || undefined });
      toast.success(isConsumer ? "Reserved! Pickup details are in your reservations." : "Request sent. The donor will be notified.");
      onRequested(); onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Couldn't send that. Try again.");
      if (e instanceof ApiError && e.status === 409) onRequested();   // stock changed: refresh the list
    } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={l.name} wide>
      {(image ?? l.thumb) && <img src={image ?? l.thumb!} alt={l.name} className="mb-4 max-h-72 w-full rounded-xl object-cover" />}
      <div className="flex flex-wrap items-center gap-2">
        <Countdown expiry={new Date(l.expiry_time)} />
        <span className="text-sm text-muted">{labelOf(CATEGORIES, l.category)} · {l.donor_name}{l.city ? `, ${l.city}` : ""}</span>
      </div>
      {l.description && <p className="mt-3">{l.description}</p>}

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div><dt className="text-muted">Available</dt><dd className="font-semibold">{l.servings_left} of {l.servings} servings (~{l.quantity_kg} kg total)</dd></div>
        <div><dt className="text-muted">Price</dt><dd className="font-semibold">{price > 0 ? `${rupees(price)} per serving` : "Free donation"}</dd></div>
        <div><dt className="text-muted">Prepared</dt><dd className="font-semibold">{formatDateTime(l.prepared_at)}</dd></div>
        <div><dt className="text-muted">Expires</dt><dd className="font-semibold">{formatDateTime(l.expiry_time)}</dd></div>
        <div><dt className="text-muted">Storage</dt><dd className="font-semibold">{labelOf(STORAGE, l.storage)}</dd></div>
        <div><dt className="text-muted">Allergens (donor-declared)</dt><dd className="font-semibold">{l.allergens.length ? l.allergens.map((a) => labelOf(ALLERGENS, a)).join(", ") : "None declared"}</dd></div>
      </dl>

      <p className="mt-4 flex gap-2 rounded-xl bg-bg p-3 text-xs text-muted">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden />
        This information comes from the donor. FoodBridge doesn't inspect or certify food. Check preparation time, storage and allergens before serving or eating.
      </p>

      <div className="mt-5 space-y-3 border-t border-line pt-5">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="srv" className="text-sm font-semibold">Servings {isConsumer ? "to reserve" : "needed"}</label>
            <Input id="srv" type="number" min={1} max={l.servings_left} value={Number.isNaN(servings) ? "" : servings}
              onChange={(e) => setServings(e.target.valueAsNumber)} className="mt-1.5 w-32" aria-invalid={!valid} />
          </div>
          {price > 0 && valid && <p className="pb-2 text-sm">Total: <strong>{rupees(price * servings)}</strong> <span className="text-muted">(pay at pickup)</span></p>}
        </div>
        {!valid && <p role="alert" className="text-xs font-medium text-danger">Enter between 1 and {l.servings_left} servings.</p>}
        <div>
          <label htmlFor="note" className="text-sm font-semibold">Note to donor (optional)</label>
          <Input id="note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={isConsumer ? "e.g. I'll collect around 7 pm" : "e.g. We can collect within an hour"} className="mt-1.5" />
        </div>
        <Button size="lg" className="w-full" onClick={submit} disabled={busy || !valid}>
          {busy && <Loader2 className="animate-spin" size={18} />}{isConsumer ? "Reserve now" : "Send request"}
        </Button>
        <div className="flex justify-end"><ReportButton targetType="listing" targetId={l.id} label="Report this listing" /></div>
        <p className="text-xs text-muted">{isConsumer ? "Reservations are confirmed instantly. The exact pickup address appears in your reservations." : "The donor approves each request. The pickup address is shared once they approve."}</p>
      </div>
    </Modal>
  );
}
