export type Role = "donor" | "ngo" | "consumer" | "volunteer" | "admin";
export type SelfServiceRole = Exclude<Role, "admin">;

export interface Profile {
  role: Role;
  name: string;
  email: string | null;
  phone?: string | null;
  status: string;
  verified: boolean;
  verification_status: "pending" | "approved" | "rejected" | "not_required";
  organization_name?: string | null;
}

export interface RegisterPayload {
  role: SelfServiceRole;
  name: string;
  phone?: string;
  organization_name?: string;
  organization_type?: string;
  address?: string;
  city?: string;
  registration_number?: string;
  website?: string;
  accept_terms: boolean;
}

export interface PublicStats {
  donations: number;
  kg_rescued: number;
  meals_supported: number;
  active_donors: number;
  active_ngos: number;
  source: "real";
}

export interface Listing {
  id: string; donor_name: string; name: string; category: string; description?: string | null;
  servings: number; servings_left: number; quantity_kg: number; price_per_serving_inr: number;
  expiry_time: string; prepared_at?: string | null; storage?: string | null; allergens: string[];
  thumb?: string | null; has_image: boolean; city?: string | null; request_count: number;
  lat?: number | null; lng?: number | null; distance_km?: number | null;   // coarse (~1 km) public location
  match_score?: number; match_reason?: string;                              // only on "recommended"
}

/** food_listings document as read directly from Firestore by its donor. */
export interface OwnListing {
  id: string; name: string; category: string; status: string; servings: number; servings_reserved: number;
  quantity_kg: number; quantity_reserved: number; price_per_serving_inr: number; request_count: number;
  expiry_time: unknown; created_at: unknown; thumb?: string | null;
}

export type RequestStatus = "pending" | "accepted" | "rejected" | "cancelled" | "completed";
export interface FoodRequest {
  id: string; listing_id: string; listing_name: string; donor_id: string; donor_name?: string;
  requester_id: string; requester_role: string; requester_name: string; servings: number; quantity_kg: number;
  price_per_serving_inr: number; total_price_inr: number; note?: string | null; status: RequestStatus;
  auto_approved?: boolean; created_at: unknown;
  fulfilment_status?: string | null; fulfilment_mode?: "volunteer" | "self" | null;
}

export interface AppNotification {
  id: string; user_id: string; type: string; title: string; body: string; read: boolean; created_at: unknown;
}

export interface PickupInfo {
  address?: string | null; notes?: string | null; donor_name?: string | null; donor_phone?: string | null;
}

export interface ListingInput {
  name: string; category: string; description?: string; quantity_kg: number; servings: number;
  prepared_at: string; expiry_time: string; storage: string; allergens: string[];
  pickup_address: string; pickup_notes?: string; price_per_serving_inr: number;
  thumb?: string; image?: string; lat?: number; lng?: number;
}

export interface LatLng { lat: number; lng: number }

export interface Assignment {
  id: string; request_id: string; listing_name: string; servings: number; quantity_kg: number;
  donor_name?: string; requester_name: string; requester_role: string; status: string; mode: "volunteer" | "self";
  volunteer_id: string | null; pickup_geo?: LatLng | null; dropoff_geo?: LatLng | null; pickup_area?: string | null;
  expiry_time: unknown; created_at: unknown; participants: string[];
}

export interface AssignmentDetails {
  status: string; mode: string; label: string;
  pickup: { name?: string | null; address?: string | null; notes?: string | null; phone?: string | null; geo?: LatLng | null };
  dropoff: { name?: string | null; address?: string | null; phone?: string | null; geo?: LatLng | null } | null;
  volunteer: { name?: string | null; phone?: string | null } | null;
}

export interface NgoSuggestion {
  ngo_id: string; name?: string | null; score: number; distance_km: number | null; explanation: string;
  reachable_before_expiry: boolean; components: Record<string, number>;
}
export interface NgoSuggestions {
  method: string; is_trained_model: boolean; weights: Record<string, number>; note: string; results: NgoSuggestion[];
}

