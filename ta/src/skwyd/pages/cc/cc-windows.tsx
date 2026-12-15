// The Call Center's windows over the menu, drawn with Tremor Raw: Discount (whole order, or the items tapped in the cart), Charges, Notes, Tags,
// a reason (void, cancel, decline), the customer's phone and their Orders History. They work exactly as the POS windows (pos/ui/Pops.tsx,
// pos/ui/Customer.tsx), which the POS keeps; the rules they share (which discounts apply, the order tags, the phone's country code) come from there.
import { RiCoupon3Line, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line, RiRestaurant2Line, RiStickyNoteLine, type RemixiconComponentType } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { RadioCardGroup, RadioCardIndicator, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { Card } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { chName, srcName } from "@/lib/channel";
import { DialPick } from "@/lib/flags";
import { phoneOk } from "@/lib/phone";
import { F } from "@/skwyd/ui/kit";
import { useCallback, useRef, useState } from "react";
import type { LineDisc } from "@/pos/lib/pos";
import { alone, couponSet, orderTags, setIdOf, soloAdd, soloBlocked, type CouponCheck } from "@/pos/ui/pops-lib";
import { splitPhone } from "@/pos/ui/customer-lib";
import { coSet, priceDec } from "@/lib/util";
import { tzOf } from "@/skwyd/ui/date-lib";
import { dayOf, dmy, hm } from "../em";
import { AskBox, Panel, Pick, PICK_GRID, Seg, TileAsk, type Area } from "./cc-ui";
import { t as tr, tc } from "@/lib/i18n";

const typed = (k: string, s: string) => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 8 ? s : s === "0" ? k : s + k;
// nothing changed: the main button stays greyed out
const same = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));
const TileTitle = ({ icon: Ic, children }: { icon: RemixiconComponentType; children: React.ReactNode }) =>
  <span className="flex items-center gap-2"><Ic className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="truncate">{children}</span></span>;

// Coupon: the agent types the code the customer gives; the server checks it (as on the POS tablets) and its discount is picked.
// A coupon for items is used from the items' Discount, one for the whole order from the order's.
function CouponBox({ kind, check, onBack, onOk }: { kind: "order" | "product"; check: CouponCheck; onBack: () => void; onOk: (set: any) => void }) {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { if (!code || busy) return; setBusy(true); setErr("");
    try { const r = await check(code);
      if (!r.ok || !r.coupon || !r.discount) return setErr(r.msg || tr("This coupon can't be used"));
      if ((r.coupon.type === "product") !== (kind === "product")) return setErr(kind === "product" ? tr("This is a coupon for the whole order: use it from the order's Discount") : tr("This is a coupon for items: tap the items in the cart, then Discount"));
      onOk(couponSet(r.discount, r.coupon)); }
    catch { setErr(tr("Couldn't check the coupon. Try again.")); } finally { setBusy(false); } };
  return (
    <Card className="w-full max-w-sm space-y-3 p-5">
      <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-gray-900 dark:text-gray-50">{tr("Coupon code")}</span><Button variant="ghost" onClick={onBack}>‹ Back</Button></div>
      <Input autoFocus aria-label={tr("Coupon code")} placeholder="e.g. WELCOME10" value={code} hasError={!!err} onChange={e => { setCode(e.target.value.replace(/[^0-9a-z]/gi, "").toUpperCase()); setErr(""); }} onKeyDown={e => { if (e.key === "Enter") void go(); }} />
      {err ? <p className="text-sm text-red-600 dark:text-red-500">{err}</p> : null}
      <Button className="w-full" disabled={!code} isLoading={busy} onClick={() => void go()}>{tc("Check", "button")}</Button>
    </Card>);
}
const COUPON = { id: "_coupon", name: "Coupon" };
const CouponTile = ({ off, onClick }: { off: boolean; onClick: () => void }) =>
  <div data-tile={COUPON.id}><Pick on={false} disabled={off} onClick={onClick} title={<TileTitle icon={RiCoupon3Line}>{COUPON.name}</TileTitle>} sub={tr("Type the code")} /></div>;
const tileIcon = (x: any) => x.coupon ? RiCoupon3Line : x.type !== "fixed" ? RiPercentLine : RiMoneyDollarCircleLine;

