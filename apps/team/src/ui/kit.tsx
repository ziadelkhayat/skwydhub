// The one kit of building blocks every Team / Driver / Insights screen is drawn with, copying Tremor Raw (Button, Badge, Card,
// Input, Checkbox, Tabs, Divider, Callout) for React Native — the same parts as the POS kit. Screens don't draw their own buttons,
// fields or boxes. Touch sizes stay phone-sized; the colours, borders, corners and variants are Tremor's.
// No animations (POS rule): presses only change colour.
import { useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { C, F, R, isDark, shadowXs } from "../lib/theme";
import { Icon } from "./Icon";

export function T({ w = "r", size = 15, color = C.ink, style, ...p }: TextProps & { w?: keyof typeof F; size?: number; color?: string }) {
  return <Text {...p} style={[{ fontFamily: F[w], fontSize: size, color }, style]} />;
}

/* ---------- Button ---------- */
type BtnKind = "primary" | "outline" | "soft" | "danger" | "ghost" | "light" | "success";
// Tremor Button variants: primary (blue, a shade darker while pressed), secondary = outline (white, gray-300 border, gray-50 pressed),
// light (gray-200), ghost (no box, gray-100 pressed), destructive = danger (red-600, red-700 pressed).
// "soft" is the selected look of Tremor's RadioCard (blue-50, blue border); "success" is primary in the app's green (Paid & Delivered).
// a function, so the colours are read while drawing (they change with Light / Dark)
const KIND = (): Record<BtnKind, { bg: string; bgOn: string; fg: string; border: string }> => ({
  primary: { bg: C.brandFill, bgOn: C.brandDeep, fg: C.onBrand, border: C.brandFill },
  outline: { bg: C.surface, bgOn: C.bg2, fg: C.ink, border: C.field },
  light: { bg: C.fill, bgOn: C.fillOn, fg: C.ink, border: C.fill },
  soft: { bg: C.brand50, bgOn: C.brand100, fg: C.brand800, border: C.brand500 },
  danger: { bg: C.badFill, bgOn: C.badOn, fg: C.onBrand, border: C.badFill },
  ghost: { bg: "transparent", bgOn: C.line2, fg: C.ink, border: "transparent" },
  success: { bg: C.okSolid, bgOn: C.okOn, fg: C.onBrand, border: C.okSolid },
});
/** a Tremor button's box, for a Pressable that must keep its own content */
const btnStyle = (kind: BtnKind, pressed: boolean, disabled?: boolean): ViewStyle => {
  const k = KIND()[kind];
  return { borderRadius: R.sm, borderWidth: 1, borderColor: k.border, backgroundColor: pressed ? k.bgOn : k.bg, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, opacity: disabled ? 0.45 : 1,
    ...(kind === "ghost" || kind === "soft" || kind === "light" ? null : shadowXs) };
};
export function Btn({ kind = "outline", label, sub, style, textStyle, height = 48, children, disabled, ...p }:
  PressableProps & { kind?: BtnKind; label?: string; sub?: string; height?: number; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle> }) {
  const k = KIND()[kind];
  return (
    <Pressable accessibilityRole="button" disabled={disabled} {...p} style={({ pressed }) => [{ height }, btnStyle(kind, pressed, !!disabled), style]}>
      {children ?? <>
        <T w="m" size={14} color={k.fg} style={textStyle} numberOfLines={1}>{label}</T>
        {sub ? <T size={11} color={k.fg} style={{ opacity: 0.8 }} numberOfLines={1}>{sub}</T> : null}
      </>}
    </Pressable>
  );
}
/** a square Tremor button with only an icon (Close, Send…); its label is read out */
export function IconBtn({ icon, label, kind = "outline", size = 46, iconSize = 20, color, style, ...p }:
  PressableProps & { icon: string; label: string; kind?: BtnKind; size?: number; iconSize?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return <Btn kind={kind} height={size} accessibilityLabel={label} {...p} style={[{ width: size, paddingHorizontal: 0 }, style]}>
    <Icon name={icon} size={iconSize} color={color ?? (kind === "outline" || kind === "ghost" || kind === "light" ? C.ink2 : KIND()[kind].fg)} /></Btn>;
}
/** a ghost button with the back chevron and the name of where it goes ("‹ Guides") */
export const BackBtn = ({ label, onPress }: { label: string; onPress: () => void }) =>
  <Btn kind="ghost" height={38} accessibilityLabel={label} onPress={onPress} style={{ alignSelf: "flex-start", flexDirection: "row", gap: 4, paddingHorizontal: 6 }}>
    <Icon name="back" size={18} color={C.ink2} /><T w="m">{label}</T></Btn>;

/* ---------- Badge ---------- */
type Tone = "gray" | "ok" | "brand" | "warn" | "bad";
const TONE = (): Record<Tone, [string, string, string]> => ({ gray: [C.bg2, C.ink2, C.grayRing], ok: [C.okBg, C.ok, C.okRing], brand: [C.brand50, C.brand800, C.brandRing], warn: [C.warnBg, C.warn, C.warnRing], bad: [C.badBg, C.bad800, C.badRing] });
// Tremor Badge: soft colour, 1px ring, 6px corners, px-2 py-1, semibold 12px
export function Pill({ text, tone = "gray", style }: { text: string; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const t = TONE()[tone];
  return <View style={[{ backgroundColor: t[0], borderRadius: R.sm, borderWidth: 1, borderColor: t[2], paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start" }, style]}><T w="s" size={12} color={t[1]}>{text}</T></View>;
}
/** a small red dot: something new (an unread chat, a new order, a request waiting) */
export const Dot = ({ style }: { style?: StyleProp<ViewStyle> }) => <View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.bad }, style]} />;

/* ---------- Card, tiles, Callout, Divider ---------- */
// Tremor Card: white, gray-200 border, 8 px corners, shadow-xs
export const Card = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) =>
  <View {...p} style={[{ backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line }, shadowXs, style]} />;
/** a grey panel inside a card (a number, a summary) */
export const Well = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) =>
  <View {...p} style={[{ backgroundColor: C.bg2, borderRadius: R.md }, style]} />;
// the one option-card surface (a colleague to swap with, a store or person to pick), as Tremor RadioCard: 8 px corners,
// a gray-200 border, gray-50 while pressed; picked: blue-50 with a 2 px blue border
export const tileSurface = (pressed: boolean, on = false): ViewStyle =>
  ({ borderRadius: R.lg, borderWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.line, backgroundColor: on ? C.brand50 : pressed ? C.bg2 : C.surface });
// Tremor Callout: a soft box with a message (error, warning, success, info)
export function Callout({ tone = "brand", title, children, style }: { tone?: Tone; title?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = TONE()[tone];
  return <View style={[{ padding: 12, borderRadius: R.md, backgroundColor: t[0], gap: 2 }, style]}>
    {title ? <T w="s" size={14} color={t[1]}>{title}</T> : null}
    {typeof children === "string" ? <T w="m" size={14} color={t[1]}>{children}</T> : children}
  </View>;
}
// Tremor Divider: a 1 px gray-200 line (soft: gray-100, between the rows of a list)
export const Divider = ({ soft, style }: { soft?: boolean; style?: StyleProp<ViewStyle> }) =>
  <View style={[{ height: 1, backgroundColor: soft ? C.line2 : C.line }, style]} />;
/** a round picture of a person or a kind of thing: initials or an icon on a soft colour (outline: a grey ring, no fill) */
export function Avatar({ text, icon, size = 40, bg = C.brand50, fg = C.brand, outline, textSize }: { text?: string; icon?: string; size?: number; bg?: string; fg?: string; outline?: boolean; textSize?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", ...(outline ? { borderWidth: 1, borderColor: C.line } : { backgroundColor: bg }) }}>
    {icon ? <Icon name={icon} size={Math.round(size / 2)} color={fg} /> : <T w={outline ? "m" : textSize ? "b" : "s"} size={textSize ?? (outline ? 12 : 15)} color={outline ? C.mut : fg}>{text}</T>}</View>;
}
/** a short message over the bottom of the screen (Saved, Couldn't send…) */
export const Toast = ({ text }: { text: string }) =>
  <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: 12, padding: 12, borderRadius: R.md, backgroundColor: C.tip, borderWidth: 1, borderColor: C.tipLine }}><T color={C.onBrand} style={{ textAlign: "center" }}>{text}</T></View>;

/* ---------- Input ---------- */
// Tremor Input: white, gray-300 border, 6 px corners, shadow-xs, grey placeholder; blue border while typing.
// icon: a search field's magnifier inside, on the left
const inputStyle = (focus = false, error = false): ViewStyle =>
  ({ borderWidth: 1, borderColor: error ? C.bad : focus ? C.brand500 : C.field, borderRadius: R.sm, backgroundColor: C.surface, ...shadowXs });
// minWidth 0: on the web an <input> has a built-in minimum width, so flex: 1 alone can't shrink it in a row of fields
export function Input({ icon, error, height = 46, size = 16, style, onFocus, onBlur, ...p }: TextInputProps & { icon?: string; error?: boolean; height?: number; size?: number }) {
  const [focus, setFocus] = useState(false), ml = !!p.multiline;
  const look = { fontFamily: F.r, fontSize: size, color: C.ink };
  const ev = { onFocus: (e: any) => { setFocus(true); onFocus?.(e); }, onBlur: (e: any) => { setFocus(false); onBlur?.(e); } };
  if (!icon) return <TextInput placeholderTextColor={C.mut2} keyboardAppearance={isDark() ? "dark" : "light"} {...p} {...ev}
    style={[inputStyle(focus, error), look, { minWidth: 0 }, ml ? { minHeight: height, paddingHorizontal: 12, paddingTop: 10, textAlignVertical: "top" } : { height, paddingHorizontal: 12 }, style]} />;
  return <View style={[inputStyle(focus, error), { flexDirection: "row", alignItems: "center", gap: 8, height, paddingHorizontal: 12, minWidth: 0 }]}>
    <Icon name={icon} size={18} color={C.mut} />
    <TextInput placeholderTextColor={C.mut2} keyboardAppearance={isDark() ? "dark" : "light"} {...p} {...ev} style={[look, { flex: 1, minWidth: 0, height: height - 2 }, style]} />
  </View>;
}
/** a button drawn as a field (a country code to pick): the field's box, gray-50 while pressed */
export function FieldBtn({ height = 46, style, children, ...p }: PressableProps & { height?: number; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return <Pressable accessibilityRole="button" {...p} style={({ pressed }) => [inputStyle(), { height, paddingHorizontal: 12, justifyContent: "center" }, pressed ? { backgroundColor: C.bg2 } : null, style]}>{children}</Pressable>;
}
/** Tremor Label: the name over a field */
export const Label = ({ children, style }: { children?: ReactNode; style?: StyleProp<TextStyle> }) => <T size={13} color={C.ink2} style={style}>{children}</T>;

/* ---------- Checkbox ---------- */
// Tremor Checkbox (drawn inside a row that is the checkbox): a white box with a gray-300 border; ticked: blue with a white tick
export const Checkbox = ({ on, size = 24 }: { on: boolean; size?: number }) =>
  <View style={{ width: size, height: size, borderRadius: Math.round(size / 4), borderWidth: 1, borderColor: on ? C.brand500 : C.field, backgroundColor: on ? C.brand500 : C.surface, alignItems: "center", justifyContent: "center" }}>
    {on ? <Icon name="check" size={Math.round(size * 0.6)} color={C.onBrand} sw={2.4} /> : null}</View>;

/* ---------- Tabs ---------- */
// Tremor Tabs, "solid" variant: a gray-100 strip, the picked tab white with a gray-200 ring; a tab can show a count after its name
export function Tabs<K extends string>({ items, value, onChange, height = 36, style, size = 13 }: { items: readonly (readonly [K, string] | readonly [K, string, number | string | undefined])[]; value: K; onChange: (k: K) => void; height?: number; style?: StyleProp<ViewStyle>; size?: number }) {
  return <View style={[{ flexDirection: "row", backgroundColor: C.grayBg, borderRadius: R.md, padding: 4, gap: 4 }, style]}>
    {items.map(([k, t, n]) => { const on = value === k; return (
      <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(k)}
        style={[{ flex: 1, height, borderRadius: R.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 8, borderWidth: 1, borderColor: on ? C.line : "transparent", backgroundColor: on ? C.surface : "transparent" }, on ? shadowXs : null]}>
        <T w="m" size={size} color={on ? C.ink : C.mutStrong} numberOfLines={1}>{t}</T>{n != null && n !== "" ? <T size={size - 1} color={C.mutStrong}>{n}</T> : null}
      </Pressable>); })}
  </View>;
}
/** the app's bottom navigation: an icon and a name per screen, the open one blue on blue-50; a red dot when something is new there */
export function TabBar<K extends string>({ items, value, onChange }: { items: readonly (readonly [K, string, string, boolean?])[]; value: K; onChange: (k: K) => void }) {
  return <View style={{ flexDirection: "row", borderTopWidth: 1, borderColor: C.line, padding: 6, backgroundColor: C.surface }}>
    {items.map(([k, t, i, red]) => { const on = value === k;
      return <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(k)}
        style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 3, paddingVertical: 7, borderRadius: R.md, backgroundColor: on ? C.brand50 : pressed ? C.line2 : "transparent" })}>
        <Icon name={i} size={22} color={on ? C.brand : C.mut} /><T size={11} w="m" color={on ? C.brand : C.mut}>{t}</T>
        {red ? <Dot style={{ position: "absolute", top: 4, right: "28%" }} /> : null}
      </Pressable>; })}
  </View>;
}
