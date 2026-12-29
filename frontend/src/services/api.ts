import type { AdminAnalytics, BackendConfig, AdminListing, AdminOverview, AdminPickup, AdminReport, AdminUser, AssignmentDetails, AuditEntry, SafetySignal, VerificationItem, DemandForecast, Listing, ListingInput, ModelStatusEntry, NgoSuggestions, PickupInfo, Profile, PublicStats, RegisterPayload, RestaurantDayInput, SurplusPrediction, WasteRisk } from "@/types";
import { resolveApiBase } from "@/lib/apiConfig";
import { auth } from "./firebase";

/** Where the API is. A production build never falls back to a local address; see lib/apiConfig.ts. */
export const API = resolveApiBase(import.meta.env.VITE_API_BASE_URL as string | undefined, Boolean(import.meta.env.PROD));

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function detailToMessage(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    // FastAPI/Pydantic validation errors
    return detail.map((d: { msg?: string }) => (d.msg ?? "").replace(/^Value error, /, "")).filter(Boolean).join(". ");
  }
  return "Something went wrong. Try again.";
}

async function request<T>(path: string, init: RequestInit & { authed?: boolean } = {}): Promise<T> {
  if (!API.ok) throw new ApiError(0, `This site isn't configured correctly: ${API.problem}`);

  const send = async (token?: string): Promise<Response> => {
    const headers = new Headers(init.headers);
    if (init.body) headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    try {
      return await fetch(`${API.url}${path}`, { ...init, headers });
    } catch {
      throw new ApiError(0, "Can't reach the FoodBridge server. Check your connection, or wait a minute if the server was asleep.");
    }
  };

  let token: string | undefined;
  if (init.authed) {
    token = await auth?.currentUser?.getIdToken();           // the Firebase SDK refreshes an expired token by itself
    if (!token) throw new ApiError(401, "Sign in to continue.");
  }
  let res = await send(token);
  if (res.status === 401 && init.authed) {
    // The token may have expired between getting it and the server checking it. Get a fresh one and retry once, so people
    // aren't bothered unnecessarily. If it still fails, the server's real reason is shown and the person stays signed in.
    const fresh = await auth?.currentUser?.getIdToken(true).catch(() => undefined);
    if (fresh && fresh !== token) res = await send(fresh);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, detailToMessage(body.detail));
  }
  return res.json() as Promise<T>;
}