// Discount on the items tapped in the cart: several saved discounts can be picked, each on the item's original total, added up (never more than the item)
type DiscLine = { idx: number; name: string; qty: number; price: number; disc?: number; discPct?: number; discs?: LineDisc[] };
type LineDiscRes = { idx: number; disc?: number; discPct?: number; discs?: LineDisc[] };
export function ItemDiscWin({ lines, cur, area, onClose, onLineDone, sets = [], coupon }: { lines: DiscLine[]; cur: (n: number) => string; area: Area; onClose: () => void; onLineDone: (r: LineDiscRes[]) => void; sets?: any[]; coupon?: CouponCheck }) {
  const one = lines.length === 1 ? lines[0] : null, full = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const [picked, setPicked] = useState<{ set: any; value: number }[]>([]), [ask, setAsk] = useState<any>(null), [v, setV] = useState(""), [cpn, setCpn] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null), closeAsk = useCallback(() => setAsk(null), []);
  // how many of each picked line get the discount (2× Fries: discount 1 of them); a line of whole units only
  const [nq, setNq] = useState<Record<number, number>>({}), many = (e: DiscLine) => e.qty > 1 && Number.isInteger(e.qty), nOf = (e: DiscLine) => many(e) ? Math.min(e.qty, Math.max(1, nq[e.idx] ?? 1)) : e.qty;
  const have = (e: DiscLine): LineDisc[] => e.discs?.length ? e.discs : e.disc ? [{ name: "Discount", ...(e.discPct ? { pct: e.discPct } : { amt: e.disc }) }] : [];
  // each picked item: its discounts so far (a picked one replaces the same one) plus the new ones
  const res: LineDiscRes[] | null = picked.length ? lines.map(e => { const n = nOf(e), f = e.price * n, ids = picked.map(z => setIdOf(z.set));
    const add: LineDisc[] = picked.map(({ set, value }) => { const pct = set.type !== "fixed"; let d = pct ? f * Math.min(100, value) / 100 : Math.min(value, f); const capped = pct && set.maxDiscount != null && d > +set.maxDiscount; if (capped) d = +set.maxDiscount;
      const who = { name: set.name, setId: setIdOf(set), ...(set.coupon ? { coupon: set.coupon } : {}) };
      return pct && n === e.qty && !capped ? { ...who, pct: Math.min(100, value) } : { ...who, amt: +d.toFixed(priceDec()), ...(pct ? { rate: Math.min(100, value) } : {}) }; });
    // a new one that can't be combined replaces the item's other discounts; any new one replaces an earlier one that can't be combined
    const solo = picked.some(z => alone(z.set)), kept = solo ? [] : have(e).filter(d => !d.setId || (!ids.includes(d.setId) && !alone(sets.find(s => s.id === d.setId))));
    const discs = [...kept, ...add], F0 = e.price * e.qty;
    const disc = +Math.min(F0, discs.reduce((a, d) => a + (d.pct ? F0 * d.pct / 100 : +(d.amt || 0)), 0)).toFixed(priceDec());
    return { idx: e.idx, disc, discs }; }) : null;
  const off = res ? res.reduce((a, r) => a + (r.disc || 0), 0) : 0;
  const tap = (x: any) => { const on = picked.some(z => z.set.id === x.id);
    if (on) { setPicked(l => l.filter(z => z.set.id !== x.id)); if (ask?.id === x.id) setAsk(null); return; }
    if (x.open) { setAsk(x); setV(""); return; }
    setAsk(null); setPicked(l => soloAdd(l, { set: x, value: +x.amount || 0 })); };
  const pct = !!ask && ask.type !== "fixed";
  // a typed amount can't be more than the picked item, a % not more than 100
  const cap = lines.length ? Math.min(...lines.map(e => e.price * nOf(e))) : 0, vOk = +v > 0 && (pct ? +v <= 100 : +v <= cap + 1e-9), vTip = +v > 0 && !vOk ? (pct ? tr("Up to 100%") : tr("Not more than {x}", { x: cur(cap) })) : "";
  const addAsk = () => { setPicked(l => soloAdd(l, { set: ask, value: +v })); setAsk(null); setV(""); };
  return (
    <Panel area={area} cartOpen icon={RiPercentLine} title={<span className="flex min-w-0 items-center gap-2">{tr("Discount ·")} <span className="truncate text-blue-600 dark:text-blue-500">{one ? one.name : lines.length + " items"}</span></span>} onClose={onClose}
      action={<>{lines.some(l => l.disc) ? <Button variant="destructive" className="shrink-0 gap-2" onClick={() => onLineDone(lines.map(l => ({ idx: l.idx })))}>{tr("Remove")}</Button> : null}
        <Button disabled={!res || !(off > 0)} onClick={() => res && onLineDone(res)} className="shrink-0 gap-2">{tr("Apply")}</Button></>}>
      <div className="flex h-full gap-6">
        {/* the saved discounts set for items, in tiles: tap several to add them up */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {ask ? <TileAsk key={ask.id} grid={gridRef} id={ask.id} onClose={closeAsk} onKey={k => setV(s => typed(k, s))} dot onEnter={() => { if (vOk) addAsk(); }} footer={<>{vTip ? <p className="text-center text-sm font-medium text-red-600 dark:text-red-500">{vTip}</p> : null}<Button className="w-full" disabled={!vOk} onClick={addAsk}>{tr("Add")}</Button></>}>
            <AskBox label={ask.name}>{pct ? (v || "0") + "%" : v || "0"}</AskBox></TileAsk> : null}
          {cpn && coupon ? <CouponBox kind="product" check={coupon} onBack={() => setCpn(false)} onOk={x => { setCpn(false); if (!picked.some(z => z.set.id === x.id)) tap(x); }} /> :
          !sets.length && !coupon ? <p className="text-sm text-gray-500 dark:text-gray-400">No discounts for items. Set a discount's Qualification to Item or Order &amp; Item in the back office under Marketing → Discounts.</p> :
          <div ref={gridRef} className={cx(PICK_GRID, "relative min-h-0 flex-1 overflow-y-auto")}>
            {[...sets, ...picked.map(z => z.set).filter(x => x.coupon)].map(x => { const z = picked.find(y => y.set.id === x.id), on = !!z || ask?.id === x.id, isP = x.type !== "fixed", big = !isP && !x.open && +x.amount > cap + 1e-9;   // an amount more than the item: greyed
              return <div key={x.id} data-tile={x.id}><Pick color={x.color} on={on} disabled={(big || soloBlocked(picked, x.id)) && !z} onClick={() => tap(x)} title={<TileTitle icon={tileIcon(x)}>{x.name}</TileTitle>}
                sub={<span className="tabular-nums">{x.open ? (z ? (isP ? z.value + "%" : cur(z.value)) : isP ? tr("Open %") : tr("Open amount")) : isP ? (+x.amount || 0) + "%" : cur(+x.amount || 0)}</span>} /></div>; })}
            {coupon ? <CouponTile off={soloBlocked(picked, COUPON.id)} onClick={() => { setAsk(null); setCpn(true); }} /> : null}
          </div>}
        </div>
        {/* the picked items with their discounts, and what comes off */}
        <div className="flex w-80 shrink-0 flex-col gap-2.5">
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">{lines.map(e => { const f = e.price * e.qty, r = res?.find(z => z.idx === e.idx), now = r?.discs || have(e); return <Card key={e.idx} className="flex items-start gap-3 p-3">
            <span className="min-w-7 text-sm font-semibold text-blue-600 dark:text-blue-500">{e.qty}×</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-50">{e.name}</span>
              {many(e) ? <span className="mt-2 flex items-center gap-2 whitespace-nowrap">{/* how many to discount */}
                <Button variant="secondary" aria-label={tr("Fewer")} disabled={nOf(e) <= 1} onClick={() => setNq(m => ({ ...m, [e.idx]: nOf(e) - 1 }))} className="size-8 p-0 text-base">−</Button>
                <b className="min-w-8 text-center text-base tabular-nums text-gray-900 dark:text-gray-50">{nOf(e)}</b>
                <Button variant="secondary" aria-label={tr("More")} disabled={nOf(e) >= e.qty} onClick={() => setNq(m => ({ ...m, [e.idx]: nOf(e) + 1 }))} className="size-8 p-0 text-base">+</Button></span> : null}
              {/* as in the cart: each discount on its own line with its amount under the price, then the item's total */}
              {now.map((d, k) => <span key={k} className="-me-[4.75rem] flex justify-between gap-2 text-xs text-emerald-600 dark:text-emerald-500"><span className="truncate">{d.name}{d.pct || d.rate ? ` (${d.pct || d.rate}%)` : ""}</span><span className="shrink-0 tabular-nums">−{cur(d.pct ? f * d.pct / 100 : +(d.amt || 0))}</span></span>)}
              {now.length ? <span className="-me-[4.75rem] flex justify-between gap-2 pt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-50"><span>{tr("Total")}</span><span className="tabular-nums">{cur(Math.max(0, f - (r ? +(r.disc || 0) : +(e.disc || 0))))}</span></span> : null}</span>
            <span className="w-16 shrink-0 text-end text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-50">{cur(f)}</span>
          </Card>; })}</div>
          <div className="flex items-center justify-between rounded-md bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-400/10"><span className="text-gray-700 dark:text-gray-300">{one ? tr("Item total") : tr("Items total")}</span>
            <b className="tabular-nums text-gray-900 dark:text-gray-50">{off > 0 ? cur(full - off) : cur(full - lines.reduce((a, l) => a + (+(l.disc || 0)), 0))}</b></div>
        </div>
      </div>
    </Panel>);
}

