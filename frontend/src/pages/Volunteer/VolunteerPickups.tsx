import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { Loader2, MapPin, Phone, Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Countdown } from "@/components/Countdown";
import { PageHeader } from "@/components/layout/PageHeader";
import { FoodMap, type MapPin as Pin } from "@/components/map/FoodMap";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { FULFILMENT_LABEL } from "@/lib/fulfilment";
import { formatMinutes, haversineKm, routeBetween, type RouteResult } from "@/lib/geo";
import { toDate } from "@/lib/time";
import { ApiError, api } from "@/services/api";
import { db } from "@/services/firebase";
import type { Assignment, AssignmentDetails, LatLng } from "@/types";

const errMsg = (e: unknown) => (e instanceof ApiError ? e.message : "Something went wrong. Try again.");
const ACTIVE = ["assigned", "picked_up", "delivered"];

function useOpenAssignments() {
  const [rows, setRows] = useState<Assignment[] | null>(null);
  useEffect(() => {
    if (!db) { setRows([]); return; }
    return onSnapshot(query(collection(db, "pickup_assignments"), where("status", "==", "open")),
      (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Assignment)), () => setRows([]));
  }, []);
  return rows;
}

function ActiveCard({ a }: { a: Assignment }) {
  const [d, setD] = useState<AssignmentDetails | null>(null);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {   // re-load when the status changes so addresses/phones stay current
    let alive = true;
    api.assignmentDetails(a.id).then(async (x) => {
      if (!alive) return;
      setD(x);
      if (x.pickup.geo && x.dropoff?.geo && !route) { try { const r = await routeBetween(x.pickup.geo, x.dropoff.geo); if (alive) setRoute(r); } catch { /* route is optional */ } }
    }).catch((e) => toast.error(errMsg(e)));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id, a.status]);

  const act = async (action: "pickup" | "deliver" | "withdraw", ok: string) => {
    setBusy(action);
    try { await api.assignmentAction(a.id, action); toast.success(ok); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };
  const pins: Pin[] = [];
  if (d?.pickup.geo) pins.push({ id: "p", ...d.pickup.geo, kind: "pickup", title: "Pickup", subtitle: d.pickup.name ?? undefined });
  if (d?.dropoff?.geo) pins.push({ id: "d", ...d.dropoff.geo, kind: "dropoff", title: "Drop-off", subtitle: d.dropoff.name ?? undefined });
  const center: LatLng = pins[0] ?? { lat: 20.59, lng: 78.96 };

  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="text-lg font-bold">{a.listing_name}</h3><p className="text-sm text-muted">{a.servings} servings (~{a.quantity_kg} kg) · {a.donor_name} → {a.requester_name}</p></div>
        <div className="flex items-center gap-2"><Countdown expiry={toDate(a.expiry_time)} /><span className="rounded-lg bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">{FULFILMENT_LABEL[a.status] ?? a.status}</span></div>
      </div>
      {!d && <Skeleton className="mt-4 h-24" />}
      {d && (
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-bg p-3"><p className="text-xs font-bold text-muted">PICK UP FROM</p>
            <p className="mt-1 flex gap-1.5"><MapPin size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden /><span><strong>{d.pickup.address ?? "Address not provided"}</strong>{d.pickup.notes && <><br /><span className="text-muted">{d.pickup.notes}</span></>}</span></p>
            {d.pickup.phone && <p className="mt-1 flex gap-1.5"><Phone size={15} className="shrink-0 text-brand" aria-hidden /><a href={`tel:${d.pickup.phone}`} className="font-semibold text-brand hover:underline">{d.pickup.phone}</a></p>}</div>
          {d.dropoff && <div className="rounded-xl bg-bg p-3"><p className="text-xs font-bold text-muted">DELIVER TO</p>
            <p className="mt-1 flex gap-1.5"><MapPin size={15} className="mt-0.5 shrink-0 text-[#2563EB]" aria-hidden /><span><strong>{d.dropoff.name}</strong><br />{d.dropoff.address ?? "Address not provided"}</span></p>
            {d.dropoff.phone && <p className="mt-1 flex gap-1.5"><Phone size={15} className="shrink-0 text-[#2563EB]" aria-hidden /><a href={`tel:${d.dropoff.phone}`} className="font-semibold text-brand hover:underline">{d.dropoff.phone}</a></p>}</div>}
        </div>
      )}
      {pins.length === 2 && (
        <div className="mt-4 space-y-2">
          <FoodMap pins={pins} center={center} route={route?.path} fit={route?.path ?? pins.map((p) => [p.lat, p.lng] as [number, number])} height={240} />
          {route && <p className="text-xs text-muted">Estimated by road: <strong>{route.km.toFixed(1)} km</strong>, about {formatMinutes(route.minutes)} between pickup and drop-off.</p>}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {a.status === "assigned" && (<>
          <Button disabled={busy !== null} onClick={() => act("pickup", "Pickup confirmed.")}>{busy === "pickup" && <Loader2 size={16} className="animate-spin" />}Confirm pickup</Button>
          <Button variant="outline" disabled={busy !== null} onClick={() => act("withdraw", "You withdrew. The pickup is open again.")}>Withdraw</Button></>)}
        {a.status === "picked_up" && <Button disabled={busy !== null} onClick={() => act("deliver", "Delivery confirmed.")}>{busy === "deliver" && <Loader2 size={16} className="animate-spin" />}Confirm delivery</Button>}
        {a.status === "delivered" && <p className="text-sm text-muted">Delivered. Waiting for the NGO to confirm receipt.</p>}
      </div>
    </article>
  );
}

export default function VolunteerPickups() {
  const { user } = useAuth();
  const mine = useOwnedCollection<Assignment>("pickup_assignments", "participants", user?.uid, "array-contains");
  const open = useOpenAssignments();
  const [home, setHome] = useState<LatLng | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!db || !user) { setHome(null); return; }
    getDoc(doc(db, "volunteers", user.uid)).then((s) => setHome((s.data()?.geo_public as LatLng) ?? null)).catch(() => setHome(null));
  }, [user]);

  const accept = async (id: string) => {
    setBusy(id);
    try { await api.assignmentAction(id, "accept"); toast.success("Accepted! Addresses are shown below."); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(null); }
  };

  const openRows = (open ?? []).map((a) => ({
    a, toPickup: home && a.pickup_geo ? haversineKm(home, a.pickup_geo) : null,
    leg: a.pickup_geo && a.dropoff_geo ? haversineKm(a.pickup_geo, a.dropoff_geo) : null,
  })).sort((x, y) => (x.toPickup ?? 1e9) - (y.toPickup ?? 1e9));
  const active = mine.data.filter((a) => ACTIVE.includes(a.status));
  const past = mine.data.filter((a) => a.status === "completed" || a.status === "cancelled");

  return (
    <>
      <PageHeader title="Pickups" sub="Accept a nearby pickup, collect the food and deliver it to the NGO." />

      {active.length > 0 && (<section className="mb-8"><h2 className="mb-3 text-xl font-bold">My active pickups</h2><div className="space-y-4">{active.map((a) => <ActiveCard key={a.id} a={a} />)}</div></section>)}

      <section>
        <h2 className="mb-1 text-xl font-bold">Open pickups</h2>
        {home === null && <p className="mb-3 text-sm text-muted">Set your location in <Link to="/app/volunteer/availability" className="font-semibold text-brand hover:underline">Availability</Link> to see how far each pickup is.</p>}
        {open === null && <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-28" />)}</div>}
        {open && openRows.length === 0 && <EmptyState icon={Truck} title="No open pickups right now" body="When an NGO needs a volunteer for approved food, it shows up here and you'll be notified if it's near you." />}
        <div className="space-y-3">
          {openRows.map(({ a, toPickup, leg }) => (
            <article key={a.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-4">
              <div className="min-w-0">
                <h3 className="text-lg font-bold">{a.listing_name} <span className="text-sm font-medium text-muted">{a.servings} servings (~{a.quantity_kg} kg)</span></h3>
                <p className="text-sm text-muted">{a.donor_name}{a.pickup_area ? `, ${a.pickup_area}` : ""} → {a.requester_name}</p>
                <p className="mt-1 text-xs text-muted">{toPickup != null ? `Pickup ≈ ${toPickup.toFixed(1)} km from you` : "Distance unknown"}{leg != null ? ` · delivery leg ≈ ${leg.toFixed(1)} km` : ""} (straight line, approximate)</p>
              </div>
              <div className="flex items-center gap-3"><Countdown expiry={toDate(a.expiry_time)} />
                <Button disabled={busy !== null} onClick={() => accept(a.id)}>{busy === a.id && <Loader2 size={16} className="animate-spin" />}Accept</Button></div>
            </article>
          ))}
        </div>
      </section>

      {past.length > 0 && (
        <details className="mt-8"><summary className="cursor-pointer text-lg font-bold">Past pickups ({past.length})</summary>
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface text-sm">
            {past.map((a) => <li key={a.id} className="flex justify-between gap-3 px-4 py-3"><span>{a.listing_name} · {a.servings} servings</span><span className="text-muted">{FULFILMENT_LABEL[a.status]}</span></li>)}
          </ul></details>
      )}
    </>
  );
}
