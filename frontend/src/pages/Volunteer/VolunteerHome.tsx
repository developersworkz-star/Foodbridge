import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LocationSetter } from "@/components/LocationSetter";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { db } from "@/services/firebase";

const DAYS = [["mon", "Mon"], ["tue", "Tue"], ["wed", "Wed"], ["thu", "Thu"], ["fri", "Fri"], ["sat", "Sat"], ["sun", "Sun"]] as const;
const VEHICLES = [["", "Not specified"], ["walk", "On foot"], ["bicycle", "Bicycle"], ["motorbike", "Motorbike / scooter"], ["car", "Car"]] as const;

export default function VolunteerHome() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState<string[]>([]);
  const [area, setArea] = useState("");
  const [vehicle, setVehicle] = useState("");

  useEffect(() => {
    if (!db || !user) { setLoading(false); return; }
    getDoc(doc(db, "volunteers", user.uid)).then((s) => {
      const d = s.data() ?? {};
      setDays(d.availability ?? []); setArea(d.service_area ?? ""); setVehicle(d.vehicle ?? "");
    }).catch(() => toast.error("Couldn't load your details.")).finally(() => setLoading(false));
  }, [user]);

  const save = async () => {
    if (!db || !user) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, "volunteers", user.uid), { availability: days, service_area: area.trim(), vehicle, updated_at: serverTimestamp() });
      toast.success("Availability saved.");
    } catch { toast.error("Couldn't save. Try again."); } finally { setBusy(false); }
  };

  if (loading) return <Skeleton className="h-80" />;
  return (
    <>
      <PageHeader title="My availability" sub="Tell us when and where you can help with pickups. Your pickups are on the Pickups tab." />
      <div className="space-y-5 rounded-2xl border border-line bg-surface p-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Days you're usually free</legend>
          <div className="flex flex-wrap gap-2">
            {DAYS.map(([id, label]) => (
              <label key={id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-line px-3.5 py-2 text-sm font-medium has-[:checked]:border-brand has-[:checked]:bg-brand/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent">
                <input type="checkbox" className="accent-[#166534]" checked={days.includes(id)} onChange={(e) => setDays((d) => e.target.checked ? [...d, id] : d.filter((x) => x !== id))} />{label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Area you can cover" htmlFor="area" hint="Neighbourhood or city, e.g. Benz Circle, Vijayawada"><Input id="area" maxLength={100} value={area} onChange={(e) => setArea(e.target.value)} /></Field>
          <Field label="How you travel" htmlFor="veh"><Select id="veh" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>{VEHICLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        </div>
        <Button onClick={save} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />}Save availability</Button>
      </div>
      <LocationSetter role="volunteer" title="Where you're based" help="Open pickups are sorted by distance from here, and you're notified about pickups within 15 km on the days you're free." />
    </>
  );
}
