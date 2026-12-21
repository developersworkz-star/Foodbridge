import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { Crosshair, Loader2, Route as RouteIcon, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ListingCard } from "@/components/listings/ListingCard";
import { ListingDialog } from "@/components/listings/ListingDialog";
import { FoodMap, type MapPin } from "@/components/map/FoodMap";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { CATEGORIES, rupees } from "@/lib/food";
import { formatMinutes, geocode, getBrowserLocation, haversineKm, routeBetween } from "@/lib/geo";
import { ApiError, api } from "@/services/api";
import { db } from "@/services/firebase";
import type { LatLng, Listing } from "@/types";

interface Org { id: string; name: string; type?: string; lat: number; lng: number }
interface RouteInfo { path: [number, number][]; km: number; minutes: number; to: string }
const INDIA: LatLng = { lat: 20.5937, lng: 78.9629 };

async function loadOrgs(coll: "ngos" | "businesses"): Promise<Org[]> {
  if (!db) return [];
  const snap = await getDocs(query(collection(db, coll), where("verification_status", "==", "approved"), limit(200)));
  return snap.docs.flatMap((d) => {
    const x = d.data();
    return x.geo_public ? [{ id: d.id, name: x.name as string, type: x.type as string | undefined, lat: x.geo_public.lat as number, lng: x.geo_public.lng as number }] : [];
  });
}

