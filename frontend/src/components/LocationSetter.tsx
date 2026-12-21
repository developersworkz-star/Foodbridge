import { doc, getDoc } from "firebase/firestore";
import { CheckCircle2, Crosshair, Loader2, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FoodMap } from "@/components/map/FoodMap";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useAuth } from "@/context/AuthContext";
import { geocode, getBrowserLocation, type Place } from "@/lib/geo";
import { ApiError, api } from "@/services/api";
import { db } from "@/services/firebase";
import type { LatLng } from "@/types";

const COLL = { donor: "businesses", ngo: "ngos", volunteer: "volunteers" } as const;

/** Find an address on the map and save it. Exact coordinates stay private; only a ~1 km point is public. */
export function LocationSetter({ role, title, help }: { role: "donor" | "ngo" | "volunteer"; title: string; help: string }) {
  const { user } = useAuth();
  const [address, setAddress] = useState("");
  const [found, setFound] = useState<Place | null>(null);
  const [saved, setSaved] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState<"find" | "save" | "gps" | null>(null);

  useEffect(() => {
    if (!db || !user) return;
    const firestore = db;
    getDoc(doc(firestore, COLL[role], user.uid)).then((s) => setSaved((s.data()?.geo_public as LatLng) ?? null)).catch(() => undefined);
    if (role !== "volunteer") {
      getDoc(doc(firestore, COLL[role], user.uid, "private", "details")).then((s) => { if (s.data()?.address) setAddress(s.data()!.address as string); }).catch(() => undefined);
    }
  }, [user, role]);

  const find = async () => {
    setBusy("find");
    try {
      const p = await geocode(address);
      if (!p) toast.error("Couldn't find that address. Add the area and city, e.g. “MG Road, Vijayawada”.");
      setFound(p);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Search failed."); } finally { setBusy(null); }
  };
  const gps = async () => {
    setBusy("gps");
    try { const l = await getBrowserLocation(); setFound({ ...l, label: "Your current location" }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't get your location."); } finally { setBusy(null); }
  };
  const save = async () => {
    if (!found) return;
    setBusy("save");
    try {
      const r = await api.updateLocation({ lat: found.lat, lng: found.lng, ...(role !== "volunteer" && address.trim().length >= 5 ? { address: address.trim() } : {}) });
      setSaved(r.geo_public); setFound(null); toast.success("Location saved.");
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't save the location."); } finally { setBusy(null); }
  };

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-line bg-surface p-5">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold"><MapPin size={18} className="text-brand" aria-hidden />{title}</h2>
        <p className="mt-1 text-sm text-muted">{help}</p>
        {saved && <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-brand"><CheckCircle2 size={16} aria-hidden />Location saved (shown publicly only to about 1 km)</p>}
      </div>
      <Field label={role === "volunteer" ? "Address or area to centre your pickups on" : "Address"} htmlFor={`addr-${role}`}>
        <Input id={`addr-${role}`} value={address} onChange={(e) => { setAddress(e.target.value); setFound(null); }} placeholder="e.g. Benz Circle, Vijayawada" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={find} disabled={busy !== null || address.trim().length < 4}>{busy === "find" && <Loader2 size={16} className="animate-spin" />}Find on map</Button>
        <Button type="button" variant="ghost" onClick={gps} disabled={busy !== null}>{busy === "gps" ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />}Use my current location</Button>
      </div>
      {found && (
        <div className="space-y-3">
          <FoodMap center={found} zoom={15} height={240} pins={[{ id: "found", ...found, kind: "pickup", title: "Here", subtitle: found.label }]} />
          <p className="text-sm text-muted">{found.label}</p>
          <Button type="button" onClick={save} disabled={busy !== null}>{busy === "save" && <Loader2 size={16} className="animate-spin" />}Yes, save this location</Button>
        </div>
      )}
    </section>
  );
}
