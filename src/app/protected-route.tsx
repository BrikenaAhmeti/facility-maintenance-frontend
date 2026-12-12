import { Navigate } from "@tanstack/react-router";
import { DashboardLayout } from "@/components/templates/dashboard-layout";
import { useAuth } from "@/features/auth/auth-context";

export function ProtectedRoute() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <DashboardLayout user={user} />;
}
