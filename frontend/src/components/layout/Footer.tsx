import { Link } from "react-router-dom";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">Save Food. Share Hope. Build a Better Tomorrow.</p>
        </div>
        <nav className="grid grid-cols-2 gap-x-14 gap-y-2 text-sm" aria-label="Footer">
          <a href="/#how" className="text-muted hover:text-ink">How it works</a>
          <Link to="/register" className="text-muted hover:text-ink">Create account</Link>
          <a href="/#food" className="text-muted hover:text-ink">Available food</a>
          <Link to="/login" className="text-muted hover:text-ink">Sign in</Link>
          <a href="/#faq" className="text-muted hover:text-ink">FAQ</a>
          <Link to="/privacy" className="text-muted hover:text-ink">Privacy Policy</Link>
          <Link to="/terms" className="text-muted hover:text-ink">Terms of Service</Link>
        </nav>
      </div>
      <p className="border-t border-line px-5 py-4 text-center text-xs text-muted">
        Donors are responsible for food safety. Environmental figures are estimates, not verified measurements.
      </p>
    </footer>
  );
}
