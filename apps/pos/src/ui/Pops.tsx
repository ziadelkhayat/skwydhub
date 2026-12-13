// Dropdowns that open right under a top button on the register: Discount (custom % / amount and saved discounts, as tiles),
// Charges (a tick per charge) and Notes (Kitchen Note or Receipt Note). A tap outside closes them.
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { TextInput } from "./Keyboard";
import { chargeList, DEC, dsAll, dsCalc, dsHere, type Ctx, type CouponRef, type Disc, type Line, type LineDisc } from "../lib/pos";
import { Sheet } from "./Pickers";
import { C, F, R } from "../lib/theme";
import type { Held } from "./Extras";
import { Icon } from "./Icon";
import { Btn, T, tileSurface } from "./kit";

const shadow = { shadowColor: "#000000", shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 };

// ax: the button's centre in the screen; top: just under the button; maxX: the screen's right edge
export function Popover({ ax, top, width, maxX, onClose, children }: { ax: number; top: number; width: number; maxX: number; onClose: () => void; children: React.ReactNode }) {
  const left = Math.max(8, Math.min(maxX - width - 8, ax - width / 2));
  return (
    <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 40 } as any}>
      <View style={{ position: "absolute", top: top + 2, left: ax - 7, width: 14, height: 14, backgroundColor: C.surface, borderLeftWidth: 1, borderTopWidth: 1, borderColor: C.line, transform: [{ rotate: "45deg" }], zIndex: 2 }} />
      <Pressable onPress={() => {}} style={[{ position: "absolute", top: top + 8, left, width, backgroundColor: C.surface, borderRadius: 6, borderWidth: 1, borderColor: C.line, padding: 6 }, shadow]}>{children}</Pressable>
    </Pressable>
  );
}

const Row = ({ onPress, disabled, children }: { onPress?: () => void; disabled?: boolean; children: React.ReactNode }) =>
  <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: R.sm, backgroundColor: pressed ? C.brand50 : "transparent", opacity: disabled ? 0.45 : 1 })}>{children}</Pressable>;
const typed = (k: string, s: string) => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 8 ? s : s === "0" ? k : s + k;

/* ---------- Discount (same as the web POS's DiscWin / ItemDiscWin): tiles, several can be picked and add up ---------- */
// qualification of a saved discount (Marketing → Discounts): "product" = items only, "both" = order and items, anything else = the order
export const forItems = (d: any) => d.qualification === "product" || d.qualification === "both";
export const forOrder = (d: any) => d.qualification !== "product";
// a custom discount: the cashier types a % or an amount (the role decides which), as a tile before the saved ones;
// free: not a saved discount, so it is kept as a plain % / amount (no setId) and named "Discount"
export const FREE = (pct: boolean, amt: boolean) => [...(pct ? [{ id: "_free_pct", name: "Custom %", type: "pct", open: true, free: true }] : []), ...(amt ? [{ id: "_free_amt", name: "Custom amount", type: "fixed", open: true, free: true }] : [])];
const freeOf = (type: "pct" | "amt") => (type === "pct" ? "_free_pct" : "_free_amt");
type Pk = { set: any; value: number };
export type DiscLine = { idx: number; name: string; qty: number; price: number; disc?: number; discPct?: number; discs?: LineDisc[] };
export type LineDiscRes = { idx: number; disc?: number; discPct?: number; discs?: LineDisc[] };

