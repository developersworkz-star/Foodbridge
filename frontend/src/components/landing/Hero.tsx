import { motion, useReducedMotion } from "framer-motion";
import { Clock, MapPin, Utensils } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/useNow";

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

const MATCH = [
  { label: "Distance", pct: 92, note: "2.4 km away" },
  { label: "Accepts cooked meals", pct: 100, note: "Category match" },
  { label: "Capacity", pct: 78, note: "Room for 60 servings" },
  { label: "Pickup window", pct: 85, note: "Volunteer free 6–8 pm" },
];

/** The one memorable thing on the page: a surplus listing counting down while the match is explained. */
function LiveListing() {
  const reduce = useReducedMotion();
  const now = useNow(1000);
  const expiresAt = useMemo(() => Date.now() + (2 * 3600 + 47 * 60) * 1000, []);
  const left = expiresAt - now;
  const urgent = left < 3600 * 1000;

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_0_rgb(var(--line)),0_24px_48px_-28px_rgba(22,101,52,0.35)] sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-muted">Demo listing, not real food</p>
          <h3 className="mt-1 text-xl font-bold">Vegetable biryani, 40 servings</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Utensils size={14} aria-hidden /> Demo Spice Kitchen · cooked at 5:10 pm</p>
        </div>
        <div className={`shrink-0 rounded-xl px-3 py-2 text-right ${urgent ? "bg-warn/15 text-warn" : "bg-brand/10 text-brand"}`}>
          <p className="flex items-center justify-end gap-1 text-[11px] font-semibold"><Clock size={12} aria-hidden /> Expires in</p>
          <p className="font-display text-xl font-extrabold tabular-nums" aria-live="off">{clock(left)}</p>
        </div>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <p className="text-sm font-semibold">Best match: Demo Annapurna Trust</p>
        <ul className="mt-3 space-y-2.5">
          {MATCH.map((m, i) => (
            <li key={m.label}>
              <div className="flex justify-between text-xs"><span className="font-medium">{m.label}</span><span className="text-muted">{m.note}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                <motion.div className="h-full rounded-full bg-accent" initial={{ width: reduce ? `${m.pct}%` : 0 }}
                  animate={{ width: `${m.pct}%` }} transition={{ duration: 0.9, delay: 0.3 + i * 0.12, ease: "easeOut" }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex gap-2 rounded-xl bg-bg p-3 text-sm text-muted">
          <MapPin size={16} className="mt-0.5 shrink-0 text-brand" aria-hidden />
          Recommended because this NGO is nearby, accepts this food category and has room for the full quantity.
        </p>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20">
      <div>
        <h1 className="text-[2.75rem] font-extrabold leading-[1.02] sm:text-6xl lg:text-[4.25rem]">
          One Meal Saved.<br />One Less Waste.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted">
          Restaurants, bakeries and supermarkets list food they can't sell. Nearby NGOs, volunteers and neighbours
          claim it before it expires. Every listing has a clock, and every match has a reason.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg"><Link to="/register">Donate surplus food</Link></Button>
          <Button asChild size="lg" variant="outline"><a href="#food">Find available food</a></Button>
        </div>
      </div>
      <LiveListing />
    </section>
  );
}
