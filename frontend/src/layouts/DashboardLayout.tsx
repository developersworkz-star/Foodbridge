import { AlertTriangle, Boxes, ClipboardList, Compass, Flag, HandHeart, LayoutDashboard, Leaf, LogOut, BarChart3, Map as MapIcon, Moon, PlusCircle, Sun, ShieldCheck, TrendingUp, Truck, User, Users, Utensils, type LucideIcon } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Logo } from "@/components/layout/Logo";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import type { Role } from "@/types";

type Item = { to: string; label: string; icon: LucideIcon; end?: boolean };
const NAV: Record<Role, Item[]> = {
  donor: [
    { to: "/app/donor", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/app/donor/listings", label: "My listings", icon: Boxes },
    { to: "/app/donor/new", label: "New listing", icon: PlusCircle },
    { to: "/app/donor/requests", label: "Requests", icon: ClipboardList },
    { to: "/app/donor/insights", label: "Insights", icon: TrendingUp },
    { to: "/app/donor/impact", label: "Impact", icon: Leaf },
  ],
  ngo: [
    { to: "/app/ngo", label: "Find food", icon: Compass, end: true },
    { to: "/app/ngo/map", label: "Map", icon: MapIcon },
    { to: "/app/ngo/requests", label: "My requests", icon: ClipboardList },
    { to: "/app/ngo/demand", label: "Demand outlook", icon: BarChart3 },
    { to: "/app/ngo/impact", label: "Impact", icon: Leaf },
    { to: "/app/ngo/profile", label: "Organisation", icon: HandHeart },
  ],
  consumer: [
    { to: "/app/consumer", label: "Discover", icon: Utensils, end: true },
    { to: "/app/consumer/map", label: "Map", icon: MapIcon },
    { to: "/app/consumer/reservations", label: "Reservations", icon: ClipboardList },
  ],
  volunteer: [
    { to: "/app/volunteer", label: "Pickups", icon: Truck, end: true },
    { to: "/app/volunteer/availability", label: "Availability", icon: HandHeart },
  ],
  admin: [
    { to: "/app/admin", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/app/admin/verifications", label: "Verifications", icon: ShieldCheck },
    { to: "/app/admin/users", label: "Users", icon: Users },
    { to: "/app/admin/listings", label: "Listings", icon: Boxes },
    { to: "/app/admin/pickups", label: "Pickups", icon: Truck },
    { to: "/app/admin/reports", label: "Reports", icon: Flag },
    { to: "/app/admin/signals", label: "Suspicious activity", icon: AlertTriangle },
    { to: "/app/admin/analytics", label: "Analytics", icon: BarChart3 },
  ],
};

export default function DashboardLayout() {
  const { profile, signOut } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  if (!profile) return null;
  const items = [...NAV[profile.role], { to: "/app/account", label: "Account", icon: User }];

  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-brand/10 text-brand" : "text-muted hover:bg-line/50 hover:text-ink"}`;

  return (
    <div className="min-h-screen bg-bg lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-line bg-surface/60 p-4 lg:flex lg:flex-col">
        <Logo className="px-2" />
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Dashboard">
          {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={link}><i.icon size={18} aria-hidden />{i.label}</NavLink>)}
        </nav>
        <p className="px-2 text-xs text-muted">{profile.organization_name ?? profile.name}</p>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <Logo className="lg:hidden" />
            <span className="hidden text-sm text-muted lg:block">Signed in as <strong className="text-ink">{profile.name}</strong></span>
            <div className="flex items-center gap-1">
              <NotificationBell />
              <Button variant="ghost" size="sm" onClick={toggle} aria-label="Toggle theme">{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</Button>
              <Button variant="ghost" size="sm" onClick={async () => { await signOut(); navigate("/"); }}><LogOut size={16} /><span className="hidden sm:inline">Sign out</span></Button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden" aria-label="Dashboard">
            {items.map((i) => <NavLink key={i.to} to={i.to} end={i.end} className={link}><i.icon size={16} aria-hidden />{i.label}</NavLink>)}
          </nav>
        </header>

        {profile.verification_status === "pending" && (
          <p role="status" className="border-b border-warn/30 bg-warn/10 px-4 py-3 text-sm sm:px-6">
            Your organisation is waiting for admin review. You can set up your profile now; posting or requesting food unlocks after approval.
          </p>
        )}
        {profile.verification_status === "rejected" && (
          <p role="alert" className="border-b border-danger/30 bg-danger/10 px-4 py-3 text-sm sm:px-6">Your organisation wasn't approved. Contact support to appeal.</p>
        )}
        <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