// one tile per discount: its name with a % or $ icon, and its value (an open one: what was typed, or "Open %" / "Open amount")
function Tiles({ sets, picked, ask, cur, off, onTap }: { sets: any[]; picked: Pk[]; ask: any; cur: (n: number) => string; off: (d: any, z?: Pk) => boolean; onTap: (d: any) => void }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{sets.map(d => { const z = picked.find(y => y.set.id === d.id), on = !!z || ask?.id === d.id, isP = d.type !== "fixed", dis = off(d, z);
    return <Pressable key={d.id} accessibilityRole="button" accessibilityState={{ selected: on, disabled: dis }} disabled={dis} onPress={() => onTap(d)}
      style={({ pressed }) => ({ ...tileSurface(pressed, on), width: "48.5%", minHeight: 64, paddingHorizontal: 12, paddingVertical: 10, opacity: dis ? 0.45 : 1, gap: 2 })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name={d.coupon ? "tag" : isP ? "pct" : "dollar"} size={18} color={C.brand600} /><T w="s" size={14.5} color={on ? C.brand800 : C.ink} numberOfLines={1} style={{ flex: 1 }}>{d.name}</T></View>
      <T size={13} color={C.mut} numberOfLines={1}>{d.coupon === true ? "Type the code" : d.open ? (z ? (isP ? z.value + "%" : cur(z.value)) : isP ? "Open %" : "Open amount") : isP ? (+d.amount || 0) + "%" : cur(+d.amount || 0)}</T>
    </Pressable>; })}</View>;
}
// an open discount's value on a keypad; Add is greyed until it fits (a % up to 100, an amount up to the most it can take)
function AskPad({ ask, v, setV, sym, ok, tip, onBack, onAdd }: { ask: any; v: string; setV: (f: (s: string) => string) => void; sym: string; ok: boolean; tip: string; onBack: () => void; onAdd: () => void }) {
  const pct = ask.type !== "fixed";
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}><T w="s" size={15} style={{ flex: 1 }} numberOfLines={1}>{ask.name}</T><Pressable onPress={onBack} hitSlop={8}><T color={C.mut}>‹ Back</T></Pressable></View>
      <View style={{ height: 52, borderRadius: R.sm, borderWidth: 2, borderColor: C.brand600, paddingHorizontal: 12, alignItems: "flex-end", justifyContent: "center" }}><T w="s" size={24}>{pct ? (v || "0") + "%" : sym + (v || "0")}</T></View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "b"].map(k =>
        <Pressable key={k} accessibilityRole="button" accessibilityLabel={k === "b" ? "Delete" : k} onPress={() => setV(s => typed(k, s))} onLongPress={() => k === "b" && setV(() => "")}
          style={({ pressed }) => ({ width: "31.5%", height: 48, borderRadius: R.sm, backgroundColor: pressed ? C.brandOn : C.brand, alignItems: "center", justifyContent: "center" })}>
          <T w="m" size={18} color="#fff">{k === "b" ? "⌫" : k}</T></Pressable>)}</View>
      {tip ? <T size={13} w="m" color={C.bad} style={{ textAlign: "center" }}>{tip}</T> : null}
      <Btn kind="primary" height={46} label="Add" disabled={!ok} onPress={onAdd} />
    </View>);
}
// picking: a tap adds a tile (an open one asks its value first), a second tap takes it off; a discount that can't be combined
// (Marketing → Discounts, "Can Be Combined" off: alone) takes the others off, and the others are greyed out while it's picked
export const alone = (d: any) => !!d?.alone && !d.free;
const usePick = (start: Pk[]) => {
  const [picked, setPicked] = useState(start), [ask, setAsk] = useState<any>(null), [v, setV] = useState("");
  const put = (z: Pk) => setPicked(l => (alone(z.set) ? [z] : [...l, z]));
  const tap = (d: any) => { if (picked.some(z => z.set.id === d.id)) { setPicked(l => l.filter(z => z.set.id !== d.id)); if (ask?.id === d.id) setAsk(null); return; }
    if (d.open) { setAsk(d); setV(""); return; }
    setAsk(null); put({ set: d, value: +d.amount || 0 }); };
  const add = () => { put({ set: ask, value: +v }); setAsk(null); setV(""); };
  const blocked = (z?: Pk) => !z && picked.some(y => alone(y.set));   // another tile while one that can't be combined is picked
  return { picked, ask, setAsk, v, setV, tap, add, blocked };
};

/* ---------- coupons (Marketing → Coupons): the cashier types the code; the server checks it (active, dates, uses, per customer)
   and gives its discount. A coupon's tile is the discount with the coupon on it (id "cpn:…", setId the discount's), so the
   order keeps the discount's link and the coupon; saving the order records the use. ---------- */
