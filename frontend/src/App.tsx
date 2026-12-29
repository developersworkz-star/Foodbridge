import { Suspense, lazy } from "react";
import { Link, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ConfigBanner } from "@/components/layout/ConfigBanner";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { ClaimsProblem } from "@/components/layout/SessionProblem";
import { claimsMatch } from "@/lib/authClaims";
import { useAuth } from "@/context/AuthContext";
import DashboardLayout from "@/layouts/DashboardLayout";
const AdminAnalytics = lazy(() => import("@/pages/Admin/AdminAnalytics"));
const AdminListings = lazy(() => import("@/pages/Admin/AdminListings"));
const AdminOverview = lazy(() => import("@/pages/Admin/AdminOverview"));
const AdminPickups = lazy(() => import("@/pages/Admin/AdminPickups"));
const AdminReports = lazy(() => import("@/pages/Admin/AdminReports"));
const AdminSignals = lazy(() => import("@/pages/Admin/AdminSignals"));
const AdminUsers = lazy(() => import("@/pages/Admin/AdminUsers"));
const AdminVerifications = lazy(() => import("@/pages/Admin/AdminVerifications"));
const Account = lazy(() => import("@/pages/Auth/RoleHome"));
import Login from "@/pages/Auth/Login";
import Register from "@/pages/Auth/Register";
const ConsumerBrowse = lazy(() => import("@/pages/Consumer/ConsumerBrowse"));
const ConsumerReservations = lazy(() => import("@/pages/Consumer/ConsumerReservations"));
const DonorImpact = lazy(() => import("@/pages/Donor/DonorImpact"));
const DonorInsights = lazy(() => import("@/pages/Donor/DonorInsights"));
const DonorListings = lazy(() => import("@/pages/Donor/DonorListings"));
const DonorNewListing = lazy(() => import("@/pages/Donor/DonorNewListing"));
const DonorOverview = lazy(() => import("@/pages/Donor/DonorOverview"));
const DonorRequests = lazy(() => import("@/pages/Donor/DonorRequests"));
import Landing from "@/pages/Landing/Landing";
const FoodMapPage = lazy(() => import("@/pages/Map/FoodMapPage"));
const NgoBrowse = lazy(() => import("@/pages/NGO/NgoBrowse"));
const NgoDemand = lazy(() => import("@/pages/NGO/NgoDemand"));
const NgoImpact = lazy(() => import("@/pages/NGO/NgoImpact"));
const NgoProfile = lazy(() => import("@/pages/NGO/NgoProfile"));
const NgoRequests = lazy(() => import("@/pages/NGO/NgoRequests"));
const VolunteerHome = lazy(() => import("@/pages/Volunteer/VolunteerHome"));
const VolunteerPickups = lazy(() => import("@/pages/Volunteer/VolunteerPickups"));
import type { Role } from "@/types";

const Privacy = lazy(() => import("@/pages/Legal/Privacy"));
const Terms = lazy(() => import("@/pages/Legal/Terms"));

/** Pages load on demand so the landing page doesn't download charts, maps and admin screens. */
function RouteFallback() {
  return <div role="status" aria-label="Loading" className="grid min-h-[40vh] place-items-center text-sm text-muted">Loading…</div>;
}

function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <h1 className="text-4xl font-extrabold">Page not found</h1>
        <p className="mt-2 text-muted">That link doesn't lead anywhere on FoodBridge.</p>
        <Link to="/" className="mt-5 inline-block font-semibold text-brand hover:underline">Back to the home page</Link>
      </div>
    </main>
  );
}

/** UX-only guard; the server and Firestore rules are what actually enforce roles. */
function RoleRoute({ role }: { role: Role }) {
  const { profile, claims } = useAuth();
  if (profile?.role !== role) return <Navigate to="/app" replace />;
  if (claims && !claimsMatch(profile, claims)) return <ClaimsProblem />;     // token and database disagree even after a refresh
  return <Outlet />;
}
function RoleIndex() {
  const { profile } = useAuth();
  return <Navigate to={profile ? `/app/${profile.role}` : "/app/account"} replace />;
}

export default function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
    <ConfigBanner />
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/complete-profile" element={<ProtectedRoute><Register mode="complete" /></ProtectedRoute>} />

      <Route path="/app" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<RoleIndex />} />
        <Route path="account" element={<Account />} />
        <Route path="donor" element={<RoleRoute role="donor" />}>
          <Route index element={<DonorOverview />} />
          <Route path="listings" element={<DonorListings />} />
          <Route path="new" element={<DonorNewListing />} />
          <Route path="requests" element={<DonorRequests />} />
          <Route path="insights" element={<DonorInsights />} />
          <Route path="impact" element={<DonorImpact />} />
        </Route>
        <Route path="ngo" element={<RoleRoute role="ngo" />}>
          <Route index element={<NgoBrowse />} />
          <Route path="map" element={<FoodMapPage mode="ngo" />} />
          <Route path="requests" element={<NgoRequests />} />
          <Route path="demand" element={<NgoDemand />} />
          <Route path="impact" element={<NgoImpact />} />
          <Route path="profile" element={<NgoProfile />} />
        </Route>
        <Route path="consumer" element={<RoleRoute role="consumer" />}>
          <Route index element={<ConsumerBrowse />} />
          <Route path="map" element={<FoodMapPage mode="consumer" />} />
          <Route path="reservations" element={<ConsumerReservations />} />
        </Route>
        <Route path="admin" element={<RoleRoute role="admin" />}>
          <Route index element={<AdminOverview />} />
          <Route path="verifications" element={<AdminVerifications />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="listings" element={<AdminListings />} />
          <Route path="pickups" element={<AdminPickups />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="signals" element={<AdminSignals />} />
          <Route path="analytics" element={<AdminAnalytics />} />
        </Route>
        <Route path="volunteer" element={<RoleRoute role="volunteer" />}>
          <Route index element={<VolunteerPickups />} />
          <Route path="availability" element={<VolunteerHome />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
    </Suspense>
  );
}
