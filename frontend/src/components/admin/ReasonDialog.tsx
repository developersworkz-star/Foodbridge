import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

/** Asks for a reason before a consequential admin action. The reason is saved in the audit log. */
export function ReasonDialog({ open, title, description, confirmLabel, optional, danger, onClose, onConfirm }: {
  open: boolean; title: string; description?: string; confirmLabel: string; optional?: boolean; danger?: boolean;
  onClose: () => void; onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setReason(""); }, [open]);
  const ok = optional || reason.trim().length >= 3;

  const go = async () => {
    setBusy(true);
    try { await onConfirm(reason.trim()); onClose(); } catch { /* the caller shows the error; keep the dialog open */ } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      {description && <p className="text-sm text-muted">{description}</p>}
      <label htmlFor="reason" className="mt-4 block text-sm font-semibold">Reason{optional ? " (optional)" : ""}</label>
      <textarea id="reason" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
        className="mt-1.5 w-full rounded-xl border border-line bg-surface p-3 text-[15px] focus-visible:border-accent" placeholder="Saved in the audit log, and shown to the person where relevant." />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button onClick={go} disabled={!ok || busy} className={danger ? "bg-danger text-white hover:bg-danger/90" : ""}>{busy && <Loader2 size={16} className="animate-spin" />}{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
