import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  green: "bg-brand/10 text-brand", amber: "bg-warn/15 text-warn", red: "bg-danger/10 text-danger", gray: "bg-line/70 text-muted",
};
const STATUS: Record<string, [string, string]> = {
  available: ["Available", "green"], reserved: ["Fully reserved", "amber"], expired: ["Expired", "gray"],
  cancelled: ["Cancelled", "gray"], removed: ["Removed by admin", "red"], completed: ["Completed", "green"],
  pending: ["Waiting for donor", "amber"], accepted: ["Approved", "green"], rejected: ["Declined", "red"],
};

export function StatusBadge({ status }: { status: string }) {
  const [label, tone] = STATUS[status] ?? [status, "gray"];
  return <span className={cn("inline-flex rounded-lg px-2.5 py-1 text-xs font-bold", TONES[tone])}>{label}</span>;
}
