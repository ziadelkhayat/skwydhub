// The one kit of building blocks every POS screen is drawn with, copying Tremor Raw (Button, Badge, Card, Input, Switch,
// Checkbox, Radio, Tabs, Divider, Callout, dropdown menu) for React Native. Screens don't draw their own buttons, fields or boxes.
// Touch sizes stay bigger than the web's; the colours, borders, corners and variants are Tremor's.
// Every part reads the palette (C) while drawing, so the dark theme reaches it. No animations (POS rule): presses only change colour.
import { useState, type ReactNode } from "react";
import { Pressable, Text, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { C, F, R, shadowMd, shadowXs } from "../lib/theme";
import { Icon } from "./Icon";
import { TextInput } from "./TextInput";

export function T({ w = "r", size = 15, color = C.ink, style, ...p }: TextProps & { w?: keyof typeof F; size?: number; color?: string }) {
  return <Text {...p} style={[{ fontFamily: F[w], fontSize: size, color }, style]} />;
}

/* ---------- Button ---------- */
type BtnKind = "primary" | "outline" | "soft" | "danger" | "ghost" | "light";
// Tremor Button variants: primary (blue, a shade darker while pressed), secondary = outline (white, gray-300 border, gray-50 pressed),
// light (gray-200), ghost (no box, gray-100 pressed), destructive = danger (red-600, red-700 pressed).
// "soft" is the selected look of Tremor's RadioCard (blue-50, blue border). Read while drawing (C changes with the theme)
const KIND = (): Record<BtnKind, { bg: string; bgOn: string; fg: string; border: string }> => ({
  primary: { bg: C.brandFill, bgOn: C.brandDeep, fg: C.onBrand, border: C.brandFill },
  outline: { bg: C.surface, bgOn: C.bg2, fg: C.ink, border: C.field },
  light: { bg: C.fill, bgOn: C.fillOn, fg: C.ink, border: C.fill },
  soft: { bg: C.brand50, bgOn: C.brand100, fg: C.brand800, border: C.brand500 },
  danger: { bg: C.badFill, bgOn: C.badOn, fg: C.onBrand, border: C.bad },
  ghost: { bg: "transparent", bgOn: C.line2, fg: C.ink, border: "transparent" },
});
/** a Tremor button's box, for a Pressable that must keep its own content */
const btnStyle = (kind: BtnKind, pressed: boolean, disabled?: boolean): ViewStyle => {
  const k = KIND()[kind];
  return { borderRadius: R.sm, borderWidth: 1, borderColor: k.border, backgroundColor: pressed ? k.bgOn : k.bg, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, opacity: disabled ? 0.45 : 1,
    ...(kind === "outline" || kind === "primary" || kind === "danger" ? shadowXs : null) };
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
/** a square Tremor button with only an icon (Close, Delete…); its label is read out */
export function IconBtn({ icon, label, kind = "outline", size = 46, iconSize = 20, color, style, ...p }:
  PressableProps & { icon: string; label: string; kind?: BtnKind; size?: number; iconSize?: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return <Btn kind={kind} height={size} accessibilityLabel={label} {...p} style={[{ width: size, paddingHorizontal: 0 }, style]}>
    <Icon name={icon} size={iconSize} color={color ?? (kind === "outline" || kind === "ghost" || kind === "light" ? C.ink2 : KIND()[kind].fg)} /></Btn>;
}

/* ---------- Badge ---------- */
type Tone = "gray" | "ok" | "brand" | "warn" | "bad";
const TONE = (): Record<Tone, [string, string, string]> => ({ gray: [C.bg2, C.ink2, C.grayRing], ok: [C.okBg, C.ok, C.okRing], brand: [C.brand50, C.brand800, C.brandRing], warn: [C.warnBg, C.warn, C.warnRing], bad: [C.badBg, C.bad800, C.badRing] });
// Tremor Badge: soft colour, 1px ring, 6px corners, px-2 py-1, semibold 12px
export function Pill({ text, tone = "gray", icon, style }: { text: string; tone?: Tone; icon?: string; style?: StyleProp<ViewStyle> }) {
  const t = TONE()[tone];
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: t[0], borderRadius: R.sm, borderWidth: 1, borderColor: t[2], paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start" }, style]}>
    {icon ? <Icon name={icon} size={12} color={t[1]} /> : null}<T w="s" size={12} color={t[1]}>{text}</T></View>;
}
/** a count on a round badge (held orders, new orders, a column's count): solid red or blue, or grey; edge: a ring in the colour behind it */
export function Count({ n, tone = "bad", edge, style }: { n: number | string; tone?: "bad" | "brand" | "gray"; edge?: string; style?: StyleProp<ViewStyle> }) {
  const bg = tone === "bad" ? C.badFill : tone === "brand" ? C.brandFill : C.line, fg = tone === "gray" ? C.ink3 : C.onBrand;
  return <View style={[{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: bg, alignItems: "center", justifyContent: "center", paddingHorizontal: edge ? 4 : 8 }, edge ? { borderWidth: 2, borderColor: edge } : null, style]}>
    <T w={edge ? "b" : "m"} size={edge ? 11 : 12} color={fg} style={{ fontVariant: ["tabular-nums"] }}>{n}</T></View>;
}

/* ---------- Card, tiles, Callout, Divider ---------- */
// the one tile surface (menu tiles, payment methods, option cards, picked chips…), as the web POS: 8 px corners, a gray-200 border,
// gray-50 while pressed; selected: blue-50 with a 2 px blue border (Tremor RadioCard)
export const tileSurface = (pressed: boolean, on = false): ViewStyle =>
  ({ borderRadius: R.tile, borderWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.line, backgroundColor: on ? C.brand50 : pressed ? C.bg2 : C.surface });

// Tremor Card: white (dark #090E1A), gray-200 border, shadow-xs
export const Card = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) =>
  <View {...p} style={[{ backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line }, shadowXs, style]} />;
/** a grey panel inside a card or window (a total, a line's summary) */
export const Well = ({ style, ...p }: { style?: StyleProp<ViewStyle>; children?: ReactNode }) =>
  <View {...p} style={[{ backgroundColor: C.bg2, borderRadius: R.sm }, style]} />;

// Tremor Callout: a soft box with a message (error, warning, success, info)
export function Callout({ tone = "brand", title, children, style }: { tone?: Tone; title?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = TONE()[tone];
  return <View style={[{ padding: 12, borderRadius: R.md, backgroundColor: t[0], gap: 2 }, style]}>
    {title ? <T w="s" size={14} color={tone === "warn" ? C.warn : t[1]}>{title}</T> : null}
    {typeof children === "string" ? <T w="m" size={14} color={t[1]}>{children}</T> : children}
  </View>;
}

// Tremor Divider: a 1 px gray-200 line (vertical: between two columns)
export const Divider = ({ vertical, soft, style }: { vertical?: boolean; soft?: boolean; style?: StyleProp<ViewStyle> }) =>
  <View style={[vertical ? { width: 1, alignSelf: "stretch" } : { height: 1 }, { backgroundColor: soft ? C.line2 : C.line }, style]} />;

/* ---------- Menu (Tremor DropdownMenu) ---------- */
/** a dropdown's box: white, gray-200 border, shadow-md */
export const menuSurface = (): ViewStyle => ({ backgroundColor: C.surface, borderRadius: R.md, borderWidth: 1, borderColor: C.line, ...shadowMd });
/** a line of a dropdown menu: gray-100 while pressed; with an icon and a label, or its own content */
export function MenuItem({ icon, label, danger, onPress, disabled, selected, children, style }: { icon?: string; label?: string; danger?: boolean; onPress?: () => void; disabled?: boolean; selected?: boolean; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected, disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 46, paddingHorizontal: 12, borderRadius: R.sm, backgroundColor: pressed ? C.line2 : "transparent", opacity: disabled ? 0.45 : 1 }, style]}>
    {children ?? <>{icon ? <Icon name={icon} size={20} color={danger ? C.bad : C.brand} /> : null}<T w="m" size={15} color={danger ? C.bad : C.ink}>{label}</T></>}
  </Pressable>;
}

/* ---------- Input ---------- */
// Tremor Input: white (dark gray-950), gray-300 border (dark gray-800), 6 px corners, shadow-xs, grey placeholder; blue border while typing,
// red border with an error. icon: a search field's magnifier inside, on the left; onClear: an ✕ on the right while there is text
const inputStyle = (focus = false, error = false): ViewStyle =>
  ({ borderWidth: 1, borderColor: error ? C.bad : focus ? C.brand500 : C.field, borderRadius: R.sm, backgroundColor: C.surface, ...shadowXs });
// minWidth 0: on the web an <input> has a built-in minimum width, so flex: 1 alone can't shrink it in a row of fields
export function Input({ icon, onClear, error, height = 46, size = 15, style, boxStyle, onFocus, onBlur, ...p }:
  TextInputProps & { icon?: string; onClear?: () => void; error?: boolean; height?: number; size?: number; boxStyle?: StyleProp<ViewStyle> }) {
  const [focus, setFocus] = useState(false), ml = !!p.multiline;
  const look = { fontFamily: F.r, fontSize: size, color: C.ink };
  const ev = { onFocus: (e: any) => { setFocus(true); onFocus?.(e); }, onBlur: (e: any) => { setFocus(false); onBlur?.(e); } };
  if (!icon && !onClear) return <TextInput placeholderTextColor={C.mut2} {...p} {...ev}
    style={[inputStyle(focus, error), look, { minWidth: 0 }, ml ? { minHeight: height, padding: 10, textAlignVertical: "top" } : { height, paddingHorizontal: 12 }, style]} />;
  return <View style={[inputStyle(focus, error), { flexDirection: "row", alignItems: "center", gap: 8, height, paddingHorizontal: 12, minWidth: 0 }, boxStyle]}>
    {icon ? <Icon name={icon} size={18} color={C.mut} /> : null}
    <TextInput placeholderTextColor={C.mut2} {...p} {...ev} style={[look, { flex: 1, minWidth: 0, height: height - 2 }, style]} />
    {onClear && p.value ? <Pressable accessibilityRole="button" accessibilityLabel="Clear" hitSlop={8} onPress={onClear}><Icon name="x" size={18} color={C.ink2} /></Pressable> : null}
  </View>;
}
/** a typed amount on its own (open price, opening cash, a discount): a field's box in its focused (blue) look, the amount in the middle */
export const AmountBox = ({ children, height = 56, style }: { children?: ReactNode; height?: number; style?: StyleProp<ViewStyle> }) =>
  <View style={[inputStyle(true), { alignSelf: "stretch", height, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 }, style]}>{children}</View>;
/** buttons joined in one outlined box (Tremor's input with buttons): the box, and each button in it (gray-50 while pressed) */
export const groupStyle = (): ViewStyle => ({ ...inputStyle(), flexDirection: "row", alignItems: "center", overflow: "hidden" });
export const groupBtn = (pressed: boolean): ViewStyle => ({ alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.bg2 : "transparent" });
/** − n + in one outlined box: a quantity */
// lessBin: − turns into a red bin (the last one: a tap removes it, as in the Call Center)
export function Stepper({ value, onLess, onMore, lessOff, moreOff, lessBin, lessLabel = "Less", moreLabel = "More", w = 36, h = 36, iconSize = 17, color = C.ink2, size = 15, style }:
  { value: ReactNode; onLess: () => void; onMore: () => void; lessOff?: boolean; moreOff?: boolean; lessBin?: boolean; lessLabel?: string; moreLabel?: string; w?: number; h?: number; iconSize?: number; color?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const b = (off: boolean | undefined, label: string, icon: string, on: () => void, col = color) =>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} disabled={off} onPress={on}
      style={({ pressed }) => [groupBtn(pressed), { width: w, height: h - 2 }]}><Icon name={icon} size={iconSize} color={off ? C.mut2 : col} /></Pressable>;
  return <View style={[groupStyle(), { height: h }, style]}>
    {lessBin ? b(lessOff, lessLabel, "trash", onLess, C.bad) : b(lessOff, lessLabel, "minus", onLess)}<T w="s" size={size} style={{ minWidth: 28, textAlign: "center", fontVariant: ["tabular-nums"] }}>{value}</T>{b(moreOff, moreLabel, "plus", onMore)}</View>;
}
/** Tremor Label: the name over a field */
export const Label = ({ children, style }: { children?: ReactNode; style?: StyleProp<TextStyle> }) => <T size={13} color={C.ink2} style={style}>{children}</T>;

/* ---------- Switch, Checkbox, Radio ---------- */
// Tremor Switch: a gray-200 track, blue when on, a white thumb (no slide: it just sits on the other side)
export function Switch({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return <Pressable accessibilityRole="switch" accessibilityState={{ checked: value, disabled }} accessibilityLabel={label} disabled={disabled} onPress={() => onChange(!value)}
    style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, opacity: disabled ? 0.45 : 1 }}>
    <View style={{ width: 44, height: 24, borderRadius: 12, padding: 2, backgroundColor: value ? C.brand500 : C.fill, alignItems: value ? "flex-end" : "flex-start" }}>
      <View style={[{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.onBrand }, shadowXs]} /></View>
    {label ? <T w="m" size={15}>{label}</T> : null}
  </Pressable>;
}
// Tremor Checkbox (drawn inside a row that is the checkbox): a white box with a gray-300 border; ticked: blue with a white tick
export const Checkbox = ({ on, size = 26 }: { on: boolean; size?: number }) =>
  <View style={{ width: size, height: size, borderRadius: Math.round(size / 4), borderWidth: 1, borderColor: on ? C.brand500 : C.field, backgroundColor: on ? C.brand500 : C.surface, alignItems: "center", justifyContent: "center" }}>
    {on ? <Icon name="check" size={Math.round(size * 0.6)} color={C.onBrand} /> : null}</View>;
