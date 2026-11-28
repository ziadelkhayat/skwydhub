"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// What opens under a top button of the register (inside a Tremor Popover): Discount, Charges, Notes, Held orders (Retrieve) and Tags;
// and the reason picker (decline, reject an edit). Built from Tremor: buttons, checkboxes, tabs, inputs, a textarea, badges.
import { Button } from "@/components/tremor/Button";
import { Input as FInput } from "@/components/ui/input";
import { F } from "@/skwyd/ui/kit";
import { RadioCardGroup, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { useState } from "react";
import type { Data } from "../lib/db";
import { chargeList, dsCalc, dsHere, type Ctx, type Disc, type Line } from "../lib/pos";
import { Icon } from "./Icon";
import { NumPad, Sheet } from "./Pickers";
import { Chip, Keyboard, Label, Main, Panel, Pick, Seg } from "./Touch";

const typed = (k: string, s: string) => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 8 ? s : s === "0" ? k : s + k;
// nothing changed: the main button stays greyed out
const same = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

// The windows of the register's top buttons open over the menu (the cart stays in view): big tiles, a big keypad, one main button at the top right.

// Discount: the whole order (saved discounts or a % / amount), or one item: tap a cart line while this is open to discount that item
export type DiscLine = { idx: number; name: string; qty: number; price: number; disc?: number; discPct?: number };
export function DiscountPop({ x, cart, cur, sym, allowPct, allowAmt, init, area, onDone, lines, onLineDone }: { x: Ctx; cart: Line[]; cur: (n: number) => string; sym: string; allowPct: boolean; allowAmt: boolean; init: Disc; area: { cartW: string };
  onDone: (d: Disc | undefined) => void; lines: DiscLine[]; onWhole?: () => void; onLineDone: (r: { idx: number; disc?: number; discPct?: number }[]) => void }) {
  const sets = dsHere(x);
  const [lt, setLt] = useState<"pct" | "amt">(allowPct ? "pct" : "amt"), [lv, setLv] = useState(""), [lm, setLm] = useState<"list" | "open">("list");   // items: Discount (On The House) or Open Discount
  const one = lines.length === 1 ? lines[0] : null, key = lines.map(l => l.idx).join(","), [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) { setLastKey(key); setLt(one?.disc && !one.discPct && allowAmt ? "amt" : allowPct ? "pct" : "amt"); setLv(one?.discPct ? String(one.discPct) : one?.disc ? String(one.disc) : ""); }
  const sub = cart.reduce((a, l) => a + (+l.price || 0) * (+l.qty || 0) - (+(l.disc ?? 0) || 0), 0);
  // picked items: a % comes off each of them; an amount is shared between them by their totals
  const full = lines.reduce((a, l) => a + l.price * l.qty, 0), lx = +lv || 0, ld = lt === "pct" ? full * Math.min(100, lx) / 100 : Math.min(lx, full), lok = lx > 0 && !(lt === "pct" && lx > 100);
  const each = lines.map(l => { const f = l.price * l.qty, d = lt === "pct" ? f * Math.min(100, lx) / 100 : full ? ld * f / full : 0; return { ...l, f, d: +d.toFixed(2) }; });
  const pad = (val: string, isPct: boolean, setter: (f: (s: string) => string) => void, label: string) => <>
    <div className="flex h-20 items-center justify-between rounded-2xl border-2 border-blue-600 px-5 dark:border-blue-500"><span className="text-gray-500">{label}</span>
      <span className="text-4xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{val === "" ? (isPct ? "0%" : sym + "0") : isPct ? val + "%" : sym + val}</span></div>
    <NumPad onKey={k => setter(s => typed(k, s))} dot /></>;
  // every item picked = the whole order (with On The House for all of them)
  if (lines.length && lines.length < cart.length) return (
    <Panel area={area} cartOpen icon="pct" title={<span className="flex min-w-0 items-center gap-2">Discount · <span className="truncate text-blue-700 dark:text-blue-400">{one ? one.name : lines.length + " items"}</span></span>} onClose={() => onDone(undefined)}
      action={<>{lines.some(l => l.disc) ? <Main variant="secondary" className="text-red-600 dark:text-red-500" onClick={() => onLineDone(lines.map(l => ({ idx: l.idx })))}>Remove</Main> : null}
        <Main disabled={!lok} onClick={() => onLineDone(each.map(e => lt === "pct" ? { idx: e.idx, discPct: Math.min(100, lx), disc: e.d } : { idx: e.idx, disc: e.d }))}>Apply</Main></>}>
      <div className="flex h-full flex-row-reverse gap-6">
        {/* the keypad on the left; the picked items on the right, each with its total and what comes off it */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">{each.map(e => <div key={e.idx} className="flex items-center gap-3 rounded-2xl bg-gray-50 px-4 py-3 dark:bg-gray-900">
            <span className="min-w-8 text-[17px] font-semibold text-blue-700 dark:text-blue-400">{e.qty}×</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-medium text-gray-900 dark:text-gray-50">{e.name}</span>
              {e.disc && !(lx > 0) ? <span className="block text-sm text-emerald-600">Now −{cur(e.disc)}{e.discPct ? " (" + e.discPct + "%)" : ""}</span> : null}</span>
            <span className="text-right tabular-nums">{e.d > 0 ? <><span className="block text-sm text-gray-400 line-through">{cur(e.f)}</span><span className="block text-[17px] font-semibold text-gray-900 dark:text-gray-50">{cur(e.f - e.d)}</span></> : <span className="text-[17px] font-semibold text-gray-900 dark:text-gray-50">{cur(e.f)}</span>}</span>
          </div>)}</div>
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-emerald-50 px-5 py-4 text-lg dark:bg-emerald-500/10"><span className="text-gray-700 dark:text-gray-300">{one ? "Item total" : "Items total"}</span>
            <b className="tabular-nums text-gray-900 dark:text-gray-50">{cur(full - ld)}{ld > 0 ? <span className="ms-1.5 font-medium text-emerald-600">(−{cur(ld)})</span> : null}</b></div>
        </div>
        <div className="w-[360px] shrink-0 space-y-2.5">
          <Seg value={lm} onChange={setLm} items={[["list", "Discount"], ["open", "Open Discount"]]} />
          {lm === "list" ? <>
            {/* On The House: the picked items for free (100% off) */}
            <button type="button" onClick={() => onLineDone(each.map(e => ({ idx: e.idx, discPct: 100, disc: +e.f.toFixed(2) })))}
              className="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-gray-200 bg-white px-4 py-2.5 text-left active:border-blue-600 active:bg-blue-50 dark:border-gray-800 dark:bg-gray-950 dark:active:bg-blue-500/10">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400"><Icon name="gift" className="size-6" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-semibold text-gray-900 dark:text-gray-50">On The House</span>
                <span className="block truncate text-sm text-gray-500">{one ? "This item for free" : "These " + lines.length + " items for free"}</span></span>
              <span className="shrink-0 text-[17px] font-semibold tabular-nums text-gray-700 dark:text-gray-300">100%</span>
            </button></> : <>
            {allowPct && allowAmt ? <Seg value={lt} onChange={k => { setLt(k); setLv(""); }} items={[["pct", "%"], ["amt", "Amount"]]} /> : null}
            {pad(lv, lt === "pct", setLv, one ? "This item" : lt === "pct" ? "Each item" : "Shared")}</>}
        </div>
      </div>
    </Panel>);
  // the whole order: the shared window (saved discounts or an open one)
  return <DiscWin sym={sym} cur={cur} sub={sub} allowPct={allowPct} allowAmt={allowAmt} area={area} sets={sets} house={lines.length ? () => onLineDone(each.map(e => ({ idx: e.idx, discPct: 100, disc: +e.f.toFixed(2) }))) : undefined}
    init={init && !init.setId ? { type: init.type, value: init.value } : null} initSet={init?.setId ? { id: init.setId, val: init.setVal } : null}
    saveOf={(dd, t, val) => dd ? dsCalc(x, cart, dd, val).amt : !(val > 0) ? 0 : t === "pct" ? sub * Math.min(100, val) / 100 : Math.min(sub, val)}
    offOf={dd => { if (dd.open) return ""; const c = dsCalc(x, cart, dd, 0); return c.amt > 0 ? "" : c.why || "Not for this order"; }}
    onDone={r => onDone(r === undefined ? undefined : r === null ? null : r.set ? { type: "amt", value: 0, name: r.set.name, setId: r.set.id, ...(r.set.open ? { setVal: r.value } : {}) } : { type: r.type, value: r.value })} />;
}