export type CouponCheck = (code: string) => Promise<{ ok: boolean; msg?: string; coupon?: { id: string; code: string; name?: string; type?: string }; discount?: any }>;
const COUPON = { id: "_coupon", name: "Coupon", coupon: true };
export const couponSet = (ds: any, c: CouponRef & { name?: string }) => ({ ...ds, id: "cpn:" + c.id, setId: ds.id, coupon: { id: c.id, code: c.code }, name: c.name || ds.name });
const setIdOf = (s: any) => s.setId || s.id;
// the code on the POS keyboard and Check; a wrong code, an expired or used-up one, or no connection says why
function CouponPad({ kind, check, onBack, onOk }: { kind: "order" | "product"; check: CouponCheck; onBack: () => void; onOk: (set: any) => void }) {
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const go = async () => { const c = code.trim().toUpperCase(); if (!c || busy) return; setBusy(true); setErr("");
    try { const r = await check(c);
      if (!r.ok || !r.coupon || !r.discount) return setErr(r.msg || "This coupon can't be used");
      if ((r.coupon.type === "product") !== (kind === "product")) return setErr(kind === "product" ? "This is a coupon for the whole order: use it from the order's Discount" : "This is a coupon for items: use it from the item's Discount");
      onOk(couponSet(r.discount, r.coupon)); }
    catch { setErr("Coupons need a connection. Try again when the tablet is online."); } finally { setBusy(false); } };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}><T w="s" size={15} style={{ flex: 1 }}>Coupon code</T><Pressable onPress={onBack} hitSlop={8}><T color={C.mut}>‹ Back</T></Pressable></View>
      <TextInput value={code} onChangeText={v => { setCode(v.replace(/[^0-9a-z]/gi, "").toUpperCase()); setErr(""); }} autoCapitalize="characters" accessibilityLabel="Coupon code" placeholder="e.g. WELCOME10" placeholderTextColor={C.mut2}
        onSubmitEditing={() => void go()} style={{ height: 52, borderRadius: R.sm, borderWidth: 2, borderColor: C.brand600, paddingHorizontal: 12, fontSize: 20, fontFamily: F.s, color: C.ink, letterSpacing: 1 }} />
      {err ? <T size={13} w="m" color={C.bad}>{err}</T> : null}
      <Btn kind="primary" height={46} label={busy ? "Checking…" : "Check"} disabled={!code.trim() || busy} onPress={() => void go()} />
    </View>);
}

