const THEME_KEY = "web-lite-theme";

export type ThemeMode = "light";

export function getThemeMode(): ThemeMode {
  return "light";
}

export function setThemeMode(theme: ThemeMode): void {
  localStorage.setItem(THEME_KEY, "light");
  document.documentElement.classList.remove("dark");
}

export function initThemeMode(): ThemeMode {
  document.documentElement.classList.remove("dark");
  localStorage.setItem(THEME_KEY, "light");
  return "light";
}
