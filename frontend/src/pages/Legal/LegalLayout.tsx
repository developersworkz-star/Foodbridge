import { TriangleAlert } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { LEGAL_PLACEHOLDERS_UNSET, LEGAL_UPDATED, TERMS_VERSION } from "@/lib/legal";

export interface LegalSection { id: string; title: string; body: ReactNode }

export function LegalLayout({ title, intro, sections, other }: { title: string; intro: ReactNode; sections: LegalSection[]; other: { to: string; label: string } }) {
  useEffect(() => { document.title = `${title} | FoodBridge`; }, [title]);
  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="text-4xl font-extrabold">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {LEGAL_UPDATED} · version {TERMS_VERSION} · <Link to={other.to} className="font-semibold text-brand hover:underline">{other.label}</Link></p>
        <p role="note" className="mt-5 flex gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm">
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden />
          <span>This is a template written for the FoodBridge project. It is not legal advice. Have a qualified lawyer review it before you launch to real users.
            {LEGAL_PLACEHOLDERS_UNSET && <> <strong>Operator name, contact email or governing law haven't been set yet</strong> (see <code>frontend/.env.example</code>).</>}</span>
        </p>
        <div className="mt-6 text-[17px] leading-relaxed text-muted">{intro}</div>
        <nav aria-label="Contents" className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm font-bold">Contents</p>
          <ol className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{sections.map((s, i) => <li key={s.id}><a href={`#${s.id}`} className="text-brand hover:underline">{i + 1}. {s.title}</a></li>)}</ol>
        </nav>
        <div className="mt-8 space-y-9">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-20">
              <h2 className="text-2xl font-bold">{i + 1}. {s.title}</h2>
              <div className="prose-legal mt-3 space-y-3 text-[16px] leading-relaxed">{s.body}</div>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}

export const UL = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-1.5 pl-6">{children}</ul>;
export const Table = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full min-w-[520px] text-left text-sm">
    <thead className="bg-surface text-xs text-muted"><tr>{head.map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-line">{rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <td key={j} className={`px-3 py-2.5 ${j === 0 ? "font-semibold" : ""}`}>{c}</td>)}</tr>)}</tbody></table></div>
);
