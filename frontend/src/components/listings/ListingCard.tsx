import { ImageOff, MapPin } from "lucide-react";
import { Countdown } from "@/components/Countdown";
import { CATEGORIES, labelOf, rupees } from "@/lib/food";
import type { Listing } from "@/types";

export function ListingCard({ listing: l, onOpen }: { listing: Listing; onOpen: () => void }) {
  const price = l.price_per_serving_inr;
  return (
    <button onClick={onOpen} className="group flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors hover:border-brand/50">
      <div className="relative aspect-[16/10] bg-line/40">
        {l.thumb ? <img src={l.thumb} alt={l.name} loading="lazy" className="h-full w-full object-cover" />
          : <div className="grid h-full place-items-center text-muted"><ImageOff size={26} aria-label="No photo" /></div>}
        <Countdown expiry={new Date(l.expiry_time)} className="absolute left-3 top-3 backdrop-blur" />
        {l.match_score != null && <span className="absolute right-3 top-3 rounded-lg bg-surface/90 px-2 py-1 text-xs font-bold text-brand backdrop-blur">{Math.round(l.match_score)}% match</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-semibold text-muted">{labelOf(CATEGORIES, l.category)}</p>
        <h3 className="mt-0.5 text-lg font-bold leading-snug">{l.name}</h3>
        <p className="mt-1 flex items-center gap-1 text-sm text-muted"><MapPin size={14} aria-hidden />{l.donor_name}{l.city ? `, ${l.city}` : ""}{l.distance_km != null && <span> · ~{l.distance_km} km</span>}</p>
        {l.match_reason && <p className="mt-2 line-clamp-2 text-xs text-muted">{l.match_reason}</p>}
        <div className="mt-auto flex items-end justify-between pt-4">
          <p className="text-sm"><strong>{l.servings_left}</strong> <span className="text-muted">of {l.servings} servings left</span></p>
          <p className="font-display text-lg font-extrabold text-brand">{price > 0 ? `${rupees(price)}/serving` : "Free"}</p>
        </div>
      </div>
    </button>
  );
}
