// Tremor look (the same as the React back office): ocean blue #185FA5 / #2369B3, Tailwind grays; slightly curved (6 px) edges on the POS.
// Light or Dark (as the web POS's dark: classes). C is the one palette every screen reads while drawing: applyTheme() swaps its values
// in place and tells the screens (useThemeTick) to draw again, so nothing is remounted (the cart, open windows… stay as they are).
import { useEffect, useState } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const LIGHT = {
  brand: "#185FA5", brand600: "#2369B3", brand500: "#2369B3", brand50: "#F2F7FC", brand100: "#E6F1FB",
  bg: "#FFFFFF", bg2: "#F9FAFB", card: "#FFFFFF",
  ink: "#111827", ink2: "#374151", mut: "#6B7280", mut2: "#9CA3AF",
  line: "#E5E7EB", line2: "#F3F4F6", field: "#D1D5DB",
  ok: "#065F46", okBg: "#ECFDF5", okRing: "#05966933", warn: "#854D0E", warnBg: "#FEFCE8", warnRing: "#CA8A0433", bad: "#DC2626", bad800: "#991B1B", badBg: "#FEF2F2", badRing: "#DC262633", brand800: "#0c447c", brandRing: "#2369B34D", grayRing: "#6B72804D",
  // roles that need their own dark value
  surface: "#FFFFFF",          // buttons, fields, option cards, keys, popovers (Tremor secondary / input: white, dark gray-950)
  brandOn: "#2369B3", badOn: "#EF4444",   // a red button while pressed (dark: red-600)          // a blue button while pressed (dark: blue-600)
  brandDeep: "#0c447c",        // a navy button while pressed (dark: blue-600)
  menuBg: "#E5E7EB",           // the grey behind the menu, top buttons and bottom bar (dark: the page, gray-950)
  fill: "#E5E7EB", fillOn: "#D1D5DB",   // Tremor light button (gray-200, pressed gray-300; dark gray-900 / gray-800)
  okLine: "#A7F3D0", okFill: "#059669", badLine: "#FECACA",   // a paid / known customer box's border and badge, a blocked one's border
  grayBg: "#F3F4F6",           // a neutral tinted box (gray-100; dark gray-900)
  pressRing: "#93C5FD",        // the border of a pressed card / open top button (blue-300; dark blue-500)
  glass: "rgba(255,255,255,0.7)",   // small boxes on a tinted panel
  scrim: "rgba(16,24,40,0.45)", scrim2: "rgba(16,24,40,0.35)",   // behind a window / a side panel (dark: black/70, black/60)
  tip: "#111827", tipLine: "#111827",   // the message bubble (dark: gray-800 with a gray-700 edge, so it shows on the dark screen)
  kb: "#D1D5DB", kbKey: "#FFFFFF", kbFn: "#AEB4BD",   // the on-screen keyboard: its tray, letter keys, function keys
  lockBg: "#F2F7FC",           // the sign-in and activation screens (dark: the page, as the web POS)
  navy: "#185FA5", navyRing: "rgba(36,64,154,0.35)", navyOn: "rgba(36,64,154,0.08)", codeLine: "#C7D2FE", navyInk: "#1E3A8A",   // sign-in keys, dots, code circles (dark: white / gray-700)
  logoInk: "#185FA5", logoMark: "#D23C24",
  amberBg: "#FEF3C7", amberLine: "#FDE68A", amber: "#B45309",   // the new-order banner
  violet: "#5925DC",
  ink3: "#475467",             // a count on a grey badge (dark gray-300)           // merged tables
};
export type Palette = typeof LIGHT;
// the web POS's dark: classes for the same roles (Tailwind: gray-950 #030712, gray-900 #111827, gray-800 #1F2937, blue-500 #3B82F6;
// x/10 tints are worked out over gray-950 so they stay solid)
const DARK: Palette = {
  brand: "#3B82F6", brand600: "#3B82F6", brand500: "#3B82F6", brand50: "#091329", brand100: "#0E2040",
  bg: "#030712", bg2: "#111827", card: "#090E1A",
  ink: "#F9FAFB", ink2: "#D1D5DB", mut: "#9CA3AF", mut2: "#6B7280",
  line: "#1F2937", line2: "#111827", field: "#1F2937",
  ok: "#34D399", okBg: "#04191D", okRing: "#34D39933", warn: "#EAB308", warnBg: "#1C1B12", warnRing: "#FACC1533", bad: "#EF4444", bad800: "#F87171", badBg: "#1B0D17", badRing: "#F8717133", brand800: "#60A5FA", brandRing: "#60A5FA4D", grayRing: "#9CA3AF33",
  surface: "#030712",
  brandOn: "#2563EB", badOn: "#DC2626",
  brandDeep: "#2563EB",
  menuBg: "#030712",
  fill: "#111827", fillOn: "#1F2937",
  okLine: "#064E3B", okFill: "#059669", badLine: "#7F1D1D",
  grayBg: "#111827",
  pressRing: "#3B82F6",
  glass: "rgba(3,7,18,0.5)",
  scrim: "rgba(0,0,0,0.7)", scrim2: "rgba(0,0,0,0.6)",
  tip: "#1F2937", tipLine: "#374151",
  kb: "#111827", kbKey: "#1F2937", kbFn: "#374151",
  lockBg: "#030712",
  navy: "#F9FAFB", navyRing: "#374151", navyOn: "rgba(255,255,255,0.08)", codeLine: "#374151", navyInk: "#F9FAFB",
  logoInk: "#FFFFFF", logoMark: "#FF7F66",
  amberBg: "#1B1611", amberLine: "#B45309", amber: "#FBBF24",
  violet: "#A78BFA",
  ink3: "#D1D5DB",
};
export const C: Palette = { ...LIGHT };
export const F = { r: "Inter_400Regular", m: "Inter_500Medium", s: "Inter_600SemiBold", b: "Inter_700Bold" };
export const R = { sm: 6, md: 6, lg: 6, tile: 8 };   // slightly curved edges everywhere (6 px); tiles and option cards 8 px (as the web POS's rounded-lg)
/** Tremor shadow-sm (buttons, fields, cards) */
export const shadowXs = { shadowColor: "#000000", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 };

// The POS theme, kept on this device (the same key as the web POS): Light, Dark, or System (follows the tablet's setting)
export type PosTheme = "light" | "dark" | "system";
const KEY = "skwyd_pos_theme";
let mode: PosTheme = "light", dark = false, ver = 0, loaded = false, loading: Promise<void> | null = null;
const subs = new Set<() => void>();
export const getTheme = () => mode;
export const isDark = () => dark;
/** changes every time the colours change (to redraw what a re-render alone would skip) */
export const themeVersion = () => ver;
export function applyTheme(t: PosTheme = mode) {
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
