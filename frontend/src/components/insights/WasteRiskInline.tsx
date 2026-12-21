import { Loader2, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/services/api";
import type { WasteRisk } from "@/types";
import { Pill } from "./Labels";

const TONE = { low: "green", medium: "amber", high: "red" } as const;

export function WasteRiskInline({ listingId }: { listingId: string }) {
  const [risk, setRisk] = useState<WasteRisk | null>(null);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    try { setRisk(await api.predictWasteRisk(listingId)); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't check the risk."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-2 w-full">
      <Button size="sm" variant="ghost" onClick={check} disabled={busy}>{busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldAlert size={14} />}{risk ? "Re-check waste risk" : "Check waste risk"}</Button>
      {risk && (
        <div className="mt-2 rounded-xl border border-line bg-bg p-3 text-sm">
          <p className="flex flex-wrap items-center gap-2"><Pill tone={TONE[risk.label]}>{risk.label} risk · {Math.round(risk.score)}/100</Pill><span className="text-xs text-muted">Rule-based score, not machine learning</span></p>
          <p className="mt-2">{risk.explanation}</p>
          <ul className="mt-2 space-y-0.5 text-xs text-muted">{risk.factors.slice(0, 4).map((f) => <li key={f.name}>+{f.points} · {f.detail}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
