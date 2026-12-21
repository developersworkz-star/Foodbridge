import { useMemo, type ReactNode } from "react";
import { BarChart3, BellRing, Brain, Leaf, MapPinned, PackageCheck, ShieldCheck, Timer, Users, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DEMO_LISTINGS, DEMO_TESTIMONIALS } from "@/data/demo";
import { usePublicStats } from "@/hooks/usePublicStats";
import { useNow } from "@/hooks/useNow";
import { formatRemaining } from "@/lib/utils";

const Heading = ({ title, sub }: { title: string; sub?: string }) => (
  <div className="max-w-2xl">
    <h2 className="text-3xl font-extrabold sm:text-4xl">{title}</h2>
    {sub && <p className="mt-3 text-muted">{sub}</p>}
  </div>
);
const Section = ({ id, children, tint }: { id?: string; children: ReactNode; tint?: boolean }) => (
  <section id={id} className={`scroll-mt-16 py-20 ${tint ? "border-y border-line bg-surface/60" : ""}`}>
    <div className="mx-auto max-w-6xl px-5">{children}</div>
  </section>
);
const Tag = ({ children }: { children: ReactNode }) => (
  <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-muted">{children}</span>
);

/* ---------- impact numbers ---------- */
export function StatsBand() {
  const s = usePublicStats();
  const items = [
    [s.kg_rescued.toLocaleString("en-IN"), "kg of food rescued"],
    [s.meals_supported.toLocaleString("en-IN"), "meals supported"],
    [s.donations.toLocaleString("en-IN"), "completed donations"],
    [String(s.active_ngos), "verified NGOs"],
  ];
  return (
    <section aria-label="Platform impact" className="border-y border-line bg-brand text-brand-fg">
      <div className="mx-auto max-w-6xl px-5 py-10">
        <dl className="grid grid-cols-2 gap-6 md:grid-cols-4">
          {items.map(([n, l]) => (
            <div key={l}><dd className="font-display text-3xl font-extrabold tabular-nums sm:text-4xl">{s.loading ? "…" : n}</dd><dt className="mt-1 text-sm opacity-80">{l}</dt></div>
          ))}
        </dl>
        <p className="mt-6 text-xs opacity-75">
          {s.isDemo ? "Demo figures. Real totals replace these automatically once donations are completed on the platform." : "Live totals from completed donations on FoodBridge."}
        </p>
      </div>
    </section>
  );
}

