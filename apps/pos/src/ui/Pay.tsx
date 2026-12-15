// Take the payment: the amount due, the payment methods (Manage → Payment Methods), cash received with quick amounts
// and the change, then Complete Sale.
import { useEffect, useState } from "react";
import { normPhone, phoneVariants } from "../lib/pos";
import { useStore } from "../lib/store";
import { Pressable, View } from "react-native";
import { chg2, CUR2, DEC, due2, giftCode, giftTypes, money, money2, num2, payMethods, quickTender, rnd, type Ctx, type PayMethod } from "../lib/pos";
import { C, R } from "../lib/theme";
import { Icon } from "./Icon";
import { Btn, Input, Pad, T, Well, tileSurface } from "./kit";

const TAB = { fontVariant: ["tabular-nums" as const] };
import { Sheet } from "./Pickers";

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
  const [gc, setGc] = useState(""), [gi, setGi] = useState<{ code: string; name: string; balance: number } | null | "none" | "err" | "load">(null);
  const giftCheck = async () => { const c = giftCode(gc); if (c.length < 4 || !sb) return setGi(sb ? "none" : "err"); setGi("load");
    try { const { data, error } = await sb.rpc("skwyd_gift_info", { p_code: c }); if (error) throw error; setGi(data?.found ? { code: data.code, name: data.name || "Gift card", balance: rnd(+data.balance || 0, DEC(x.S)) } : "none"); } catch { setGi("err"); } };
  const giftOk = pm.type !== "gift" || (typeof gi === "object" && !!gi && gi.balance >= total - 0.0005);
  // cash can be given in the main currency, the second one, or both: one amount per currency, one pad for the one selected
  const [cur, setCur] = useState<1 | 2>(1), [v1, setV1] = useState(""), [v2, setV2] = useState(""), [touched, setTouched] = useState(false);
  const m = (n: number) => money(x.S, n), cash = pm.type === "cash";
  const [ha, setHa] = useState<{ id: string; name: string; balance: number; limit: number | null } | null | "none" | "err" | "load">(null), [haErr, setHaErr] = useState("");
  useEffect(() => { if (pm.type !== "house" || !sb) return; setHa("load"); (async () => {
    try { const ph = normPhone(String(phone)); const { data: l, error } = await sb.from("customers").select("id,name,house_account,house_limit").in("phone", phoneVariants(ph)).is("deleted_at", null).limit(1); if (error) throw error;
      const c = l?.[0]; if (!c || !c.house_account) return setHa("none");
      // the balance from every charge and payment, a page at a time (the server sends at most 1000 rows per request)
      let bal = 0;
      for (let from = 0; ; from += 1000) { const { data: tx, error: e2 } = await sb.from("house_account_txns").select("kind,amount").eq("customer_id", c.id).order("id").range(from, from + 999); if (e2) throw e2;
        (tx || []).forEach((t: any) => { bal += t.kind === "payment" ? +t.amount : -t.amount; }); if (!tx || tx.length < 1000) break; }
      setHa({ id: c.id, name: c.name, balance: rnd(bal, DEC(x.S)), limit: c.house_limit == null ? null : +c.house_limit });
    } catch { setHa("err"); } })(); }, [pm.id]);
  const haOk = pm.type !== "house" || (typeof ha === "object" && !!ha && !(ha.limit != null && ha.balance - total < -ha.limit - 0.001));
  const a1 = touched ? +v1 || 0 : (v2 ? 0 : total), a2 = c2 ? +v2 || 0 : 0, paid = a1 + (c2 && a2 ? a2 / c2.rate : 0);
  const short = cash && paid < total - 0.0005 && !(c2 && a2 && a2 >= due2(x.S, Math.max(0, total - a1)) - 1e-9), change = Math.max(0, paid - total);
  const dec = DEC(x.S), decs = cur === 2 && c2 ? c2.dec : dec;   // the "." key only for a currency with decimals
  const key = (k: string) => { setTouched(true); (cur === 1 ? setV1 : setV2)(s => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 10 ? s : s === "0" ? k : s + k); };
  // Exact, then every quick amount set in the back office that covers what's due (a note smaller than the bill can't pay it)
  const dueNow = cur === 2 && c2 ? due2(x.S, total) : total;
  const quick = [dueNow, ...quickTender(x.S, cur === 2 && c2 ? 2 : 1).filter(q => q > dueNow + 1e-9)];
  const done = async () => { if (short || busy || !giftOk) return; setBusy(true); setHaErr("");
    // the gift cards sold are issued first, before a card or account is charged: a failed issue never leaves a charge with no sale saved
    if (onPaid) { const err = await onPaid(); if (err) { setHaErr(err); setBusy(false); return; } }
    if (pm.type === "gift") { const err = gi && typeof gi === "object" && onGift ? await onGift(gi.code) : "Check the gift card first."; if (err) { setHaErr(err); setBusy(false); return; } }
    if (pm.type === "house") { const err = ha && typeof ha === "object" && onHouse ? await onHouse(ha.id) : "Couldn't check the house account."; if (err) { setHaErr(err); setBusy(false); return; } }
    onDone({ method: pm.name, type: pm.type, methodId: pm.id, ...(pm.type === "gift" && gi && typeof gi === "object" ? { giftCode: gi.code } : {}), tendered: rnd(cash ? paid : total, dec), change: rnd(cash ? change : 0, dec),
      ...(cash && c2 && a2 ? { tendered1: a1, tendered2: a2, currency2: c2.code, rate2: c2.rate, decimals2: c2.dec } : {}) }); };
  const box = (which: 1 | 2) => { const on = cur === which, v = which === 1 ? (touched ? v1 : v2 ? "" : String(total)) : v2;
    return <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setCur(which)} style={({ pressed }) => [tileSurface(pressed, on), { flex: 1, height: 56, paddingHorizontal: 14, justifyContent: "center" }]}>
      <T size={12} color={C.mut}>{which === 1 ? "Main currency" : c2!.code}</T><T w="s" size={20} style={TAB}>{v === "" ? "0" : which === 1 ? m(+v) : c2!.code + " " + num2(+v, c2!.dec)}</T></Pressable>; };
  return (
    <Sheet title={title || "Payment"} width={820} onClose={() => { if (!busy) onDone(null); }} footer={<>
      {onSplit ? <Btn label="Split Check" height={52} disabled={busy} onPress={onSplit} /> : null}
      <View style={{ flex: 1 }} />
      <Btn label="Cancel" height={52} disabled={busy} onPress={() => onDone(null)} />
      <Btn kind="primary" height={52} label="Complete Sale" disabled={busy || short || !haOk || !giftOk} onPress={done} />
    </>}>
      <View style={{ flexDirection: "row", gap: 24 }}>
        <View style={{ flex: 1, gap: 12 }}>
          <Well style={{ borderRadius: R.tile, borderWidth: 1, borderColor: C.line, paddingHorizontal: 16, paddingVertical: 12 }}><T w="m" color={C.mut} size={14}>Amount due</T><T w="b" size={34} style={TAB}>{m(total)}</T>{money2(x.S, total) ? <T color={C.mut}>≈ {money2(x.S, total)}</T> : null}</Well>
          <View style={{ gap: 8 }}>
            {pms.map(m => { const on = m.id === pm.id; return (
              <Pressable key={m.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { setPm(m); setV1(""); setV2(""); setTouched(false); }}
                style={({ pressed }) => [tileSurface(pressed, on), { height: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 }]}>
                <Icon name={m.type === "cash" ? "till" : m.type === "card" || m.type === "gift" ? "tag" : "more"} color={on ? C.brand600 : C.mut} />
                <T w={on ? "s" : "m"} color={on ? C.brand600 : C.ink}>{m.name}</T>
              </Pressable>); })}
          </View>
        </View>
        <View style={{ width: 300, gap: 12 }}>
          {cash ? <>
            <T w="m" color={C.mut} size={14}>Cash received</T>
            <View style={{ flexDirection: "row", gap: 8 }}>{box(1)}{c2 ? box(2) : null}</View>
            {c2 ? <T size={13} color={C.mut}>Due {cur === 2 ? c2.code + " " + num2(due2(x.S, total), c2.dec) + " ≈ " + m(total) : m(total) + " ≈ " + money2(x.S, total)}</T> : null}
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>{[...new Set(quick)].map((q, i) => <Btn key={q} height={40} style={{ flexGrow: 1, paddingHorizontal: 6 }} label={i === 0 ? "Exact" : cur === 2 ? num2(q, c2!.dec) : m(q)} textStyle={{ fontSize: 13 }}
              onPress={() => { setTouched(true); if (cur === 2) { setV2(String(q)); if (i === 0) setV1(""); } else { setV1(String(q)); if (i === 0) setV2(""); } }} />)}</View>
            <View style={{ alignItems: "center", gap: 6 }}><Pad onKey={key} size={60} />{decs > 0 ? <Btn kind="ghost" label="." height={36} onPress={() => key(".")} /> : null}</View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderColor: C.line, paddingTop: 12 }}><T w="m">{short ? "Remaining" : "Change"}</T>
              <View style={{ alignItems: "flex-end" }}><T w="b" size={20} color={short ? C.bad : change ? C.ok : C.ink} style={TAB}>{m(short ? total - paid : change)}</T>
                {c2 ? <T size={13} color={C.mut}>= {c2.code} {num2(short ? due2(x.S, total - paid) : chg2(x.S, change), c2.dec)}</T> : null}</View></View>
            {haErr ? <T w="s" color={C.bad}>{haErr}</T> : null}
          </> : <View style={{ flex: 1, minHeight: 240, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: R.md, backgroundColor: C.bg }}>
            {pm.type === "gift" ? <View style={{ alignSelf: "stretch", paddingHorizontal: 16, gap: 10 }}>
                <T w="s">Gift card code</T>
                <View style={{ flexDirection: "row", gap: 8 }}><Input value={gc} autoCapitalize="characters" onChangeText={v => { setGc(v); setGi(null); setHaErr(""); }} onSubmitEditing={giftCheck} placeholder="The code on the card" accessibilityLabel="Gift card code" style={{ flex: 1 }} />
                  <Btn label="Check" height={46} disabled={giftCode(gc).length < 4 || gi === "load"} onPress={giftCheck} /></View>
                {gi === "load" ? <T color={C.mut}>Checking the gift card…</T> : gi === "none" ? <T w="s" color={C.bad}>No gift card with this code</T> : gi === "err" ? <><T w="s" color={C.bad}>Couldn't check the gift card</T><T color={C.mut}>Gift cards need a connection</T></>
                  : gi ? <><T>{gi.name} · balance {m(gi.balance)}</T>{giftOk ? <T color={C.mut}>Balance after: {m(gi.balance - total)}</T> : <T w="s" color={C.bad}>{onSplit ? `Not enough balance. Use Split Check to pay ${m(gi.balance)} with it and the rest another way.` : "Not enough balance. Pay this amount another way."}</T>}</> : null}
                {haErr ? <T w="s" color={C.bad}>{haErr}</T> : null}</View>
            : pm.type === "house" ? (ha === "load" || !ha ? <T color={C.mut}>Checking the house account…</T> : ha === "none" ? <><T w="s" color={C.bad}>No house account</T><T color={C.mut}>Enable it for this customer in the back office (Customers)</T></>
              : ha === "err" ? <><T w="s" color={C.bad}>Couldn't check the house account</T><T color={C.mut}>House account needs a connection</T></>
              : <><T w="s">Charge to {ha.name || "the customer"}'s house account</T><T color={C.mut}>Balance {m(ha.balance)} → {m(ha.balance - total)}{ha.limit != null ? " · limit " + m(ha.limit) : ""}</T>{!haOk ? <T w="s" color={C.bad}>Over the credit limit</T> : null}{haErr ? <T w="s" color={C.bad} style={{ textAlign: "center" }}>{haErr}</T> : null}</>)
              : <><T w="s">Take the payment on the card machine</T><T color={C.mut}>then complete the sale</T>{haErr ? <T w="s" color={C.bad} style={{ textAlign: "center" }}>{haErr}</T> : null}</>}</View>}
        </View>
      </View>
    </Sheet>
  );
}

export function ChangeShown({ amount, title, money: m, second, onClose }: { amount: number; title: string; money: (n: number) => string; second?: string; onClose: () => void }) {
  return (
    <Sheet title={title} width={420} onClose={onClose} footer={<Btn kind="primary" height={52} style={{ flex: 1 }} label="New Order" onPress={onClose} />}>
      <View style={{ alignItems: "center", gap: 6, paddingVertical: 12 }}><T color={C.mut}>Change</T><T w="b" size={44} color={C.ok}>{m(amount)}</T>{second ? <T size={18} color={C.mut}>= {second}</T> : null}</View>
    </Sheet>
  );
}
