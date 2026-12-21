import { useEffect, useState } from "react";
import { api } from "@/services/api";
import type { ModelStatusEntry } from "@/types";
import { DataBasisBadge, Pill, metricText } from "./Labels";

const NAMES: Record<string, string> = { surplus: "Surplus forecast", demand: "Demand forecast", waste_risk: "Waste-risk score" };

export function ModelStatusPanel() {
  const [models, setModels] = useState<ModelStatusEntry[] | null>(null);
  useEffect(() => { api.modelStatus().then((r) => setModels(r.models)).catch(() => setModels([])); }, []);
  if (!models || models.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold">How these predictions are made</h2>
      <p className="mt-1 text-sm text-muted">What each model is, what it learned from and how it scored on data it hadn't seen.</p>
      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
        {models.map((m) => (
          <li key={m.name} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
            <div><p className="font-bold">{NAMES[m.name] ?? m.name} {m.active_version && <span className="font-normal text-muted">{m.active_version}</span>}</p><p className="text-xs text-muted">{metricText(m)}</p>
              {m.note && <p className="mt-1 max-w-xl text-xs text-muted">{m.note}</p>}</div>
            <div className="flex flex-wrap items-center gap-2">
              {m.status === "needs_retrain" || m.status === "not_trained" ? <Pill tone="red">needs training</Pill> : m.production_method === "rule_based" ? <Pill>rule-based</Pill> : <Pill tone="green">ready</Pill>}
              <DataBasisBadge basis={m.data_basis} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