// Discount on the whole order: the saved discounts in tiles (an open one takes its value first); several add up, each on the original order amount
// a picked order discount as the order keeps it (orders.discounts): the discount's id, an open one's value, and a coupon's ref and name
export type DiscKept = { id: string; val?: number; coupon?: { id: string; code: string }; name?: string };
type DiscPick = { type: "pct" | "amt"; value: number; set?: any; list?: { set: any; value: number }[] } | null | undefined;
export function DiscWin({ sym, cur, sub, init, initSet, initList, sets: all = [], every = [], coupon, saveOf, offOf, allowPct = true, allowAmt = true, area, onDone }: { sym: string; cur: (n: number) => string; sub: number; init: { type: "pct" | "amt"; value: number } | null; initSet?: { id: string; val?: number } | null; initList?: DiscKept[]; sets?: any[];
  every?: any[]; coupon?: CouponCheck; saveOf?: (set: any, type: "pct" | "amt", v: number) => number; offOf?: (set: any) => string; allowPct?: boolean; allowAmt?: boolean; area: Area; onDone: (d: DiscPick) => void }) {
  const sets = all.filter(x => x.type !== "fixed" ? allowPct : allowAmt);
  // a coupon the order has comes back as its coupon tile (its discount, from all of them: every)
  const [start] = useState(() => (initList?.length ? initList : initSet ? [initSet] : []).map((z: DiscKept) => { const d = z.coupon ? every.find(y => y.id === z.id) : sets.find(y => y.id === z.id);
    return { set: d && z.coupon ? couponSet(d, { ...z.coupon, name: z.name }) : d, value: +(z.val || 0) }; }).filter(z => z.set) as { set: any; value: number }[]);
  const [picked, setPicked] = useState(start), [ask, setAsk] = useState<any>(null), [v, setV] = useState(""), [cpn, setCpn] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null), closeAsk = useCallback(() => setAsk(null), []);
  const raw = (dd: any, t: "pct" | "amt", x: number) => saveOf ? saveOf(dd, t, x) : !(x > 0) ? 0 : t === "pct" ? sub * Math.min(100, x) / 100 : Math.min(sub, x);
  const offOne = (z: { set: any; value: number }) => raw(z.set, z.set.type !== "fixed" ? "pct" : "amt", z.set.open ? z.value : +z.set.amount || 0);
  const save = +Math.min(sub > 0 ? sub : Infinity, picked.reduce((a, z) => a + offOne(z), 0)).toFixed(priceDec());
  const changed = JSON.stringify(picked.map(z => [z.set.id, z.value])) !== JSON.stringify(start.map(z => [z.set.id, z.value]));
  const ok = picked.length > 0 && changed && save > 0;   // the cart needs items first
  const was = !!(init?.value || start.length);
  const tap = (x: any) => { const on = picked.some(z => z.set.id === x.id);
    if (on) { setPicked(l => l.filter(z => z.set.id !== x.id)); if (ask?.id === x.id) setAsk(null); return; }
    if (x.open) { setAsk(x); setV(""); return; }   // an open one takes its value first
    setAsk(null); setPicked(l => soloAdd(l, { set: x, value: +x.amount || 0 })); };
  const pct = !!ask && ask.type !== "fixed";
  // a typed amount can't be more than the order, a % not more than 100
  const vOk = +v > 0 && (pct ? +v <= 100 : +v <= sub + 1e-9), vTip = +v > 0 && !vOk ? (pct ? tr("Up to 100%") : tr("Not more than {x}", { x: cur(sub) })) : "";
  const addAsk = () => { setPicked(l => soloAdd(l, { set: ask, value: +v })); setAsk(null); setV(""); };
  return (
    <Panel area={area} cartOpen icon={RiPercentLine} title={<span className="flex items-center gap-2">{tr("Discount ·")} <span className="text-blue-600 dark:text-blue-500">{tr("Whole order")}</span></span>} onClose={() => onDone(undefined)}
      action={<>{was ? <Button variant="destructive" className="shrink-0 gap-2" onClick={() => onDone(null)}>{tr("Remove")}</Button> : null}
        <Button disabled={!ok} onClick={() => onDone({ type: "amt", value: save, list: picked })} className="shrink-0 gap-2">{tr("Apply")}</Button></>}>
      <div className="flex h-full gap-6">
        {/* the discounts made in the back office, in tiles: tap several to add them up */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {ask ? <TileAsk key={ask.id} grid={gridRef} id={ask.id} onClose={closeAsk} onKey={k => setV(s => typed(k, s))} dot onEnter={() => { if (vOk) addAsk(); }} footer={<>{vTip ? <p className="text-center text-sm font-medium text-red-600 dark:text-red-500">{vTip}</p> : null}<Button className="w-full" disabled={!vOk} onClick={addAsk}>{tr("Add")}</Button></>}>
            <AskBox label={ask.name}>{pct ? (v || "0") + "%" : sym + (v || "0")}</AskBox></TileAsk> : null}
          {cpn && coupon ? <CouponBox kind="order" check={coupon} onBack={() => setCpn(false)} onOk={x => { setCpn(false); if (!picked.some(z => z.set.id === x.id)) tap(x); }} /> :
          <div ref={gridRef} className={cx(PICK_GRID, "relative min-h-0 flex-1 overflow-y-auto")}>
            {[...sets, ...picked.map(z => z.set).filter(x => x.coupon)].map(x => { const why = (offOf ? offOf(x) : "") || (x.type === "fixed" && !x.open && +x.amount > sub + 1e-9 ? tr("More than the order") : ""), z = picked.find(y => y.set.id === x.id), on = !!z || ask?.id === x.id, isP = x.type !== "fixed";
              return <div key={x.id} data-tile={x.id}><Pick color={x.color} on={on} disabled={(!!why || soloBlocked(picked, x.id)) && !z} onClick={() => tap(x)} title={<TileTitle icon={tileIcon(x)}>{x.name}</TileTitle>}
                sub={<span className="tabular-nums">{x.open ? (z ? (isP ? z.value + "%" : cur(z.value)) : isP ? tr("Open %") : tr("Open amount")) : isP ? (+x.amount || 0) + "%" : cur(+x.amount || 0)}</span>} /></div>; })}
            {coupon ? <CouponTile off={soloBlocked(picked, COUPON.id)} onClick={() => { setAsk(null); setCpn(true); }} /> : null}
          </div>}
        </div>
        {/* what each picked one takes off, and the new total */}
        <div className="flex w-80 shrink-0 flex-col gap-2.5">
          {picked.length ? <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">{picked.map(z => <Card key={z.set.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0 truncate font-medium text-gray-900 dark:text-gray-50">{z.set.name}</span><span className="tabular-nums text-emerald-600 dark:text-emerald-500">−{cur(offOne(z))}</span></Card>)}</div> : null}
          {save > 0 ? <div className="mt-auto flex items-center justify-between rounded-md bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-400/10"><span className="text-gray-700 dark:text-gray-300">{tr("New total")}</span>
            <b className="tabular-nums text-gray-900 dark:text-gray-50">{cur(sub - save)} <span className="font-medium text-emerald-600 dark:text-emerald-500">(−{cur(save)})</span></b></div> : null}
        </div>
      </div>
    </Panel>);
}

