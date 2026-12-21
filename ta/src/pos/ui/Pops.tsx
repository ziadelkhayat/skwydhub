"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// What opens under a top button of the register (inside a Tremor Popover): Discount, Charges, Notes, Held orders (Retrieve) and Tags;
// and the reason picker (decline, reject an edit). Built from Tremor: buttons, checkboxes, tabs, inputs, a textarea, badges.
import { RiAddLine, RiCheckLine, RiCoupon3Line, RiDeleteBinLine, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line, RiRestaurant2Line, RiStickyNoteLine, RiSubtractLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Input as FInput } from "@/components/tremor/Input";
import { F } from "@/skwyd/ui/kit";
import { RadioCardGroup, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useStore } from "../lib/store-lib";
import type { Data } from "../lib/db";
import { chargeList, normPhone, phoneVariants, DEC, dsAll, dsCalc, dsHere, type Ctx, type CouponRef, type Disc, type Line, type LineDisc, giftCode, type GiftType } from "../lib/pos";
import { Sheet, STEP_BTN, TileAsk } from "./Pickers";
import { Keyboard, Label, Panel, Pick, Seg, PICK_LIST } from "./Touch";
import { AreaCtx, touchUI } from "./touch-lib";
import { StatusDot } from "./StatusDot";
import { alone, couponSet, loyaltySets, forItems, forOrder, orderTags, setIdOf, soloAdd, soloBlocked, type CouponCheck } from "./pops-lib";

const typed = (k: string, s: string) => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 8 ? s : s === "0" ? k : s + k;
// nothing changed: the main button stays greyed out
const same = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

// The windows of the register's top buttons open over the menu (the cart stays in view): big tiles, a big keypad, one main button at the top right.

