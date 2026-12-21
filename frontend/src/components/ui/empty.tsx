import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <Icon size={28} className="mx-auto text-muted" aria-hidden />
      <h3 className="mt-3 text-lg font-bold">{title}</h3>
      {body && <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="rounded-2xl border border-danger/30 bg-danger/5 px-5 py-4 text-sm">
    <p className="font-semibold text-danger">{message}</p>
    {onRetry && <button onClick={onRetry} className="mt-2 font-semibold text-brand hover:underline">Try again</button>}
  </div>
);
