import { Menu, Moon, Sun, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { Logo } from "./Logo";

const links = [
  { href: "/#how", label: "How it works" },
  { href: "/#food", label: "Available food" },
  { href: "/#join", label: "Join" },
  { href: "/#faq", label: "FAQ" },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="text-sm font-medium text-muted hover:text-ink">{l.label}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </Button>
          {user ? (
            <Button asChild size="sm"><Link to="/app">My dashboard</Link></Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link to="/login">Sign in</Link></Button>
              <Button asChild size="sm" className="hidden sm:inline-flex"><Link to="/register">Get started</Link></Button>
            </>
          )}
          <Button variant="ghost" size="sm" className="md:hidden" onClick={() => setOpen((o) => !o)}
            aria-expanded={open} aria-controls="mobile-nav" aria-label="Menu">
            {open ? <X size={20} /> : <Menu size={20} />}
          </Button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" className="border-t border-line bg-bg px-5 py-3 md:hidden" aria-label="Mobile">
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block py-2.5 text-[15px] font-medium">{l.label}</a>
          ))}
          {!user && (
            <div className="mt-2 flex gap-2 pb-2">
              <Button asChild variant="outline" className="flex-1"><Link to="/login">Sign in</Link></Button>
              <Button asChild className="flex-1"><Link to="/register">Get started</Link></Button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
