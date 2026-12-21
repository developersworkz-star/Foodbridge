import { doc, updateDoc } from "firebase/firestore";
import { Bell, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useOwnedCollection } from "@/hooks/useOwnedCollection";
import { formatDateTime } from "@/lib/time";
import { enablePush, pushState, registerPush, type PushState } from "@/services/fcm";
import { db } from "@/services/firebase";
import type { AppNotification } from "@/types";

/** Where a notification should take the person who received it. */
function targetFor(n: AppNotification, role?: string): string {
  switch (n.type) {
    case "matching_listing": return "/app/ngo";
    case "pickup_open": case "pickup_cancelled": return "/app/volunteer";
    case "expiring_soon":
      return role === "donor" ? "/app/donor/listings" : role === "ngo" ? "/app/ngo/requests" : "/app/consumer/reservations";
  }
  const byRole: Record<string, string> = { donor: "/app/donor/requests", ngo: "/app/ngo/requests", consumer: "/app/consumer/reservations", volunteer: "/app/volunteer" };
  return byRole[role ?? ""] ?? "/app/account";
}

const DRAWER_CSS = `
@keyframes fb-drawer-in { from { transform: translateX(100%); } to { transform: none; } }
dialog.fb-drawer[open] { animation: fb-drawer-in .22s ease-out; }
`;

/** In-app notifications in a right-hand drawer (push notifications arrive in Phase 3). */
export function NotificationBell() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const { data } = useOwnedCollection<AppNotification>("notifications", "user_id", user?.uid);
  const unread = data.filter((n) => !n.read);
  const [push, setPush] = useState<PushState>("needs-key");
  const onForeground = (t: string, b: string) => toast(t, { description: b });

  useEffect(() => {   // keep this browser's push token fresh when permission was already granted
    let alive = true;
    pushState().then((st) => { if (!alive) return; setPush(st); if (st === "granted" && user) registerPush(user.uid, onForeground).catch(() => undefined); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const turnOnPush = async () => {
    if (!user) return;
    try { setPush(await enablePush(user.uid, onForeground)); } catch { toast.error("Couldn't turn on push notifications."); }
  };

  // Native <dialog>: Esc closes it, focus stays inside while open.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const markRead = async (ids: string[]) => {
    if (!db) return;
    const firestore = db;
    await Promise.all(ids.map((id) => updateDoc(doc(firestore, "notifications", id), { read: true }).catch(() => undefined)));
  };

  const openNotification = (n: AppNotification) => {
    if (!n.read) void markRead([n.id]);
    setOpen(false);
    navigate(targetFor(n, profile?.role));
  };

  return (
    <>
      <style>{DRAWER_CSS}</style>
      <button
        onClick={() => setOpen(true)}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl hover:bg-line/50"
        aria-label={`Notifications, ${unread.length} unread`}
        aria-haspopup="dialog"
      >
        <Bell size={18} />
        {unread.length > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-amber px-1 text-[10px] font-bold text-charcoal">
            {unread.length}
          </span>
        )}
      </button>

      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === ref.current) setOpen(false); }}   // click on the dimmed backdrop
        aria-label="Notifications"
        className="fb-drawer fixed inset-y-0 left-auto right-0 m-0 h-full max-h-none w-[min(26rem,100vw)] max-w-none border-l border-line bg-surface p-0 text-ink backdrop:bg-charcoal/50"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-lg font-bold">Notifications</h2>
              <p className="text-xs text-muted">{unread.length > 0 ? `${unread.length} unread` : "You're all caught up"}</p>
            </div>
            <div className="flex items-center gap-1">
              {unread.length > 0 && (
                <button onClick={() => markRead(unread.map((n) => n.id))} className="rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-line/50">
                  Mark all read
                </button>
              )}
              <button onClick={() => setOpen(false)} aria-label="Close notifications" className="rounded-lg p-1.5 text-muted hover:bg-line/60 hover:text-ink">
                <X size={20} />
              </button>
            </div>
          </div>

          {push === "default" && (
            <div className="flex items-center justify-between gap-3 border-b border-line bg-brand/5 px-5 py-3 text-sm">
              <span>Get alerts even when FoodBridge is closed.</span>
              <button onClick={turnOnPush} className="shrink-0 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-brand-fg">Turn on</button>
            </div>
          )}
          {push === "denied" && <p className="border-b border-line px-5 py-3 text-xs text-muted">Push notifications are blocked in your browser settings for this site.</p>}
          <ul className="flex-1 divide-y divide-line overflow-y-auto">
            {data.length === 0 && (
              <li className="px-5 py-12 text-center text-sm text-muted">
                Nothing yet. Updates about your requests and listings will show up here.
              </li>
            )}
            {data.slice(0, 50).map((n) => (
              <li key={n.id}>
                <button
                  onClick={() => openNotification(n)}
                  className={`w-full px-5 py-4 text-left transition-colors hover:bg-line/40 ${n.read ? "opacity-70" : "bg-brand/5"}`}
                >
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-amber" aria-label="Unread" />}
                    {n.title}
                  </p>
                  <p className="mt-1 text-sm text-muted">{n.body}</p>
                  <p className="mt-1.5 text-xs text-muted">{formatDateTime(n.created_at)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
