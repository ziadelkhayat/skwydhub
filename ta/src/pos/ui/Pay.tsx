"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Payment, split check, open / close till and end of day, from Tremor: dialogs, radio cards, tabs, buttons, a keypad.
import { RiBankCardLine, RiCashLine, RiGiftLine, RiMoreFill, RiUserLine } from "@remixicon/react";
import { Input as FInput } from "@/components/tremor/Input";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { RadioCardGroup, RadioCardIndicator, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { cx } from "@/components/tremor/utils";
import { useEffect, useState } from "react";
import { dLoc, ltr, nm, t as tr, tc } from "@/lib/i18n";
import { bizDate, chg2, CUR2, DEC, due2, rd, expectedCash, money, money2, newId, normPhone, num2, openDay, openShift, payMethods, giftCode, giftTypes, phoneVariants, quickTender, shiftSales, type Ctx, type PayMethod } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { NumPad, PadBubble, Sheet, Stepper } from "./Pickers";
import { touchUI } from "./touch-lib";
import { Keyboard } from "./Touch";

const pad = (set: (f: (s: string) => string) => void) => (k: string) => set(s => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 10 ? s : s === "0" ? k : s + k);
const Stat = ({ l, v }: { l: string; v: string }) => <Card className="p-3 dark:border-gray-800"><p className="text-xs text-gray-500 dark:text-gray-400">{l}</p><p className="text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</p></Card>;

export type Paid = { method: string; type: string; methodId: string; giftCode?: string; giftRef?: string; tendered: number; change: number; tendered1?: number; tendered2?: number; currency2?: string; rate2?: number; decimals2?: number };
// onHouse: charges the house account before the sale completes; an error message keeps the window open (nothing is saved)
// onGift: takes the amount off a gift card (Gift Card payment, when gift cards are set up); onPaid: runs first, before any charge
// (issues the gift cards sold in this sale). Both work like onHouse: an error keeps the window open, and each can safely run again
export function PayDialog({ x, total, onDone, title, onSplit, phone, onHouse, onGift, onPaid }: { x: Ctx; total: number; onDone: (p: Paid | null) => void; title?: string; onSplit?: () => void; phone?: string; onHouse?: (customerId: string) => Promise<string | null>; onGift?: (code: string) => Promise<string | null>; onPaid?: () => Promise<string | null> }) {
  const { sb } = useStore();
  // House Account: charged to the customer's account, paid later (the customer needs it enabled in the back office)
  const pms = [...payMethods(x), ...(onHouse && String(phone || "").replace(/\D/g, "").length >= 6 ? [{ id: "house", name: "House Account", type: "house" }] : []),
    ...(onGift && giftTypes(x.S).length ? [{ id: "gift", name: "Gift Card", type: "gift" }] : [])], [pm, setPm] = useState<PayMethod>(pms[0]), [busy, setBusy] = useState(false), c2 = CUR2(x.S);
  // Gift Card: the code, then its balance from the server; the card has to cover the whole amount (Split Check pays the rest another way)
  const [gc, setGc] = useState(""), [gkb, setGkb] = useState(true), [gi, setGi] = useState<{ code: string; name: string; balance: number } | null | "none" | "err" | "load">(null);
  const giftCheck = async () => { const c = giftCode(gc); if (c.length < 4 || !sb) return setGi(sb ? "none" : "err"); setGi("load");
    try { const { data, error } = await sb.rpc("skwyd_gift_info", { p_code: c }); if (error) throw error; setGi(data?.found ? { code: data.code, name: data.name || tr("Gift card"), balance: rd(+data.balance || 0, DEC(x.S)) } : "none"); } catch { setGi("err"); } };
  const giftOk = pm.type !== "gift" || (typeof gi === "object" && !!gi && gi.balance >= total - 0.0005);
  // cash can be given in the main currency, the second one, or both: one amount per currency, one pad for the one selected
  const [cur, setCur] = useState<1 | 2>(1), [v1, setV1] = useState(""), [v2, setV2] = useState(""), [touched, setTouched] = useState(false);
  const m = (n: number) => money(x.S, n), cash = pm.type === "cash";
  const [haErr, setHaErr] = useState("");
  const [ha, setHa] = useState<{ id: string; name: string; balance: number; limit: number | null } | null | "none" | "err" | "load">(null);
  useEffect(() => { if (pm.type !== "house" || !sb) return; setHa("load"); void (async () => {
    try { const ph = normPhone(String(phone)); const { data: l, error } = await sb.from("customers").select("id,name,house_account,house_limit").in("phone", phoneVariants(ph)).is("deleted_at", null).limit(1); if (error) throw error;
      const c = l?.[0]; if (!c || !c.house_account) return setHa("none");
      // the balance from every charge and payment, a page at a time (the server sends at most 1000 rows per request); an error is a failed check
      let bal = 0;
      for (let from = 0; ; from += 1000) { const { data: tx, error: e2 } = await sb.from("house_account_txns").select("kind,amount").eq("customer_id", c.id).order("id").range(from, from + 999); if (e2) throw e2;
        (tx || []).forEach((t: any) => { bal += t.kind === "payment" ? +t.amount : -t.amount; }); if (!tx || tx.length < 1000) break; }
      setHa({ id: c.id, name: c.name, balance: rd(bal, DEC(x.S)), limit: c.house_limit == null ? null : +c.house_limit });
    } catch { setHa("err"); } })(); }, [pm.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const haOk = pm.type !== "house" || (typeof ha === "object" && !!ha && !(ha.limit != null && ha.balance - total < -ha.limit - 0.001));
  const a1 = touched ? +v1 || 0 : (v2 ? 0 : total), a2 = c2 ? +v2 || 0 : 0, paid = a1 + (c2 && a2 ? a2 / c2.rate : 0);
  const short = cash && paid < total - 0.0005 && !(c2 && a2 && a2 >= due2(x.S, Math.max(0, total - a1)) - 1e-9), change = Math.max(0, paid - total);
  const fixedPad = touchUI();   // the tablet: the keypad always shown beside the boxes
  const key = (k: string) => { setTouched(true); pad(cur === 1 ? setV1 : setV2)(k); };
  // Exact, then every quick amount set in the back office that covers what's due (a note smaller than the bill can't pay it)
  const dueNow = cur === 2 && c2 ? due2(x.S, total) : total;
  const quick = [dueNow, ...quickTender(x.S, cur === 2 && c2 ? 2 : 1).filter(q => q > dueNow + 1e-9)];
  const done = async () => { if (short || busy || !giftOk) return; setBusy(true); setHaErr("");
    // the gift cards sold are issued first, before a card or account is charged: a failed issue never leaves a charge with no sale saved
    if (onPaid) { const err = await onPaid(); if (err) { setHaErr(err); setBusy(false); return; } }
    if (pm.type === "gift") { const err = gi && typeof gi === "object" && onGift ? await onGift(gi.code) : tr("Check the gift card first."); if (err) { setHaErr(err); setBusy(false); return; } }
    if (pm.type === "house") { const err = ha && typeof ha === "object" && onHouse ? await onHouse(ha.id) : tr("Couldn't check the house account."); if (err) { setHaErr(err); setBusy(false); return; } }
    onDone({ method: pm.name, type: pm.type, methodId: pm.id, ...(pm.type === "gift" && gi && typeof gi === "object" ? { giftCode: gi.code } : {}), tendered: rd(cash ? paid : total, DEC(x.S)), change: rd(cash ? change : 0, DEC(x.S)),
      ...(cash && c2 && a2 ? { tendered1: a1, tendered2: a2, currency2: c2.code, rate2: c2.rate, decimals2: c2.dec } : {}) }); };
  const box = (which: 1 | 2) => { const on = cur === which, v = which === 1 ? (touched ? v1 : v2 ? "" : String(total)) : v2;
    return <Card key={which} asChild className={cx("flex-1 px-4 py-3 text-start dark:border-gray-800", on && "border-blue-500 dark:border-blue-500")}><button type="button" onClick={() => setCur(which)}>
      <span className="block text-xs text-gray-500 dark:text-gray-400">{which === 1 ? tr("Main currency") : c2!.code}</span><span className="mt-0.5 block text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v === "" ? "0" : which === 1 ? m(+v) : c2!.code + " " + num2(+v, c2!.dec)}</span></button></Card>; };
  return (
    <Sheet title={tr(title || "Payment")} width={fixedPad ? 1100 : 860} onClose={() => { if (!busy) onDone(null); }} footer={<>
      {onSplit ? <Button variant="secondary" className="h-11" disabled={busy} onClick={onSplit}>{tr("Split Check")}</Button> : null}
      <span className="flex-1" />
      <Button variant="secondary" className="h-11" disabled={busy} onClick={() => onDone(null)}>{tr("Cancel")}</Button>
      <Button className="h-11 px-6" disabled={busy || short || !haOk || !giftOk} onClick={() => void done()}>{tr("Complete Sale")}</Button></>}>
      {/* on the tablet: three columns that all fit, the keypad fixed on the right (no bubble) */}
      <div className={cx("grid gap-6", fixedPad ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_min(300px,38dvh)] items-start" : "md:grid-cols-[1fr_320px]")}>
        <div className="space-y-3">
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-gray-900/50"><p className="text-sm font-medium text-gray-500 dark:text-gray-400">{tr("Amount due")}</p><p className="mt-0.5 text-4xl font-bold tabular-nums text-gray-900 dark:text-gray-50">{m(total)}</p>{money2(x.S, total) ? <p className="text-sm text-gray-500 dark:text-gray-400">≈ {money2(x.S, total)}</p> : null}</div>
          <RadioCardGroup aria-label={tr("Payment method")} value={pm.id} onValueChange={id => { const z = pms.find(y => y.id === id); if (z) { setPm(z); setV1(""); setV2(""); setTouched(false); } }}>
            {pms.map(z => { const PI = z.type === "cash" ? RiCashLine : z.type === "card" ? RiBankCardLine : z.type === "house" ? RiUserLine : z.type === "gift" ? RiGiftLine : RiMoreFill; return (
              <RadioCardItem key={z.id} value={z.id} className="flex h-14 items-center gap-3 rounded-lg px-4 py-0 active:bg-gray-50 dark:active:bg-gray-900">
                <RadioCardIndicator /><PI aria-hidden="true" className="size-5 text-gray-500 group-data-[state=checked]:text-blue-600 dark:text-gray-400 dark:group-data-[state=checked]:text-blue-500" /><span className="font-medium text-gray-900 dark:text-gray-50">{z.id === "house" || z.id === "gift" ? tr(z.name) : nm(z)}</span></RadioCardItem>); })}
          </RadioCardGroup>
        </div>
        <div className="space-y-3">
          {cash ? <>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{tc("Cash received", "label")}</p>
            {fixedPad ? <div className="flex gap-2">{box(1)}{c2 ? box(2) : null}</div>
              : <PadBubble key={cur} onKey={key} dot><div className="flex gap-2">{box(1)}{c2 ? box(2) : null}</div></PadBubble>}
            {c2 ? <p className="text-xs text-gray-500 dark:text-gray-400">{tr("Due {amount}", { amount: cur === 2 ? c2.code + " " + num2(due2(x.S, total), c2.dec) + " ≈ " + m(total) : m(total) + " ≈ " + money2(x.S, total) })}</p> : null}
            <div className="grid grid-cols-2 gap-2">{[...new Set(quick)].map((q, i) => <Button key={q} variant="secondary" className="h-12 rounded-md text-base"
              onClick={() => { setTouched(true); if (cur === 2) { setV2(String(q)); if (i === 0) setV1(""); } else { setV1(String(q)); if (i === 0) setV2(""); } }}>{i === 0 ? tr("Exact") : cur === 2 ? num2(q, c2!.dec) : m(q)}</Button>)}</div>
            <div className="flex items-start justify-between border-t border-gray-200 pt-3 dark:border-gray-800"><span className="font-medium text-gray-900 dark:text-gray-50">{short ? tr("Remaining") : tr("Change")}</span>
              <div className="text-end"><p className={cx("text-xl font-bold tabular-nums", short ? "text-red-600 dark:text-red-500" : change ? "text-emerald-600 dark:text-emerald-500" : "text-gray-900 dark:text-gray-50")}>{m(short ? total - paid : change)}</p>
                {c2 ? <p className="text-xs text-gray-500 dark:text-gray-400">= {c2.code} {num2(short ? due2(x.S, total - paid) : chg2(x.S, change), c2.dec)}</p> : null}</div></div>
            {haErr ? <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-500">{haErr}</p> : null}
          </> : pm.type === "house" ? (ha === "load" || !ha ? <Callout title={tr("Checking the house account…")} variant="neutral" />
              : ha === "none" ? <Callout title={tr("No house account")} variant="error">{tr("Enable it for this customer in the back office (Customers).")}</Callout>
              : ha === "err" ? <Callout title={tr("Couldn't check the house account")} variant="error">{tr("The house account needs a connection.")}</Callout>
              : <Callout title={ha.name ? tr("Charge to {name}'s house account", { name: ha.name }) : tr("Charge to the customer's house account")} variant={haOk ? "default" : "error"}>{tr("Balance {from} → {to}", { from: m(ha.balance), to: m(ha.balance - total) })}{ha.limit != null ? " · " + tr("limit {amount}", { amount: m(ha.limit) }) : ""}{!haOk ? " · " + tr("Over the credit limit.") : ""}{haErr ? <span className="mt-1 block font-medium text-red-600 dark:text-red-500">{haErr}</span> : null}</Callout>)
            : pm.type === "gift" ? <div className="space-y-3">
                <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{tr("Gift card code")}</p>
                <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setGkb(false); void giftCheck(); }}><FInput inputMode={touchUI() ? "none" : undefined} autoFocus autoComplete="off" aria-label={tr("Gift card code")} placeholder={tr("The code on the card")} value={gc} onClick={() => setGkb(true)}
                  onChange={e => { setGc(e.target.value); setGi(null); setHaErr(""); }} className="flex-1" inputClassName="h-12 text-lg uppercase" /><Button type="submit" variant="secondary" className="h-12" disabled={giftCode(gc).length < 4 || gi === "load"}>{tr("Check balance")}</Button></form>
                {gi === "load" ? <Callout role="status" title={tr("Checking the gift card…")} variant="neutral" /> : gi === "none" ? <Callout role="alert" title={tr("No gift card with this code")} variant="error" />
                  : gi === "err" ? <Callout role="alert" title={tr("Couldn't check the gift card")} variant="error">{tr("Gift cards need a connection.")}</Callout>
                  : gi ? <Callout role={giftOk ? "status" : "alert"} title={tr("{name} · balance {amount}", { name: gi.name, amount: m(gi.balance) })} variant={giftOk ? "default" : "error"}>{giftOk ? tr("Balance after: {amount}", { amount: m(gi.balance - total) }) : onSplit ? tr("Not enough balance. Use Split Check to pay {amount} with it and the rest another way.", { amount: m(gi.balance) }) : tr("Not enough balance. Pay this amount another way.")}</Callout> : null}
                {haErr ? <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-500">{haErr}</p> : null}
                {/* the keyboard closes once the code is checked (it would cover Complete Sale); a tap on the code opens it again */}
                {gkb ? <Keyboard value={gc} onKey={k => k === "\n" ? (setGkb(false), void giftCheck()) : (setGc(v => k === "\b" ? v.slice(0, -1) : (v + k).slice(0, 30)), setGi(null), setHaErr(""))} /> : null}
              </div>
            : <Callout title={tr("Take the payment on the card machine")} variant="default">{tr("Then complete the sale.")}{haErr ? <span className="mt-1 block font-medium text-red-600 dark:text-red-500">{haErr}</span> : null}</Callout>}
        </div>
        {fixedPad ? <div className={cx(!cash && "invisible")}><NumPad onKey={key} dot /></div> : null}
      </div>
    </Sheet>);
}

export function ChangeShown({ amount, title, money: m, second, onClose }: { amount: number; title: string; money: (n: number) => string; second?: string; onClose: () => void }) {
  return (
    <Sheet title={tr(title)} width={420} onClose={onClose} footer={<Button className="h-12 w-full text-base" onClick={onClose}>{tr("New Order")}</Button>}>
      <div className="flex flex-col items-center gap-1 py-4"><p className="text-sm text-gray-500 dark:text-gray-400">{tr("Change")}</p><p className="text-5xl font-bold tabular-nums text-emerald-600">{m(amount)}</p>{second ? <p className="text-lg text-gray-500 dark:text-gray-400">= {second}</p> : null}</div>
    </Sheet>);
}

// Split check (pos.html openSplit): equally between N, or by amount (the last part takes the rest). Each part is then paid on its own.
function splitParts(total: number, dec: number, mode: "eq" | "amt", n: number, amts: number[]) {
  const r = (v: number) => +(+v).toFixed(dec);
  if (mode === "eq") { const a = Math.floor(total / n * Math.pow(10, dec) + 1e-7) / Math.pow(10, dec); /* + 1e-7: 0.58 / 2 is 0.29 each, not 0.28 + 0.30 */ return Array.from({ length: n }, (_, g) => (g < n - 1 ? a : r(total - a * (n - 1)))); }
  const out = Array.from({ length: n - 1 }, (_, g) => r(amts[g] || 0)); out.push(r(total - out.reduce((a, b) => a + b, 0))); return out;
}
export function SplitDialog({ x, total, cur, onDone }: { x: Ctx; total: number; cur: (n: number) => string; onDone: (parts: number[] | null) => void }) {
  const [mode, setMode] = useState<"eq" | "amt">("eq"), [n, setN] = useState(2), [amts, setAmts] = useState<string[]>([]), [sel, setSel] = useState(0);
  const parts = splitParts(total, DEC(x.S), mode, n, amts.map(v => +v || 0)), ok = parts.every(a => a > 0.004);
  const key = (k: string) => setAmts(l => { const c = [...l]; const s = c[sel] || ""; c[sel] = k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 8 ? s : s === "0" ? k : s + k; return c; });
  const partsGrid = <div className="grid grid-cols-3 gap-2">{parts.map((a, g) => { const ed = (mode as string) === "amt" && g < n - 1, on = ed && sel === g; return (
          <Card key={g} asChild className={cx("p-3 text-start dark:border-gray-800", on && "border-blue-500 dark:border-blue-500", a < 0 && "border-red-500 dark:border-red-500")}>
            <button type="button" disabled={!ed} onClick={() => setSel(g)}><span className="block text-xs text-gray-500 dark:text-gray-400">{(mode as string) === "amt" && g === n - 1 ? tr("Part {n} · rest", { n: g + 1 }) : tr("Part {n}", { n: g + 1 })}</span>
              <span className={cx("block font-semibold tabular-nums", a < 0 ? "text-red-600" : "text-gray-900 dark:text-gray-50")}>{cur(a)}</span></button></Card>); })}</div>;
  return (
    <Sheet title={tr("Split Check")} width={620} onClose={() => onDone(null)} footer={<><Button variant="secondary" onClick={() => onDone(null)}>{tr("Cancel")}</Button><Button disabled={!ok} onClick={() => onDone(parts)}>{tr("Pay Parts")}</Button></>}>
      <div className="space-y-4">
        <Tabs value={mode} onValueChange={v => setMode(v as any)}><TabsList variant="solid" className="w-full"><TabsTrigger value="eq" className="flex-1">{tr("Equally")}</TabsTrigger><TabsTrigger value="amt" className="flex-1">{tr("By amount")}</TabsTrigger></TabsList></Tabs>
        <div className="flex items-center justify-between"><span className="font-medium text-gray-900 dark:text-gray-50">{tr("Parts")}</span>
          <Stepper n={n} onLess={() => { setN(v => v - 1); setSel(0); }} onMore={() => setN(v => Math.min(10, v + 1))} lessOff={n <= 2} /></div>
{mode === "amt" ? <PadBubble key={sel} onKey={key} dot className="max-w-none">{partsGrid}</PadBubble> : partsGrid}
      </div>
    </Sheet>);
}

// Open Till (opening cash) and Close Till (expected cash, counted cash, difference), as in pos.html.
export function TillDialog({ x, onDone }: { x: Ctx; onDone: (msg?: string) => void }) {
  const { write, cashier, device } = useStore();
  const sh = openShift(x), [v, setV] = useState("");
  const cur = (n: number) => money(x.S, n), now = () => new Date().toISOString();
  const dec = DEC(x.S), r = (n: number) => rd(n, dec);   // money in the currency's decimals
  const open = () => { write("shifts", newId("sh"), { deviceId: device!.id, branchId: device!.branchId, cashier: cashier?.name || device!.name, openingCash: r(+v || 0), openedAt: now() }, "set"); onDone(tr("Till opened")); };
  const close = () => {
    const sales = shiftSales(x, sh!), exp = r(expectedCash(x, sh!)), counted = v === "" ? exp : r(+v);
    write("shifts", sh!.id, { closedAt: now(), orders: sales.filter(o => o.status === "closed").length, sales: r(sales.reduce((a, o) => a + (+o.total || 0), 0)), expectedCash: exp, countedCash: counted, difference: r(counted - exp) });
    onDone(Math.abs(counted - exp) < 0.01 ? tr("Till closed · drawer balanced") : tr("Till closed · difference {amount}", { amount: cur(counted - exp) }));
  };
  const sales = sh ? shiftSales(x, sh) : [];
  return (
    <Sheet title={sh ? tr("Close Till") : tr("Open Till")} width={touchUI() ? 720 : 354} onClose={() => onDone()} footer={<><Button variant="secondary" onClick={() => onDone()}>{tr("Cancel")}</Button><Button onClick={sh ? close : open}>{sh ? tr("Close Till") : tr("Open Till")}</Button></>}>
      {/* one centred column: (the shift's figures,) the amount, the keypad */}
      {/* the tablet: the amount with its keypad right under it (one column); closing: the shift's figures on the left. The computer: one column, typed */}
      {(() => { const amt = <div className="flex h-20 items-center justify-center rounded-lg border-2 border-blue-500 text-4xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v === "" ? (sh ? cur(expectedCash(x, sh)) : cur(0)) : cur(+v)}</div>;
        const label = <p className={cx("text-sm text-gray-500 dark:text-gray-400", !touchUI() && "text-center")}>{sh ? tr("Count the cash in the drawer") : tr("Enter the till amount")}</p>;
        if (!touchUI()) return <div className="mx-auto w-full max-w-[354px] space-y-3">{sh ? <div className="space-y-3"><p className="text-sm text-gray-500 dark:text-gray-400">{tr("Opened by {name} at {time}", { name: sh.cashier || "—", time: ltr(new Date(sh.openedAt).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" })) })}</p>
            <div className="grid grid-cols-2 gap-2">
              {[["Orders", String(sales.filter(o => o.status === "closed").length)], ["Net sales", cur(sales.reduce((a, o) => a + (+o.total || 0) - (+o.tax || 0), 0))], ["Opening cash", cur(+sh.openingCash || 0)], ["Expected cash", cur(expectedCash(x, sh))]].map(([l, r]) => <Stat key={l} l={tr(l)} v={r} />)}
            </div></div> : null}{label}<PadBubble onKey={pad(setV)} dot>{amt}</PadBubble></div>;
        const col = <div className="mx-auto w-[min(300px,38dvh)] space-y-3">{/* closing: the amount and keypad on the left, the shift's figures on the right */}{label}{amt}<NumPad onKey={pad(setV)} dot /></div>;
        return sh ? <div className="grid grid-cols-[min(300px,38dvh)_minmax(0,1fr)] items-start gap-6">{col}<div className="space-y-3"><p className="text-sm text-gray-500 dark:text-gray-400">{tr("Opened by {name} at {time}", { name: sh.cashier || "—", time: ltr(new Date(sh.openedAt).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" })) })}</p>
            <div className="grid grid-cols-2 gap-2">
              {[["Orders", String(sales.filter(o => o.status === "closed").length)], ["Net sales", cur(sales.reduce((a, o) => a + (+o.total || 0) - (+o.tax || 0), 0))], ["Opening cash", cur(+sh.openingCash || 0)], ["Expected cash", cur(expectedCash(x, sh))]].map(([l, r]) => <Stat key={l} l={tr(l)} v={r} />)}
            </div></div></div> : col; })()}
    </Sheet>);
}

// End of day (pos.html openDayEnd / doDayEnd): one per store per business day, after every till is closed. Active orders carry on into the next day.
const fmtDay = (d: string) => d.split("-").reverse().join("-");
export function EndDayDialog({ x, onDone }: { x: Ctx; onDone: (msg?: string) => void }) {
  const { write, cashier, device, branch } = useStore();
  const day = openDay(x), sales = x.S.orders.filter(o => o.branchId === x.device.branchId && (o.status === "closed" || o.status === "refund") && bizDate(x, o.status === "closed" ? o.closedAt || o.createdAt : o.createdAt) === day);
  const act = x.S.orders.filter(o => o.branchId === x.device.branchId && ["pending", "active"].includes(o.status)).length;
  const end = () => {
    write("day_closes", "dc_" + device!.branchId + "_" + day, { branchId: device!.branchId, businessDate: day, closedAt: new Date().toISOString(), closedBy: cashier?.name || device!.name, deviceId: device!.id, orders: sales.length, sales: rd(sales.reduce((a, o) => a + (+o.total || 0), 0), DEC(x.S)) }, "set");
    onDone(tr("Day ended · {date}", { date: ltr(fmtDay(day)) }));
  };
  return (
    <Sheet title={tr("End day · {date}", { date: ltr(fmtDay(day)) })} width={540} onClose={() => onDone()} footer={<><Button variant="secondary" onClick={() => onDone()}>{tr("Cancel")}</Button><Button onClick={end}>{tr("End day")}</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {[["Orders", String(sales.length)], ["Net sales", money(x.S, sales.reduce((a, o) => a + (+o.total || 0) - (+o.tax || 0), 0))], ["Payments", money(x.S, sales.reduce((a, o) => a + (+o.total || 0), 0))]].map(([l, v]) => <Stat key={l} l={tr(l)} v={v} />)}
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400">{branch ? tr("Ending the day closes {date} for {store}. Every device at the store then starts the next business day.", { date: ltr(fmtDay(day)), store: nm(branch) }) : tr("Ending the day closes {date} for this store. Every device at the store then starts the next business day.", { date: ltr(fmtDay(day)) })}</p>
        {act ? <Callout title={act === 1 ? tr("1 order is still active") : tr("{n} orders are still active", { n: act })} variant="warning">{act === 1 ? tr("It stays open and counts in the next day's report when it's closed.") : tr("They stay open and count in the next day's report when they're closed.")}</Callout> : null}
      </div>
    </Sheet>);
}