// Charges: the order type's charges in tiles; an open one takes its amount first
export function ChargesWin({ list, cur, picked, open, area, onDone }: { list: any[]; cur: (n: number) => string; picked: string[]; open: Record<string, number>; area: Area; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  const [p, setP] = useState(picked), [o, setO] = useState(open), [ask, setAsk] = useState<string | null>(null), [v, setV] = useState("");
  const gridRef = useRef<HTMLDivElement>(null), closeAsk = useCallback(() => setAsk(null), []);
  const amt = (c: any) => c.type === "percent" ? c.value + "%" : c.type === "open" ? (o[c.id] ? cur(o[c.id]) : "") : cur(+c.value || 0);
  const tap = (c: any) => { const on = p.includes(c.id); if (c.type === "open" && !on) { setAsk(c.id); setV(o[c.id] ? String(o[c.id]) : ""); return; } setAsk(null); setP(l => on ? l.filter(y => y !== c.id) : [...l, c.id]); };
  const addAsk = (id: string) => { setO(m => ({ ...m, [id]: +v })); setP(l => [...new Set([...l, id])]); setAsk(null); setV(""); };
  return (
    <Panel area={area} title={tr("Charges")} onClose={() => onDone(null)} action={<Button disabled={same(p, picked) && JSON.stringify(o) === JSON.stringify(open)} onClick={() => onDone({ picked: p, open: o })} className="shrink-0 gap-2">{tr("Apply")}</Button>}>
      <div className="relative h-full min-w-0">
        {ask ? <TileAsk key={ask} grid={gridRef} id={ask} onClose={closeAsk} onKey={k => setV(s => typed(k, s))} dot onEnter={() => { if (+v > 0) addAsk(ask); }} footer={<Button className="w-full" disabled={!(+v > 0)} onClick={() => addAsk(ask)}>{tr("Add")}</Button>}>
          <AskBox label={list.find(c => c.id === ask)?.name}>{v || "0"}</AskBox></TileAsk> : null}
        {!list.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("No charges for this order type. Add them in the back office under Manage → Charges.")}</p> :
          <div ref={gridRef} className={cx(PICK_GRID, "relative")}>{list.map(c => <div key={c.id} data-tile={c.id}><Pick color={c.color} on={p.includes(c.id) || ask === c.id} onClick={() => tap(c)} title={<TileTitle icon={RiMoneyDollarCircleLine}>{c.name}</TileTitle>} sub={amt(c)} /></div>)}</div>}
      </div>
    </Panel>);
}