// Discount on the whole order: the custom % / amount tiles and the saved order discounts; several add up, each on the original order amount (never more than the order)
export function DiscountPop({ x, cart, cur, sym, allowPct, allowAmt, init, coupon, onDone }: { x: Ctx; cart: Line[]; cur: (n: number) => string; sym: string; allowPct: boolean; allowAmt: boolean; init: Disc; coupon?: CouponCheck; onDone: (d: Disc | undefined) => void }) {
  // the role decides % and amount ones
  const sets = [...FREE(allowPct, allowAmt), ...dsHere(x).filter(forOrder)].filter(d => d.type !== "fixed" ? allowPct : allowAmt);
  const sub = cart.reduce((a, l) => a + (+l.price || 0) * (+l.qty || 0) - (+(l.disc ?? 0) || 0), 0);
  // what the order has now: saved ones by their id, a custom % / amount as its tile with the value typed
  const back = (o: { type: "pct" | "amt"; value: number; setId?: string; setVal?: number; coupon?: CouponRef; name?: string }): { id: string; val?: number; coupon?: CouponRef; name?: string } =>
    (o.setId ? { id: o.setId, val: o.setVal, coupon: o.coupon, name: o.name } : { id: freeOf(o.type), val: o.value });
  const initList = init?.list?.length ? init.list.map(back) : init && (init.setId || +init.value > 0) ? [back(init)] : [];
  // a coupon the order has comes back as its coupon tile (its discount, even one not shown on this store's tiles)
  const [start] = useState(() => initList.map(z => { const ds = z.coupon ? dsAll(x.S).find(d => d.id === z.id) : sets.find(d => d.id === z.id);
    return { set: ds && z.coupon ? { ...couponSet(ds, z.coupon), name: z.name || ds.name } : ds, value: +(z.val || 0) }; }).filter(z => z.set) as Pk[]);
  const [cpn, setCpn] = useState(false);
  const { picked, ask, setAsk, v, setV, tap, add, blocked } = usePick(start);
  const offOne = (z: Pk) => { const val = z.set.open ? z.value : +z.set.amount || 0; return !z.set.free ? dsCalc(x, cart, z.set, val).amt : !(val > 0) ? 0 : z.set.type !== "fixed" ? sub * Math.min(100, val) / 100 : Math.min(sub, val); };
  const save = +Math.min(sub > 0 ? sub : Infinity, picked.reduce((a, z) => a + offOne(z), 0)).toFixed(DEC(x.S));
  const changed = JSON.stringify(picked.map(z => [z.set.id, z.value])) !== JSON.stringify(start.map(z => [z.set.id, z.value]));
  const ok = picked.length > 0 && changed && save > 0, was = start.length > 0;   // the cart needs items first
  // a saved one that doesn't fit the order (minimum, items) or an amount more than the order is greyed out
  const off = (d: any, z?: Pk) => { if (z) return false; if (blocked(z)) return true; if (d.type === "fixed" && !d.open && +d.amount > sub + 1e-9) return true; if (d.open || !cart.length) return false; return !(dsCalc(x, cart, d, 0).amt > 0); };
  const pct = !!ask && ask.type !== "fixed", vOk = +v > 0 && (pct ? +v <= 100 : +v <= sub + 1e-9), vTip = +v > 0 && !vOk ? (pct ? "Up to 100%" : "Not more than " + cur(sub)) : "";
  const apply = () => { // one discount as before; several: a list, each on the original order amount, added up
    const one = (z: Pk) => z.set.free ? { type: z.set.type === "fixed" ? "amt" as const : "pct" as const, value: z.value, name: "Discount" }
      : { type: "amt" as const, value: 0, name: z.set.name, setId: setIdOf(z.set), ...(z.set.open ? { setVal: z.value } : {}), ...(z.set.coupon ? { coupon: z.set.coupon as CouponRef } : {}) };
    const only = picked.length === 1 ? picked[0] : null;
    onDone(only?.set.free ? { type: only.set.type === "fixed" ? "amt" : "pct", value: only.value } : only ? one(only) : { type: "amt", value: 0, name: picked.map(z => z.set.free ? "Discount" : z.set.name).join(" + "), list: picked.map(one) }); };
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      <ScrollView style={{ flex: 1, maxHeight: 440 }} contentContainerStyle={{ padding: 6 }} keyboardShouldPersistTaps="handled">
        {ask ? <AskPad ask={ask} v={v} setV={setV} sym={sym} ok={vOk} tip={vTip} onBack={() => setAsk(null)} onAdd={() => vOk && add()} />
          : cpn && coupon ? <CouponPad kind="order" check={coupon} onBack={() => setCpn(false)} onOk={s => { setCpn(false); if (!picked.some(z => z.set.id === s.id)) tap(s); }} />
          : !sets.length && !coupon ? <T size={13} color={C.mut} style={{ padding: 6 }}>No discounts. Add them in the back office under Marketing → Discounts.</T>
          : <Tiles sets={[...sets, ...picked.map(z => z.set).filter(s => s.coupon), ...(coupon ? [COUPON] : [])]} picked={picked} ask={ask} cur={cur} off={(d, z) => (d.coupon === true ? blocked(z) : off(d, z))} onTap={d => (d.coupon === true ? setCpn(true) : tap(d))} />}
      </ScrollView>
      <View style={{ width: 1, backgroundColor: C.line2 }} />
      {/* what each picked one takes off, the new total, Remove and Apply */}
      <View style={{ width: 200, padding: 6, gap: 8 }}>
        <T w="s" size={14} color={C.mut}>Whole order</T>
        <ScrollView style={{ maxHeight: 250 }}>{picked.map(z => <View key={z.set.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8, borderRadius: R.sm, backgroundColor: C.bg2, marginBottom: 6 }}>
          <T w="m" size={14} style={{ flex: 1 }} numberOfLines={1}>{z.set.name}</T><T size={14} color={C.ok}>−{cur(offOne(z))}</T></View>)}</ScrollView>
        <View style={{ flex: 1 }} />
        {save > 0 ? <View style={{ padding: 10, borderRadius: R.sm, backgroundColor: C.okBg }}><T size={13} color={C.ink2}>New total</T><T w="s" size={16}>{cur(sub - save)} <T size={13} color={C.ok}>(−{cur(save)})</T></T></View> : null}
        {was ? <Btn height={44} label="Remove" textStyle={{ color: C.bad }} onPress={() => onDone(null)} /> : null}
        <Btn kind="primary" height={44} label="Apply" disabled={!ok} onPress={apply} />
      </View>
    </View>
  );
}

