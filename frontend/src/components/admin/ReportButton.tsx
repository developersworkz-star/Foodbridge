import { Flag, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ApiError, api } from "@/services/api";

const CATEGORIES = [["food_safety", "Food safety concern"], ["complaint", "Complaint"], ["suspicious_activity", "Suspicious activity"], ["other", "Something else"]] as const;

/** Lets anyone report a listing, a user or a request to the admins. */
export function ReportButton({ targetType, targetId, label = "Report a problem" }: { targetType: "listing" | "user" | "request"; targetId: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>("food_safety");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = details.trim().length >= 10;

  const submit = async () => {
    setBusy(true);
    try {
      await api.createReport({ target_type: targetType, target_id: targetId, category, details: details.trim() });
      toast.success("Thanks. An admin will review your report."); setOpen(false); setDetails("");
    } catch (e) { toast.error(e instanceof ApiError ? e.message : "Couldn't send the report."); } finally { setBusy(false); }
  };

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><Flag size={14} aria-hidden />{label}</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Report a problem">
        <p className="text-sm text-muted">Tell us what's wrong. Admins review every report. If food could be unsafe right now, don't eat it.</p>
        <label htmlFor="rep-cat" className="mt-4 block text-sm font-semibold">What kind of problem?</label>
        <select id="rep-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-[15px]">
          {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <label htmlFor="rep-details" className="mt-4 block text-sm font-semibold">What happened?</label>
        <textarea id="rep-details" rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} aria-invalid={details !== "" && !ok}
          className="mt-1.5 w-full rounded-xl border border-line bg-surface p-3 text-[15px] focus-visible:border-accent" placeholder="At least 10 characters." />
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!ok || busy}>{busy && <Loader2 size={16} className="animate-spin" />}Send report</Button>
        </div>
      </Modal>
    </>
  );
}