export default function FoodMapPage({ mode }: { mode: "ngo" | "consumer" }) {
  const [me, setMe] = useState<(LatLng & { label: string }) | null>(null);
  const [search, setSearch] = useState("");
  const [radius, setRadius] = useState(10);
  const [category, setCategory] = useState("");
  const [show, setShow] = useState({ listings: true, ngos: mode === "ngo", donors: true });
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [ngos, setNgos] = useState<Org[]>([]);
  const [donors, setDonors] = useState<Org[]>([]);
  const [open, setOpen] = useState<Listing | null>(null);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [busy, setBusy] = useState<"search" | "gps" | "route" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {   // public organisation pins (coarse locations only)
    loadOrgs("businesses").then(setDonors).catch(() => undefined);
    if (mode === "ngo") loadOrgs("ngos").then(setNgos).catch(() => undefined);
  }, [mode]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setError(null);
      try {
        setListings(await api.browseListings({
          category: category || undefined, lat: me?.lat, lng: me?.lng, max_km: me ? radius : undefined, sort: me ? "distance" : undefined,
        }));
      } catch (e) { setError(e instanceof ApiError ? e.message : "Couldn't load listings."); setListings([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [category, me, radius]);

  const findPlace = async () => {
    setBusy("search"); setRoute(null);
    try {
      const p = await geocode(search);
      if (p) setMe(p); else toast.error("Couldn't find that place. Try adding the city.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Search failed."); } finally { setBusy(null); }
  };
  const useGps = async () => {
    setBusy("gps"); setRoute(null);
    try { setMe({ ...(await getBrowserLocation()), label: "Your location" }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't get your location."); } finally { setBusy(null); }
  };
  const estimate = async (l: Listing) => {
    if (!me || l.lat == null || l.lng == null) return toast.info("Search for a place or use your location first.");
    setBusy("route");
    try { const r = await routeBetween(me, { lat: l.lat, lng: l.lng }); setRoute({ ...r, to: l.name }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No route available."); } finally { setBusy(null); }
  };

  const within = (o: Org) => !me || haversineKm(me, o) <= radius;
  const pins = useMemo<MapPin[]>(() => {
    const out: MapPin[] = [];
    if (me) out.push({ id: "me", lat: me.lat, lng: me.lng, kind: "me", title: "You", subtitle: me.label });
    if (show.listings) {
      (listings ?? []).forEach((l) => {
        if (l.lat == null || l.lng == null) return;
        out.push({
          id: l.id, lat: l.lat, lng: l.lng, kind: "listing", title: l.name,
          popup: (
            <div className="min-w-[180px] space-y-1">
              <p className="font-bold">{l.name}</p>
              <p className="text-xs">{l.donor_name}{l.distance_km != null ? ` · ~${l.distance_km} km` : ""}</p>
              <p className="text-xs">{l.servings_left} servings · {l.price_per_serving_inr > 0 ? `${rupees(l.price_per_serving_inr)}/serving` : "Free"}</p>
              <div className="flex gap-2 pt-1">
                <button className="rounded-md bg-[#166534] px-2 py-1 text-xs font-semibold text-white" onClick={() => setOpen(l)}>Details</button>
                <button className="rounded-md border border-gray-300 px-2 py-1 text-xs font-semibold" onClick={() => estimate(l)}>Route estimate</button>
              </div>
            </div>
          ),
        });
      });
    }
    if (show.ngos) ngos.filter(within).forEach((o) => out.push({ id: o.id, lat: o.lat, lng: o.lng, kind: "ngo", title: o.name, subtitle: "NGO / charity" }));
    if (show.donors) donors.filter(within).forEach((o) => out.push({ id: o.id, lat: o.lat, lng: o.lng, kind: "donor", title: o.name, subtitle: "Food donor" }));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, radius, show, listings, ngos, donors]);

  const center = me ?? INDIA;
  const fit = route?.path;

  return (
    <>
      <PageHeader title="Food map" sub="Listings, donors and NGOs near you. Locations are rounded to about 1 km; exact addresses are shared after approval." />
      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_auto]">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <Input aria-label="Search for a place" placeholder="Search a place, e.g. Benz Circle, Vijayawada" value={search} onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && search.trim().length >= 4) void findPlace(); }} className="pl-10" />
          </div>
          <Button variant="outline" onClick={findPlace} disabled={busy !== null || search.trim().length < 4}>{busy === "search" && <Loader2 size={16} className="animate-spin" />}Search</Button>
          <Button variant="ghost" onClick={useGps} disabled={busy !== null} aria-label="Use my location">{busy === "gps" ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={18} />}</Button>
        </div>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="lg:w-52">
          <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <label className="flex items-center gap-3">Within <strong className="w-14 tabular-nums">{radius} km</strong>
          <input type="range" min={1} max={50} value={radius} onChange={(e) => setRadius(+e.target.value)} className="w-36 accent-[#166534]" disabled={!me} aria-label="Distance filter" />
        </label>
        {([["listings", "Food", "#166534"], ...(mode === "ngo" ? [["ngos", "NGOs", "#2563EB"]] : []), ["donors", "Donors", "#F59E0B"]] as [keyof typeof show, string, string][]).map(([k, label, color]) => (
          <label key={k} className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={show[k]} onChange={(e) => setShow((s) => ({ ...s, [k]: e.target.checked }))} className="accent-[#166534]" />
            <span className="h-3 w-3 rounded-full" style={{ background: color }} aria-hidden />{label}
          </label>
        ))}
        {!me && <span className="text-xs text-muted">Search a place or use your location to filter by distance.</span>}
      </div>

      <FoodMap pins={pins} center={center} zoom={me ? 12 : 5} radiusKm={me ? radius : null} route={route?.path} fit={fit} height={440} />

      {route && (
        <p className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-surface p-3 text-sm">
          <RouteIcon size={16} className="text-brand" aria-hidden />
          To <strong>{route.to}</strong>: about <strong>{route.km.toFixed(1)} km</strong>, <strong>{formatMinutes(route.minutes)}</strong> by car.
          <span className="text-xs text-muted">Estimate to a point rounded to ~1 km. Exact directions are available after approval.</span>
          <button onClick={() => setRoute(null)} className="ml-auto text-xs font-semibold text-brand hover:underline">Clear</button>
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p>}

      <h2 className="mb-3 mt-8 text-xl font-bold">{listings === null ? "Loading…" : `${listings.length} listing${listings.length !== 1 ? "s" : ""}${me ? ` within ${radius} km` : ""}`}</h2>
      {listings && listings.some((l) => l.lat == null) && <p className="mb-3 text-xs text-muted">Listings without a map location appear in the list only.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{(listings ?? []).map((l) => <ListingCard key={l.id} listing={l} onOpen={() => setOpen(l)} />)}</div>
      <ListingDialog listing={open} mode={mode} onClose={() => setOpen(null)} onRequested={() => setCategory((c) => c)} />
    </>
  );
}
