"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The on-screen keys for every plain field of the POS tablet: a phone or number field opens the numpad, a text field the keyboard
// (the tablet's own keyboard stays closed). Fields that already bring their own keys (inputMode="none": search, notes) are left alone.
import { Button } from "@/components/tremor/Button";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { NumPad } from "./Pickers";
import { Keyboard } from "./Touch";
import { touchUI } from "./touch-lib";

type Field = HTMLInputElement | HTMLTextAreaElement;
type Kind = "text" | "tel" | "dec";
const SKIP = ["checkbox", "radio", "range", "date", "time", "datetime-local", "month", "week", "file", "color", "hidden", "button", "submit", "reset", "image"];

// which keys a field gets; null: none (not a field, read-only, or it has its own keys)
function kindOf(el: EventTarget | null): Kind | null {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.readOnly || el.disabled) return null;
  if (el instanceof HTMLInputElement && SKIP.includes(el.type)) return null;
  const k = el.dataset.osk as Kind | undefined; if (k) return k;
  const im = el.getAttribute("inputmode");
  if (im === "none") return null;   // a field with its own on-screen keys
  const kind: Kind = im === "decimal" ? "dec" : el.type === "tel" || el.type === "number" || im === "tel" || im === "numeric" ? "tel" : "text";
  el.dataset.osk = kind; el.setAttribute("inputmode", "none");   // keep the tablet's keyboard closed
  return kind;
}
// types into the field the way React sees it (its onChange runs)
function put(el: Field, v: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

export function TouchKeys() {
  const [cur, setCur] = useState<{ el: Field; kind: Kind; was: string } | null>(null), [, tick] = useState(0);
  useEffect(() => {
    if (!touchUI()) return;
    // pointerdown comes before the focus, so the field is marked before the tablet would open its own keyboard
    const down = (e: PointerEvent) => { kindOf(e.target); };
    const fin = (e: FocusEvent) => { const kind = kindOf(e.target); if (kind) { const el = e.target as Field; setCur(c => c?.el === el ? c : { el, kind, was: el.value }); requestAnimationFrame(() => el.scrollIntoView({ block: "nearest" })); } };
    const fout = () => setTimeout(() => { const a = document.activeElement; if (!kindOf(a)) setCur(null); }, 0);
    const inp = () => tick(n => n + 1);   // the keyboard's capitals follow the text
    document.addEventListener("pointerdown", down, true); document.addEventListener("focusin", fin); document.addEventListener("focusout", fout); document.addEventListener("input", inp, true);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("focusin", fin); document.removeEventListener("focusout", fout); document.removeEventListener("input", inp, true); };
  }, []);
  // the field went away (its window closed)
  useEffect(() => { if (!cur) return; const t = setInterval(() => { if (!cur.el.isConnected) setCur(null); }, 300); return () => clearInterval(t); }, [cur]);
  // room under the window's fields, so the keys never cover the field being typed in
  useEffect(() => { document.documentElement.classList.toggle("pos-osk", !!cur); return () => document.documentElement.classList.remove("pos-osk"); }, [cur]);
  if (!cur) return null;
  const { el, kind } = cur, done = () => { el.blur(); setCur(null); };
  if (kind === "text") return <Keyboard value={el.value} onKey={k => k === "\b" ? put(el, el.value.slice(0, -1)) : k === "\n" ? (el instanceof HTMLTextAreaElement ? put(el, el.value + "\n") : done()) : put(el, el.value + k)} />;
  const key = (k: string) => put(el, k === "b" ? el.value.slice(0, -1) : k === "c" ? "" : k === "." && el.value.includes(".") ? el.value : el.value + k);
  // a number: a small window in the middle (as Foodics), Cancel puts back what was there, Done keeps it
  const cancel = () => { put(el, cur.was); done(); };
  const label = (el.labels?.[0]?.innerText || el.getAttribute("aria-label") || el.placeholder || "Number").replace(/\s*\*\s*$/, "");
  return createPortal(
    <div className="pos-kb fixed inset-0 z-[70] flex items-center justify-center bg-black/40" onPointerDown={e => { e.preventDefault(); if (e.target === e.currentTarget) done(); }}>
      <div className="w-[380px] overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-950" role="dialog" aria-label={label}>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-gray-200 bg-gray-50 px-2 py-1.5 dark:border-gray-900 dark:bg-gray-900/60">
          <Button type="button" variant="ghost" onClick={cancel} className="h-11 justify-self-start px-3 text-base font-medium text-blue-600 dark:text-blue-500">Cancel</Button>
          <span className="truncate text-base font-semibold text-gray-900 dark:text-gray-50">{label}</span>
          <Button type="button" variant="ghost" onClick={done} className="h-11 justify-self-end px-3 text-base font-bold text-blue-600 dark:text-blue-500">Done</Button>
        </div>
        <div className="space-y-2.5 p-4">
          <div className="flex h-16 items-center justify-end overflow-hidden rounded-lg border-2 border-blue-600 px-4 text-3xl font-semibold tabular-nums text-gray-900 dark:border-blue-500 dark:text-gray-50">{el.value || "\u00a0"}</div>
          <NumPad onKey={key} dot={kind === "dec"} />
        </div>
      </div>
    </div>, document.body);
}