export const api = {
  registerProfile: (payload: RegisterPayload) =>
    request<Profile>("/api/auth/register", { method: "POST", body: JSON.stringify(payload), authed: true }),
  publicStats: () => request<PublicStats>("/api/public/stats"),
  backendConfig: () => request<BackendConfig>("/health/config"),

  createListing: (body: ListingInput) =>
    request<{ id: string }>("/api/listings", { method: "POST", body: JSON.stringify(body), authed: true }),
  browseListings: (params: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "" && v !== false) qs.set(k, String(v)); });
    return request<Listing[]>(`/api/listings${qs.size ? `?${qs}` : ""}`, { authed: true });
  },
  cancelListing: (id: string) => request<{ id: string }>(`/api/listings/${id}/cancel`, { method: "POST", authed: true }),

  createRequest: (body: { listing_id: string; servings: number; note?: string }) =>
    request<{ id: string; status: string }>("/api/requests", { method: "POST", body: JSON.stringify(body), authed: true }),
  decideRequest: (id: string, action: "approve" | "reject") =>
    request<{ id: string; status: string }>(`/api/requests/${id}/decision`, { method: "POST", body: JSON.stringify({ action }), authed: true }),
  cancelRequest: (id: string) => request<{ id: string }>(`/api/requests/${id}/cancel`, { method: "POST", authed: true }),
  pickupInfo: (id: string) => request<PickupInfo>(`/api/requests/${id}/pickup`, { authed: true }),

  recommendedListings: () => request<Listing[]>("/api/listings/recommended", { authed: true }),
  recommendNgos: (listing_id: string) =>
    request<NgoSuggestions>("/api/ai/recommend-ngos", { method: "POST", body: JSON.stringify({ listing_id, limit: 5 }), authed: true }),
  updateLocation: (body: { lat: number; lng: number; address?: string; city?: string }) =>
    request<{ geo_public: { lat: number; lng: number } }>("/api/profile/location", { method: "PUT", body: JSON.stringify(body), authed: true }),
  assignmentAction: (id: string, action: "accept" | "pickup" | "deliver" | "withdraw" | "receive" | "handover" | "self-pickup") =>
    request<{ id: string; status: string; label: string }>(`/api/assignments/${id}/${action}`, { method: "POST", authed: true }),
  assignmentDetails: (id: string) => request<AssignmentDetails>(`/api/assignments/${id}/details`, { authed: true }),

  predictSurplus: (body: { meals_prepared: number; food_category: string }) =>
    request<SurplusPrediction>("/api/ai/predict-surplus", { method: "POST", body: JSON.stringify(body), authed: true }),
  predictDemand: (body: { days?: number; location?: string } = {}) =>
    request<DemandForecast>("/api/ai/predict-demand", { method: "POST", body: JSON.stringify({ days: 7, ...body }), authed: true }),
  predictWasteRisk: (listing_id: string) =>
    request<WasteRisk>("/api/ai/predict-waste-risk", { method: "POST", body: JSON.stringify({ listing_id }), authed: true }),
  modelStatus: () => request<{ models: ModelStatusEntry[] }>("/api/ai/model-status", { authed: true }),
  createReport: (body: { target_type: "listing" | "user" | "request"; target_id: string; category: string; details: string }) =>
    request<{ id: string }>("/api/reports", { method: "POST", body: JSON.stringify(body), authed: true }),

  adminOverview: () => request<AdminOverview>("/api/admin/overview", { authed: true }),
  adminVerifications: (status: "pending" | "rejected" | "approved" = "pending") => request<VerificationItem[]>(`/api/admin/verifications?status=${status}`, { authed: true }),
  adminDecide: (uid: string, action: "approve" | "reject", note?: string) =>
    request<{ uid: string }>(`/api/admin/verifications/${uid}`, { method: "POST", body: JSON.stringify({ action, note }), authed: true }),
  adminUsers: (p: { role?: string; q?: string; status?: string }) => {
    const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return request<AdminUser[]>(`/api/admin/users${qs ? `?${qs}` : ""}`, { authed: true });
  },
  adminUserStatus: (uid: string, action: "suspend" | "reactivate", reason: string) =>
    request<{ uid: string; status: string; listings_removed: number }>(`/api/admin/users/${uid}/status`, { method: "POST", body: JSON.stringify({ action, reason }), authed: true }),
  adminListings: (p: { status?: string; q?: string }) => {
    const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return request<AdminListing[]>(`/api/admin/listings${qs ? `?${qs}` : ""}`, { authed: true });
  },
  adminRemoveListing: (id: string, reason: string) =>
    request<{ requests_cancelled: number }>(`/api/admin/listings/${id}/remove`, { method: "POST", body: JSON.stringify({ reason }), authed: true }),
  adminPickups: () => request<AdminPickup[]>("/api/admin/pickups", { authed: true }),
  adminReports: (status: "open" | "resolved" | "dismissed" = "open") => request<AdminReport[]>(`/api/admin/reports?status=${status}`, { authed: true }),
  adminResolveReport: (id: string, action: "resolve" | "dismiss", note?: string) =>
    request<{ id: string }>(`/api/admin/reports/${id}`, { method: "POST", body: JSON.stringify({ action, note }), authed: true }),
  adminSignals: () => request<{ signals: SafetySignal[]; generated_at: string; window: string; disclaimer: string }>("/api/admin/signals", { authed: true }),
  adminAnalytics: (refresh = false) => request<AdminAnalytics>(`/api/admin/analytics${refresh ? "?refresh=true" : ""}`, { authed: true }),
  adminAudit: () => request<AuditEntry[]>("/api/admin/audit", { authed: true }),

  exportMyData: () => request<Record<string, unknown>>("/api/account/export", { authed: true }),
  deleteAccount: () => request<{ deleted: boolean }>("/api/account/delete", { method: "POST", body: JSON.stringify({ confirm: "DELETE" }), authed: true }),

  recordRestaurantDay: (body: RestaurantDayInput) =>
    request<{ id: string; updated: boolean; weather_attached: boolean }>("/api/history/restaurant-day", { method: "POST", body: JSON.stringify(body), authed: true }),
};
