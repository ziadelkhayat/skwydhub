// Tremor look (the same as the React back office): Tremor blue (blue-500, pressed blue-600), Tailwind grays; slightly curved (6 px) edges on the POS.
// Light or Dark (as the web POS's dark: classes). C is the one palette every screen reads while drawing: applyTheme() swaps its values
// in place and tells the screens (useThemeTick) to draw again, so nothing is remounted (the cart, open windows… stay as they are).
import { useEffect, useState } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const LIGHT = {
  brand: "#155DFC", brand600: "#155DFC", brand500: "#2B7FFF", brand50: "#EFF6FF", brand100: "#DBEAFE",   // blue-600 (one shade darker than Tremor's blue-500 so white text and blue text are readable, as the back office's buttons) / 600 / 500 / 50 / 100
  bg: "#FFFFFF", bg2: "#F9FAFB", card: "#FFFFFF",
  ink: "#101828", ink2: "#364153", mut: "#6A7282", mut2: "#99A1AF",
  line: "#E5E7EB", line2: "#F3F4F6", field: "#D1D5DC",
  ok: "#006045", okBg: "#ECFDF5", okRing: "#00996633", warn: "#894B00", warnBg: "#FEFCE8", warnRing: "#D0870033", bad: "#E7000B", bad800: "#9F0712", badBg: "#FEF2F2", badRing: "#E7000B33", brand800: "#1C398E", brandRing: "#2B7FFF4D", grayRing: "#6A72824D",
  // roles that need their own dark value
  surface: "#FFFFFF",          // buttons, fields, option cards, keys, popovers (Tremor secondary / input: white, dark gray-950)
  brandOn: "#1447E6", badOn: "#C10007",   // blue-700 (dark: blue-700); a red button while pressed (Tremor destructive hover: red-700; dark: red-600)
  brandDeep: "#1447E6",        // a blue button while pressed (a shade darker: blue-700)
  brandFill: "#155DFC",        // a solid blue fill under white text (blue-600 in both themes, as the back office's buttons)
  badFill: "#E7000B",          // a solid red fill under white text (red-600 in both themes)
  mutStrong: "#4A5565",        // grey text on a grey strip (gray-600; dark gray-400)
  onBrand: "#FFFFFF",          // text and icons on a solid blue, red or green fill (both themes)
  onBrandRing: "#8EC5FF",      // the ring of an open blue top button (blue-300, both themes)
  okSolid: "#007A55",          // a confirmation bubble (emerald-700, both themes: white on green shows on both)
  menuBg: "#E5E7EB",           // the grey behind the menu, top buttons and bottom bar (dark: the page, gray-950)
  fill: "#E5E7EB", fillOn: "#D1D5DC",   // Tremor light button (gray-200, pressed gray-300; dark gray-900 / gray-800)
  okLine: "#A7F3D0", okFill: "#007A55", badLine: "#FECACA",   // a paid / known customer box's border and badge, a blocked one's border
  grayBg: "#F3F4F6",           // a neutral tinted box (gray-100; dark gray-900)
  pressRing: "#8EC5FF",        // the border of a pressed card / open top button (blue-300; dark blue-500)
  glass: "rgba(255,255,255,0.7)",   // small boxes on a tinted panel
  scrim: "rgba(16,24,40,0.45)", scrim2: "rgba(16,24,40,0.35)",   // behind a window / a side panel (dark: black/70, black/60)
  tip: "#101828", tipLine: "#101828",   // the message bubble (dark: gray-800 with a gray-700 edge, so it shows on the dark screen)
  kb: "#D1D5DC", kbKey: "#FFFFFF", kbFn: "#AEB4BD",   // the on-screen keyboard: its tray, letter keys, function keys
  lockBg: "#F9FAFB",           // the sign-in and activation screens (dark: the page, as the web POS)
  navy: "#155DFC", navyRing: "#2B7FFF59", navyOn: "#2B7FFF14", codeLine: "#BEDBFF", navyInk: "#1C398E",   // sign-in keys, dots, code circles (dark: white / gray-700)
  logoInk: "#185FA5", logoMark: "#D23C24",
  amberBg: "#FEF3C7", amberLine: "#FDE68A", amber: "#B45309",   // the new-order banner
  violet: "#5925DC",
  ink3: "#475467",             // a count on a grey badge (dark gray-300)           // merged tables
};
type Palette = typeof LIGHT;
// the web POS's dark: classes for the same roles (Tailwind: gray-950 #030712, gray-900 #101828, gray-800 #1E2939, blue-500 #2B7FFF;
// x/10 tints are worked out over gray-950 so they stay solid)
const DARK: Palette = {
  brand: "#2B7FFF", brand600: "#2B7FFF", brand500: "#2B7FFF", brand50: "#091329", brand100: "#0E2040",
  bg: "#030712", bg2: "#101828", card: "#090E1A",
  ink: "#F9FAFB", ink2: "#D1D5DC", mut: "#99A1AF", mut2: "#6A7282",
  line: "#1E2939", line2: "#101828", field: "#1E2939",
  ok: "#34D399", okBg: "#04191D", okRing: "#34D39933", warn: "#EAB308", warnBg: "#1C1B12", warnRing: "#FACC1533", bad: "#FB2C36", bad800: "#F87171", badBg: "#1B0D17", badRing: "#F8717133", brand800: "#51A2FF", brandRing: "#51A2FF4D", grayRing: "#99A1AF33",
  surface: "#030712",
  brandOn: "#1447E6", badOn: "#C10007",
  brandDeep: "#1447E6",
  brandFill: "#155DFC",
  badFill: "#E7000B",
  mutStrong: "#99A1AF",
  onBrand: "#FFFFFF",
  onBrandRing: "#8EC5FF",
  okSolid: "#007A55",
  menuBg: "#030712",
  fill: "#101828", fillOn: "#1E2939",
  okLine: "#004F3B", okFill: "#007A55", badLine: "#7F1D1D",
  grayBg: "#101828",
  pressRing: "#2B7FFF",
  glass: "rgba(3,7,18,0.5)",
  scrim: "rgba(0,0,0,0.7)", scrim2: "rgba(0,0,0,0.6)",
  tip: "#1E2939", tipLine: "#364153",
  kb: "#101828", kbKey: "#1E2939", kbFn: "#364153",
  lockBg: "#030712",
  navy: "#F9FAFB", navyRing: "#364153", navyOn: "rgba(255,255,255,0.08)", codeLine: "#364153", navyInk: "#F9FAFB",
  logoInk: "#FFFFFF", logoMark: "#FF7F66",
  amberBg: "#1B1611", amberLine: "#B45309", amber: "#FBBF24",
  violet: "#A78BFA",
  ink3: "#D1D5DC",
};
export const C: Palette = { ...LIGHT };
export const F = { r: "Inter_400Regular", m: "Inter_500Medium", s: "Inter_600SemiBold", b: "Inter_700Bold" };
export const R = { sm: 6, md: 6, lg: 6, tile: 8 };   // slightly curved edges everywhere (6 px); tiles and option cards 8 px (as the web POS's rounded-lg)
/** Tremor shadow-xs (buttons, fields, cards) */
export const shadowXs = { shadowColor: "#000000", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 };
/** Tremor shadow-md (popovers, dropdown menus) */
export const shadowMd = { shadowColor: "#000000", shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 };
/** Tremor shadow-lg (dialogs, the new-order banner) */
export const shadowLg = { shadowColor: "#000000", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 };