// Notes: the kitchen note or the receipt note, typed on the computer's keyboard
export function NotesPop({ init, area, onDone }: { init: { receipt: string; kitchen: string }; area: Area; onDone: (v: { receipt: string; kitchen: string } | null) => void }) {
  const [which, setWhich] = useState<"kitchen" | "receipt">("kitchen"), [n, setN] = useState(init), t = n[which];
  return (
    <Panel area={area} title={tr("Notes")} onClose={() => onDone(null)}
      action={<Button disabled={n.kitchen.trim() === (init.kitchen || "").trim() && n.receipt.trim() === (init.receipt || "").trim()} onClick={() => onDone({ kitchen: n.kitchen.trim(), receipt: n.receipt.trim() })} className="shrink-0 gap-2">{tr("Save")}</Button>} className="flex flex-col gap-4">
      <Seg value={which} onChange={setWhich} items={[["kitchen", <><RiRestaurant2Line className="size-4" aria-hidden="true" />{tr("Kitchen note")}</>], ["receipt", <><RiStickyNoteLine className="size-4" aria-hidden="true" />{tr("Receipt note")}</>]]} />
      <div className="relative">
        <Textarea autoCapitalize="sentences" value={t} autoFocus onChange={e => setN(m => ({ ...m, [which]: e.target.value }))} placeholder={tr("Type the note")} aria-label={which === "kitchen" ? tr("Kitchen note") : tr("Receipt note")} className="min-h-24" />
        {t ? <Button variant="ghost" onClick={() => setN(m => ({ ...m, [which]: "" }))} className="absolute end-1.5 top-1.5 px-2 py-1 text-red-600 dark:text-red-500">{tr("Clear")}</Button> : null}
      </div>
    </Panel>);
}