// Discount on picked items (a cart line's long press): the custom tiles and the saved discounts set for items ("Item" or "Order & Item");
// several add up, each on the item's original total (never more than the item); how many of a line get it (2× Fries: discount 1); Remove takes them off
export function ItemDiscWin({ lines, cur, sym, dec = 2, sets = [], coupon, onClose, onLineDone }: { lines: DiscLine[]; cur: (n: number) => string; sym: string; dec?: number; sets?: any[]; coupon?: CouponCheck; onClose: () => void; onLineDone: (r: LineDiscRes[]) => void }) {
  const one = lines.length === 1 ? lines[0] : null, full = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const { picked, ask, setAsk, v, setV, tap, add, blocked } = usePick([]);
  const [cpn, setCpn] = useState(false);
  const [nq, setNq] = useState<Record<number, number>>({}), many = (e: DiscLine) => e.qty > 1 && Number.isInteger(e.qty), nOf = (e: DiscLine) => many(e) ? Math.min(e.qty, Math.max(1, nq[e.idx] ?? 1)) : e.qty;
  const have = (e: DiscLine): LineDisc[] => e.discs?.length ? e.discs : e.disc ? [{ name: "Discount", ...(e.discPct ? { pct: e.discPct } : { amt: e.disc }) }] : [];
  // each picked item: its discounts so far (a picked one replaces the same one; a new custom one replaces the earlier custom one) plus the new ones
  const res: LineDiscRes[] | null = picked.length ? lines.map(e => { const n = nOf(e), f = e.price * n, ids = picked.map(z => z.set.id);
    const add: LineDisc[] = picked.map(({ set, value }) => { const pct = set.type !== "fixed"; let d = pct ? f * Math.min(100, value) / 100 : Math.min(value, f); const capped = pct && set.maxDiscount != null && d > +set.maxDiscount; if (capped) d = +set.maxDiscount;
      const who = set.free ? { name: "Discount" } : { name: set.name, setId: setIdOf(set), ...(set.coupon ? { coupon: set.coupon as CouponRef } : {}) };   // a custom one is not a saved discount: no link
      return pct && n === e.qty && !capped ? { ...who, pct: Math.min(100, value) } : { ...who, amt: +d.toFixed(dec), ...(pct ? { rate: Math.min(100, value) } : {}) }; });
    // a new one that can't be combined replaces the item's other discounts; any new one replaces an earlier one that can't be combined
    const custom = picked.some(z => z.set.free), solo = picked.some(z => alone(z.set)), sids = picked.map(z => setIdOf(z.set)), kept = solo ? [] : have(e).filter(d => (d.setId ? !sids.includes(d.setId) && !ids.includes(d.setId) && !alone(sets.find(s => s.id === d.setId)) : !custom));
    const discs = [...kept, ...add], F = e.price * e.qty;
    const disc = +Math.min(F, discs.reduce((a, d) => a + (d.pct ? F * d.pct / 100 : +(d.amt || 0)), 0)).toFixed(dec);
    return { idx: e.idx, disc, discs }; }) : null;
  const off = res ? res.reduce((a, r) => a + (r.disc || 0), 0) : 0;
  // a typed amount can't be more than the picked item, a % not more than 100; a saved amount more than the item is greyed out
  const cap = lines.length ? Math.min(...lines.map(e => e.price * nOf(e))) : 0, pct = !!ask && ask.type !== "fixed";
  const vOk = +v > 0 && (pct ? +v <= 100 : +v <= cap + 1e-9), vTip = +v > 0 && !vOk ? (pct ? "Up to 100%" : "Not more than " + cur(cap)) : "";
  const step = (e: DiscLine, d: number) => <Pressable accessibilityLabel={d < 0 ? "Fewer" : "More"} disabled={d < 0 ? nOf(e) <= 1 : nOf(e) >= e.qty} onPress={() => setNq(m => ({ ...m, [e.idx]: nOf(e) + d }))}
    style={{ width: 44, height: 40, alignItems: "center", justifyContent: "center", opacity: (d < 0 ? nOf(e) <= 1 : nOf(e) >= e.qty) ? 0.35 : 1 }}><Icon name={d < 0 ? "minus" : "plus"} size={20} color={C.brand} /></Pressable>;
  return (
    <Sheet title={"Discount · " + (one ? one.name : lines.length + " items")} width={820} onClose={onClose} footer={<>
      <View style={{ flex: 1 }}><T size={13} color={C.mut}>{one ? "Item total" : "Items total"}</T><T w="s" size={17}>{off > 0 ? cur(full - off) : cur(full - lines.reduce((a, l) => a + (+(l.disc || 0)), 0))}</T></View>
      {lines.some(l => l.disc) ? <Btn height={48} label="Remove" textStyle={{ color: C.bad }} onPress={() => onLineDone(lines.map(l => ({ idx: l.idx })))} /> : null}
      <Btn height={48} label="Cancel" onPress={onClose} />
      <Btn kind="primary" height={48} label="Apply" disabled={!res || !(off > 0)} onPress={() => res && onLineDone(res)} /></>}>
      <View style={{ flexDirection: "row", gap: 16 }}>
        <View style={{ flex: 1 }}>
          {ask ? <AskPad ask={ask} v={v} setV={setV} sym={sym} ok={vOk} tip={vTip} onBack={() => setAsk(null)} onAdd={() => vOk && add()} />
            : cpn && coupon ? <CouponPad kind="product" check={coupon} onBack={() => setCpn(false)} onOk={s => { setCpn(false); if (!picked.some(z => z.set.id === s.id)) tap(s); }} />
            : !sets.length && !coupon ? <T color={C.mut}>No discounts for items. Set a discount's Qualification to Item or Order & Item in the back office under Marketing → Discounts.</T>
            : <Tiles sets={[...sets, ...picked.map(z => z.set).filter(s => s.coupon), ...(coupon ? [COUPON] : [])]} picked={picked} ask={ask} cur={cur} off={(d, z) => blocked(z) || (d.coupon !== true && !z && d.type === "fixed" && !d.open && +d.amount > cap + 1e-9)} onTap={d => (d.coupon === true ? setCpn(true) : tap(d))} />}
        </View>
        {/* the picked items: how many of each, each discount on its own line, then the item's total */}
        <View style={{ width: 290, gap: 8 }}>{lines.map(e => { const f = e.price * e.qty, r = res?.find(z => z.idx === e.idx), now = r?.discs || have(e);
          return <View key={e.idx} style={{ padding: 12, borderRadius: R.sm, backgroundColor: C.bg2, gap: 4 }}>
            <View style={{ flexDirection: "row", gap: 8 }}><T w="s" color={C.brand}>{e.qty}×</T><T w="m" style={{ flex: 1 }} numberOfLines={1}>{e.name}</T><T w="s">{cur(f)}</T></View>
            {many(e) ? <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", borderWidth: 1, borderColor: C.field, borderRadius: R.sm, backgroundColor: C.surface }}>
              {step(e, -1)}<T w="s" size={17} style={{ minWidth: 34, textAlign: "center" }}>{nOf(e)}</T>{step(e, 1)}</View> : null}
            {now.map((d, k) => <View key={k} style={{ flexDirection: "row", gap: 8 }}><T size={13} color={C.ok} style={{ flex: 1 }} numberOfLines={1}>{d.name}{d.pct || d.rate ? ` (${d.pct || d.rate}%)` : ""}</T><T size={13} color={C.ok}>−{cur(d.pct ? f * d.pct / 100 : +(d.amt || 0))}</T></View>)}
            {now.length ? <View style={{ flexDirection: "row" }}><T w="s" size={14} style={{ flex: 1 }}>Total</T><T w="s" size={14}>{cur(Math.max(0, f - (r ? +(r.disc || 0) : +(e.disc || 0))))}</T></View> : null}
          </View>; })}</View>
      </View>
    </Sheet>);
}

