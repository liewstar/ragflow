import { Navigate, Outlet, useLocation } from "react-router-dom";
import { authStorage } from "@/lib/auth-storage";

export function ProtectedRoute() {
  const location = useLocation();
  if (!authStorage.getAuthorization()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}