// Order tags (Manage → Tags, type Order), saved on the order
export function TagsPop({ S, init, area, onDone }: { S: { settings: any[] }; init: string[]; area: Area; onDone: (ids: string[] | null) => void }) {
  const l = orderTags(S as any), [sel, setSel] = useState(init);
  return (
    <Panel area={area} title={tr("Tags")} onClose={() => onDone(null)} action={<Button disabled={same(sel, init)} onClick={() => onDone(sel)} className="shrink-0 gap-2">{tr("Save")}</Button>}>
      {!l.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("No order tags yet. Add them in the back office under Manage → Tags.")}</p> :
        <div className={PICK_GRID}>{l.map(t => { const on = sel.includes(t.id);
          return <Pick key={t.id} color={t.color} on={on} onClick={() => setSel(v => (on ? v.filter(y => y !== t.id) : [...v, t.id]))} title={<TileTitle icon={RiPriceTag3Line}>{t.name}</TileTitle>} />; })}</div>}
    </Panel>);
}

// a reason picked from a list (Manage → Reasons), or written
export function ReasonAsk({ title, reasons, ok = "Save", area, onDone }: { title: string; reasons: string[]; ok?: string; area: Area; onDone: (r: string | null) => void }) {
  const [r, setR] = useState(""), [other, setOther] = useState(""), why = r === "_other" ? other.trim() : r;
  return (
    <Panel area={area} title={tr(title)} onClose={() => onDone(null)} action={<Button disabled={!why} onClick={() => onDone(why)} className="shrink-0 gap-2">{tr(ok === "OK" ? "Save" : ok)}</Button>} className="flex flex-col gap-4">
      <RadioCardGroup aria-label={title} value={r} onValueChange={setR} className={PICK_GRID}>{reasons.map(z =>
        <RadioCardItem key={z} value={z} className="flex h-full items-center gap-3 px-4 py-0"><RadioCardIndicator /><span className="line-clamp-2 font-medium text-gray-900 dark:text-gray-50">{z === "_other" ? tr("Other…") : z}</span></RadioCardItem>)}</RadioCardGroup>
      {r === "_other" ? <Input className="max-w-md" autoFocus placeholder={tr("Type the reason")} value={other} onChange={e => setOther(e.target.value)} /> : null}
    </Panel>);
}

