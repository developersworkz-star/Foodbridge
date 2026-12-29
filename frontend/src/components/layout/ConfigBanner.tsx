import { TriangleAlert } from "lucide-react";
import { API } from "@/services/api";

/** Shown (to everyone) when this build can't reach its API because the address wasn't configured. */
export function ConfigBanner() {
  if (API.ok) return null;
  return (
    <p role="alert" className="flex gap-2 border-b border-danger/30 bg-danger/10 px-5 py-3 text-sm">
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />
      <span><strong>This site isn't configured correctly.</strong> {API.problem}</span>
    </p>
  );
}
