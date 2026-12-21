import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import { toMillis } from "@/lib/time";
import { db } from "@/services/firebase";

/**
 * Live list of documents where `field == uid` (equality filters only, so no composite index is needed;
 * newest-first sorting happens here). Firestore rules enforce that you can only query your own rows.
 */
export function useOwnedCollection<T extends { created_at?: unknown }>(
  coll: string, field: string, uid?: string, op: "==" | "array-contains" = "==",
) {
  const [data, setData] = useState<(T & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!db || !uid) { setLoading(false); return; }
    setLoading(true);
    return onSnapshot(
      query(collection(db, coll), where(field, op, uid)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T & { id: string });
        rows.sort((a, b) => toMillis(b.created_at) - toMillis(a.created_at));
        setData(rows); setError(null); setLoading(false);
      },
      () => { setError("Couldn't load your data. Check your connection and refresh."); setLoading(false); },
    );
  }, [coll, field, uid, op]);

  return { data, loading, error };
}