// the phone: the country code (with the country name) and the number in two boxes, labels inside
const CC: [string, string][] = [["+961", "Lebanon"], ["+971", "UAE"], ["+966", "Saudi Arabia"], ["+965", "Kuwait"], ["+974", "Qatar"], ["+973", "Bahrain"], ["+968", "Oman"], ["+962", "Jordan"], ["+20", "Egypt"], ["+963", "Syria"], ["+964", "Iraq"], ["+90", "Türkiye"], ["+33", "France"], ["+44", "UK"], ["+49", "Germany"], ["+1", "US / Canada"], ["+61", "Australia"]];
export function PhoneField({ value, onChange, disabled, autoFocus }: { value: string; onChange: (v: string) => void; disabled?: boolean; autoFocus?: boolean }) {
  const [cc, setCc] = useState(splitPhone(value).cc), n = splitPhone(value).n;
  const local = (v: string) => { const d = v.replace(/[^\d+]/g, ""); if (d.startsWith("+")) return onChange(d); onChange(d ? cc + d.replace(/^0+/, "") : ""); };
  return (
    <div className="flex flex-wrap gap-2">{/* the number goes under the code when the window is narrow */}
      <div className="w-52 max-w-full shrink-0"><F l={tr("Country code")}><DialPick top={CC} disabled={disabled} value={cc} onChange={k => { setCc(k); if (n) onChange(k + n.replace(/^0+/, "")); }} /></F></div>
      <div className="min-w-36 flex-1"><F l={tr("Customer Phone")} req><Input id="cust-phone" type="tel" inputMode="tel" disabled={disabled} autoFocus={autoFocus} value={n} onChange={e => local(e.target.value)} aria-invalid={!!n && !phoneOk(value) ? true : undefined} inputClassName="h-9" hasError={!!n && !phoneOk(value) ? true : undefined} /></F></div></div>);
}

