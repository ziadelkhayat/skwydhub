// The text field that opens the POS's own on-screen keyboard (Keyboard.tsx draws the keyboard), and which field it types into.
// Kept apart from the keyboard so the kit's Input can use it (the keyboard itself is drawn with the kit).
import { useEffect, useRef, useState } from "react";
import { Platform, TextInput as RNTextInput, type TextInputProps } from "react-native";
import { C, isDark } from "../lib/theme";

export type Target = { id: number; get: () => string; set: (v: string) => void; multiline: boolean; max?: number; phone?: boolean };
let cur: Target | null = null, ids = 0;
const subs = new Set<() => void>();
export const show = (t: Target | null) => { cur = t; subs.forEach(f => f()); };
export function useTarget() { const [, tick] = useState(0); useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []); return cur; }

export const KEY_H = 54, GAP = 7, PAD = 8;
export const KB_H = PAD * 2 + KEY_H * 4 + GAP * 3;
/** how much of the bottom of the screen the keyboard covers (0 when closed); windows move up by this much */
export const useKbHeight = () => (useTarget() ? KB_H : 0);

const isNum = (k?: string) => /numeric|decimal|phone|number/.test(String(k || ""));

/** a drop-in for React Native's TextInput that opens the POS keyboard instead of the tablet's */
export function TextInput(props: TextInputProps) {
  const id = useRef(++ids).current, p = useRef(props); p.current = props;
  const phone = props.keyboardType === "phone-pad", own = (phone || !isNum(props.keyboardType as string)) && props.editable !== false;
  useEffect(() => () => { if (cur?.id === id) show(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the theme's text and grey placeholder (a field can set its own)
  const look = { placeholderTextColor: C.mut2, keyboardAppearance: isDark() ? "dark" as const : "light" as const }, style = [{ color: C.ink }, props.style];
  if (!own) return <RNTextInput {...look} {...props} style={style} />;
  const open = () => show({ id, get: () => String(p.current.value ?? ""), set: v => p.current.onChangeText?.(v), multiline: !!props.multiline, max: props.maxLength, phone });
  return <RNTextInput {...look} {...props} style={style} showSoftInputOnFocus={false} {...(Platform.OS === "web" ? ({ inputMode: "none" } as any) : {})}
    onFocus={e => { open(); props.onFocus?.(e); }} onPressIn={e => { open(); props.onPressIn?.(e); }} />;
}
