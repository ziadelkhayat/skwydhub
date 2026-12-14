// Tremor look (the same as the React back office): Tremor blue (blue-500, pressed blue-600), Tailwind grays, 6px controls and 8px cards.
export const C = {
  brand: "#155DFC", brand600: "#155DFC", brand500: "#2B7FFF", brand50: "#EFF6FF", brand100: "#DBEAFE",   // blue-600 (one shade darker than Tremor's blue-500 so white text and blue text are readable, as the back office's buttons) / 600 / 500 / 50 / 100
  bg: "#FFFFFF", bg2: "#F9FAFB", card: "#FFFFFF",
  ink: "#101828", ink2: "#364153", mut: "#6A7282", mut2: "#99A1AF",
  line: "#E5E7EB", line2: "#F3F4F6", field: "#D1D5DC",
  ok: "#006045", okBg: "#ECFDF5", okRing: "#00996633", warn: "#894B00", warnBg: "#FEFCE8", warnRing: "#D0870033", bad: "#E7000B", bad800: "#9F0712", badBg: "#FEF2F2", badRing: "#E7000B33", brand800: "#1C398E", brandRing: "#2B7FFF4D", grayRing: "#6A72824D",
  // the same roles as the POS palette
  surface: "#FFFFFF",          // buttons, fields, option cards, windows (Tremor secondary / input: white)
  brandDeep: "#1447E6",        // a blue button while pressed (a shade darker: blue-700)
  mutStrong: "#4A5565",        // grey text on a grey strip (gray-600)
  badOn: "#C10007",            // a red button while pressed (Tremor destructive hover: red-700)
  okOn: "#004F3B",             // a green button while pressed (emerald-900)
  onBrand: "#FFFFFF",          // text and icons on a solid blue, red, green or dark fill
  onBrandMut: "#EFF6FF",       // small text on a solid blue fill (blue-50)
  fill: "#E5E7EB", fillOn: "#D1D5DC",   // Tremor light button (gray-200, pressed gray-300)
  grayBg: "#F3F4F6",           // Tremor Tabs' grey strip, a neutral tinted box (gray-100)
  ink3: "#475467",             // a count on a grey badge
  scrim: "rgba(16,24,40,0.45)",   // behind a window
  amberBg: "#FFF4E5", amber: "#B54708",   // a driver alert's "!" (an order changed or cancelled)
};
export const F = { r: "Inter_400Regular", m: "Inter_500Medium", s: "Inter_600SemiBold", b: "Inter_700Bold" };
export const R = { sm: 6, md: 6, lg: 8 };
/** Tremor shadow-xs (buttons, fields, cards) */
export const shadowXs = { shadowColor: "#000000", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 };
/** Tremor shadow-lg (windows) */
export const shadowLg = { shadowColor: "#000000", shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 };
