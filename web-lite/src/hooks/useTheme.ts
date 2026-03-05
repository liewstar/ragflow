import { useEffect, useMemo, useState } from "react";
import { initThemeMode, ThemeMode } from "@/store/theme-store";

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    setTheme(initThemeMode());
  }, []);

  const toggle = useMemo(() => () => {}, []);

  return { theme, toggle };
}
