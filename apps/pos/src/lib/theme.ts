// Tremor look (the same as the React back office): Tailwind v4 blue and gray as Tremor uses them (blue-500 #2B7FFF, pressed blue-600 #155DFC); slightly curved (6 px) edges on the POS.
// Light or Dark (as the web POS's dark: classes). C is the one palette every screen reads while drawing: applyTheme() swaps its values
// in place and tells the screens (useThemeTick) to draw again, so nothing is remounted (the cart, open windows… stay as they are).
import { useEffect, useState } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const LIGHT = {
  brand: "#2B7FFF", brand600: "#155DFC", brand500: "#2B7FFF", brand50: "#EFF6FF", brand100: "#DBEAFE",
  bg: "#FFFFFF", bg2: "#F9FAFB", card: "#FFFFFF",
  ink: "#101828", ink2: "#364153", mut: "#6A7282", mut2: "#99A1AF",
  line: "#E5E7EB", line2: "#F3F4F6", field: "#D1D5DC",
  ok: "#006045", okBg: "#ECFDF5", okRing: "#00996633", warn: "#894B00", warnBg: "#FEFCE8", warnRing: "#D0870033", bad: "#E7000B", bad800: "#9F0712", badBg: "#FEF2F2", badRing: "#E7000B33", brand800: "#193CB8", brandRing: "#155DFC4D", grayRing: "#6A72824D",
  // roles that need their own dark value
  surface: "#FFFFFF",          // buttons, fields, option cards, keys, popovers (Tremor secondary / input: white, dark gray-950)
  brandOn: "#155DFC", badOn: "#FB2C36",   // a red button while pressed (dark: red-600)          // a blue button while pressed (dark: blue-600)
  brandDeep: "#193CB8",        // a navy button while pressed (dark: blue-600)
  menuBg: "#E5E7EB",           // the grey behind the menu, top buttons and bottom bar (dark: the page, gray-950)
  fill: "#E5E7EB", fillOn: "#D1D5DC",   // Tremor light button (gray-200, pressed gray-300; dark gray-900 / gray-800)
  okLine: "#A4F4CF", okFill: "#009966", badLine: "#FFC9C9",   // a paid / known customer box's border and badge, a blocked one's border
  grayBg: "#F3F4F6",           // a neutral tinted box (gray-100; dark gray-900)
  pressRing: "#8EC5FF",        // the border of a pressed card / open top button (blue-300; dark blue-500)
  glass: "rgba(255,255,255,0.7)",   // small boxes on a tinted panel
  scrim: "rgba(16,24,40,0.45)", scrim2: "rgba(16,24,40,0.35)",   // behind a window / a side panel (dark: black/70, black/60)
  tip: "#101828", tipLine: "#101828",   // the message bubble (dark: gray-800 with a gray-700 edge, so it shows on the dark screen)
  kb: "#D1D5DC", kbKey: "#FFFFFF", kbFn: "#AEB4BD",   // the on-screen keyboard: its tray, letter keys, function keys
  lockBg: "#EFF6FF",           // the sign-in and activation screens (dark: the page, as the web POS)
  navy: "#2B7FFF", navyRing: "rgba(36,64,154,0.35)", navyOn: "rgba(36,64,154,0.08)", codeLine: "#C6D2FF", navyInk: "#1C398E",   // sign-in keys, dots, code circles (dark: white / gray-700)
  logoInk: "#185FA5", logoMark: "#D23C24",
  amberBg: "#FEF3C6", amberLine: "#FEE685", amber: "#BB4D00",   // the new-order banner
  violet: "#7F22FE",
  ink3: "#4A5565",             // a count on a grey badge (dark gray-300)           // merged tables
};
export type Palette = typeof LIGHT;
// the web POS's dark: classes for the same roles (Tailwind: gray-950 #030712, gray-900 #101828, gray-800 #1E2939, blue-500 #2B7FFF;
// x/10 tints are worked out over gray-950 so they stay solid)
const DARK: Palette = {
  brand: "#2B7FFF", brand600: "#2B7FFF", brand500: "#2B7FFF", brand50: "#091329", brand100: "#0E2040",
  bg: "#030712", bg2: "#101828", card: "#090E1A",
  ink: "#F9FAFB", ink2: "#D1D5DC", mut: "#99A1AF", mut2: "#6A7282",
  line: "#1E2939", line2: "#101828", field: "#1E2939",
  ok: "#00D492", okBg: "#04191D", okRing: "#00D49233", warn: "#F0B100", warnBg: "#1C1B12", warnRing: "#FDC70033", bad: "#FB2C36", bad800: "#FF6467", badBg: "#1B0D17", badRing: "#FF646733", brand800: "#51A2FF", brandRing: "#51A2FF4D", grayRing: "#99A1AF33",
  surface: "#030712",
  brandOn: "#155DFC", badOn: "#E7000B",
  brandDeep: "#155DFC",
  menuBg: "#030712",
  fill: "#101828", fillOn: "#1E2939",
  okLine: "#004F3B", okFill: "#009966", badLine: "#82181A",
  grayBg: "#101828",
  pressRing: "#2B7FFF",
  glass: "rgba(3,7,18,0.5)",
  scrim: "rgba(0,0,0,0.7)", scrim2: "rgba(0,0,0,0.6)",
  tip: "#1E2939", tipLine: "#364153",
  kb: "#101828", kbKey: "#1E2939", kbFn: "#364153",
  lockBg: "#030712",
  navy: "#F9FAFB", navyRing: "#364153", navyOn: "rgba(255,255,255,0.08)", codeLine: "#364153", navyInk: "#F9FAFB",
  logoInk: "#FFFFFF", logoMark: "#FF7F66",
  amberBg: "#1B1611", amberLine: "#BB4D00", amber: "#FFB900",
  violet: "#A684FF",
  ink3: "#D1D5DC",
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
