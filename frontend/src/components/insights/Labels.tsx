import type { ModelStatusEntry } from "@/types";

const TONE = { synthetic: "bg-warn/15 text-warn", mixed: "bg-brand/10 text-brand", real: "bg-brand/10 text-brand" } as const;
const TEXT = { synthetic: "Trained on synthetic data", mixed: "Synthetic + real data", real: "Trained on real data" } as const;

/** Every AI number in the product carries this, so nobody mistakes a development model for proven performance. */
export function DataBasisBadge({ basis }: { basis?: string }) {
  const b = (basis === "mixed" || basis === "real" ? basis : "synthetic") as keyof typeof TONE;
  return <span className={`inline-flex rounded-lg px-2 py-1 text-[11px] font-bold ${TONE[b]}`}>{TEXT[b]}</span>;
}

export const Pill = ({ children, tone = "gray" }: { children: React.ReactNode; tone?: "green" | "amber" | "red" | "gray" }) => {
  const t = { green: "bg-brand/10 text-brand", amber: "bg-warn/15 text-warn", red: "bg-danger/10 text-danger", gray: "bg-line/70 text-muted" }[tone];
  return <span className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-bold ${t}`}>{children}</span>;
};

export function metricText(m: ModelStatusEntry): string {
  if (m.production_method === "rule_based") return "Live score is rule-based (not machine learning)";
  const mae = m.test_metrics?.mae;
  const unit = m.name === "surplus" ? "meals" : "servings/day";
  return mae != null ? `Typical error ${mae} ${unit} on held-out test data` : "No test metrics";
}