/* ---------- how it works (a genuine sequence) ---------- */
const STEPS = [
  ["List", "A donor posts what's left: quantity, servings, expiry time, storage and allergens."],
  ["Match", "Nearby NGOs are ranked by distance, category, capacity and past reliability, with the reason shown."],
  ["Collect", "The donor approves a request. A volunteer accepts the pickup and follows the route."],
  ["Confirm", "Pickup and delivery are confirmed on both ends, and the impact count updates."],
];
export function HowItWorks() {
  return (
    <Section id="how">
      <Heading title="From surplus to a served meal in four steps" />
      <ol className="mt-12 grid gap-x-8 gap-y-10 md:grid-cols-4">
        {STEPS.map(([t, d], i) => (
          <li key={t} className="relative border-t-2 border-brand pt-4">
            <span className="font-display text-sm font-bold text-brand">Step {i + 1}</span>
            <h3 className="mt-1 text-xl font-bold">{t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{d}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ---------- features (honest status tags) ---------- */
const FEATURES: { icon: LucideIcon; title: string; body: string; status: "Live" | "Early" | "In development" }[] = [
  { icon: ShieldCheck, title: "Verified accounts and roles", body: "Donors and NGOs are reviewed by an admin. Roles are enforced on the server, not just in the interface.", status: "Live" },
  { icon: Timer, title: "Listings with a real expiry clock", body: "Expired food can't be requested. Donors stay responsible for food-safety handling, and the app never certifies food as safe.", status: "Live" },
  { icon: Users, title: "Explainable NGO matching", body: "A weighted score of distance, category, capacity, pickup availability and reliability, with a plain-language reason.", status: "Live" },
  { icon: MapPinned, title: "Map and routes", body: "OpenStreetMap listings, filters and route estimates. Exact addresses stay hidden until a request is approved.", status: "Live" },
  { icon: Brain, title: "Surplus and demand forecasts", body: "Forecasts of leftover food and local demand. Early: trained on synthetic data until real records accumulate, and every result says so. The waste-risk score is rule-based.", status: "Early" },
  { icon: BellRing, title: "Pickup and expiry alerts", body: "Push and in-app notifications for requests, assignments and food about to expire.", status: "Live" },
  { icon: BarChart3, title: "Impact dashboards", body: "Kilograms, meals, pickups and trends for donors, NGOs and admins, computed from confirmed donations.", status: "Live" },
];
export function Features() {
  return (
    <Section tint>
      <Heading title="Built around the clock, not around a feed" sub="What's live today is marked. The rest is being built phase by phase." />
      <ul className="mt-12 grid gap-x-12 gap-y-9 md:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f.title} className="flex gap-4">
            <f.icon size={22} className="mt-1 shrink-0 text-brand" aria-hidden />
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold">{f.title} <Tag>{f.status}</Tag></h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ---------- food showcase (demo) ---------- */
export function FoodShowcase() {
  const now = useNow(30000);
  const start = useMemoStart();
  return (
    <Section id="food">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Heading title="Food waiting to be claimed" sub="These three are demo listings showing what a listing looks like. Live listings appear for signed-in users once donors start posting." />
        <Button asChild variant="outline"><Link to="/register">Create an account to browse</Link></Button>
      </div>
      <div className="mt-10 divide-y divide-line rounded-2xl border border-line bg-surface">
        {DEMO_LISTINGS.map((l) => {
          const left = l.minutesLeft * 60000 - (now - start);
          const urgent = left < 3600000 * 3;
          return (
            <article key={l.id} className="grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
              <div>
                <h3 className="text-lg font-bold">{l.name} <span className="ml-1 text-sm font-medium text-muted">{l.servings} servings</span></h3>
                <p className="mt-0.5 text-sm text-muted">{l.donor} · {l.category} · {l.distanceKm} km away</p>
                <p className="mt-2 text-sm">{l.note}</p>
              </div>
              <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-1.5">
                <span className={`rounded-lg px-2.5 py-1 text-sm font-bold ${urgent ? "bg-warn/15 text-warn" : "bg-brand/10 text-brand"}`}>{formatRemaining(left)} left</span>
                <span className="text-sm font-semibold">{l.price}</span>
                <Tag>Demo</Tag>
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
const useMemoStart = () => useMemo(() => Date.now(), []);

/* ---------- onboarding ---------- */
const JOIN = [
  ["Donate surplus", "Restaurants, bakeries, hotels, supermarkets and event teams. List in a minute, track every pickup.", "Register as a donor"],
  ["Receive food", "NGOs and community kitchens. Set your categories and capacity, and get matched donations.", "Register your NGO"],
  ["Deliver food", "Volunteers pick up short, nearby routes whenever you're free.", "Become a volunteer"],
  ["Buy discounted food", "Reserve surplus at a lower price and collect it nearby.", "Create a consumer account"],
] as const;
export function Join() {
  return (
    <Section id="join" tint>
      <Heading title="Pick your part" />
      <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2">
        {JOIN.map(([t, d, cta]) => (
          <div key={t} className="flex flex-col items-start bg-surface p-6">
            <h3 className="text-xl font-bold">{t}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{d}</p>
            <Button asChild variant="outline" size="sm" className="mt-5"><Link to="/register">{cta}</Link></Button>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------- sustainability ---------- */
export function Impact() {
  return (
    <Section>
      <div className="grid items-start gap-10 md:grid-cols-[1fr_1fr]">
        <Heading title="Impact you can check" sub="Kilograms and meals are counted only from donations where pickup and delivery were both confirmed." />
        <div className="space-y-4 text-sm leading-relaxed text-muted">
          <p className="flex gap-3"><PackageCheck size={20} className="shrink-0 text-brand" aria-hidden /> Totals come from recorded donations, shown to donors, NGOs and admins on their dashboards.</p>
          <p className="flex gap-3"><Leaf size={20} className="shrink-0 text-brand" aria-hidden /> Environmental figures such as food waste prevented are estimates based on stated assumptions. They are not independently verified measurements.</p>
        </div>
      </div>
    </Section>
  );
}

/* ---------- testimonials (demo) ---------- */
export function Testimonials() {
  return (
    <Section tint>
      <Heading title="What we're designing for" sub="Placeholder quotes written as design targets. They are not real customers." />
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {DEMO_TESTIMONIALS.map((t) => (
          <figure key={t.who} className="border-l-2 border-accent pl-5">
            <blockquote className="text-[17px] leading-relaxed">“{t.quote}”</blockquote>
            <figcaption className="mt-3 text-sm text-muted">{t.who} <Tag>Demo</Tag></figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}

/* ---------- FAQ ---------- */
const FAQ = [
  ["Is the food guaranteed safe?", "No. FoodBridge never certifies food as safe. Donors are responsible for preparing, storing and describing food correctly, and each listing shows prep time, expiry, storage and allergen details."],
  ["Does it cost anything?", "Creating an account is free. Listings can be donations or discounted sales set by the donor."],
  ["Who can see my address?", "The public map shows an approximate location. Exact pickup details are shared only with the other party after a request is approved."],
  ["Why do donors and NGOs need verification?", "An admin reviews organisations before they can post or request food, to reduce misuse."],
  ["Are the AI features real?", "The forecasts run real trained models with held-out evaluation, but today they're trained on synthetic data and are labelled that way. They improve as restaurants record real numbers. NGO matching and the waste-risk score are transparent rule-based scores, never described as machine learning."],
];
export function Faq() {
  return (
    <Section id="faq">
      <Heading title="Questions" />
      <div className="mt-8 max-w-3xl divide-y divide-line border-y border-line">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
              {q}<span className="text-xl text-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
            </summary>
            <p className="mt-2 max-w-2xl text-muted">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
