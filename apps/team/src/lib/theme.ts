import { useEffect, useState } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Tremor look (the same as the React back office): Tremor blue (blue-500, pressed blue-600), Tailwind grays, 6px controls and 8px cards.
const LIGHT = {
  brand: "#155DFC", brand600: "#155DFC", brand500: "#2B7FFF", brand50: "#EFF6FF", brand100: "#DBEAFE",   // blue-600 (one shade darker than Tremor's blue-500 so white text and blue text are readable, as the back office's buttons) / 600 / 500 / 50 / 100
  bg: "#FFFFFF", bg2: "#F9FAFB", card: "#FFFFFF",
  ink: "#101828", ink2: "#364153", mut: "#6A7282", mut2: "#99A1AF",
  line: "#E5E7EB", line2: "#F3F4F6", field: "#D1D5DC",
  ok: "#006045", okBg: "#ECFDF5", okRing: "#00996633", warn: "#894B00", warnBg: "#FEFCE8", warnRing: "#D0870033", bad: "#E7000B", bad800: "#9F0712", badBg: "#FEF2F2", badRing: "#E7000B33", brand800: "#1C398E", brandRing: "#2B7FFF4D", grayRing: "#6A72824D",
  // the same roles as the POS palette
  surface: "#FFFFFF",          // buttons, fields, option cards, windows (Tremor secondary / input: white; dark gray-950)
  brandDeep: "#1447E6",        // a blue button while pressed (a shade darker: blue-700)
  mutStrong: "#4A5565",        // grey text on a grey strip (gray-600; dark gray-300)
  brandFill: "#155DFC",        // a solid blue fill under white text (blue-600 in both themes, as the POS)
  badFill: "#E7000B",          // a solid red fill under white text (red-600 in both themes)
  badOn: "#C10007",            // a red button while pressed (Tremor destructive hover: red-700; dark red-600)
  okSolid: "#006045", okOn: "#004F3B",   // a green button (Paid & Delivered) and while pressed (dark: emerald-700 / 800, so white text shows)
  onBrand: "#FFFFFF",          // text and icons on a solid blue, red, green or dark fill (both themes)
  onBrandMut: "#EFF6FF",       // small text on a solid blue fill (blue-50)
  fill: "#E5E7EB", fillOn: "#D1D5DC",   // Tremor light button (gray-200, pressed gray-300; dark gray-900 / gray-800)
  grayBg: "#F3F4F6",           // Tremor Tabs' grey strip, a neutral tinted box (gray-100; dark gray-900)
  ink3: "#475467",             // a count on a grey badge
  tip: "#101828", tipLine: "#101828",   // a message line, a dark round icon (dark: gray-800 with a gray-700 edge, so it shows on the dark screen)
  scrim: "rgba(16,24,40,0.45)",   // behind a window (dark: black/70)
  amberBg: "#FFF4E5", amber: "#B54708",   // a driver alert's "!" (an order changed or cancelled)
  logoInk: "#185FA5", logoMark: "#D23C24",   // the SKWYD logo (dark: white, a lighter red)
};
type Palette = typeof LIGHT;
// the POS's dark palette (the web's dark: classes: gray-950 page, gray-900 / 800 boxes, x/10 tints worked out over gray-950 so they stay solid)
const DARK: Palette = {
  brand: "#2B7FFF", brand600: "#2B7FFF", brand500: "#2B7FFF", brand50: "#091329", brand100: "#0E2040",
  bg: "#030712", bg2: "#101828", card: "#090E1A",
  ink: "#F9FAFB", ink2: "#D1D5DC", mut: "#99A1AF", mut2: "#6A7282",
  line: "#1E2939", line2: "#101828", field: "#1E2939",
  ok: "#34D399", okBg: "#04191D", okRing: "#34D39933", warn: "#EAB308", warnBg: "#1C1B12", warnRing: "#FACC1533", bad: "#FB2C36", bad800: "#F87171", badBg: "#1B0D17", badRing: "#F8717133", brand800: "#51A2FF", brandRing: "#51A2FF4D", grayRing: "#99A1AF33",
  surface: "#030712",
  brandDeep: "#1447E6",
  mutStrong: "#D1D5DC",
  brandFill: "#155DFC",
  badFill: "#E7000B",
  badOn: "#C10007",
  okSolid: "#007A55", okOn: "#006045",
  onBrand: "#FFFFFF",
  onBrandMut: "#EFF6FF",
  fill: "#101828", fillOn: "#1E2939",
  grayBg: "#101828",
  ink3: "#D1D5DC",
  tip: "#1E2939", tipLine: "#364153",
  scrim: "rgba(0,0,0,0.7)",
  amberBg: "#1B1611", amber: "#FBBF24",
  logoInk: "#FFFFFF", logoMark: "#FF7F66",
};
/** the one palette every screen reads while drawing: its values change in place with the phone's Light / Dark setting */
export const C: Palette = { ...LIGHT };
export const F = { r: "Inter_400Regular", m: "Inter_500Medium", s: "Inter_600SemiBold", b: "Inter_700Bold" };
export const R = { sm: 6, md: 6, lg: 8 };
/** Tremor shadow-xs (buttons, fields, cards) */
export const shadowXs = { shadowColor: "#000000", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 };
/** Tremor shadow-lg (windows) */
export const shadowLg = { shadowColor: "#000000", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 };

// Light, Dark, or System (follows the phone), kept on this phone (as the POS's Theme choice): C's values are swapped in place
// and the app redraws (useThemeTick), so nothing open is closed
export type TeamTheme = "light" | "dark" | "system";
const KEY = "skwyd_team_theme";
let mode: TeamTheme = "system", dark = false, ver = 0, loaded = false, loading: Promise<void> | null = null;
const subs = new Set<() => void>();
export const isDark = () => dark;
export const getTheme = () => mode;
function applyTheme(t: TeamTheme = mode) {
  mode = t;
  const d = t === "dark" || (t === "system" && Appearance.getColorScheme() === "dark");
  if (d === dark) return;
  dark = d; Object.assign(C, d ? DARK : LIGHT); ver++;
  subs.forEach(f => f());
}
applyTheme();
Appearance.addChangeListener(() => { if (mode === "system") applyTheme("system"); });
/** pick Light, Dark or System; saved on this phone */
export const setTheme = (t: TeamTheme) => { AsyncStorage.setItem(KEY, t).catch(() => {}); const v = ver; applyTheme(t); if (ver === v) subs.forEach(f => f()); };   // the choice shown changes even when the colours don't
/** read the saved choice once, before the first screen is drawn */
export const loadTheme = () => (loading ||= AsyncStorage.getItem(KEY).catch(() => null).then(v => { loaded = true; applyTheme(v === "light" || v === "dark" ? v : "system"); }));
export const themeLoaded = () => loaded;
/** redraw this component (and everything it draws) when the theme changes */
export function useThemeTick() {
  const [, set] = useState(0), seen = ver;
  useEffect(() => { const f = () => set(n => n + 1); subs.add(f); if (ver !== seen) f(); return () => { subs.delete(f); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once; a change before it subscribed redraws at once
  return ver;
}