// Orders History: the customer's finished orders grouped by status, in cards: order type with the date and time, the brand with the store,
// the sales channel with the order source, the reference (number) with the check, then the status and the total
const HS: Record<string, [string, "default" | "neutral" | "success" | "error" | "warning"]> = { active: ["Active", "default"], pending: ["Pending", "warning"], review: ["Waiting", "warning"], closed: ["Done", "success"],
  returned: ["Returned", "error"], refund: ["Returned", "error"], declined: ["Declined", "error"], void: ["Void", "error"], merged: ["Merged", "neutral"], draft: ["Draft", "neutral"] };
// only finished orders, in this order: Done, Void, Returned, Declined
const HG: [string, string[]][] = [["Done", ["closed"]], ["Void", ["void"]], ["Returned", ["returned", "refund"]], ["Declined", ["declined"]]];
export function HistoryGrid({ list, money, onPick, on, top }: { list: any[]; money: (n: number) => string; onPick?: (o: any) => void; on?: string; top?: (o: any) => [string, string] }) {
  const tz = tzOf(coSet());   // dates and times in the business's time zone
  const groups: [string, any[]][] = HG.map(([g, sts]) => [g, list.filter(o => sts.includes(o.status))]);
  return <div className="space-y-6">{groups.filter(g => g[1].length).map(([g, l]) => <section key={g}>
    <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-50">{tr(g)} <span className="font-normal text-gray-500 dark:text-gray-400">({l.length})</span></h3>
    <div className="grid grid-cols-2 gap-3">{l.map(o => { const st = HS[o.status] || [o.status, "neutral"], bad = ["void", "declined", "merged"].includes(o.status), d = o.created_at || o.createdAt, tp = o.type === "delivery" ? tr("Delivery") : o.type === "pickup" ? tr("Pickup") : o.type === "dinein" ? tr("In Store") : o.type;
      return <Card key={o.id} asChild className={cx("block p-4 hover:bg-gray-50 dark:hover:bg-gray-900", on === o.id && "border-blue-500 dark:border-blue-500")}><button type="button" disabled={!onPick} onClick={() => onPick?.(o)}>
        <span className={cx("grid items-start gap-x-4 text-sm", top ? "grid-cols-[minmax(0,1fr)_auto_auto_auto]" : "grid-cols-[minmax(0,1fr)_auto_auto]")}>
          <span className="min-w-0"><span className="block truncate font-semibold text-gray-900 dark:text-gray-50">{tp}</span>
            <span className="block text-xs text-gray-500 dark:text-gray-400">{d ? dmy(dayOf(d, tz)) + " · " + hm(d, tz) : "—"}</span></span>
          {/* the brand with the store under it */}
          {top ? <span className="min-w-0 max-w-40 text-end"><span className="block truncate font-semibold text-gray-900 dark:text-gray-50">{top(o)[1] || "—"}</span><span className="block truncate text-xs text-gray-500 dark:text-gray-400">{top(o)[0] || "-"}</span></span> : null}
          <span className="text-end"><span className="block font-semibold text-gray-900 dark:text-gray-50">{tr(chName(o))}</span><span className="block text-xs text-gray-500 dark:text-gray-400">{srcName(o) || "-"}</span></span>
          <span className="text-end"><span className="block whitespace-nowrap font-semibold text-gray-900 dark:text-gray-50">{o.ref || "—"} <span className="font-bold text-gray-700 dark:text-gray-300">({o.status === "declined" || !o.no ? "-" : o.no})</span></span>
            <span className="block whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">{tr("Check")} {o.invoice_no || o.invoiceNo ? String(o.invoice_no || o.invoiceNo).padStart(6, "0") : "-"}</span></span>
        </span>
        <span className="mt-3 flex items-center justify-between gap-2"><Badge variant={st[1]}>{tr(st[0])}</Badge>
          <span className={cx("text-base font-semibold tabular-nums", bad ? "text-gray-500 dark:text-gray-400 line-through" : "text-gray-900 dark:text-gray-50")}>{money(+o.total || 0)}</span></span>
      </button></Card>; })}</div></section>)}</div>;
}
