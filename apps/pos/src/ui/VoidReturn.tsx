// Void an open order (or some of its items) or return a done one (or some items): the reason, where the food goes,
// then a manager's PIN. A return is a new refund ticket today, so an ended day never changes. Needs the connection (stock is moved on the server).
import { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { TextInput, useKbHeight } from "./Keyboard";
import { afterVoid, DEC, isAdminUser, live, money, openShift, payMethods, pinUser, refundOf, retLeft, rnd, userPerms, vrReasons, type Ctx } from "../lib/pos";
import type { Row } from "../lib/db";
import { appSet } from "../lib/print";
import { useStore } from "../lib/store";
import { C, F, R } from "../lib/theme";
import { Btn, Dots, Pad, T } from "./kit";
import { Icon } from "./Icon";
import { Sheet } from "./Pickers";

// a manager whose role allows this, or an owner/admin, types their PIN
export function Approve({ title, perm, S, onDone }: { title: string; perm: string; S: any; onDone: (u: Row | null) => void }) {
  const [pin, setPin] = useState(""), [err, setErr] = useState("");
  const press = async (k: string) => {
    const next = k === "c" ? "" : k === "b" ? pin.slice(0, -1) : pin.length < 5 ? pin + k : pin; setPin(next); setErr("");
    if (next.length < 4) return;
    const u = await pinUser(S.users.filter((x: Row) => live(x) && x.active !== false && x.pinHash), next);
    if (!u) { if (next.length === 5) { setPin(""); setErr("Wrong PIN. Try again."); } return; }
    setPin(""); if (isAdminUser(u) || userPerms(S, u).includes(perm)) onDone(u); else setErr(`${u.name}'s role can't approve this.`);
  };
  return (
    <Sheet title={title} width={400} onClose={() => onDone(null)}>
      <View style={{ alignItems: "center", gap: 14 }}>
        <T color={C.mut} style={{ textAlign: "center" }}>A manager whose role allows this, or an admin, types their PIN.</T>
        <Dots n={pin.length} /><T size={14} color={C.bad} style={{ minHeight: 20 }}>{err}</T><Pad onKey={press} size={72} />
      </View>
    </Sheet>
  );
}

// on the register (area and sel given, as the web POS): it opens in the menu's place and the cart stays in view; the whole check by default,
// tapping items in the cart picks them (their quantities are changed here)
export function VoidReturnDialog({ x, o, onDone, area, sel, setSel }: { x: Ctx; o: Row; onDone: (msg?: string) => void; area?: { left: number; top: number }; sel?: number[]; setSel?: (f: (q: number[]) => number[]) => void }) {
  const { S, write, sb, cashier, device, branch, online } = useStore();
  const kind: "void" | "return" = o.status === "closed" ? "return" : "void", a = appSet(S, branch?.brandId), reasons = vrReasons(a);
  const max: number[] = (o.items || []).map((i: any, ix: number) => (kind === "return" ? retLeft(o, ix) : +i.qty));
  const [mode0, setMode] = useState<"all" | "items">("all"), [qs0, setQs0] = useState<number[]>(max.map(() => 0)), kbH = useKbHeight();
  const qs = sel ? max.map((_, i) => Math.min(max[i], sel[i] || 0)) : qs0, setQs = setSel || setQs0, mode = sel ? (qs.some(q => q > 0) ? "items" : "all") : mode0;
  const [reason, setReason] = useState(""), [other, setOther] = useState(""), [stock, setStock] = useState<"stock" | "waste">(a.stockAction === "waste" ? "waste" : "stock"), [err, setErr] = useState(""), [appr, setAppr] = useState(false);
  const picked = mode === "all" ? max : qs, why = reason === "_other" ? other.trim() : reason, dec = DEC(S);
  // a return: how the money goes back (the order's own payment method to start with)
  const pms = payMethods(x), [pm, setPm] = useState(() => (pms.find(m => m.id === o.payment?.methodId) || pms.find(m => m.name === o.payment?.method) || pms.find(m => m.type === (o.payment?.type || "cash")) || pms[0])?.id || "");
  const pmRow = pms.find(m => m.id === pm);
  const done = useRef(false), [saving, setSaving] = useState(false);   // saved once, even if the PIN is typed again
  const go = () => {
    if (a.reasonRequired !== false && !why) return setErr("Pick a reason.");
    if (!picked.some(q => q > 0)) return setErr("Pick at least one item.");
    if (kind === "return" && !openShift(x)) return setErr("Open the till first: the refund is paid from this register.");
    if (kind === "return" && !pmRow) return setErr("Pick how the money goes back.");
    if (!online) return setErr("Voids and returns need the internet connection.");
    setAppr(true);
  };
  const save = async (ok: Row) => {
    if (done.current) return; done.current = true; setSaving(true);
    const now = new Date().toISOString(), by = cashier?.name || device!.name, st = a.stockAction === "ask" || !a.stockAction ? stock : a.stockAction;
    const idx: number[] = [], chosen = (o.items || []).map((i: any, ix: number) => { const q = picked[ix] || 0; if (q > 0) idx.push(ix); return { ...i, qty: q, ...(+i.disc ? { disc: rnd(i.disc * q / i.qty, dec) } : {}) }; }).filter((i: any) => i.qty > 0);
    const full = (o.items || []).every((_: any, ix: number) => (picked[ix] || 0) >= max[ix]);
    if (kind === "void") {
      write("orders", o.id, full ? { status: "void", voidReason: why, voidedAt: now, voidedBy: by, updatedAt: now, approvedBy: ok.name, stockAction: st }
        : { ...afterVoid(x, o, picked), updatedAt: now, approvedBy: ok.name, stockAction: st, voidedItems: [...(o.voidedItems || []), ...chosen.map((c: any) => ({ ...c, reason: why, stock: st, voidedAt: now, voidedBy: by, approvedBy: ok.name }))] });
    } else {
      const gross = (o.items || []).reduce((s: number, i: any) => s + (+i.price || 0) * (+i.qty || 1) - (+i.disc || 0), 0), share = gross ? (+o.total || 0) / gross : 1, dshare = gross ? 1 - Math.min(+o.discount || 0, gross) / gross : 1;
      const ret = chosen.map((c: any, k: number) => { const orig = o.items[idx[k]] || c, unit = ((+orig.price || 0) * (+orig.qty || 1) - (+orig.disc || 0)) / (+orig.qty || 1);
        return { ...c, ix: idx[k], refund: rnd(unit * c.qty * share, dec), reason: why, stock: st, returnedAt: now, returnedBy: by, approvedBy: ok.name }; });
      const refund = refundOf(o, picked, dec), rgross = ret.reduce((s: number, r: any) => s + (+r.price || 0) * (+r.qty || 1) - (+r.disc || 0), 0), rdisc = rnd(rgross * (1 - dshare), dec);
      write("orders", "ref_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { channel: o.channel, source: o.source, type: o.type, status: "refund", refundOf: o.id, brandId: o.brandId || branch?.brandId || null, branchId: device!.branchId, deviceId: device!.id,
        shiftId: openShift(x)?.id || null, agent: by, customerName: o.customerName || "", phone: o.phone || "", items: ret.map(({ ix, refund: _r, returnedAt, returnedBy, approvedBy, reason: _w, stock: _s, ...it }: any) => it),
        subtotal: -rnd(rgross, dec), discount: -rdisc, total: -refund, tax: -rnd((+o.tax || 0) * (o.total ? refund / o.total : 0), dec),
        payment: { method: pmRow?.name || o.payment?.method || "Cash", type: pmRow?.type || o.payment?.type || "cash", methodId: pmRow?.id || o.payment?.methodId || null, tendered: -refund, change: 0 },
        returnReason: why, stockAction: st, approvedBy: ok.name, returnedBy: by, invoiceRef: o.invoiceNo || null, createdAt: now, updatedAt: now }, "set");
      write("orders", o.id, { updatedAt: now, returnedItems: [...(o.returnedItems || []), ...ret], refundTotal: rnd((+o.refundTotal || 0) + refund, dec) });
    }
    // stock: a void before the sale used the food → waste takes it out; a return → back to stock puts it back
    const mv = kind === "void" ? (st === "waste" ? "waste" : null) : (st === "stock" ? "restock" : null);
    if (mv && sb) { try { const r = await sb.rpc("skwyd_stock_items", { p_order: o.id, p_items: chosen, p_mode: mv }); if (r.error) console.warn("stock", r.error); } catch (e) { console.warn("stock", e); } }
    onDone(kind === "void" ? `Voided · approved by ${ok.name}` : `Refund ticket created · ${money(S, refundOf(o, picked, dec))} · approved by ${ok.name}`);
  };
  if (saving) return <Sheet title={kind === "void" ? "Voiding…" : "Returning…"} width={400} onClose={() => {}}><T color={C.mut} style={{ textAlign: "center", paddingVertical: 20 }}>Saving…</T></Sheet>;
  if (appr) return <Approve title={kind === "void" ? "Approve void" : "Approve return"} perm={kind === "void" ? "pos_void" : "pos_return"} S={S} onDone={u => (u ? save(u) : setAppr(false))} />;
  const reasonTile = (r: string, big?: boolean) => <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: reason === r }} onPress={() => { setReason(r); setErr(""); }} style={{ paddingHorizontal: 14, height: big ? 56 : 40, justifyContent: "center", borderRadius: R.sm, borderWidth: reason === r ? 2 : 1, borderColor: reason === r ? C.brand : C.line, backgroundColor: reason === r ? C.brand50 : C.surface }}>
    <T w="m" size={big ? 15 : 14}>{r === "_other" ? "Other…" : r}</T></Pressable>;
  const refundBy = kind === "return" ? <View style={{ gap: 6 }}><T size={13} color={C.ink2}>Refund by *</T>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{pms.map(m => (
      <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: pm === m.id }} onPress={() => { setPm(m.id); setErr(""); }} style={{ paddingHorizontal: 14, height: 40, justifyContent: "center", borderRadius: R.sm, borderWidth: pm === m.id ? 2 : 1, borderColor: pm === m.id ? C.brand : C.line, backgroundColor: pm === m.id ? C.brand50 : C.surface }}>
        <T w="m" size={14}>{m.name}</T></Pressable>))}</View></View> : null;
  const otherIn = reason === "_other" ? <TextInput value={other} onChangeText={setOther} autoFocus={!!area} placeholder="Write the reason" accessibilityLabel="Reason" style={{ height: 44, borderWidth: 1, borderColor: C.field, borderRadius: R.sm, paddingHorizontal: 12, fontFamily: F.r, fontSize: 15 }} /> : null;
  const stockPick = (l: [string, string]) => a.stockAction === "ask" || !a.stockAction ? <View style={{ flexDirection: "row", gap: 8 }}>
    <Btn kind={stock === "stock" ? "soft" : "outline"} height={44} style={{ flex: 1 }} label={l[0]} onPress={() => setStock("stock")} />
    <Btn kind={stock === "waste" ? "soft" : "outline"} height={44} style={{ flex: 1 }} label={l[1]} onPress={() => setStock("waste")} />
  </View> : <T color={C.mut}>Items go {a.stockAction === "waste" ? "to waste" : "back to stock"}.</T>;
  if (area) {
    // the title says what goes: the whole order, or each picked item with its quantity; the picked items (or none: the whole check) with their amounts, then the total
    const pickedIx = qs.map((q, i) => (q > 0 ? i : -1)).filter(i => i >= 0);
    const what = mode === "all" ? "Whole order" : pickedIx.length === 1 ? o.items[pickedIx[0]].name : pickedIx.length + " items";
    const lineAmt = (ix: number, q: number) => { const i = o.items[ix]; return (+i.price || 0) * q - (+i.disc || 0) * (q / (+i.qty || 1)); };
    const shown = mode === "all" ? max.map((m, i) => (m > 0 ? i : -1)).filter(i => i >= 0) : pickedIx;
    const amt = kind === "return" ? refundOf(o, picked, dec) : shown.reduce((a2, ix) => a2 + lineAmt(ix, picked[ix]), 0);
    return (
      <View style={{ position: "absolute", left: area.left, top: area.top, right: 0, bottom: kbH, backgroundColor: C.card, zIndex: 30 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
          <Pressable accessibilityLabel="Close" onPress={() => onDone()} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 6, borderWidth: 1, borderColor: C.line, backgroundColor: pressed ? C.bg2 : C.surface, alignItems: "center", justifyContent: "center" })}><Icon name="x" size={22} /></Pressable>
          <T w="s" size={18} numberOfLines={1} style={{ flex: 1 }}>{kind === "void" ? "Void" : "Return"} · <T w="s" size={18} color={C.brand}>{what}</T></T>
          <Btn kind="danger" height={48} style={{ minWidth: 130 }} label={kind === "void" ? "Void" : "Return"} onPress={go} />
        </View>
        <View style={{ flex: 1, flexDirection: "row", gap: 18, padding: 18 }}>
          <ScrollView style={{ width: 330, flexGrow: 0 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            {stockPick(["To stock", "Waste"])}
            {refundBy}
            <T w="s" size={14}>Reason{a.reasonRequired !== false ? <T w="s" size={14} color={C.bad}> *</T> : null}</T>
            <View style={{ gap: 8 }}>{[...reasons, "_other"].map(r => reasonTile(r, true))}</View>
            {otherIn}
          </ScrollView>
          <View style={{ flex: 1, minWidth: 0 }}>
            {err ? <View style={{ marginBottom: 10, padding: 12, borderRadius: R.sm, backgroundColor: C.badBg }}><T w="m" size={14} color={C.bad800}>{err}</T></View> : null}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 8 }}>{mode === "all" ? null : shown.map(ix => { const i = o.items[ix];
              return <View key={ix} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderRadius: R.sm, backgroundColor: C.bg2 }}>
                <View style={{ flex: 1, minWidth: 0 }}><T w="m" size={15} numberOfLines={1}>{i.name}</T>{i.mods ? <T size={13} color={C.mut} numberOfLines={1}>{i.mods}</T> : null}</View>
                <View style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: C.field, borderRadius: R.sm, backgroundColor: C.surface }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={"Less " + i.name} disabled={qs[ix] <= 1} onPress={() => setQs(q => q.map((v, j) => (j === ix ? Math.max(1, v - 1) : v)))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Icon name="minus" size={18} color={qs[ix] <= 1 ? C.mut2 : C.ink2} /></Pressable>
                  <T w="s" style={{ minWidth: 28, textAlign: "center" }}>{qs[ix]}</T>
                  <Pressable accessibilityRole="button" accessibilityLabel={"More " + i.name} disabled={qs[ix] >= max[ix]} onPress={() => setQs(q => q.map((v, j) => (j === ix ? Math.min(max[ix], v + 1) : v)))} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={18} color={qs[ix] >= max[ix] ? C.mut2 : C.ink2} /></Pressable></View>
                <T w="s" size={15} style={{ width: 80, textAlign: "right" }}>{money(S, lineAmt(ix, picked[ix]))}</T>
              </View>; })}</ScrollView>
            <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 14, borderRadius: R.sm, backgroundColor: C.badBg }}>
              <T size={17} color={C.ink2}>{kind === "return" ? "Return" : "Void"}</T><T w="b" size={17} color={C.bad800}>{money(S, amt)}</T></View>
          </View>
        </View>
      </View>);
  }
  return (
    <Sheet title={(kind === "void" ? "Void " : "Return ") + (mode === "items" ? "items" : "order")} width={640} onClose={() => onDone()} footer={<>
      <T size={13} color={C.bad} style={{ flex: 1 }}>{err}</T>
      <Btn label="Cancel" height={48} onPress={() => onDone()} /><Btn kind="danger" height={48} label={kind === "void" ? "Void" : "Return"} onPress={go} />
    </>}>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Btn kind={mode === "all" ? "primary" : "outline"} height={44} style={{ flex: 1 }} label="Whole order" onPress={() => setMode("all")} />
          <Btn kind={mode === "items" ? "primary" : "outline"} height={44} style={{ flex: 1 }} label="Choose items" onPress={() => setMode("items")} />
        </View>
        {mode === "all" ? <T>{kind === "void" ? "The whole order will be voided and removed from sales." : `The whole order will be returned and ${money(S, refundOf(o, max, dec))} refunded.`}</T> :
          <View style={{ gap: 6 }}>{(o.items || []).map((i: any, ix: number) => (
            <View key={ix} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderColor: C.line2 }}>
              <View style={{ flex: 1 }}><T w="m">{i.name}</T>{i.mods ? <T size={12} color={C.mut}>{i.mods}</T> : null}</View>
              <Btn height={36} label="−" disabled={!qs[ix]} onPress={() => setQs(q => q.map((v, j) => (j === ix ? Math.max(0, v - 1) : v)))} />
              <T w="s" style={{ minWidth: 28, textAlign: "center" }}>{qs[ix]}</T>
              <Btn height={36} label="+" disabled={qs[ix] >= max[ix]} onPress={() => setQs(q => q.map((v, j) => (j === ix ? Math.min(max[ix], v + 1) : v)))} />
            </View>))}
            {kind === "return" ? <View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 6 }}><T w="m">Refund</T><T w="b">{money(S, refundOf(o, qs, dec))}</T></View> : null}
          </View>}
        {refundBy}
        <View style={{ gap: 6 }}><T size={13} color={C.ink2}>Reason{a.reasonRequired !== false ? " *" : ""}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{[...reasons, "_other"].map(r => reasonTile(r))}</View>
          {otherIn}
        </View>
        {stockPick(["Return to stock", "Waste"])}
      </View>
    </Sheet>
  );
}