// Discount on the whole order (POS and Call Center): two buttons, "Discount" (the saved discounts in a list, each with a % or $ icon) and "Open Discount" (type a % or an amount)
// sets: the saved discounts; saveOf: what comes off for a saved one (or the open one: null) and a typed value; offOf: why a saved one can't be used ("" when it can)
export type DiscPick = { type: "pct" | "amt"; value: number; set?: any } | null | undefined;
export function DiscWin({ sym, cur, sub, init, initSet, sets = [], saveOf, offOf, allowPct = true, allowAmt = true, area, onDone, house }: { house?: () => void; sym: string; cur: (n: number) => string; sub: number; init: { type: "pct" | "amt"; value: number } | null; initSet?: { id: string; val?: number } | null; sets?: any[];
  saveOf?: (set: any | null, type: "pct" | "amt", v: number) => number; offOf?: (set: any) => string; allowPct?: boolean; allowAmt?: boolean; area: { cartW: string }; onDone: (d: DiscPick) => void }) {
  const [mode, setMode] = useState<"list" | "open">(!initSet && !house && init?.value ? "open" : "list");   // Discount first; Open Discount only when an open one is already on the order
  const [sel, setSel] = useState<any>(() => initSet ? sets.find(d => d.id === initSet.id) || null : null);
  const [type, setType] = useState<"pct" | "amt">(init?.type === "amt" ? "amt" : allowPct ? "pct" : "amt"), [v, setV] = useState(initSet?.val ? String(initSet.val) : !initSet && init?.value ? String(init.value) : "");
  const isSet = mode === "list", d = isSet ? sel : null, typing = !isSet || !!d?.open, pct = d ? d.type !== "fixed" : type === "pct";
  const raw = (dd: any, t: "pct" | "amt", x: number) => saveOf ? saveOf(dd, t, x) : !(x > 0) ? 0 : t === "pct" ? sub * Math.min(100, x) / 100 : Math.min(sub, x);
  const save = isSet ? (d ? raw(d, pct ? "pct" : "amt", d.open ? +v || 0 : +d.amount || 0) : 0) : raw(null, type, +v || 0);
  const ok = isSet ? !!d && (!d.open || +v > 0) && save > 0 : +v > 0 && !(pct && +v > 100);
  const was = !!(init?.value || initSet);
  const pad = <><div className="flex h-20 items-center justify-between rounded-2xl border-2 border-blue-600 px-5 dark:border-blue-500">{d ? <span className="truncate text-gray-500">{d.name}</span> : null}
      <span className="flex min-w-0 flex-1 items-baseline justify-end"><input aria-label="Discount" inputMode="decimal" value={v} onChange={e => setV(e.target.value.replace(/[^\d.]/g, "").slice(0, 9))} placeholder={pct ? "0" : sym + "0"} className="w-full min-w-0 appearance-none border-0 bg-transparent p-0 text-right text-4xl font-semibold tabular-nums text-gray-900 shadow-none outline-none ring-0 focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 dark:text-gray-50" />{pct ? <span className="text-4xl font-semibold text-gray-900 dark:text-gray-50">%</span> : null}</span></div>
    <NumPad onKey={k => setV(s => typed(k, s))} dot /></>;
  return (
    <Panel area={area} cartOpen icon="pct" title={<span className="flex items-center gap-2">Discount · <span className="text-blue-700 dark:text-blue-400">Whole order</span></span>} onClose={() => onDone(undefined)}
      action={<>{was ? <Main variant="secondary" className="text-red-600 dark:text-red-500" onClick={() => onDone(null)}>Remove</Main> : null}
        <Main disabled={!ok} onClick={() => onDone(d ? { type: d.type === "fixed" ? "amt" : "pct", value: d.open ? +v : +d.amount || 0, set: d } : { type, value: +v })}>Apply</Main></>}>
      <div className="flex h-full gap-6">
        <div className="flex w-[360px] shrink-0 flex-col gap-2.5">
          <Seg value={mode} onChange={k => { setMode(k); setV(""); }} items={[["list", "Discount"], ["open", "Open Discount"]]} />
          {isSet ? <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {/* every item picked: On The House makes them all free */}
            {house ? <button type="button" onClick={house} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-gray-200 bg-white px-4 py-2.5 text-left active:border-blue-600 active:bg-blue-50 dark:border-gray-800 dark:bg-gray-950 dark:active:bg-blue-500/10">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400"><Icon name="gift" className="size-6" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-semibold text-gray-900 dark:text-gray-50">On The House</span><span className="block truncate text-sm text-gray-500">Every item for free</span></span>
              <span className="shrink-0 text-[17px] font-semibold tabular-nums text-gray-700 dark:text-gray-300">100%</span></button> : null}
            {!sets.length && !house ? <p className="px-1 py-4 text-gray-500">No saved discounts yet. Add them in the back office under Manage → Discounts.</p> : null}
            {/* the saved discounts, one under the other: % or $ icon, the name, the value */}
            {sets.map(x => { const why = offOf ? offOf(x) : "", on = sel?.id === x.id, isP = x.type !== "fixed";
              return <button type="button" key={x.id} disabled={!!why} onClick={() => { setSel(on ? null : x); setV(""); }}
                className={cx("flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left disabled:opacity-50", on ? "border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-500/10" : "border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950")}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg font-bold text-blue-700 dark:bg-blue-500/10 dark:text-blue-400">{isP ? "%" : sym}</span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[17px] font-semibold text-gray-900 dark:text-gray-50">{x.name}</span>
                  {why ? <span className="block truncate text-sm text-gray-500">{why}</span> : null}</span>
                <span className="shrink-0 text-[17px] font-semibold tabular-nums text-gray-700 dark:text-gray-300">{x.open ? "Open" : isP ? (+x.amount || 0) + "%" : cur(+x.amount || 0)}</span>
              </button>; })}
          </div> : <>
            {allowPct && allowAmt ? <Seg value={type} onChange={k => { setType(k); setV(""); }} items={[["pct", "%"], ["amt", "Amount"]]} /> : null}
            {pad}
          </>}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          {/* a saved open discount takes its value on the keypad */}
          {isSet && d && typing ? <div className="w-[330px] space-y-2.5">{pad}</div> : null}
          {save > 0 ? <div className="mt-auto flex items-center justify-between rounded-2xl bg-emerald-50 px-5 py-4 text-lg dark:bg-emerald-500/10"><span className="text-gray-700 dark:text-gray-300">New total</span>
            <b className="tabular-nums text-gray-900 dark:text-gray-50">{cur(sub - save)} <span className="font-medium text-emerald-600">(−{cur(save)})</span></b></div> : null}
        </div>
      </div>
    </Panel>);
}

