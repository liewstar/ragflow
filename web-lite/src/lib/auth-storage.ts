import { Authorization, Token, UserInfo } from "@/constants/auth";

export const authStorage = {
  getAuthorization(): string {
    return localStorage.getItem(Authorization) ?? "";
  },
  getToken(): string {
    return localStorage.getItem(Token) ?? "";
  },
  getUserInfo(): string {
    return localStorage.getItem(UserInfo) ?? "";
  },
  getUserInfoObject<T = unknown>(): T | null {
    const raw = localStorage.getItem(UserInfo);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  setItems(items: Record<string, string>): void {
    Object.entries(items).forEach(([key, value]) => {
      localStorage.setItem(key, value);
    });
  },
  clear(): void {
    [Authorization, Token, UserInfo].forEach((key) => localStorage.removeItem(key));
  },
};

export function redirectToLogin(): void {
  window.location.href = "/login";
}
