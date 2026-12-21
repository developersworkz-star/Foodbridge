import { RefreshCw, Search, Utensils } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorState } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { CATEGORIES } from "@/lib/food";
import { ApiError, api } from "@/services/api";
import type { Listing } from "@/types";
import { ListingCard } from "./ListingCard";
import { ListingDialog } from "./ListingDialog";

export function ListingBrowser({ mode }: { mode: "ngo" | "consumer" }) {
  const [view, setView] = useState<"recommended" | "all">(mode === "ngo" ? "recommended" : "all");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState<"" | "free" | "discounted">("");
  const [maxPrice, setMaxPrice] = useState("");
  const [items, setItems] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Listing | null>(null);
  const recommended = mode === "ngo" && view === "recommended";

  const load = useCallback(async () => {
    setError(null);
    try {
      if (recommended) {   // the ranked list comes from the server; filters are applied here
        const rows = await api.recommendedListings();
        const needle = q.trim().toLowerCase();
        setItems(rows.filter((l) =>
          (!category || l.category === category) &&
          (price !== "free" || l.price_per_serving_inr === 0) &&
          (price !== "discounted" || l.price_per_serving_inr > 0) &&
          (!needle || `${l.name} ${l.donor_name}`.toLowerCase().includes(needle))));
      } else {
        setItems(await api.browseListings({
          q: q.trim() || undefined, category: category || undefined,
          free_only: mode === "ngo" && price === "free", discounted_only: mode === "ngo" && price === "discounted",
          max_price: maxPrice || undefined,
        }));
      }
    } catch (e) { setError(e instanceof ApiError ? e.message : "Couldn't load listings."); setItems([]); }
  }, [q, category, price, maxPrice, mode, recommended]);

  useEffect(() => { const t = setTimeout(load, 350); return () => clearTimeout(t); }, [load]);   // debounce typing

  return (
    <>
      {mode === "ngo" && (
        <div className="mb-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Listing view">
          {([["recommended", "Recommended for you"], ["all", "All food"]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={view === id} onClick={() => { setItems(null); setView(id); }}
              className={`rounded-xl px-4 py-2 text-sm font-semibold ${view === id ? "bg-brand text-brand-fg" : "border border-line hover:border-brand/50"}`}>{label}</button>
          ))}
          <Link to="/app/ngo/map" className="ml-auto text-sm font-semibold text-brand hover:underline">View on map</Link>
        </div>
      )}
      {recommended && (
        <p className="mb-4 rounded-xl bg-surface p-3 text-xs text-muted">
          Ranked by a transparent score: distance 30%, food fit 25%, capacity 20%, pickup hours 15%, reliability 10%. It isn't a trained ML model.
          For better matches, add your location, food preferences and pickup hours in <Link to="/app/ngo/profile" className="font-semibold text-brand hover:underline">Organisation</Link>.
        </p>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <Input aria-label="Search food" placeholder="Search food or donor" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" />
        </div>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
        {mode === "ngo"
          ? <Select aria-label="Price" value={price} onChange={(e) => setPrice(e.target.value as typeof price)}>
              <option value="">Free and discounted</option><option value="free">Free only</option><option value="discounted">Discounted only</option>
            </Select>
          : <Input aria-label="Maximum price per serving" type="number" min={0} placeholder="Max ₹/serving" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="sm:w-40" />}
        <button onClick={load} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:border-brand/50"><RefreshCw size={16} aria-hidden />Refresh</button>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {items === null && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}</div>}
      {items && !error && items.length === 0 && (
        <EmptyState icon={Utensils} title="No food matches right now"
          body="Listings appear here as donors post them. Try clearing filters, or check back soon." />
      )}
      {items && items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((l) => <ListingCard key={l.id} listing={l} onOpen={() => setOpen(l)} />)}
        </div>
      )}
      <ListingDialog listing={open} mode={mode} onClose={() => setOpen(null)} onRequested={load} />
    </>
  );
}
