import { useEffect, useState } from "react";
import { DEMO_STATS } from "@/data/demo";
import { api } from "@/services/api";

export interface StatsView {
  kg_rescued: number; meals_supported: number; donations: number; active_donors: number; active_ngos: number;
  isDemo: boolean; loading: boolean;
}

/** Real totals when the backend has any; otherwise clearly-flagged demo figures. */
export function usePublicStats(): StatsView {
  const [state, setState] = useState<StatsView>({ ...DEMO_STATS, isDemo: true, loading: true });
  useEffect(() => {
    let alive = true;
    api.publicStats()
      .then((s) => { if (alive) setState(s.donations > 0 ? { ...s, isDemo: false, loading: false } : { ...DEMO_STATS, isDemo: true, loading: false }); })
      .catch(() => { if (alive) setState({ ...DEMO_STATS, isDemo: true, loading: false }); });
    return () => { alive = false; };
  }, []);
  return state;
}
