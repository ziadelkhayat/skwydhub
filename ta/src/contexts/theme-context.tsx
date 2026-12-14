import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ThemeContext, type ResolvedTheme, type ThemeMode } from "./theme-lib";

// the device's own light / dark setting (for "auto")
const sysQuery = () => window.matchMedia("(prefers-color-scheme: dark)");
const onSysChange = (f: () => void) => { const m = sysQuery(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };

export function ThemeProvider({ children }: { children: ReactNode }) {
  // the saved choice ("theme-mode", or the older "theme"), else light
  // the back office (html.bo) is light only, as the Foodics Console is; the POS and ordering pages keep the saved choice
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => document.documentElement.classList.contains("bo") ? "light" : (localStorage.getItem("theme-mode") as ThemeMode | null) || (localStorage.getItem("theme") as ThemeMode | null) || "light");
  const sysDark = useSyncExternalStore(onSysChange, () => sysQuery().matches);
  const theme: ResolvedTheme = themeMode === "auto" ? (sysDark ? "dark" : "light") : (themeMode as ResolvedTheme);

  useEffect(() => { localStorage.setItem("theme-mode", themeMode); }, [themeMode]);

  useEffect(() => {
    localStorage.setItem("theme", theme);
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.setAttribute("data-color-scheme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      document.documentElement.setAttribute("data-color-scheme", "light");
    }
  }, [theme]);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
  };

  const toggleTheme = () => {
    setThemeModeState(() => {
      const currentResolved = theme;
      return currentResolved === "light" ? "dark" : "light";
    });
  };

  return (
    <ThemeContext.Provider
      value={{ theme, themeMode, setThemeMode, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