export function ChargesPop({ x, ...r }: { x: Ctx; cur: (n: number) => string; picked: string[]; open: Record<string, number>; area: { cartW: string }; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  return <ChargesWin list={chargeList(x)} {...r} />;
}
// the same window for any list of charges (the Call Center passes its own)
export function ChargesWin({ list, cur, picked, open, area, onDone }: { list: any[]; cur: (n: number) => string; picked: string[]; open: Record<string, number>; area: { cartW: string }; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  const [p, setP] = useState(picked), [o, setO] = useState(open), [ask, setAsk] = useState<string | null>(null), [v, setV] = useState("");
  const amt = (c: any) => c.type === "percent" ? c.value + "%" : c.type === "open" ? (o[c.id] ? cur(o[c.id]) : "You type the amount") : cur(+c.value || 0);
  const tap = (c: any) => { const on = p.includes(c.id); if (c.type === "open" && !on) { setAsk(c.id); setV(o[c.id] ? String(o[c.id]) : ""); return; } setAsk(null); setP(l => on ? l.filter(y => y !== c.id) : [...l, c.id]); };
  return (
    <Panel area={area} title="Charges" onClose={() => onDone(null)} action={<Main disabled={same(p, picked) && JSON.stringify(o) === JSON.stringify(open)} onClick={() => onDone({ picked: p, open: o })}>Apply</Main>}>
      <div className="flex h-full gap-6">
        <div className="min-w-0 flex-1">
          {!list.length ? <p className="text-gray-500">No charges for this order type. Add them in the back office under Manage → Charges.</p> : <>
            <div className={cx("grid gap-3", ask ? "grid-cols-2" : "grid-cols-3")}>{list.map(c => <Pick key={c.id} on={p.includes(c.id) || ask === c.id} onClick={() => tap(c)} title={<span className="flex items-center gap-2.5"><Icon name="dollar" className="size-6 text-blue-600 dark:text-blue-500" />{c.name}</span>} sub={amt(c)} />)}</div></>}
        </div>
        {ask ? <div className="w-[330px] shrink-0 space-y-2.5">
          <p className="py-3 text-lg font-semibold text-gray-900 dark:text-gray-50">{list.find(c => c.id === ask)?.name}</p>
          <div className="flex h-20 items-center justify-end rounded-2xl border-2 border-blue-600 px-5 text-4xl font-semibold tabular-nums text-gray-900 dark:border-blue-500 dark:text-gray-50">{v || "0"}</div>
          <NumPad onKey={k => setV(s => typed(k, s))} dot />
          <div className="flex gap-2.5 pt-1"><Main variant="secondary" className="flex-1" onClick={() => setAsk(null)}>Cancel</Main>
            <Main className="flex-1" disabled={!(+v > 0)} onClick={() => { setO(m => ({ ...m, [ask]: +v })); setP(l => [...new Set([...l, ask])]); setAsk(null); setV(""); }}>Add</Main></div>
        </div> : null}
      </div>
    </Panel>);
}

// Notes: the kitchen note or the receipt note, typed on the keyboard under it
export function NotesPop({ init, area, onDone, keys = true }: { init: { receipt: string; kitchen: string }; area: { cartW: string }; onDone: (v: { receipt: string; kitchen: string } | null) => void; keys?: boolean }) {   // keys: false = typed on a real keyboard (the Call Center), no on-screen keyboard
  const [which, setWhich] = useState<"kitchen" | "receipt">("kitchen"), [n, setN] = useState(init), t = n[which], [kb, setKb] = useState(false);   // the keyboard opens when the note is touched
  const key = (k: string) => setN(m => ({ ...m, [which]: k === "\b" ? m[which].slice(0, -1) : (m[which] + k).slice(0, 300) }));
  return (
    <Panel area={area} title="Notes" onClose={() => onDone(null)}
      action={<Main disabled={n.kitchen.trim() === (init.kitchen || "").trim() && n.receipt.trim() === (init.receipt || "").trim()} onClick={() => onDone({ kitchen: n.kitchen.trim(), receipt: n.receipt.trim() })}>Save</Main>} className="flex flex-col gap-4">
      <Seg value={which} onChange={setWhich} items={[["kitchen", <><Icon name="chef" className="size-5" />Kitchen note</>], ["receipt", <><Icon name="note" className="size-5" />Receipt note</>]]} />
      <div className="relative">
        <Textarea value={t} inputMode={keys ? "none" : undefined} autoFocus={!keys} onFocus={() => setKb(keys)} onClick={() => setKb(keys)} onChange={e => setN(m => ({ ...m, [which]: e.target.value }))} placeholder="Type the note" aria-label={which === "kitchen" ? "Kitchen note" : "Receipt note"} className="min-h-24 text-lg" />
        {t ? <button type="button" onClick={() => setN(m => ({ ...m, [which]: "" }))} className="absolute right-2 top-2 rounded-lg px-3 py-2 text-[15px] font-medium text-red-600">Clear</button> : null}
      </div>
      {kb ? <Keyboard onKey={k => (k === "\n" ? setKb(false) : key(k))} /> : null}
    </Panel>);
}

// Hold: name the order and park it on this register; the orders on hold are listed with Resume and Delete
export type Held = { id: string; n: number; at: string; total: number; data: any };
export function HeldPop({ held, cur, label, onPick, onDelete, onClose, onHold, defName, area }: { held: Held[]; cur: (n: number) => string; label: (h: Held) => string; onPick: (h: Held) => void; onDelete: (h: Held) => void; onClose: () => void;
  onHold?: (name: string) => void; defName?: string; area: { cartW: string } }) {
  const [sure, setSure] = useState(""), [name, setName] = useState(defName || "");
  const tm = (s: string) => new Date(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), ago = (s: string) => Math.max(0, Math.round((Date.now() - +new Date(s)) / 60000));
  const list = <div className="space-y-2.5">{held.map(h => { const lines: any[] = h.data?.cart || [], n = lines.reduce((a, l) => a + (+l.qty || 0), 0), m = ago(h.at);
    return <div key={h.id} className="flex items-center gap-3 rounded-2xl bg-gray-50 p-3 ring-[1.5px] ring-inset ring-gray-200 dark:bg-gray-900 dark:ring-gray-800">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-400">H{h.n}</span>
      <span className="min-w-0 flex-1"><span className="block truncate text-lg font-semibold text-gray-900 dark:text-gray-50">{h.data?.name || label(h)}</span>
        <span className="block truncate text-sm text-gray-500">{n} {n === 1 ? "item" : "items"} · {cur(h.total)} · {tm(h.at)}</span></span>
      <span className={cx("text-sm font-semibold", m >= 30 ? "text-red-600" : m >= 15 ? "text-amber-600" : "text-gray-500")}>{m} min</span>
      {sure === h.id ? <Main variant="destructive" onClick={() => { setSure(""); onDelete(h); }}>Delete</Main>
        : <Button variant="secondary" aria-label={"Delete H" + h.n} className="size-14 rounded-[14px] p-0" onClick={() => setSure(h.id)}><Icon name="trash" className="size-5 text-red-600" /></Button>}
      <Main onClick={() => onPick(h)}>Resume</Main></div>; })}</div>;
  return (
    <Panel area={area} title={onHold ? "Hold order" : "Orders on hold"} onClose={onClose}
      action={onHold ? <Main onClick={() => onHold(name.trim())}>Hold</Main> : null}>
      <div className="flex h-full gap-6">
        {onHold ? <div className="min-w-0 flex-1 space-y-4"><F l="Name this order"><FInput className="h-9" value={name} onChange={e => setName(e.target.value)} placeholder="Optional: table, name, phone…" /></F>
          <div className="flex flex-wrap gap-2.5">{[...new Set([defName, "Counter", "Phone order", "Waiting", "Kitchen"].filter(Boolean) as string[])].map(q => <Chip key={q} on={name === q} onClick={() => setName(name === q ? "" : q)}>{q}</Chip>)}</div></div> : null}
        <div className={onHold ? "w-[440px] shrink-0" : "min-w-0 flex-1"}>{onHold ? <Label>On hold ({held.length})</Label> : null}
          {!held.length ? <p className="text-gray-500">No orders on hold on this register.</p> : list}</div>
      </div>
    </Panel>);
}

// Order tags (Manage → Tags, type Order): picked on the register, saved on the order (settings "tags" on.order[orderId]).
export const tagDoc = (S: Data) => (S.settings.find(x => x.id === "tags") || {}) as any;
export const orderTags = (S: Data) => (tagDoc(S).list || []).filter((t: any) => t.type === "order" && !t.deleted) as { id: string; name: string; color?: string }[];
export function TagsPop({ S, init, area, onDone }: { S: Data; init: string[]; area: { cartW: string }; onDone: (ids: string[] | null) => void }) {
  const l = orderTags(S), [sel, setSel] = useState(init);
  return (
    <Panel area={area} title="Tags" onClose={() => onDone(null)} action={<Main disabled={same(sel, init)} onClick={() => onDone(sel)}>Save</Main>}>
      {!l.length ? <p className="text-gray-500">No order tags yet. Add them in the back office under Manage → Tags.</p> :
        <div className="grid grid-cols-3 gap-3">{l.map(t => { const on = sel.includes(t.id);
          return <Pick key={t.id} on={on} onClick={() => setSel(v => (on ? v.filter(y => y !== t.id) : [...v, t.id]))} title={<span className="flex items-center gap-2.5"><Icon name="tag" className="size-6 text-blue-600 dark:text-blue-500" />{t.name}</span>} />; })}</div>}
    </Panel>);
}

// a reason picked from a list (Manage → Reasons), or written
export function ReasonAsk({ title, reasons, ok = "OK", onDone }: { title: string; reasons: string[]; ok?: string; onDone: (r: string | null) => void }) {
  const [r, setR] = useState(""), [other, setOther] = useState(""), why = r === "_other" ? other.trim() : r;
  return (
    <Sheet title={title} width={560} onClose={() => onDone(null)} footer={<><Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button><Button disabled={!why} onClick={() => onDone(why)}>{ok}</Button></>}>
      <RadioCardGroup value={r} onValueChange={setR} className="grid-cols-2">
        {[...reasons, "_other"].map(z => <RadioCardItem key={z} value={z} className="py-3 text-sm font-medium">{z === "_other" ? "Other…" : z}</RadioCardItem>)}
      </RadioCardGroup>
      {r === "_other" ? <div className="mt-3"><F l="Other reason" req><FInput className="h-9" autoFocus value={other} onChange={e => setOther(e.target.value)} /></F></div> : null}
    </Sheet>);
}
