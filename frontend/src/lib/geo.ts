import type { LatLng } from "@/types";

export const haversineKm = (a: LatLng, b: LatLng): number => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
};

export interface Place extends LatLng { label: string }

/**
 * Nominatim (OpenStreetMap) geocoding. Their usage policy allows at most 1 request/second and forbids
 * autocomplete-style use, so: calls only happen on an explicit user action, are spaced 1.1 s apart,
 * and results are cached for the session. Browsers send a Referer, which identifies the app.
 */
let last = 0;
let chain: Promise<unknown> = Promise.resolve();

/** "Trendset Mall, Benz Circle, Vijayawada" -> itself, then "Benz Circle, Vijayawada" (a shop or mall name often isn't mapped). */
export function fallbackQueries(raw: string): string[] {
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  const out = [parts.join(", ")];
  for (let i = 1; parts.length - i >= 2; i++) out.push(parts.slice(i).join(", "));
  return out;
}

export async function geocode(query: string): Promise<Place | null> {
  const q = query.trim();
  if (q.length < 4) return null;
  const key = `fb-geo:${q.toLowerCase()}`;
  try { const hit = sessionStorage.getItem(key); if (hit) return JSON.parse(hit) as Place; } catch { /* no cache */ }

  const search = async (text: string): Promise<Place | null> => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(text)}`);
    if (!res.ok) throw new Error("The map search service is busy. Try again in a moment.");
    const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
    return rows.length ? { lat: parseFloat(rows[0].lat), lng: parseFloat(rows[0].lon), label: rows[0].display_name } : null;
  };
  const run = async (): Promise<Place | null> => {
    const tries = fallbackQueries(q);
    for (let i = 0; i < tries.length; i++) {
      const hit = await search(tries[i]);
      if (hit) return i === 0 ? hit : { ...hit, label: `Closest match found for "${tries[i]}": ${hit.label}` };
    }
    return null;
  };
  const p = chain.then(run, run);
  chain = p.catch(() => undefined);
  const place = await p;
  if (place) { try { sessionStorage.setItem(key, JSON.stringify(place)); } catch { /* ignore */ } }
  return place;
}

export interface RouteResult { km: number; minutes: number; path: [number, number][] }

/** OSRM public demo server: fine for light MVP use; self-host or switch provider before heavy traffic. */
export async function routeBetween(a: LatLng, b: LatLng): Promise<RouteResult> {
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
  let res: Response;
  try { res = await fetch(url); } catch { throw new Error("Couldn't reach the route service. Check your connection."); }
  if (!res.ok) throw new Error("The route service is unavailable right now.");
  const data = (await res.json()) as { routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
  const r = data.routes?.[0];
  if (!r) throw new Error("No driving route was found between those points.");
  return { km: r.distance / 1000, minutes: r.duration / 60, path: r.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]) };
}

export function getBrowserLocation(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Your browser can't share your location."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error("Couldn't get your location. Allow location access, or search for a place instead.")),
      { timeout: 10000, maximumAge: 300000 },
    );
  });
}

export const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.max(1, Math.round(m))} min`);