// a table's colour on Tables shows how long it has been open: Free, then green, amber, orange and red, and violet for a merged table
// (dark: the web POS's x-500/10 tints over gray-950 and x-400 text; the borders stay)
type TableAge = { l: string; bg: string; bd: string; tx: string };
// the same Tailwind colours as the web POS Tables screen (Free: blue-50 with emerald text; emerald, amber, orange, red; violet for merged)
const AGE_L: TableAge[] = [{ l: "Free", bg: "#EFF6FF", bd: "#DBEAFE", tx: "#009966" }, { l: "Under 15 min", bg: "#ECFDF5", bd: "#34D399", tx: "#007A55" }, { l: "15 – 30 min", bg: "#FFFBEB", bd: "#FBBF24", tx: "#B45309" },
  { l: "30 min – 1 hour", bg: "#FFF7ED", bd: "#F97316", tx: "#C2410C" }, { l: "Over 1 hour", bg: "#FEF2F2", bd: "#FB2C36", tx: "#C10007" }, { l: "Merged", bg: "#F5F3FF", bd: "#8B5CF6", tx: "#6D28D9" }];
const AGE_D: TableAge[] = [{ l: "Free", bg: "#0B1530", bd: "#12244A", tx: "#009966" }, { l: "Under 15 min", bg: "#04191D", bd: "#34D399", tx: "#34D399" }, { l: "15 – 30 min", bg: "#1B1611", bd: "#FBBF24", tx: "#FBBF24" },
  { l: "30 min – 1 hour", bg: "#1C1212", bd: "#F97316", tx: "#FB923C" }, { l: "Over 1 hour", bg: "#1B0D17", bd: "#FB2C36", tx: "#F87171" }, { l: "Merged", bg: "#111029", bd: "#8B5CF6", tx: "#A78BFA" }];
/** the table colours of the current theme: [Free, under 15 min, 15–30, 30–60, over an hour, Merged] */
export const tableAges = () => (dark ? AGE_D : AGE_L);

// The POS theme, kept on this device (the same key as the web POS): Light, Dark, or System (follows the tablet's setting)
export type PosTheme = "light" | "dark" | "system";
const KEY = "skwyd_pos_theme";
let mode: PosTheme = "light", dark = false, ver = 0, loaded = false, loading: Promise<void> | null = null;
const subs = new Set<() => void>();
export const getTheme = () => mode;
export const isDark = () => dark;
/** changes every time the colours change (to redraw what a re-render alone would skip) */
export const themeVersion = () => ver;
function applyTheme(t: PosTheme = mode) {
  mode = t;
  const d = t === "dark" || (t === "system" && Appearance.getColorScheme() === "dark");
  if (d === dark) return;
  dark = d; Object.assign(C, d ? DARK : LIGHT); ver++;
  subs.forEach(f => f());
}
export const setTheme = (t: PosTheme) => { AsyncStorage.setItem(KEY, t).catch(() => {}); const v = ver; applyTheme(t); if (ver === v) subs.forEach(f => f()); };   // the label (Theme · …) changes even when the colours don't
/** read the saved theme once, before the first screen is drawn */
export const loadTheme = () => (loading ||= AsyncStorage.getItem(KEY).catch(() => null).then(v => { loaded = true; applyTheme(v === "dark" || v === "system" ? v : "light"); }));
export const themeLoaded = () => loaded;
// System: follow the tablet when it switches
Appearance.addChangeListener(() => { if (mode === "system") applyTheme("system"); });

/** redraw this component (and everything it draws) when the theme changes */
export function useThemeTick() {
  const [, set] = useState(0), seen = ver;
  useEffect(() => { const f = () => set(n => n + 1); subs.add(f); if (ver !== seen) f(); return () => { subs.delete(f); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once; a change before it subscribed redraws at once
  return ver;
}
