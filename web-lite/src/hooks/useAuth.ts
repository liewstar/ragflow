import { useMemo } from "react";
import { authStorage } from "@/lib/auth-storage";

export function useAuth() {
  const isLoggedIn = useMemo(() => Boolean(authStorage.getAuthorization()), []);

  function logout() {
    authStorage.clear();
    window.location.href = "/login";
  }

  return { isLoggedIn, logout };
}
