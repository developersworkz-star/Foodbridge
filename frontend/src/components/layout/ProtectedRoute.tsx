import type { ReactElement } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import { ProfileReadProblem } from "./SessionProblem";

/** Frontend gate for UX only. Real enforcement is in Firestore rules + FastAPI role guards. */
export function ProtectedRoute({ children }: { children: ReactElement }) {
  const { user, profile, loading, profileError } = useAuth();
  const loc = useLocation();

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-8" role="status" aria-label="Loading">
        <Skeleton className="h-10 w-1/2" /><Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (profileError) return <ProfileReadProblem kind={profileError} />;
  if (!profile && loc.pathname !== "/complete-profile") return <Navigate to="/complete-profile" replace />;
  if (profile && loc.pathname === "/complete-profile") return <Navigate to="/app" replace />;
  return children;
}
