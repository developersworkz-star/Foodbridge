import { useNow } from "@/hooks/useNow";
import { formatRemaining } from "@/lib/utils";

/** Live expiry countdown. Amber under 3 hours, grey once expired. */
export function Countdown({ expiry, className = "" }: { expiry: Date | null; className?: string }) {
  const now = useNow(30000);
  if (!expiry) return null;
  const left = expiry.getTime() - now;
  const tone = left <= 0 ? "bg-line/70 text-muted" : left < 3 * 3600_000 ? "bg-warn/15 text-warn" : "bg-brand/10 text-brand";
  return (
    <span className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${tone} ${className}`}>
      {left <= 0 ? "Expired" : `${formatRemaining(left)} left`}
    </span>
  );
}
