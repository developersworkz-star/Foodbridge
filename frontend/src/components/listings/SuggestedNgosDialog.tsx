import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { ApiError, api } from "@/services/api";
import type { NgoSuggestions } from "@/types";

const LABELS: Record<string, string> = { distance: "Distance", food: "Food fit", capacity: "Capacity", pickup: "Pickup hours", reliability: "Reliability" };

export function SuggestedNgosDialog({ listingId, onClose }: { listingId: string | null; onClose: () => void }) {
  const [data, setData] = useState<NgoSuggestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setData(null); setError(null);
    if (!listingId) return;
    let alive = true;
    setLoading(true);
    api.recommendNgos(listingId)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setError(e instanceof ApiError ? e.message : "Couldn't load suggestions."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [listingId]);

  return (
    <Modal open={!!listingId} onClose={onClose} title="Suggested NGOs" wide>
      {loading && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin" />Scoring nearby NGOs…</p>}
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      {data && data.results.length === 0 && <p className="text-sm text-muted">No verified NGOs with a saved location were found yet. As NGOs add their location in their profile, they'll show up here.</p>}
      {data && data.results.length > 0 && (
        <ul className="space-y-4">
          {data.results.map((r) => (
            <li key={r.ngo_id} className="rounded-xl border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-bold">{r.name ?? "NGO"}</p><p className="text-xs text-muted">{r.distance_km != null ? `about ${r.distance_km} km away` : "Location not set"}</p></div>
                <p className="font-display text-2xl font-extrabold text-brand">{Math.round(r.score)}<span className="text-sm text-muted">/100</span></p>
              </div>
              <p className="mt-2 text-sm">{r.explanation}</p>
              <dl className="mt-3 grid grid-cols-5 gap-2">
                {Object.entries(r.components).map(([k, v]: [string, number]) => (
                  <div key={k}><dt className="text-[10px] font-semibold text-muted">{LABELS[k] ?? k}</dt>
                    <dd className="mt-1 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(v * 100)}%` }} /></dd></div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {data && (
        <p className="mt-4 rounded-xl bg-bg p-3 text-xs text-muted">
          Rule-based weighted score (distance 30%, food fit 25%, capacity 20%, pickup hours 15%, reliability 10%). It is <strong>not</strong> a trained
          machine-learning model. {data.note} NGOs scoring 60 or more were notified automatically when you published.
        </p>
      )}
    </Modal>
  );
}