// Tremor RadioGroup item (drawn inside a row that is the radio): a white circle with a gray-300 border; picked: blue with a white dot
export const Radio = ({ on, size = 20 }: { on: boolean; size?: number }) =>
  <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: on ? C.brand500 : C.field, backgroundColor: on ? C.brand500 : C.surface, alignItems: "center", justifyContent: "center" }}>
    {on ? <View style={{ width: size * 0.4, height: size * 0.4, borderRadius: size * 0.2, backgroundColor: C.onBrand }} /> : null}</View>;

/* ---------- Tabs ---------- */
// Tremor Tabs, "solid" variant: a gray-100 strip, the picked tab white with a gray-200 ring; a tab can show a count after its name
export function Tabs<K extends string>({ items, value, onChange, height = 40, style, size = 14 }: { items: readonly (readonly [K, string] | readonly [K, string, number | string | undefined])[]; value: K; onChange: (k: K) => void; height?: number; style?: StyleProp<ViewStyle>; size?: number }) {
  return <View style={[{ flexDirection: "row", backgroundColor: C.grayBg, borderRadius: R.md, padding: 4, gap: 4 }, style]}>
    {items.map(([k, t, n]) => { const on = value === k; return (
      <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(k)}
        style={[{ flex: 1, height, borderRadius: R.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingHorizontal: 8, borderWidth: 1, borderColor: on ? C.line : "transparent", backgroundColor: on ? C.surface : "transparent" }, on ? shadowXs : null]}>
        <T w="m" size={size} color={on ? C.ink : C.mutStrong} numberOfLines={1}>{t}</T>{n ? <T size={size - 2} color={C.mutStrong}>{n}</T> : null}
      </Pressable>); })}
  </View>;
}