// Discount: the whole order (saved discounts or a % / amount), or one item: tap a cart line while this is open to discount that item
// a custom discount, as on the Android POS: the cashier types a % or an amount (the role decides which), as a tile before the saved ones.
// free: not a saved discount, so it is kept as a plain % / amount (no setId) and named "Discount"
const FREE = (pct: boolean, amt: boolean) => [...(pct ? [{ id: "_free_pct", name: "Custom %", type: "pct", open: true, free: true }] : []), ...(amt ? [{ id: "_free_amt", name: "Custom amount", type: "fixed", open: true, free: true }] : [])];
const freeOf = (type: "pct" | "amt") => (type === "pct" ? "_free_pct" : "_free_amt");
type DiscLine = { idx: number; name: string; qty: number; price: number; disc?: number; discPct?: number; discs?: LineDisc[] };
type LineDiscRes = { idx: number; disc?: number; discPct?: number; discs?: LineDisc[] };
// coupon: checks a coupon code on the server (the register's couponCheck); with it, a Coupon tile is shown, as on the Android POS
export function DiscountPop({ x, cart, cur, sym, allowPct, allowAmt, init, area, onDone, lines, onLineDone, coupon, phone }: { x: Ctx; cart: Line[]; cur: (n: number) => string; sym: string; allowPct: boolean; allowAmt: boolean; init: Disc; area: { cartW: string };
  onDone: (d: Disc | undefined) => void; lines: DiscLine[]; onLineDone: (r: LineDiscRes[]) => void; coupon?: CouponCheck; phone?: string }) {
  // the order's customer's loyalty rewards ready to use, as tiles (loyaltySets); the window waits for them so an order that already has one opens with it
  const { sb } = useStore(), ph = normPhone(String(phone || "")), [loy, setLoy] = useState<any[] | null>(ph.replace(/\D/g, "").length >= 6 && sb ? null : []);
  useEffect(() => { if (loy || !sb) return; let off = false;
    void (async () => { try { for (const v of phoneVariants(ph)) { const { data } = await sb.rpc("skwyd_loyalty_info", { p_phone: v }); if (data?.found) { if (!off) setLoy(data.on ? loyaltySets(data.rewards || []) : []); return; } } } catch { /* offline: no rewards */ }
      if (!off) setLoy([]); })();
    return () => { off = true; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const all = dsHere(x), sets = [...all.filter(forOrder), ...(loy || [])];
  if (!loy) return null;   // the whole order: "Order" and "Order & Item" discounts; picked items: "Item" and "Order & Item" ones
  const sub = cart.reduce((a, l) => a + (+l.price || 0) * (+l.qty || 0) - (+(l.disc ?? 0) || 0), 0);
  // items picked (even all of them): an item discount, with how many of each to discount; none picked = the whole order
  if (lines.length) return <ItemDiscWin lines={lines} sets={[...FREE(allowPct, allowAmt), ...all.filter(forItems)]} coupon={coupon} cur={cur} dec={DEC(x.S)} area={area} onClose={() => onDone(undefined)} onLineDone={onLineDone} />;
  // the whole order: the shared window (saved discounts or an open one)
  // what the order has now: saved ones by their id, a custom % / amount as its tile with the value typed; a coupon keeps its ref and name
  const back = (o: { type: "pct" | "amt"; value: number; setId?: string; setVal?: number; coupon?: CouponRef; name?: string }): DiscKept => (o.setId ? { id: o.setId, val: o.setVal, ...(o.coupon ? { coupon: o.coupon, name: o.name } : {}) } : { id: freeOf(o.type), val: o.value });
  return <DiscWin sym={sym} cur={cur} dec={DEC(x.S)} sub={sub} allowPct={allowPct} allowAmt={allowAmt} area={area} sets={[...FREE(allowPct, allowAmt), ...sets]} every={dsAll(x.S)} coupon={coupon}
    init={null} initList={init?.list?.length ? init.list.map(back) : init && (init.setId || +init.value > 0) ? [back(init)] : []}
    saveOf={(dd, t, val) => dd && !dd.free ? dsCalc(x, cart, dd, val).amt : !(val > 0) ? 0 : t === "pct" ? sub * Math.min(100, val) / 100 : Math.min(sub, val)}
    offOf={dd => { if (dd.open || !cart.length) return ""; const c = dsCalc(x, cart, dd, 0); return c.amt > 0 ? "" : c.why || "Not for this order"; }}
    onDone={r => { if (r === undefined) return onDone(undefined); if (r === null || !r.list?.length) return onDone(null);
      // one discount as before; several: a list, each on the original order amount, added up
      const one = (z: { set: any; value: number }) => z.set.free ? { type: z.set.type === "fixed" ? "amt" as const : "pct" as const, value: z.value, name: "Discount" }
        : { type: "amt" as const, value: 0, name: z.set.name, setId: setIdOf(z.set), ...(z.set.open ? { setVal: z.value } : {}), ...(z.set.coupon ? { coupon: z.set.coupon as CouponRef } : {}) };   // a coupon: its discount's link and the coupon
      const only = r.list.length === 1 ? r.list[0] : null;
      onDone(only?.set.free ? { type: only.set.type === "fixed" ? "amt" : "pct", value: only.value } : only ? one(only) : { type: "amt", value: 0, name: r.list.map(z => z.set.free ? "Discount" : z.set.name).join(" + "), list: r.list.map(one) }); }} />;
}

// a discount tile's name with its icon: a coupon, a % or an amount
const TileTitle = ({ x }: { x: any }) => { const Ic = x.coupon ? RiCoupon3Line : x.type !== "fixed" ? RiPercentLine : RiMoneyDollarCircleLine;
  return <span className="flex items-center gap-2.5"><Ic className="size-6 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="truncate">{x.name}</span></span>; };
// a picked order discount as the order keeps it (orders.discounts): the discount's id, an open one's value, and a coupon's ref and name
type DiscKept = { id: string; val?: number; coupon?: CouponRef; name?: string };

/* ---------- coupons (Marketing → Coupons), as on the Android POS: the cashier types the code; the server checks it (skwyd_coupon_check: active, dates,
   uses, per customer) and gives its discount, picked as a tile (couponSet: id "cpn:…", setId the discount's) so the order keeps the discount's
   link and the coupon; saving the order records the use. A coupon for items is used from the item's Discount, one for the whole order from the order's. ---------- */
const COUPON_ID = "_coupon";
const CouponTile = ({ off, onClick }: { off: boolean; onClick: () => void }) =>
  <div data-tile={COUPON_ID}><Pick on={false} disabled={off} onClick={onClick} title={<span className="flex items-center gap-2.5"><RiCoupon3Line className="size-6 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="truncate">Coupon</span></span>} sub="Type the code" /></div>;
// the code on the on-screen keyboard (a computer's keyboard in the browser) and Check; a wrong code, an expired or used-up one, or no connection says why
function CouponBox({ kind, check, onBack, onOk }: { kind: "order" | "product"; check: CouponCheck; onBack: () => void; onOk: (set: any) => void }) {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), touch = touchUI();
  const put = (v: string) => { setCode(v.replace(/[^0-9a-z]/gi, "").toUpperCase().slice(0, 40)); setErr(""); };
  const go = async () => { const c = code.trim(); if (!c || busy) return; setBusy(true); setErr("");
    try { const r = await check(c);
      if (!r.ok || !r.coupon || !r.discount) return setErr(r.msg || "This coupon can't be used");   // the server's reason (expired, used up, not for this customer…)
      if ((r.coupon.type === "product") !== (kind === "product")) return setErr(kind === "product" ? "This is a coupon for the whole order: use it from the order's Discount" : "This is a coupon for items: use it from the item's Discount");
      onOk(couponSet(r.discount, r.coupon)); }
    catch { setErr("Coupons need a connection. Try again when the tablet is online."); } finally { setBusy(false); } };
  return (
    <div className="flex w-full max-w-xl flex-col gap-3">
      <div className="flex items-center justify-between gap-3"><span className="text-lg font-semibold text-gray-900 dark:text-gray-50">Coupon code</span><Button variant="ghost" className="h-12 px-4 text-base" onClick={onBack}>‹ Back</Button></div>
      <FInput autoFocus={!touch} inputMode={touch ? "none" : undefined} aria-label="Coupon code" placeholder="e.g. WELCOME10" value={code} hasError={!!err} onChange={e => put(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void go(); }} inputClassName="h-14 text-xl font-semibold tracking-wider" />
      {err ? <p className="text-base font-medium text-red-600 dark:text-red-500">{err}</p> : null}
      <Button className="h-14 w-full text-base" disabled={!code || busy} isLoading={busy} onClick={() => void go()}>{busy ? "Checking…" : "Check"}</Button>
      <Keyboard value={code} onKey={k => (k === "\n" ? void go() : put(k === "\b" ? code.slice(0, -1) : code + k))} />
    </div>);
}

// Discount on picked items (POS and Call Center): the picked items with their totals, and the saved discounts set for items ("Item" or "Order & Item") as tiles;
// Apply puts the chosen one on each picked item (a saved "open" one takes its value on the keypad); Remove takes their discount off
function ItemDiscWin({ lines, cur, dec = 2, area, onClose, onLineDone, sets = [], coupon }: { lines: DiscLine[]; cur: (n: number) => string; dec?: number; area: { cartW: string }; onClose: () => void; onLineDone: (r: LineDiscRes[]) => void; sets?: any[]; coupon?: CouponCheck }) {
  const one = lines.length === 1 ? lines[0] : null, full = lines.reduce((a, l) => a + l.price * l.qty, 0);
  // several discounts can be picked: each on the item's original total, added up (never more than the item); an open one takes its value first
  const [picked, setPicked] = useState<{ set: any; value: number }[]>([]), [ask, setAsk] = useState<any>(null), [v, setV] = useState(""), [cpn, setCpn] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null), closeAsk = useCallback(() => setAsk(null), []), [slot, setSlot] = useState<HTMLDivElement | null>(null);
  // how many of each picked line get the discount (2× Fries: discount 1 of them); a line of whole units only
  const [nq, setNq] = useState<Record<number, number>>({}), many = (e: DiscLine) => e.qty > 1 && Number.isInteger(e.qty), nOf = (e: DiscLine) => many(e) ? Math.min(e.qty, Math.max(1, nq[e.idx] ?? 1)) : e.qty;
  const have = (e: DiscLine): LineDisc[] => e.discs?.length ? e.discs : e.disc ? [{ name: "Discount", ...(e.discPct ? { pct: e.discPct } : { amt: e.disc }) }] : [];
  // each picked item: its discounts so far (a picked one replaces the same one) plus the new ones
  const res: LineDiscRes[] | null = picked.length ? lines.map(e => { const n = nOf(e), f = e.price * n, ids = picked.map(z => z.set.id);
    const add: LineDisc[] = picked.map(({ set, value }) => { const pct = set.type !== "fixed"; let d = pct ? f * Math.min(100, value) / 100 : Math.min(value, f); const capped = pct && set.maxDiscount != null && d > +set.maxDiscount; if (capped) d = +set.maxDiscount;
      const who = set.free ? { name: "Discount" } : { name: set.name, setId: setIdOf(set), ...(set.coupon ? { coupon: set.coupon as CouponRef } : {}) };   // a custom one is not a saved discount: no link; a coupon keeps its discount's link and the coupon
      return pct && n === e.qty && !capped ? { ...who, pct: Math.min(100, value) } : { ...who, amt: +d.toFixed(dec), ...(pct ? { rate: Math.min(100, value) } : {}) }; });
    const custom = picked.some(z => z.set.free);   // a new custom discount replaces the item's earlier one
    // a new one that can't be combined replaces the item's other discounts; any new one replaces an earlier one that can't be combined
    const solo = picked.some(z => alone(z.set)), sids = picked.map(z => setIdOf(z.set)), kept = solo ? [] : have(e).filter(d => (d.setId ? !sids.includes(d.setId) && !ids.includes(d.setId) && !alone(sets.find(s => s.id === d.setId)) : !custom));
    const discs = [...kept, ...add], F = e.price * e.qty;
    const disc = +Math.min(F, discs.reduce((a, d) => a + (d.pct ? F * d.pct / 100 : +(d.amt || 0)), 0)).toFixed(dec);
    return { idx: e.idx, disc, discs }; }) : null;
  const off = res ? res.reduce((a, r) => a + (r.disc || 0), 0) : 0;
  const tap = (x: any) => { const on = picked.some(z => z.set.id === x.id);
    if (on) { setPicked(l => l.filter(z => z.set.id !== x.id)); if (ask?.id === x.id) setAsk(null); return; }
    if (x.open) { setAsk(x); setV(""); return; }
    setAsk(null); setPicked(l => soloAdd(l, { set: x, value: +x.amount || 0 })); };
  const pct = !!ask && ask.type !== "fixed";
  // a typed amount can't be more than the picked item, a % not more than 100
  const cap = lines.length ? Math.min(...lines.map(e => e.price * nOf(e))) : 0, vOk = +v > 0 && (pct ? +v <= 100 : +v <= cap + 1e-9), vTip = +v > 0 && !vOk ? (pct ? "Up to 100%" : "Not more than " + cur(cap)) : "";
  return (
    <Panel area={area} box={760} drop icon={RiPercentLine} title={<span className="flex min-w-0 items-center gap-2">Discount · <span className="truncate text-blue-700 dark:text-blue-400">{one ? one.name : lines.length + " items"}</span></span>} onClose={onClose}
      action={<>{lines.some(l => l.disc) ? <Button variant="destructive" onClick={() => onLineDone(lines.map(l => ({ idx: l.idx })))} className="h-12 shrink-0 gap-2 px-6 text-base">Remove</Button> : null}
        <Button disabled={!res || !(off > 0)} onClick={() => res && onLineDone(res)} className="h-12 shrink-0 gap-2 px-6 text-base">Apply</Button></>}>
      <div className="flex h-full gap-6">
        {/* the saved discounts set for items, in tiles: tap several to add them up */}
        <div className="flex min-w-0 flex-1 flex-col relative">
          {ask ? <TileAsk slot={slot} key={ask.id} grid={gridRef} id={ask.id} onClose={closeAsk} onKey={k => setV(s => typed(k, s))} dot onEnter={() => { if (vOk) { setPicked(l => soloAdd(l, { set: ask, value: +v })); setAsk(null); setV(""); } }} footer={<>{vTip ? <p className="pb-2 text-center text-sm font-medium text-red-600">{vTip}</p> : null}<Button className="h-12 shrink-0 gap-2 px-6 text-base w-full" disabled={!vOk} onClick={() => {  setPicked(l => soloAdd(l, { set: ask, value: +v })); setAsk(null); setV("");  }}>Add</Button></>}>
            <div className="flex h-16 items-center justify-between gap-3 rounded-lg border-2 border-blue-600 px-5 dark:border-blue-500"><span className="min-w-0 truncate text-sm text-gray-500 dark:text-gray-400">{ask.name}</span>
              <span className="text-3xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{pct ? (v || "0") + "%" : v || "0"}</span></div></TileAsk> : null}
          {cpn && coupon ? <CouponBox kind="product" check={coupon} onBack={() => setCpn(false)} onOk={s => { setCpn(false); if (!picked.some(z => z.set.id === s.id)) tap(s); }} /> :
          !sets.length && !coupon ? <p className="text-gray-500 dark:text-gray-400">No discounts for items. Set a discount's Qualification to Item or Order &amp; Item in the portal under Marketing → Discounts.</p> :
          <div ref={gridRef} className={cx(PICK_LIST, "relative min-h-0 flex-1 overflow-y-auto")}>
            {[...sets, ...picked.map(z => z.set).filter(s => s.coupon)].map(x => { const z = picked.find(y => y.set.id === x.id), on = !!z || ask?.id === x.id, isP = x.type !== "fixed", big = !isP && !x.open && +x.amount > cap + 1e-9;   // an amount more than the item: greyed
              return <div key={x.id} data-tile={x.id}><Pick color={x.color} on={on} disabled={(big || soloBlocked(picked, x.id)) && !z} onClick={() => tap(x)}
                title={<TileTitle x={x} />}
                sub={<span className="tabular-nums">{x.open ? (z ? (isP ? z.value + "%" : cur(z.value)) : isP ? "Open %" : "Open amount") : isP ? (+x.amount || 0) + "%" : cur(+x.amount || 0)}</span>} /></div>; })}
            {coupon ? <CouponTile off={soloBlocked(picked, COUPON_ID)} onClick={() => { setAsk(null); setCpn(true); }} /> : null}
          </div>}
        </div>
        {/* an open discount's value on the keypad; the picked items with their discounts, and what comes off */}
        <div className="flex w-[min(330px,40dvh)] shrink-0 flex-col gap-2.5">
          <div ref={setSlot} className={ask ? "" : "hidden"} />
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">{lines.map(e => { const f = e.price * e.qty, r = res?.find(z => z.idx === e.idx), now = r?.discs || have(e); return <div key={e.idx} className="flex items-start gap-3 rounded-lg bg-gray-50 px-4 py-3 dark:bg-gray-900">
            <span className="min-w-8 text-base font-semibold text-blue-700 dark:text-blue-400">{e.qty}×</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-base font-medium text-gray-900 dark:text-gray-50">{e.name}</span>
              {many(e) ? <span className="mt-2 flex items-center gap-2 whitespace-nowrap">{/* how many to discount: big touch buttons */}
                <Button type="button" variant="secondary" aria-label="Fewer" disabled={nOf(e) <= 1} onClick={() => setNq(m => ({ ...m, [e.idx]: nOf(e) - 1 }))} className={STEP_BTN}><RiSubtractLine className="size-6" aria-hidden="true" /></Button>
                <b className="min-w-10 text-center text-xl tabular-nums text-gray-900 dark:text-gray-50">{nOf(e)}</b>
                <Button type="button" variant="secondary" aria-label="More" disabled={nOf(e) >= e.qty} onClick={() => setNq(m => ({ ...m, [e.idx]: nOf(e) + 1 }))} className={STEP_BTN}><RiAddLine className="size-6" aria-hidden="true" /></Button></span> : null}
              {/* as in the cart: each discount on its own line with its amount under the price, then the item's total */}
              {now.map((d, k) => <span key={k} className="-me-[5.75rem] flex justify-between gap-2 text-sm text-emerald-600"><span className="truncate">{d.name}{d.pct || d.rate ? ` (${d.pct || d.rate}%)` : ""}</span><span className="shrink-0 tabular-nums">−{cur(d.pct ? f * d.pct / 100 : +(d.amt || 0))}</span></span>)}
              {now.length ? <span className="-me-[5.75rem] flex justify-between gap-2 pt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-50"><span>Total</span><span className="tabular-nums">{cur(Math.max(0, f - (r ? +(r.disc || 0) : +(e.disc || 0))))}</span></span> : null}</span>
            <span className="w-20 shrink-0 text-right text-base font-semibold tabular-nums text-gray-900 dark:text-gray-50">{cur(f)}</span>
          </div>; })}</div>
          <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-5 py-4 text-lg dark:bg-emerald-500/10"><span className="text-gray-700 dark:text-gray-300">{one ? "Item total" : "Items total"}</span>
            <b className="tabular-nums text-gray-900 dark:text-gray-50">{off > 0 ? cur(full - off) : cur(full - lines.reduce((a, l) => a + (+(l.disc || 0)), 0))}</b></div>
        </div>
      </div>
    </Panel>);
}

// Discount on the whole order (POS and Call Center): two buttons, "Discount" (the saved discounts in a list, each with a % or $ icon) and "Open Discount" (type a % or an amount)
// sets: the saved discounts; saveOf: what comes off for a saved one (or the open one: null) and a typed value; offOf: why a saved one can't be used ("" when it can)
type DiscPick = { type: "pct" | "amt"; value: number; set?: any; list?: { set: any; value: number }[] } | null | undefined;
// several saved discounts can be picked: each is worked out on the original order amount and they add up (never more than the order)
// every: all the saved discounts (a coupon's discount may not be among this store's tiles); coupon: the code check (a Coupon tile)
function DiscWin({ sym, cur, dec = 2, sub, init, initSet, initList, sets: all = [], every = [], coupon, saveOf, offOf, allowPct = true, allowAmt = true, area, onDone }: { sym: string; cur: (n: number) => string; dec?: number; sub: number; init: { type: "pct" | "amt"; value: number } | null; initSet?: { id: string; val?: number } | null; initList?: DiscKept[]; sets?: any[];
  every?: any[]; coupon?: CouponCheck; saveOf?: (set: any, type: "pct" | "amt", v: number) => number; offOf?: (set: any) => string; allowPct?: boolean; allowAmt?: boolean; area: { cartW: string }; onDone: (d: DiscPick) => void }) {
  // only the discounts made in the back office (Manage → Discounts); a saved "open" one takes its value on the keypad. The role decides % and amount ones
  const sets = all.filter(x => x.type !== "fixed" ? allowPct : allowAmt);
  // a coupon the order has comes back as its coupon tile (its discount, from all of them)
  const [start] = useState(() => (initList?.length ? initList : initSet ? [initSet] : []).map((z: DiscKept) => { const d = z.coupon ? every.find(y => y.id === z.id) : sets.find(y => y.id === z.id);
    return { set: d && z.coupon ? couponSet(d, { ...z.coupon, name: z.name }) : d, value: +(z.val || 0) }; }).filter(z => z.set) as { set: any; value: number }[]);
  const [picked, setPicked] = useState(start), [ask, setAsk] = useState<any>(null), [v, setV] = useState(""), [cpn, setCpn] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null), closeAsk = useCallback(() => setAsk(null), []), [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const raw = (dd: any, t: "pct" | "amt", x: number) => saveOf ? saveOf(dd, t, x) : !(x > 0) ? 0 : t === "pct" ? sub * Math.min(100, x) / 100 : Math.min(sub, x);
  const offOne = (z: { set: any; value: number }) => raw(z.set, z.set.type !== "fixed" ? "pct" : "amt", z.set.open ? z.value : +z.set.amount || 0);
  const save = +Math.min(sub > 0 ? sub : Infinity, picked.reduce((a, z) => a + offOne(z), 0)).toFixed(dec);
  const changed = JSON.stringify(picked.map(z => [z.set.id, z.value])) !== JSON.stringify(start.map(z => [z.set.id, z.value]));
  const ok = picked.length > 0 && changed && save > 0;   // the cart needs items first
  const was = !!(init?.value || start.length);
  const tap = (x: any) => { const on = picked.some(z => z.set.id === x.id);
    if (on) { setPicked(l => l.filter(z => z.set.id !== x.id)); if (ask?.id === x.id) setAsk(null); return; }
    if (x.open) { setAsk(x); setV(""); return; }   // an open one takes its value first
    setAsk(null); setPicked(l => soloAdd(l, { set: x, value: +x.amount || 0 })); };
  const pct = !!ask && ask.type !== "fixed";
  // a typed amount can't be more than the order, a % not more than 100
  const vOk = +v > 0 && (pct ? +v <= 100 : +v <= sub + 1e-9), vTip = +v > 0 && !vOk ? (pct ? "Up to 100%" : "Not more than " + cur(sub)) : "";
  return (
    <Panel area={area} box={ask || picked.length ? 760 : 460} drop title={<span>Discount</span>} onClose={() => onDone(undefined)}
      action={<>{was ? <Button variant="destructive" onClick={() => onDone(null)} className="h-12 shrink-0 gap-2 px-6 text-base">Remove</Button> : null}
        <Button disabled={!ok} onClick={() => onDone({ type: "amt", value: save, list: picked })} className="h-12 shrink-0 gap-2 px-6 text-base">Apply</Button></>}>
      <div className="flex h-full gap-6">
        {/* the discounts made in the back office, in tiles: tap several to add them up */}
        <div className="flex min-w-0 flex-1 flex-col relative">
          {ask ? <TileAsk slot={slot} key={ask.id} grid={gridRef} id={ask.id} onClose={closeAsk} onKey={k => setV(s => typed(k, s))} dot onEnter={() => { if (vOk) { setPicked(l => soloAdd(l, { set: ask, value: +v })); setAsk(null); setV(""); } }} footer={<>{vTip ? <p className="pb-2 text-center text-sm font-medium text-red-600">{vTip}</p> : null}<Button className="h-12 shrink-0 gap-2 px-6 text-base w-full" disabled={!vOk} onClick={() => {  setPicked(l => soloAdd(l, { set: ask, value: +v })); setAsk(null); setV("");  }}>Add</Button></>}>
            <div className="flex h-20 items-center justify-between gap-3 rounded-lg border-2 border-blue-600 px-5 dark:border-blue-500"><span className="min-w-0 truncate text-sm text-gray-500 dark:text-gray-400">{ask.name}</span>
              <span className="text-4xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{pct ? (v || "0") + "%" : sym + (v || "0")}</span></div></TileAsk> : null}
          {cpn && coupon ? <CouponBox kind="order" check={coupon} onBack={() => setCpn(false)} onOk={s => { setCpn(false); if (!picked.some(z => z.set.id === s.id)) tap(s); }} /> :
          <div ref={gridRef} className={cx(PICK_LIST, "relative min-h-0 flex-1 overflow-y-auto")}>
            {[...sets, ...picked.map(z => z.set).filter(s => s.coupon)].map(x => { const why = (offOf ? offOf(x) : "") || (x.type === "fixed" && !x.open && +x.amount > sub + 1e-9 ? "More than the order" : ""), z = picked.find(y => y.set.id === x.id), on = !!z || ask?.id === x.id, isP = x.type !== "fixed";
              return <div key={x.id} data-tile={x.id}><Pick color={x.color} on={on} disabled={(!!why || soloBlocked(picked, x.id)) && !z} onClick={() => tap(x)}
                title={<TileTitle x={x} />}
                sub={<span className="tabular-nums">{x.open ? (z ? (isP ? z.value + "%" : cur(z.value)) : isP ? "Open %" : "Open amount") : isP ? (+x.amount || 0) + "%" : cur(+x.amount || 0)}</span>} /></div>; })}
            {coupon ? <CouponTile off={soloBlocked(picked, COUPON_ID)} onClick={() => { setAsk(null); setCpn(true); }} /> : null}
          </div>}
        </div>
        {/* an open discount takes its value on the keypad; then what each picked one takes off, and the new total */}
        <div className={cx("w-[min(330px,40dvh)] shrink-0 flex-col gap-2.5", ask || picked.length ? "flex" : "hidden")}>
          <div ref={setSlot} className={ask ? "" : "hidden"} />
          {picked.length ? <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">{picked.map(z => <div key={z.set.id} className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-4 py-3 text-base dark:bg-gray-900">
            <span className="min-w-0 truncate font-medium text-gray-900 dark:text-gray-50">{z.set.name}</span><span className="tabular-nums text-emerald-600">−{cur(offOne(z))}</span></div>)}</div> : null}
          {save > 0 ? <div className="mt-auto flex items-center justify-between rounded-lg bg-emerald-50 px-5 py-4 text-lg dark:bg-emerald-500/10"><span className="text-gray-700 dark:text-gray-300">New total</span>
            <b className="tabular-nums text-gray-900 dark:text-gray-50">{cur(sub - save)} <span className="font-medium text-emerald-600">(−{cur(save)})</span></b></div> : null}
        </div>
      </div>
    </Panel>);
}