// Charges: a tick per charge with its amount; an open charge asks its amount first
export function ChargesPop({ x, cur, picked, open, onDone }: { x: Ctx; cur: (n: number) => string; picked: string[]; open: Record<string, number>; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  const list = chargeList(x), [p, setP] = useState(picked), [o, setO] = useState(open), [ask, setAsk] = useState<string | null>(null), [v, setV] = useState("");
  if (ask) return (
    <View style={{ padding: 8, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}><T w="s" size={15} style={{ flex: 1 }}>{list.find(c => c.id === ask)?.name}</T><Pressable onPress={() => setAsk(null)}><T color={C.mut}>‹ Back</T></Pressable></View>
      <TextInput autoFocus value={v} onChangeText={setV} keyboardType="decimal-pad" placeholder="Amount" placeholderTextColor={C.mut2} accessibilityLabel="Amount"
        style={{ height: 48, borderWidth: 1, borderColor: C.field, borderRadius: R.sm, paddingHorizontal: 12, fontFamily: F.r, fontSize: 18, color: C.ink, textAlign: "right" }} />
      <Btn kind="primary" height={44} label="OK" disabled={!(+v > 0)} onPress={() => { setO(m => ({ ...m, [ask]: +v })); setP(l => [...new Set([...l, ask])]); setAsk(null); setV(""); }} />
    </View>);
  // same look as Tags: a header, one row per charge (name, amount, a tick on the right), Done across the bottom
  const tot = p.length;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 }}>
        <T w="s" size={16} style={{ flex: 1 }}>Charges</T><T size={13} color={C.mut}>{tot ? tot + " on this order" : ""}</T>
      </View>
      {!list.length ? <T size={13} color={C.mut} style={{ padding: 12 }}>No charges for this order type. Add them in the back office under Manage → Charges.</T> :
      <ScrollView style={{ maxHeight: 380 }}>{list.map(c => { const on = p.includes(c.id);
        return <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => on ? setP(l => l.filter(y => y !== c.id)) : c.type === "open" ? (setAsk(c.id), setV(o[c.id] ? String(o[c.id]) : "")) : setP(l => [...l, c.id])}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: C.line2, backgroundColor: pressed ? C.bg2 : C.surface })}>
          <T w="m" size={16} style={{ flex: 1 }} numberOfLines={1}>{c.name}</T>
          <T size={14} color={C.mut}>{c.type === "percent" ? c.value + "%" : c.type === "open" ? (o[c.id] ? cur(o[c.id]) : "Open amount") : cur(+c.value || 0)}</T>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: on ? 0 : 1.5, borderColor: C.field, backgroundColor: on ? C.brand600 : C.surface, alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={15} color="#fff" /> : null}</View>
        </Pressable>; })}</ScrollView>}
      <View style={{ padding: 8, paddingTop: 10 }}><Btn kind="primary" height={52} label="Done" onPress={() => onDone({ picked: p, open: o })} /></View>
    </View>
  );
}