/* ---------- Keypad ---------- */
// the 0–9 pad used for the activation code, PINs and amounts: Tremor blue number keys with white numbers; Clear and ⌫ outline (flatFn: no box)
export function Pad({ onKey, size = 72, flatFn, c = "Clear", round }: { onKey: (k: string) => void; size?: number; flatFn?: boolean; c?: string; navy?: boolean; round?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "c", "0", "b"], gap = round ? 16 : 12;
  return (
    <View style={{ width: size * 3 + gap * 2, flexDirection: "row", flexWrap: "wrap", gap }}>
      {keys.map(k => { const fn = k === "c" || k === "b", h = round ? size : flatFn ? Math.round(size * 0.82) : size;
        // round: the sign-in and activation screens — big round keys; Clear and ⌫ are grey text without a box
        const kind: BtnKind = !fn ? "primary" : round || flatFn ? "ghost" : "outline";
        return <Btn key={k} kind={kind} height={h} accessibilityLabel={k === "c" ? "Clear" : k === "b" ? "Delete" : k} onPress={() => onKey(k)}
          style={{ width: size, paddingHorizontal: 0, ...(round ? { borderRadius: size / 2 } : null) }}>
          <T w="m" size={fn ? (round ? 16 : 15) : round ? 30 : 24} color={fn ? C.mut : C.onBrand}>{k === "c" ? c : k === "b" ? "⌫" : k}</T>
        </Btn>; })}
    </View>
  );
}

// a screen reader hears how many digits are in, and hears it again after each key
export const Dots = ({ n, of = 5, navy }: { n: number; of?: number; navy?: boolean }) => (
  <View accessible accessibilityLabel={`${n} of ${of} digits entered`} accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 14 }}>
    {Array.from({ length: of }, (_, i) => <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < n ? (navy ? C.navy : C.brand) : C.surface, borderWidth: navy ? 2 : 1.5, borderColor: i < n ? (navy ? C.navy : C.brand) : C.field }} />)}
  </View>
);
