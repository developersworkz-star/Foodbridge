import { doc, onSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { toMillis } from "@/lib/time";
import { db } from "@/services/firebase";

export interface TrackingEvent { status: string; at: unknown; by: string; action?: string }

/** Live status history for one pickup (delivery_tracking/{id}); readable only by its participants. */
export function useTracking(id: string, enabled = true) {
  const [events, setEvents] = useState<TrackingEvent[]>([]);
  useEffect(() => {
    if (!db || !enabled) return;
    return onSnapshot(doc(db, "delivery_tracking", id), (s) => {
      const list = ((s.data()?.events as TrackingEvent[]) ?? []).slice().sort((a, b) => toMillis(a.at) - toMillis(b.at));
      setEvents(list);
    }, () => setEvents([]));
  }, [id, enabled]);
  return events;
}
