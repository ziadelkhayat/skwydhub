// Small building blocks copying Tremor Raw (Button, Badge, Card) for React Native. No animations (POS rule): presses only change colour.
import { Pressable, Text, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { C, F, R, shadowXs } from "../lib/theme";

export function T({ w = "r", size = 15, color = C.ink, style, ...p }: TextProps & { w?: keyof typeof F; size?: number; color?: string }) {
  return <Text {...p} style={[{ fontFamily: F[w], fontSize: size, color }, style]} />;
}

type BtnKind = "primary" | "outline" | "soft" | "danger" | "ghost" | "light";
// Tremor Button variants: primary (blue-600, pressed blue-500), secondary (white, gray-300 border), light (gray-200),
// ghost, destructive (red-600). "soft" is the selected look of Tremor's RadioCard (blue-50, blue border).
// read while drawing (C changes with the theme). White text stays on the blue and red buttons
const KIND = (): Record<BtnKind, { bg: string; bgOn: string; fg: string; border: string }> => ({
  primary: { bg: C.brand, bgOn: C.brandOn, fg: "#fff", border: C.brand },
  outline: { bg: C.surface, bgOn: C.bg2, fg: C.ink, border: C.field },
  light: { bg: C.fill, bgOn: C.fillOn, fg: C.ink, border: C.fill },
  soft: { bg: C.brand50, bgOn: C.brand100, fg: C.brand800, border: C.brand500 },
  danger: { bg: C.bad, bgOn: C.badOn, fg: "#fff", border: C.bad },
  ghost: { bg: "transparent", bgOn: C.line2, fg: C.ink, border: "transparent" },
});
export function Btn({ kind = "outline", label, sub, style, textStyle, height = 48, children, disabled, ...p }:
  PressableProps & { kind?: BtnKind; label?: string; sub?: string; height?: number; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  const k = KIND()[kind];
  return (
    <Pressable accessibilityRole="button" disabled={disabled} {...p}
      style={({ pressed }) => [{ height, borderRadius: R.sm, borderWidth: 1, borderColor: k.border, backgroundColor: pressed ? k.bgOn : k.bg, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, opacity: disabled ? 0.45 : 1 },
        (kind === "outline" || kind === "primary" || kind === "danger") && shadowXs, style]}>
      {children ?? <>
        <T w="m" size={14} color={k.fg} style={textStyle} numberOfLines={1}>{label}</T>
        {sub ? <T size={11} color={k.fg} style={{ opacity: 0.8 }} numberOfLines={1}>{sub}</T> : null}
      </>}
    </Pressable>
  );
}

// Tremor Badge: soft colour, 1px ring, 4px corners, semibold 12px
export function Pill({ text, tone = "gray" }: { text: string; tone?: "gray" | "ok" | "brand" | "warn" | "bad" }) {
  const t = { gray: [C.bg2, C.ink2, C.grayRing], ok: [C.okBg, C.ok, C.okRing], brand: [C.brand50, C.brand800, C.brandRing], warn: [C.warnBg, C.warn, C.warnRing], bad: [C.badBg, C.bad800, C.badRing] }[tone];
  return <View style={{ backgroundColor: t[0], borderRadius: 6, borderWidth: 1, borderColor: t[2], paddingHorizontal: 6, paddingVertical: 2, alignSelf: "flex-start" }}><T w="s" size={12} color={t[1]}>{text}</T></View>;
}

// the one tile surface (menu tiles, payment methods, option cards…), as the web POS: 8 px corners, a gray-200 border,
// gray-50 while pressed; selected: blue-50 with a 2 px blue border
export const tileSurface = (pressed: boolean, on = false): ViewStyle =>
  ({ borderRadius: R.tile, borderWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.line, backgroundColor: on ? C.brand50 : pressed ? C.bg2 : C.surface });

export const Card = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) =>
  <View {...p} style={[{ backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line }, shadowXs, style]} />;

// the 0–9 pad used for the activation code and PINs
export function Pad({ onKey, size = 72, flatFn, c = "Clear", navy, round }: { onKey: (k: string) => void; size?: number; flatFn?: boolean; c?: string; navy?: boolean; round?: boolean }) {   // flatFn: Clear and ⌫ without a box; navy: white keys without a border, navy numbers (sign-in)
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "c", "0", "b"];
  // round: the sign-in and activation screens — big round Tremor blue keys with white numbers; Clear and ⌫ are grey text
  if (round) return (
    <View style={{ width: size * 3 + 32, flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
      {keys.map(k => { const fn = k === "c" || k === "b"; return (
        <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === "c" ? "Clear" : k === "b" ? "Delete" : k} onPress={() => onKey(k)}
          style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] },
            fn ? { backgroundColor: pressed ? C.bg2 : "transparent" } : { backgroundColor: pressed ? C.brandOn : C.brand }]}>
          <T w="m" size={fn ? 16 : 30} color={fn ? C.mut : "#fff"}>{k === "c" ? c : k === "b" ? "⌫" : k}</T>
        </Pressable>); })}
    </View>
  );
  return (
    <View style={{ width: size * 3 + 24, flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {keys.map(k => (
        <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === "c" ? "Clear" : k === "b" ? "Delete" : k} onPress={() => onKey(k)}
          style={({ pressed }) => flatFn && (k === "c" || k === "b") ? { width: size, height: Math.round(size * 0.82), borderRadius: R.lg, backgroundColor: pressed ? C.brand50 : "transparent", alignItems: "center", justifyContent: "center" }
            : k === "c" || k === "b" ? [{ width: size, height: flatFn ? Math.round(size * 0.82) : size, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: pressed ? C.bg2 : C.surface, alignItems: "center", justifyContent: "center" }, shadowXs]
            : [{ width: size, height: flatFn ? Math.round(size * 0.82) : size, borderRadius: R.lg, backgroundColor: pressed ? C.brandOn : C.brand, alignItems: "center", justifyContent: "center" }, shadowXs]}>{/* number keys: Tremor blue with white numbers */}
          <T w="m" size={k === "c" || k === "b" ? 15 : 24} color={k === "c" || k === "b" ? C.mut : "#fff"}>{k === "c" ? c : k === "b" ? "⌫" : k}</T>
        </Pressable>
      ))}
    </View>
  );
}

export const Dots = ({ n, of = 5, navy }: { n: number; of?: number; navy?: boolean }) => (
  <View style={{ flexDirection: "row", gap: 14 }}>
    {Array.from({ length: of }, (_, i) => <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < n ? (navy ? C.navy : C.brand) : C.surface, borderWidth: navy ? 2 : 1.5, borderColor: i < n ? (navy ? C.navy : C.brand) : C.field }} />)}
  </View>
);