// Notes: Kitchen Note or Receipt Note, then a box to type it
export function NotesPop({ init, onDone }: { init: { receipt: string; kitchen: string }; onDone: (v: { receipt: string; kitchen: string } | null) => void }) {
  const [which, setWhich] = useState<"kitchen" | "receipt" | null>(null), [t, setT] = useState("");
  if (which) return (
    <View style={{ padding: 8, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}><T w="s" size={15} style={{ flex: 1 }}>{which === "kitchen" ? "Kitchen Note" : "Receipt Note"}</T><Pressable onPress={() => setWhich(null)}><T color={C.mut}>‹ Back</T></Pressable></View>
      <TextInput autoFocus multiline value={t} onChangeText={setT} accessibilityLabel={which === "kitchen" ? "Kitchen note" : "Receipt note"}
        style={{ minHeight: 96, borderWidth: 1, borderColor: C.field, borderRadius: R.sm, padding: 12, fontFamily: F.r, fontSize: 15, color: C.ink, textAlignVertical: "top" }} />
      <T size={12.5} color={C.mut}>{which === "kitchen" ? "Printed on the kitchen ticket" : "Printed on the customer's receipt"}</T>
      <View style={{ flexDirection: "row", gap: 8 }}><Btn height={44} style={{ flex: 1 }} label="Clear" onPress={() => setT("")} /><Btn kind="primary" height={44} style={{ flex: 1 }} label="Save" onPress={() => onDone({ ...init, [which]: t.trim() })} /></View>
    </View>);
  const R2 = ({ k, ic, l, help }: { k: "kitchen" | "receipt"; ic: string; l: string; help: string }) =>
    <Row onPress={() => { setWhich(k); setT(init[k] || ""); }}><View style={{ width: 34, height: 34, borderRadius: 6, backgroundColor: C.brand50, alignItems: "center", justifyContent: "center" }}><Icon name={ic} size={18} color={C.brand600} /></View>
      <View style={{ flex: 1 }}><T w="m" size={14.5}>{l}</T><T size={12.5} color={C.mut} numberOfLines={1}>{init[k] || help}</T></View></Row>;
  return <View><R2 k="kitchen" ic="till" l="Kitchen Note" help="Printed on the kitchen ticket" /><R2 k="receipt" ic="note" l="Receipt Note" help="Printed for the customer" /></View>;
}

// Held orders (Retrieve): a list under the button; it scrolls when there are more than fit on the screen
export function HeldPop({ held, cur, label, maxH, onPick, onDelete, onClose }: { held: Held[]; cur: (n: number) => string; label: (h: Held) => string; maxH: number;
  onPick: (h: Held) => void; onDelete: (h: Held) => void; onClose: () => void }) {
  const [sure, setSure] = useState("");
  const tm = (s: string) => new Date(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 }}>
        <T w="s" size={16} style={{ flex: 1 }}>Held Orders <T size={15} color={C.mut}>{held.length}</T></T>
        <Pressable accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}><Icon name="x" size={18} color={C.mut} /></Pressable>
      </View>
      {!held.length ? <T color={C.mut} style={{ padding: 12 }}>No held orders on this register.</T> :
      <ScrollView style={{ maxHeight: Math.max(160, maxH) }} showsVerticalScrollIndicator>
        {held.map(h => { const lines: any[] = h.data?.cart || [], n = lines.reduce((a, l) => a + (+l.qty || 0), 0);
          return (
          <View key={h.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line2 }}>
            <View style={{ width: 44, height: 44, borderRadius: R.lg, backgroundColor: C.brand50, alignItems: "center", justifyContent: "center" }}><T w="s" size={15} color={C.brand}>H{h.n}</T></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T w="s" size={14.5} numberOfLines={1}>{label(h)} · {n} {n === 1 ? "item" : "items"}</T>
              <T size={12.5} color={C.mut} numberOfLines={1}>{lines.map(l => (+l.qty > 1 ? l.qty + "× " : "") + l.name).join(", ")}</T>
            </View>
            <View style={{ alignItems: "flex-end" }}><T w="s" size={14.5}>{cur(h.total)}</T><T size={12.5} color={C.mut}>{tm(h.at)}</T></View>
            {sure === h.id
              ? <Btn kind="danger" height={44} label="Delete" onPress={() => { setSure(""); onDelete(h); }} />
              : <Pressable accessibilityLabel={"Delete H" + h.n} onPress={() => setSure(h.id)} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: pressed ? C.badBg : C.surface, alignItems: "center", justifyContent: "center" })}>
                  <Icon name="trash" size={18} color={C.bad} /></Pressable>}
            <Btn kind="primary" height={44} label="Retrieve" onPress={() => onPick(h)} />
          </View>); })}
      </ScrollView>}
    </View>
  );
}