export function ChargesPop({ x, ...r }: { x: Ctx; cur: (n: number) => string; picked: string[]; open: Record<string, number>; area: { cartW: string }; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  return <ChargesWin list={chargeList(x)} {...r} />;
}
// the same window for any list of charges (the Call Center passes its own)
function ChargesWin({ list, cur, picked, open, area, onDone }: { list: any[]; cur: (n: number) => string; picked: string[]; open: Record<string, number>; area: { cartW: string }; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  const [p, setP] = useState(picked), [o, setO] = useState(open), [ask, setAsk] = useState<string | null>(null), [v, setV] = useState("");
  const gridRef = useRef<HTMLDivElement>(null), closeAsk = useCallback(() => setAsk(null), []), [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const amt = (c: any) => c.type === "percent" ? c.value + "%" : c.type === "open" ? (o[c.id] ? cur(o[c.id]) : "") : cur(+c.value || 0);
  const tap = (c: any) => { const on = p.includes(c.id); if (c.type === "open" && !on) { setAsk(c.id); setV(o[c.id] ? String(o[c.id]) : ""); return; } setAsk(null); setP(l => on ? l.filter(y => y !== c.id) : [...l, c.id]); };
  return (
    <Panel area={area} box={ask ? 820 : 520} drop title="Charges" onClose={() => onDone(null)} action={<Button disabled={same(p, picked) && JSON.stringify(o) === JSON.stringify(open)} onClick={() => onDone({ picked: p, open: o })}>Save</Button>}>
      <div className="flex h-full gap-6">
        <div className="min-w-0 flex-1 relative">
          {ask ? <TileAsk slot={slot} key={ask} grid={gridRef} id={ask} onClose={closeAsk} onKey={k => setV(s => typed(k, s))} dot onEnter={() => { if (+v > 0) {  setO(m => ({ ...m, [ask]: +v })); setP(l => [...new Set([...l, ask])]); setAsk(null); setV("");  } }} footer={<Button className="h-12 shrink-0 gap-2 px-6 text-base w-full" disabled={!(+v > 0)} onClick={() => {  setO(m => ({ ...m, [ask]: +v })); setP(l => [...new Set([...l, ask])]); setAsk(null); setV("");  }}>Add</Button>}><div className="flex h-20 items-center justify-between gap-3 rounded-lg border-2 border-blue-600 px-5 dark:border-blue-500"><span className="min-w-0 truncate text-sm text-gray-500 dark:text-gray-400">{list.find(c => c.id === ask)?.name}</span><span className="text-4xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v || "0"}</span></div></TileAsk> : null}
          {!list.length ? <p className="text-gray-500 dark:text-gray-400">No charges for this order type. Add them in the portal under Settings → Charges.</p> : <>
            <div ref={gridRef} className={cx(PICK_LIST, "relative")}>{list.map(c => <div key={c.id} data-tile={c.id}><Pick color={c.color} on={p.includes(c.id) || ask === c.id} onClick={() => tap(c)} title={<span className="flex items-center gap-2.5"><RiMoneyDollarCircleLine className="size-6 text-gray-500 dark:text-gray-400" aria-hidden="true" />{c.name}</span>} sub={amt(c)} /></div>)}</div></>}
        </div>
        {ask ? <div ref={setSlot} className="w-[300px] shrink-0" /> : null}
      </div>
    </Panel>);
}

// Notes: the kitchen note or the receipt note, typed on the keyboard under it
export function NotesPop({ init, area, onDone, keys = true }: { init: { receipt: string; kitchen: string }; area: { cartW: string }; onDone: (v: { receipt: string; kitchen: string } | null) => void; keys?: boolean }) {   // keys: false = typed on a real keyboard (the Call Center), no on-screen keyboard
  const [which, setWhich] = useState<"kitchen" | "receipt">("kitchen"), [n, setN] = useState(init), t = n[which], [kb, setKb] = useState(false);   // the keyboard opens when the note is touched
  const key = (k: string) => setN(m => ({ ...m, [which]: k === "\b" ? m[which].slice(0, -1) : (m[which] + k).slice(0, 300) }));
  // on the register: one Notes page, Kitchen Notes and Receipt Notes as a list, the picked one's note typed under them; Save keeps both
  const changed = n.kitchen.trim() !== (init.kitchen || "").trim() || n.receipt.trim() !== (init.receipt || "").trim();
  if (keys) return (
    <Panel area={area} title="Notes" onClose={() => onDone(null)}
      action={<Button disabled={!changed} onClick={() => onDone({ kitchen: n.kitchen.trim(), receipt: n.receipt.trim() })}>Save</Button>} className="flex flex-col gap-4">
      <ul className="-mx-6 -mt-4 divide-y divide-gray-200 border-b border-gray-200 dark:divide-gray-800 dark:border-gray-800">{(["kitchen", "receipt"] as const).map(k => <li key={k}>
        <Button type="button" variant="ghost" aria-pressed={which === k} onClick={() => { setWhich(k); setKb(true); }}
          className="flex h-16 w-full items-center justify-start gap-4 rounded-none px-6 text-lg font-normal text-gray-900 dark:text-gray-50">
          <span className="min-w-0 flex-1 truncate text-left">{k === "kitchen" ? "Kitchen Notes" : "Receipt Notes"}</span>
          {n[k] ? <span className="max-w-[45%] shrink-0 truncate text-base text-gray-500 dark:text-gray-400">{n[k]}</span> : null}
          <span className="flex size-6 shrink-0 items-center justify-center">{which === k ? <RiCheckLine className="size-6 text-blue-600 dark:text-blue-500" aria-hidden="true" /> : null}</span></Button></li>)}</ul>
      <div className="relative">
        <Textarea autoCapitalize="sentences" value={t} inputMode="none" onFocus={() => setKb(true)} onClick={() => setKb(true)} onChange={e => setN(m => ({ ...m, [which]: e.target.value }))}
          placeholder={which === "kitchen" ? "Type the kitchen note" : "Type the receipt note"} aria-label={which === "kitchen" ? "Kitchen note" : "Receipt note"} className="min-h-28 text-base" />
        {t ? <Button type="button" variant="ghost" onClick={() => setN(m => ({ ...m, [which]: "" }))} className="absolute right-2 top-2 rounded-lg text-red-600 dark:text-red-500">Clear</Button> : null}
      </div>
      {kb ? <Keyboard value={t} onKey={k => (k === "\n" ? setKb(false) : key(k))} /> : null}
    </Panel>);
  return (
    <Panel area={area} box={460} drop title="Notes" onClose={() => onDone(null)}
      action={<Button disabled={n.kitchen.trim() === (init.kitchen || "").trim() && n.receipt.trim() === (init.receipt || "").trim()} onClick={() => onDone({ kitchen: n.kitchen.trim(), receipt: n.receipt.trim() })} className="h-12 shrink-0 gap-2 px-6 text-base">Save</Button>} className="flex flex-col gap-4">
      <Seg value={which} onChange={setWhich} items={[["kitchen", <><RiRestaurant2Line className="size-5" aria-hidden="true" />Kitchen note</>], ["receipt", <><RiStickyNoteLine className="size-5" aria-hidden="true" />Receipt note</>]]} />
      <div className="relative">
        <Textarea autoCapitalize="sentences" value={t} inputMode={keys ? "none" : undefined} autoFocus={!keys} onFocus={() => setKb(keys)} onClick={() => setKb(keys)} onChange={e => setN(m => ({ ...m, [which]: e.target.value }))} placeholder="Type the note" aria-label={which === "kitchen" ? "Kitchen note" : "Receipt note"} className="min-h-24 text-base" />
        {t ? <Button type="button" variant="ghost" onClick={() => setN(m => ({ ...m, [which]: "" }))} className="absolute right-2 top-2 rounded-lg text-red-600 dark:text-red-500">Clear</Button> : null}
      </div>
      {kb ? <Keyboard value={t} onKey={k => (k === "\n" ? setKb(false) : key(k))} /> : null}
    </Panel>);
}

// Hold: name the order and park it on this register; the orders on hold are listed with Resume and Delete
export type Held = { id: string; n: number; at: string; total: number; data: any };
export function HeldPop({ held, cur, label, onPick, onDelete, onClose, onHold, defName, area }: { held: Held[]; cur: (n: number) => string; label: (h: Held) => string; onPick: (h: Held) => void; onDelete: (h: Held) => void; onClose: () => void;
  onHold?: (name: string) => void; defName?: string; area: { cartW: string } }) {
  const [sure, setSure] = useState(""), [name, setName] = useState(defName || "");
  const tm = (s: string) => new Date(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), ago = (s: string) => Math.max(0, Math.round((Date.now() - +new Date(s)) / 60000));
  const list = <div className="space-y-2.5">{held.map(h => { const lines: any[] = h.data?.cart || [], n = lines.reduce((a, l) => a + (+l.qty || 0), 0), m = ago(h.at);
    return <div key={h.id} className="flex items-center gap-3 rounded-lg bg-gray-50 p-3 ring-1 ring-inset ring-gray-200 dark:bg-gray-900 dark:ring-gray-800">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-gray-100 text-lg font-semibold text-gray-900 dark:bg-gray-900 dark:text-gray-50">H{h.n}</span>
      <span className="min-w-0 flex-1"><span className="block truncate text-lg font-semibold text-gray-900 dark:text-gray-50">{h.data?.name || label(h)}</span>
        <span className="block truncate text-sm text-gray-500 dark:text-gray-400">{n} {n === 1 ? "item" : "items"} · {cur(h.total)} · {tm(h.at)}</span><StatusDot label="Held" className="mt-1" /></span>
      <span className={cx("text-sm font-semibold", m >= 30 ? "text-red-600" : m >= 15 ? "text-amber-600" : "text-gray-500 dark:text-gray-400")}>{m} min</span>
      {sure === h.id ? <Button variant="destructive" onClick={() => { setSure(""); onDelete(h); }} className="h-12 shrink-0 gap-2 px-6 text-base">Delete</Button>
        : <Button variant="secondary" aria-label={"Delete H" + h.n} className="size-14 rounded-md p-0" onClick={() => setSure(h.id)}><RiDeleteBinLine className="size-5 text-red-600" aria-hidden="true" /></Button>}
      <Button onClick={() => onPick(h)} className="h-12 shrink-0 gap-2 px-6 text-base">Resume</Button></div>; })}</div>;
  return (
    <Panel area={area} box={620} title={onHold ? "Hold order" : "Orders on hold"} onClose={onClose}
      action={onHold ? <Button onClick={() => onHold(name.trim())} className="h-12 shrink-0 gap-2 px-6 text-base">Hold</Button> : null}>
      <div className="flex h-full gap-6">
        {onHold ? <div className="min-w-0 flex-1 space-y-4"><F l="Name this order"><FInput value={name} onChange={e => setName(e.target.value)} placeholder="Optional: table, name, phone…" inputClassName="h-12 text-base" /></F>
          <div className="flex flex-wrap gap-2.5">{[...new Set([defName, "Counter", "Phone order", "Waiting", "Kitchen"].filter(Boolean) as string[])].map(q => <Button key={q} variant={name === q ? "primary" : "secondary"} aria-pressed={name === q} onClick={() => setName(name === q ? "" : q)} className="h-12 shrink-0 gap-2 px-4 text-base">{q}</Button>)}</div></div> : null}
        <div className={onHold ? "w-[440px] shrink-0" : "min-w-0 flex-1"}>{onHold ? <Label>On hold ({held.length})</Label> : null}
          {!held.length ? <p className="text-gray-500 dark:text-gray-400">No orders on hold on this register.</p> : list}</div>
      </div>
    </Panel>);
}

// Order tags (Manage → Tags, type Order): picked on the register, saved on the order (settings "tags" on.order[orderId]).
export function TagsPop({ S, init, area, onDone }: { S: Data; init: string[]; area: { cartW: string }; onDone: (ids: string[] | null) => void }) {
  const l = orderTags(S), [sel, setSel] = useState(init);
  return (
    <Panel area={area} box={460} drop title="Tags" onClose={() => onDone(null)} action={<Button disabled={same(sel, init)} onClick={() => onDone(sel)}>Save</Button>}>
      {!l.length ? <p className="text-gray-500 dark:text-gray-400">No order tags yet. Add them in the portal under Settings → Tags (type Order).</p> :
        <ul className="-mx-6 -mt-4 divide-y divide-gray-200 dark:divide-gray-800">{l.map(t => { const on = sel.includes(t.id);
          return <li key={t.id}><Button type="button" variant="ghost" aria-pressed={on} onClick={() => setSel(v => (on ? v.filter(y => y !== t.id) : [...v, t.id]))}
            className="flex h-16 w-full items-center justify-start gap-4 rounded-none px-6 text-lg font-normal text-gray-900 dark:text-gray-50">
            <RiPriceTag3Line className="size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="min-w-0 flex-1 truncate text-left">{t.name}</span>
            {on ? <RiCheckLine className="size-6 shrink-0 text-blue-600 dark:text-blue-500" aria-hidden="true" /> : null}</Button></li>; })}</ul>}
    </Panel>);
}

// a reason picked from a list (Manage → Reasons), or written
export function ReasonAsk({ title, reasons: listed, ok = "Save", onDone }: { title: string; reasons: string[]; ok?: string; onDone: (r: string | null) => void }) {
  const reasons = [...listed.filter(z => z !== "_other"), "_other"];   // Other… is always there: a reason not on the list can be typed
  const [r, setR] = useState(""), [other, setOther] = useState(""), why = r === "_other" ? other.trim() : r, area = useContext(AreaCtx);
  // on the register (as Foodics' Void Reason): a plain list, a tap on a reason picks it at once; Other… is typed, then Save at the top right
  if (area) return (
    <Panel area={area} box={520} title={title} onClose={() => onDone(null)} action={r === "_other" ? <Button disabled={!why} onClick={() => onDone(why)}>{ok === "OK" ? "Save" : ok}</Button> : undefined} className="flex flex-col p-0">
      {r === "_other" ? <div className="flex flex-col gap-3 p-4">
        <FInput inputMode="none" autoFocus placeholder="Type the reason" value={other} onChange={e => setOther(e.target.value)} inputClassName="h-14 text-lg" />
        <Keyboard value={other} onKey={k => k === "\n" ? undefined : setOther(v => k === "\b" ? v.slice(0, -1) : (v + k).slice(0, 200))} />
      </div> : <ul className="divide-y divide-gray-200 dark:divide-gray-800">{reasons.map(z =>
        <li key={z}><Button type="button" variant="ghost" onClick={() => (z === "_other" ? setR("_other") : onDone(z))}
          className="flex h-14 w-full justify-start rounded-none px-4 text-base font-normal text-gray-800 dark:text-gray-200">{z === "_other" ? "Other…" : z}</Button></li>)}</ul>}
    </Panel>);
  return (
    <Sheet title={title} width={560} onClose={() => onDone(null)} footer={<><Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button><Button disabled={!why} onClick={() => onDone(why)}>{ok}</Button></>}>
      <RadioCardGroup value={r} onValueChange={setR} className="grid-cols-2">
        {reasons.map(z => <RadioCardItem key={z} value={z} className="py-3 text-sm font-medium">{z === "_other" ? "Other…" : z}</RadioCardItem>)}
      </RadioCardGroup>
      {r === "_other" ? <div className="mt-3"><F l="Other reason" req><FInput autoFocus value={other} onChange={e => setOther(e.target.value)} inputClassName="h-12 text-base" /></F></div> : null}
    </Sheet>);
}

// Functions → Sell Gift Card: the gift card type, the code printed on the card and, for an open price card, the amount loaded on it.
// The card goes into the cart as its own line; it is issued (its balance starts) when the sale is paid.
export type GiftSold = { type: GiftType; code: string; amount: number };
export function GiftSell({ types, money, check, onDone }: { types: GiftType[]; money: (n: number) => string; check: (code: string) => Promise<string | null>; onDone: (r: GiftSold | null) => void }) {
  const [tid, setTid] = useState(types[0]?.id || ""), [code, setCode] = useState(""), [amt, setAmt] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [on, setOn] = useState<"code" | "amt">("code");
  const t = types.find(g => g.id === tid), open = t?.pricing === "open", amount = open ? +amt : +(t?.price || 0), c = giftCode(code);
  const ok = !!t && c.length >= 4 && amount > 0 && !busy;
  const go = async () => { if (!ok || !t) return; setBusy(true); setErr("");
    const e = await check(c); setBusy(false); if (e) return setErr(e); onDone({ type: t, code: c, amount }); };
  const key = (k: string) => { setErr(""); if (k === "\n") return void go(); if (on === "amt" && open) setAmt(s => k === "\b" ? s.slice(0, -1) : /[0-9.]/.test(k) ? typed(k, s) : s); else setCode(s => k === "\b" ? s.slice(0, -1) : (s + k).slice(0, 30)); };
  return (
    <Sheet title="Sell Gift Card" width={640} onClose={() => onDone(null)} footer={<><Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button><Button disabled={!ok} onClick={() => void go()}>{busy ? "Checking…" : "Add to Order"}</Button></>}>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); void go(); }}>
        {types.length > 1 ? <RadioCardGroup aria-label="Gift card" value={tid} onValueChange={v => { setTid(v); setErr(""); }} className="grid-cols-2">{types.map(g =>
          <RadioCardItem key={g.id} value={g.id} className="py-3"><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{g.name}</span><span className="block text-xs text-gray-500 dark:text-gray-400">{g.pricing === "open" ? "Open price" : money(+(g.price || 0))}</span></RadioCardItem>)}</RadioCardGroup> : null}
        <F l="Gift card code" req><FInput inputMode={touchUI() ? "none" : undefined} autoFocus autoComplete="off" placeholder="The code on the card" value={code} onFocus={() => setOn("code")} onChange={e => { setCode(e.target.value); setErr(""); }} inputClassName="h-12 text-lg uppercase" /></F>
        {open ? <F l="Amount" req><FInput inputMode={touchUI() ? "none" : "decimal"} placeholder="0" value={amt} onFocus={() => setOn("amt")} onChange={e => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} inputClassName="h-12 text-lg" /></F>
          : t ? <p className="text-sm text-gray-500 dark:text-gray-400">{t.name} · {money(amount)}</p> : null}
        {err ? <p className="text-sm font-medium text-red-600 dark:text-red-500">{err}</p> : null}
        <Keyboard value={on === "code" ? code : amt} onKey={key} />
      </form>
    </Sheet>);
}
