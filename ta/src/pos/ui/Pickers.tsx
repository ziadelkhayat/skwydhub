"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The windows the register opens over the sale, from Tremor: modifiers, variants, a number (open price, table…), a cart line's note / discount.
// Same rules as modpick.js: min/max per modifier, free options, repeatable options, a note on the item.
import { RiAddLine, RiCheckLine, RiDeleteBack2Line, RiDeleteBinLine, RiRestaurantLine, RiSubtractLine } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { Input } from "@/components/tremor/Input";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { Textarea } from "@/components/tremor/Textarea";
import { cx, focusRing } from "@/components/tremor/utils";
import { Children, Fragment, isValidElement, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { modRule, type ModData, type ModOpt } from "../lib/pos";
import { Keyboard, Main, Panel } from "./Touch";
import { AreaCtx, touchUI } from "./touch-lib";
import { rowKeys } from "@/lib/row-keys";

/** a Tremor dialog that answers once */
export function Sheet({ title, onClose, width = 680, children, footer, back }: { title: string; onClose: () => void; width?: number; children: ReactNode; footer?: ReactNode; back?: string }) {
  // on the register: in the menu's place, in the same rounded window as Discount
  const area = useContext(AreaCtx);
  // on the register: the window's buttons go to the top right like every page (Save, Print, Add…); Cancel and Close go, the ✕ / Back already closes
  const acts = footer ? Children.toArray(isValidElement(footer) && footer.type === Fragment ? (footer.props as any).children : footer).filter(c => {
    if (!isValidElement(c)) return false; if (c.type === "span") return false;
    const t = (c.props as any).children; return !(typeof t === "string" && /^(Cancel|Close)$/.test(t.trim())); }) : [];
  if (area) return (
    <Panel area={area} title={title} onClose={onClose} back={back} className="flex flex-col"
      action={acts.length ? <div className="flex shrink-0 items-center gap-3 [&>button]:h-14 [&>button]:min-w-36 [&>button]:rounded-md [&>button]:px-7 [&>button]:text-base">{acts}</div> : undefined}>
      <div className="mx-auto w-full" style={{ maxWidth: Math.max(width, 420) }}>{children}</div>
    </Panel>);
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto" style={{ maxWidth: width }}>
        <DialogHeader><DialogTitle className="truncate">{title}</DialogTitle></DialogHeader>
        <div className="mt-4">{children}</div>
        {footer ? <DialogFooter className="mt-6 items-center gap-2">{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}

/** the item's note and quantity, fixed at the top of an item window; a tap on the note opens the keyboard under it */
function NoteQtyBar({ note, setNote, qty, setQty, minQty = 1, noQty }: { note: string; setNote: (f: (s: string) => string) => void; qty: number; setQty: (f: (n: number) => number) => void; minQty?: number; noQty?: boolean }) {
  const [kb, setKb] = useState(false);
  return (
    <div className="shrink-0 border-b border-gray-100 px-5 py-3.5 dark:border-gray-800">
      <div className="flex items-center gap-3">
        <Input value={note} inputMode="none" readOnly={false} onFocus={() => setKb(true)} onClick={() => setKb(true)} onChange={e => setNote(() => e.target.value)} placeholder="Note for this item" aria-label="Item note" className="flex-1 [&_input]:!min-h-14 [&_input]:!h-14 [&_input]:!rounded-md [&_input]:!text-base" />
        {kb ? <Button variant="secondary" className="h-14 rounded-md px-5 text-base" onClick={() => setKb(false)}>Done</Button> : null}
        {noQty ? null : <Stepper n={qty} onLess={() => setQty(q => Math.max(minQty, q - 1))} onMore={() => setQty(q => Math.min(999, q + 1))} lessOff={qty <= minQty} />}
      </div>
      {kb ? <><Keyboard value={note} onKey={k => setNote(m => k === "\b" ? m.slice(0, -1) : k === "\n" ? m : (m + k).slice(0, 200))} /></> : null}
    </div>);
}

/** a − n + stepper from Tremor buttons */
// − and + everywhere (POS and Call Center): big touch boxes in the system's light blue, outlined so they stand out
export const STEP_BTN = "size-12 shrink-0 p-0 text-2xl leading-none";   // on a Tremor secondary Button
export const Stepper = ({ n, onLess, onMore, lessOff }: { n: number; onLess: () => void; onMore: () => void; lessOff?: boolean }) => (
  <div className="flex items-center gap-2">
    <Button type="button" variant="secondary" aria-label="One less" disabled={lessOff} onClick={onLess} className={STEP_BTN}><RiSubtractLine className="size-6" aria-hidden="true" /></Button>
    <span className="min-w-10 text-center text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{n}</span>
    <Button type="button" variant="secondary" aria-label="One more" onClick={onMore} className={STEP_BTN}><RiAddLine className="size-6" aria-hidden="true" /></Button>
  </div>);

export type Picked = { options: { id: string; modifierId: string; name: string; price: number }[]; unitPrice: number; mods: string; note: string; qty?: number };
// edit: a cart line being changed (its options start picked, its note filled in, the button says Save)
// area: the options open in the menu's place on the register, big for touch, the cart stays in view
export function ModPicker({ name, basePrice, data, money, onDone, edit, area, onRemove }: { name: string; basePrice: number; data: ModData; money: (n: number) => string; onDone: (r: Picked | null) => void; onRemove?: () => void;
  edit?: { options: { id: string; modifierId?: string }[]; note?: string; qty?: number }; area?: { cartW: string } }) {
  const links = data.links.map(l => ({ ...l, opts: data.options.filter(o => o.modifierId === l.modifierId) }));
  const [sel, setSel] = useState<Record<string, number>[]>(() => links.map(l => { const m: Record<string, number> = {};
    if (edit) { edit.options.forEach(o => { if (l.opts.some(y => y.id === o.id) && (!o.modifierId || o.modifierId === l.modifierId)) m[o.id] = (m[o.id] || 0) + 1; }); return m; }
    (l.defaults || []).forEach(id => { if (l.opts.some(o => o.id === id)) m[id] = 1; }); return m; }));
  // as on the Android POS: a note for this item and how many, at the bottom of the window (the note is typed on the on-screen keyboard)
  const [note, setNote] = useState(edit?.note || ""), [err, setErr] = useState(""), [qty, setQty] = useState(edit?.qty || 1), [kb, setKb] = useState(false);
  // editing a cart line: Save stays greyed until something changes
  const [start] = useState(() => JSON.stringify({ sel, note: edit?.note || "", qty: edit?.qty || 1 })), same = !!edit && JSON.stringify({ sel, note, qty }) === start;
  const cnt = (gi: number) => Object.values(sel[gi]).reduce((a, n) => a + n, 0);
  const units = (gi: number) => links[gi].opts.flatMap(o => Array(sel[gi][o.id] || 0).fill(o) as ModOpt[]);
  const price = () => { let t = basePrice; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { if (free > 0) free--; else t += o.price; }); }); return t; };
  const tap = (gi: number, o: ModOpt, d = 1) => {
    const l = links[gi], mx = +(l.max || 0), n = (sel[gi][o.id] || 0);
    setSel(s => s.map((m, j) => {
      if (j !== gi) return m;
      if (mx === 1) return n ? {} : { [o.id]: 1 };
      if (!l.multi) { if (n) { const { [o.id]: _, ...rest } = m; return rest; } return mx && cnt(gi) >= mx ? m : { ...m, [o.id]: 1 }; }
      const v = n + d; if (d > 0 && mx && cnt(gi) >= mx) return m;
      if (v <= 0) { const { [o.id]: _, ...rest } = m; return rest; } return { ...m, [o.id]: v };
    }));
    setErr("");
  };
  const ok = () => {
    const bad = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0));
    if (bad >= 0) return setErr(`${data.groups[links[bad].modifierId]?.name || "Options"}: ${modRule(links[bad]).toLowerCase()}`);
    const chosen: Picked["options"] = []; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { const c = free > 0 ? 0 : o.price; if (free > 0) free--; chosen.push({ id: o.id, modifierId: l.modifierId, name: o.name, price: c }); }); });
    const tally: { name: string; n: number }[] = []; chosen.forEach(o => { const t = tally.find(y => y.name === o.name); if (t) t.n++; else tally.push({ name: o.name, n: 1 }); });
    onDone({ options: chosen, unitPrice: +price().toFixed(2), mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), note: note.trim(), qty });
  };
  // the first required group still short of picks: Add stays greyed and names it
  const missing = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0)), missName = missing >= 0 ? data.groups[links[missing].modifierId]?.name || "Options" : "";
  const RB = cx("flex size-10 shrink-0 items-center justify-center rounded-full text-2xl font-semibold leading-none", focusRing);   // a round touch button inside the tile's stepper
  const groups = links.map((l, gi) => { const mx = +(l.max || 0), need = +(l.min || 0), short = cnt(gi) < need, rep = l.multi && mx !== 1;
    return (
    <section key={l.modifierId} className="mb-6">
      <div className="mb-2.5 flex items-center gap-2">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{data.groups[l.modifierId]?.name || "Options"}</h3>
        {/* Required (red) / Optional (grey); a group that takes several shows how many are picked */}
        <Badge variant={need ? "error" : "neutral"}>{need ? "Required" : "Optional"} · {modRule(l).toLowerCase()}</Badge>
        {mx > 1 || (l.multi && !mx) ? <Badge variant="default">{cnt(gi)}{mx ? " of " + mx : " picked"}</Badge> : null}
        {+(l.free || 0) ? <span className="text-sm text-gray-500">{l.free} free</span> : null}
      </div>
      <div className="grid auto-rows-[112px] grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{/* every option tile the same size */}
        {l.opts.map(o => { const n = sel[gi][o.id] || 0, full = !!mx && mx > 1 && cnt(gi) >= mx, dis = o.oos || (full && !n);
          return (
            <Card key={o.id} asChild className={cx("relative flex h-full flex-col items-start justify-start gap-0.5 overflow-hidden rounded-lg px-3.5 py-3 text-left !border-0 shadow-none",
              n ? "!border !border-blue-500 !bg-blue-50 ring-2 ring-blue-200 dark:!bg-blue-500/10 dark:ring-blue-700/30"
                : cx("!border !bg-white dark:!bg-[#090E1A]", short && !o.oos ? "!border-red-300 dark:!border-red-500/50" : "!border-gray-200 dark:!border-gray-800"), dis && "opacity-45")}>
              <button type="button" disabled={dis} onClick={() => tap(gi, o)} aria-label={o.name + (n ? ", " + n + " picked" : "")}>
                <span className="line-clamp-2 text-base font-medium leading-snug text-gray-900 dark:text-gray-50">{o.name}</span>
                <span className={cx("text-sm", o.oos ? "text-amber-600" : "text-blue-700 dark:text-blue-400")}>{o.oos ? "Out of stock" : o.price ? "+" + money(o.price) : "Free"}</span>
                {rep ? (
                  // several of the same: + alone at 0; bin · 1 · + at one; − · n · + above (bottom right, big for fingers)
                  <span className={cx("absolute bottom-2 right-2 flex items-center gap-0.5 rounded-full p-0.5", n ? "bg-blue-600" : "")}>
                    {n ? <span role="button" {...rowKeys(() => tap(gi, o, -1))} aria-label={n === 1 ? "Remove " + o.name : "One less " + o.name} onClick={e => { e.stopPropagation(); tap(gi, o, -1); }}
                      className={cx(RB, n === 1 ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" : "bg-white text-blue-700 dark:bg-gray-950 dark:text-blue-400")}>{n === 1 ? <RiDeleteBinLine className="size-[18px]" aria-hidden="true" /> : <RiSubtractLine className="size-[18px]" aria-hidden="true" />}</span> : null}
                    {n ? <span className="min-w-7 text-center text-base font-semibold tabular-nums text-white">{n}</span> : null}
                    <span role="button" {...rowKeys(() => { if (!full) tap(gi, o, 1); })} aria-label={"One more " + o.name} onClick={e => { e.stopPropagation(); if (!full) tap(gi, o, 1); }}
                      className={cx(RB, n ? "bg-white text-blue-700 dark:bg-gray-950 dark:text-blue-400" : "bg-blue-600 text-white", full && "opacity-40")}><RiAddLine className="size-[18px]" aria-hidden="true" /></span>
                  </span>)
                  : n ? <span className="absolute bottom-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-blue-600 text-white"><RiCheckLine className="size-4" aria-hidden="true" /></span>
                  : <span className="absolute bottom-3 right-3 size-6 rounded-full ring-2 ring-inset ring-blue-200 dark:ring-blue-500/40" aria-hidden />}
              </button>
            </Card>); })}
      </div>
    </section>); });
  if (area) return (
    // the options open in the menu's place, in the same rounded window as Discount; the cart stays in view
    <Panel area={area} icon={RiRestaurantLine} title={name} onClose={() => onDone(null)} className="flex flex-col p-0"
      action={<>{onRemove ? <Button variant="secondary" className="h-14 shrink-0 gap-2 rounded-md px-5 text-base !text-red-600 dark:!text-red-500" onClick={onRemove}><RiDeleteBinLine className="size-5" aria-hidden="true" />Remove item</Button> : null}
        <Button className="h-14 shrink-0 rounded-md px-7 text-base" disabled={same || missing >= 0} onClick={ok}>{(missing >= 0 ? "Pick " + missName + " · " : edit ? "Save · " : "Add · ") + money(price() * qty)}</Button></>}>
      {err ? <p className="px-5 pt-3 text-sm text-red-600 dark:text-red-500">{err}</p> : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{groups}</div>
      <div className="flex shrink-0 items-center gap-3 border-t border-gray-200 px-5 py-3 dark:border-gray-800">
        <Input inputMode="none" value={note} onFocus={() => setKb(true)} onChange={e => setNote(e.target.value)} placeholder="Note for this item" aria-label="Item note" className="flex-1" inputClassName="h-14 text-base" />
        <Stepper n={qty} lessOff={qty <= 1} onLess={() => setQty(q => Math.max(1, q - 1))} onMore={() => setQty(q => Math.min(99, q + 1))} />
      </div>
      {kb ? <Keyboard value={note} onKey={k => (k === "\n" ? setKb(false) : setNote(v => (k === "\b" ? v.slice(0, -1) : (v + k).slice(0, 200))))} /> : null}
    </Panel>);
  return (
    <Sheet title={name} onClose={() => onDone(null)} footer={<>
      <span className="flex-1 text-sm text-red-600 dark:text-red-500">{err}</span>
      <Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button>
      <Button onClick={ok}>{(edit ? "Save · " : "Add · ") + money(price() * qty)}</Button></>}>
      {groups}
      <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-50">Item note</h3>
      <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder="No onions, extra spicy…" />
    </Sheet>);
}

export function VariantPicker({ name, setName, list, money, onDone }: { name: string; setName?: string; list: { name: string; price: number; id: string; oos?: boolean }[]; money: (n: number) => string; onDone: (id: string | null) => void }) {
  return (
    <Sheet title={name} onClose={() => onDone(null)} width={620}>
      <div className="mb-3 flex items-center gap-2"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{setName || "Choose a variant"}</h3><Badge variant="neutral">Choose 1</Badge></div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {list.map(v => <Card key={v.id} asChild className={cx("flex h-28 flex-col justify-between rounded-lg p-5 text-left hover:bg-gray-50 dark:hover:bg-gray-900", v.oos && "opacity-45")}>
          <button type="button" disabled={v.oos} onClick={() => onDone(v.id)}>
            <span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{v.name}</span><span className={cx("text-base font-medium", v.oos ? "text-amber-600" : "text-blue-600 dark:text-blue-500")}>{v.oos ? "Out of stock" : money(v.price)}</span>
          </button></Card>)}
      </div>
    </Sheet>);
}

/** a keypad of Tremor buttons */
export function NumPad({ onKey, dot }: { onKey: (k: string) => void; dot?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", dot ? "." : "c", "0", "b"];
  // finger-sized square keys, soft tinted; the same pad everywhere (POS and Call Center), as wide as its column so it lines up with the buttons under it
  return <div className="mx-auto grid w-full max-w-[min(330px,40dvh)] grid-cols-3 gap-2.5">{/* shrinks with a short screen so the window never scrolls */}{keys.map(k => <Button type="button" key={k} variant={k === "c" || k === "b" ? "ghost" : "secondary"} aria-label={k === "c" ? "Clear" : k === "b" ? "Delete" : k} onClick={() => onKey(k)}
    className={cx("aspect-square h-auto w-full rounded-lg p-0 text-2xl font-semibold", (k === "c" || k === "b") && "text-gray-700 dark:text-gray-300")}>
    {k === "b" ? <RiDeleteBack2Line className="size-7" aria-hidden="true" /> : k === "c" ? <span className="text-base font-medium">Clear</span> : k}</Button>)}</div>;
}

// a number box with its keypad in a bubble just under it (not a keypad fixed on the screen):
// the bubble opens with the box, a tap on the box opens it again, a tap anywhere else closes it
export function PadBubble({ children, onKey, dot, className, footer }: { children: ReactNode; onKey: (k: string) => void; dot?: boolean; className?: string; footer?: ReactNode }) {
  const keyRef = useRef(onKey); keyRef.current = onKey;
  const touch = touchUI();
  // Call Center (a computer): no keypad; digits, ".", Backspace and Delete typed on the keyboard go into the box
  useEffect(() => { if (touch) return;
    const h = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (t?.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "." || e.key === "," ? (dot ? "." : "") : e.key === "Backspace" ? "b" : e.key === "Delete" || e.key === "Escape" ? "c" : "";
      if (k) { e.preventDefault(); keyRef.current(k); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [touch, dot]);
  if (!touch) return <div className={className}>{children}{footer ? <div className="mt-2.5">{footer}</div> : null}</div>;
  // the tablet: the keypad fixed right under the box, always shown (no bubble)
  return (
    <div className={cx("w-full max-w-[min(330px,40dvh)] space-y-3", className)}>
      {children}<NumPad onKey={onKey} dot={dot} />{footer ? <div>{footer}</div> : null}
    </div>);
}

// an open discount's or charge's value: a bubble right under the tile that was tapped (its box, the keypad, Cancel / Add), pointing at the tile.
// grid: the tiles' grid (each tile in a wrapper with data-tile={id}); the bubble is placed in the grid's parent, which is "relative"
export function TileAsk({ grid, id, children, onKey, dot, footer, onClose, onEnter }: { grid: RefObject<HTMLDivElement | null>; id: string; children: ReactNode; onKey: (k: string) => void; dot?: boolean; footer?: ReactNode; onClose: () => void; onEnter?: () => void }) {
  const [pos, setPos] = useState<{ top: number; left: number; arrow: number; w: number; up: boolean; h: number } | null>(null), keyRef = useRef(onKey), enterRef = useRef(onEnter), closeRef = useRef(onClose), me = useRef<HTMLDivElement>(null), touch = touchUI(); keyRef.current = onKey; enterRef.current = onEnter; closeRef.current = onClose;
  useLayoutEffect(() => { const g = grid.current, el = g?.querySelector(`[data-tile="${id}"]`) as HTMLElement | null, host = g?.parentElement; if (!g || !el || !host) return;
    const w = Math.min(290, host.clientWidth), cx = el.offsetLeft + el.offsetWidth / 2, left = Math.max(0, Math.min(host.clientWidth - w, g.offsetLeft + cx - w / 2));
    const tTop = g.offsetTop + el.offsetTop - g.scrollTop, below = tTop + el.offsetHeight + 10, h = (touch ? Math.round(w * 1.28) + 175 : 150), H = Math.min(host.clientHeight, (host.closest("[data-panel-body]") as HTMLElement | null)?.clientHeight || host.clientHeight);
    // under the tile when it fits; else above it; else as low as the window allows
    const up = below + h > H && tTop - 10 - h >= 0, top = up ? tTop - 10 - h : Math.max(0, Math.min(below, H - h));
    setPos({ top, left, arrow: g.offsetLeft + cx - left, w, up, h }); }, [id, grid]);   // eslint-disable-line react-hooks/exhaustive-deps -- touch never changes on a page (POS app or Call Center)
  // Enter adds, Escape closes (any keyboard)
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); enterRef.current?.(); } else if (e.key === "Escape") { e.preventDefault(); closeRef.current(); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);
  // the Call Center (a computer): typed on its keyboard, no keypad
  useEffect(() => { if (touch) return;
    const h = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (t?.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "." || e.key === "," ? (dot ? "." : "") : e.key === "Backspace" ? "b" : e.key === "Delete" ? "c" : ""; if (k) { e.preventDefault(); keyRef.current(k); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [touch, dot]);
  // a tap outside the bubble (and not on a tile) closes it
  useEffect(() => { const h = (e: PointerEvent) => { const t = e.target as HTMLElement; if (me.current?.contains(t) || t.closest?.("[data-tile]")) return; onClose(); };
    document.addEventListener("pointerdown", h); return () => document.removeEventListener("pointerdown", h); }, [onClose]);
  if (!pos) return null;
  return (
    <div ref={me} className="absolute z-50 rounded-lg border border-gray-200 bg-white p-3 shadow-xl shadow-black/[2.5%] dark:border-gray-800 dark:bg-gray-950" style={{ top: pos.top, left: pos.left, width: pos.w, minHeight: pos.up ? pos.h : undefined }}>
      <span aria-hidden className={cx("absolute size-3.5 rotate-45 border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950", pos.up ? "-bottom-[7px] border-b border-r" : "-top-[7px] border-l border-t")} style={{ left: pos.arrow - 7 }} />
      <div className="space-y-2.5">{children}{touch ? <NumPad onKey={onKey} dot={dot} /> : null}{footer}</div>
    </div>);
}

// a number typed on the pad: open price, table, guests, opening cash…
export function NumberAsk({ title, initial = "", money, onDone, back }: { title: string; initial?: string; money?: (n: number) => string; onDone: (v: number | null) => void; back?: string }) {
  const [v, setV] = useState(initial);
  const key = (k: string) => setV(s => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 9 ? s : s === "0" ? k : s + k);
  const area = useContext(AreaCtx), ok = v !== "" && !isNaN(+v);
  // on the register: the Discount window's layout (the number and the keypad on the left), Save at the top right
  if (area) return (
    <Panel area={area} title={title} onClose={() => onDone(null)} back={back} action={<Main disabled={!ok} onClick={() => onDone(+v)}>Save</Main>}>
      <div className="w-[330px] space-y-2.5">
        <PadBubble onKey={key} dot={!!money}><div className="flex h-20 items-center justify-end rounded-lg border-2 border-blue-600 px-5 text-4xl font-semibold tabular-nums text-gray-900 dark:border-blue-500 dark:text-gray-50">{v === "" ? (money ? money(0) : "0") : money && !v.endsWith(".") ? money(+v) : v}</div></PadBubble>
      </div>
    </Panel>);
  return (
    <Sheet title={title} back={back} onClose={() => onDone(null)} width={380} footer={<>
      <Button variant="secondary" className="flex-1" onClick={() => onDone(null)}>Cancel</Button>
      <Button className="flex-1" disabled={v === "" || isNaN(+v)} onClick={() => onDone(+v)}>OK</Button></>}>
      <PadBubble onKey={key} dot={!!money}><div className="mb-4 flex h-20 items-center justify-center rounded-lg border-2 border-blue-500 text-4xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v === "" ? " " : money && !v.endsWith(".") ? money(+v) : v}</div></PadBubble>
    </Sheet>);
}

// a cart line's note (printed on the kitchen ticket) and its discount, as a % (follows the quantity) or an amount
// area: the cart's place on the register: the cart column turns into this line's editor; part: "note" or "disc" only
export type LineEdit = { note: string; disc?: number; discPct?: number; qty?: number; remove?: boolean };
export function LineExtras({ name, unit, qty, note, disc, discPct, money, canPct, canAmt, onDone, area, minQty = 0, part, noDisc }: { name: string; unit: number; qty: number; note?: string; disc?: number; discPct?: number; money: (n: number) => string; canPct: boolean; canAmt: boolean;
  onDone: (r: LineEdit | null) => void; area?: { cartW: string }; minQty?: number; part?: "note" | "disc"; noDisc?: boolean }) {
  const [n, setN] = useState(note || ""), [kind, setKind] = useState<"pct" | "amt">(disc && !discPct && canAmt ? "amt" : canPct ? "pct" : "amt"), [v, setV] = useState(discPct ? String(discPct) : disc ? String(disc) : "");
  const [q, setQ] = useState(qty);
  const full = unit * (area ? q : qty), x = Math.max(0, +v.replace(",", ".") || 0), d = kind === "pct" ? full * Math.min(100, x) / 100 : Math.min(x, full), allowed = kind === "pct" ? canPct : canAmt;
  // the note alone (noDisc, part "note"): only the note (and quantity) come back, so the line's discount stays as it is; disc 0 = the discount taken off
  const withDisc = !noDisc && part !== "note";
  const save = () => { if (withDisc && x > 0 && !allowed) return; const base: LineEdit = { note: n.trim(), ...(area && q !== qty ? { qty: q } : {}) };
    onDone(!withDisc ? base : x > 0 ? (kind === "pct" ? { ...base, discPct: Math.min(100, x), disc: +d.toFixed(2) } : { ...base, disc: +d.toFixed(2) }) : { ...base, disc: 0 }); };
  const key = (k: string) => setV(s => k === "b" ? s.slice(0, -1) : k === "c" ? "" : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 7 ? s : s === "0" ? k : s + k);
  const discount = !canPct && !canAmt ? <p className="text-sm text-gray-500">Your role doesn't allow discounts.</p> : <>
    <Tabs value={kind} onValueChange={k => { setKind(k as any); setV(""); }}>
      <TabsList variant="solid" className="w-full">{canPct && <TabsTrigger value="pct" className="flex-1">%</TabsTrigger>}{canAmt && <TabsTrigger value="amt" className="flex-1">Amount</TabsTrigger>}</TabsList></Tabs>
    <PadBubble key={kind} onKey={key} dot={kind === "amt"}><div className="flex h-12 items-center justify-between rounded-md border border-gray-300 px-3 dark:border-gray-800"><span className="text-sm text-gray-500">Item discount</span><span className="text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v || "0"}{kind === "pct" ? " %" : ""}</span></div></PadBubble></>;
  if (area) return (
    // in the menu's place like Discount: the quantity, the item's note on the keyboard, and Remove
    <Panel area={area} icon={RiRestaurantLine} title={name} onClose={() => onDone(null)} className="flex flex-col p-0"
      action={<>{!part && !minQty ? <Button variant="secondary" className="h-14 shrink-0 gap-2 rounded-md px-5 text-base !text-red-600 dark:!text-red-500" onClick={() => onDone({ note: n.trim(), remove: true })}><RiDeleteBinLine className="size-5" aria-hidden="true" />Remove item</Button> : null}
        <Button className="h-14 shrink-0 rounded-md px-7 text-base" disabled={q === qty && n.trim() === (note || "").trim() && (noDisc || part === "note" || (+v || 0) === (discPct || disc || 0))} onClick={save}>Save · {money(full - d)}</Button></>}>
      {part !== "disc" ? <NoteQtyBar note={n} setNote={f => setN(f)} qty={q} setQty={f => setQ(f)} minQty={Math.max(1, minQty)} noQty /> : null}
      {part === "note" || noDisc ? null : <div className="space-y-3 p-5">{discount}</div>}
    </Panel>);
  return (
    <Sheet title={qty + " × " + name} onClose={() => onDone(null)} footer={<><Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button><Button onClick={save}>Save</Button></>}>
      <div className="space-y-3">
        <h3 className="font-semibold text-gray-900 dark:text-gray-50">Item note</h3>
        <Textarea value={n} onChange={e => setN(e.target.value)} placeholder="No onions, extra spicy…" aria-label="Item note" />
        <h3 className="pt-2 font-semibold text-gray-900 dark:text-gray-50">Item discount</h3>
        {discount}
        <p className="text-sm text-gray-500">{d > 0 ? `${money(full)} − ${money(d)} = ${money(full - d)}` : `Line total ${money(full)}`}</p>
      </div>
    </Sheet>);
}