export interface SurplusPrediction {
  predicted_surplus_meals: number; expected_unsold_meals: number; recommended_listing_quantity: number;
  interval_80: { low: number; high: number }; confidence: "low" | "medium" | "high"; explanation: string;
  data_basis: { history_days_used: number; cold_start: boolean; weather_source: string; model: string; model_version: string; trained_on: string; typical_error_meals: number };
  disclaimer: string;
}
export interface DemandForecast {
  location: string; start_date: string; days: number;
  horizon: { date: string; total_servings: number; by_category: Record<string, number> }[];
  most_requested_categories: { category: string; servings: number }[]; total_servings_expected: number;
  trend_vs_last_week: { direction: string; change_pct: number } | null; per_category_day_interval_80: string;
  data_basis: { cold_start_categories: string[]; history_rows_used: number; model: string; model_version: string; trained_on: string; beats_simple_baseline: boolean | null; forecast_method: string };
  disclaimer: string;
}
export interface WasteRisk {
  listing_id: string; method: string; is_trained_model: boolean; score: number; label: "low" | "medium" | "high";
  factors: { name: string; points: number; detail: string }[]; explanation: string;
  trained_model?: { label: string; probabilities: Record<string, number>; version: string; trained_on: string } | null;
}
export interface ModelStatusEntry {
  name: string; status: string; production_method: string; active_version?: string | null; trained_at?: string;
  selected_model?: string; data_basis?: string; rows?: number; real_rows?: number; test_metrics?: Record<string, number>;
  beats_baseline?: boolean | null; improvement_over_best_baseline_pct?: number; note?: string;
}
export interface RestaurantDayRow {
  id: string; date: string; food_category: string; meals_prepared: number; meals_sold: number; surplus_meals: number;
  created_at?: unknown; weather_source?: string | null;
}
export interface RestaurantDayInput {
  date: string; food_category: string; meals_prepared: number; meals_sold: number; meals_donated: number; meals_discounted: number; meals_expired: number;
}

export interface AdminOverview {
  users: { total: number; donor: number; ngo: number; consumer: number; volunteer: number };
  pending_verifications: number; suspended_users: number; open_reports: number; live_listings: number;
  pending_requests: number; open_pickups: number; completed_donations: number;
}
export interface VerificationItem {
  uid: string; role: "donor" | "ngo"; name: string; email: string | null; organization_name: string | null; organization_type: string | null;
  address: string | null; city: string | null; phone: string | null; registration_number: string | null; website: string | null;
  has_map_location: boolean; created_at: string | null; verification_status: string;
}
export interface AdminUser {
  uid: string; name: string; email: string | null; role: string; status: string; verified: boolean; verification_status: string;
  organization_name: string | null; created_at: string | null;
}
export interface AdminListing {
  id: string; name: string; donor_id: string; donor_name: string | null; category: string; status: string; servings: number; servings_reserved: number;
  quantity_kg: number; request_count: number; price_per_serving_inr: number; city: string | null; expiry_time: string; created_at: string | null;
}
export interface AdminPickup {
  id: string; listing_name: string; donor_name: string | null; requester_name: string; requester_role: string; volunteer_name: string | null;
  servings: number; quantity_kg: number; mode: string; status: string; hours_in_status: number; stuck: boolean; created_at: string | null;
}
export interface AdminReport {
  id: string; category: string; details: string; target_type: string; target_id: string; target_user_id: string | null; target_summary: string;
  reporter_id: string; reporter_name: string | null; reporter_role: string | null; status: string; resolution_note: string | null; created_at: string | null;
}
export interface SafetySignal {
  type: string; severity: "high" | "medium" | "low"; subject_id: string; subject_name: string | null; evidence: string; listing_id?: string;
}
export interface AuditEntry { id: string; admin_id: string; action: string; target_type: string; target_id: string; note: string | null; created_at: string | null }

export interface ImpactRow {
  id: string; donor_id: string; ngo_id: string; recipient_role: string; kg: number; servings: number; category?: string | null;
  city?: string | null; month?: string; created_at?: unknown;
}
export interface ImpactBucket { kg: number; servings: number; donations: number }
export interface ImpactSummary {
  totals: { donations: number; kg_rescued: number; servings: number };
  active_donors: number; active_ngos: number; active_donors_90d: number; active_ngos_90d: number;
  donations_to_ngos: number; sales_to_consumers: number;
  monthly: ({ month: string } & ImpactBucket)[]; categories: ({ category: string } & ImpactBucket)[]; locations: ({ city: string } & ImpactBucket)[];
}
export interface AdminAnalytics extends ImpactSummary { truncated: boolean; generated_at: string; note: string }

export interface BackendConfig {
  environment: string; configured_project_id: string | null; cors_origins: string[];
  credentials: "ok" | "error"; admin_sdk_project_id?: string; project_match?: boolean; error?: string; detail?: string;
}
