// The register's held orders and the reason window (Discount, Notes, Charges and Retrieve are the popovers in Pops.tsx).
import { useState } from "react";
import { Pressable, View } from "react-native";
import { giftCode, type GiftType } from "../lib/pos";
import { C } from "../lib/theme";
import { Btn, Input, T, tileSurface } from "./kit";
import { Sheet } from "./Pickers";

export type Held = { id: string; n: number; at: string; total: number; data: any };

// a reason picked from a list (Manage → Reasons), or written
export function ReasonAsk({ title, reasons, ok = "OK", onDone }: { title: string; reasons: string[]; ok?: string; onDone: (r: string | null) => void }) {
  const [r, setR] = useState(""), [other, setOther] = useState(""), why = r === "_other" ? other.trim() : r;
  return (
    <Sheet title={title} width={560} onClose={() => onDone(null)} footer={<><View style={{ flex: 1 }} /><Btn label="Cancel" height={48} onPress={() => onDone(null)} /><Btn kind="primary" height={48} label={ok} disabled={!why} onPress={() => onDone(why)} /></>}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{[...reasons, "_other"].map(x => (
        <Pressable key={x} accessibilityRole="radio" accessibilityState={{ checked: r === x }} onPress={() => setR(x)} style={({ pressed }) => [tileSurface(pressed, r === x), { paddingHorizontal: 14, height: 44, justifyContent: "center" }]}>
          <T w="m">{x === "_other" ? "Other…" : x}</T></Pressable>))}</View>
      {r === "_other" ? <Input value={other} onChangeText={setOther} placeholder="Write the reason" accessibilityLabel="Reason" style={{ marginTop: 12 }} /> : null}
    </Sheet>
  );
}

// Sell Gift Card (Functions): the gift card type, the code printed on the card and, for an open price card, the amount loaded on it.
// The card goes into the cart as its own line; it is issued (its balance starts) when the sale is paid.
export type GiftSold = { type: GiftType; code: string; amount: number };
export function GiftSell({ types, money, check, onDone }: { types: GiftType[]; money: (n: number) => string; check: (code: string) => Promise<string | null>; onDone: (r: GiftSold | null) => void }) {
  const [tid, setTid] = useState(types[0]?.id || ""), [code, setCode] = useState(""), [amt, setAmt] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const t = types.find(g => g.id === tid), open = t?.pricing === "open", amount = open ? +amt : +(t?.price || 0), c = giftCode(code);
  const ok = !!t && c.length >= 4 && amount > 0 && !busy;
  const go = async () => { if (!ok || !t) return; setBusy(true); setErr("");
    const e = await check(c); setBusy(false); if (e) return setErr(e); onDone({ type: t, code: c, amount }); };
  return (
    <Sheet title="Sell Gift Card" width={560} onClose={() => onDone(null)} footer={<><View style={{ flex: 1 }} /><Btn label="Cancel" height={48} onPress={() => onDone(null)} /><Btn kind="primary" height={48} label={busy ? "Checking…" : "Add to Order"} disabled={!ok} onPress={go} /></>}>
      {types.length > 1 ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>{types.map(g => (
        <Pressable key={g.id} accessibilityRole="radio" accessibilityState={{ checked: g.id === tid }} onPress={() => { setTid(g.id); setErr(""); }} style={({ pressed }) => [tileSurface(pressed, g.id === tid), { paddingHorizontal: 14, height: 52, justifyContent: "center" }]}>
          <T w="m">{g.name}</T><T size={12.5} color={C.mut}>{g.pricing === "open" ? "Open price" : money(+(g.price || 0))}</T></Pressable>))}</View> : null}
      <View style={{ gap: 12 }}>
        <View style={{ gap: 6 }}><T w="m" size={14} color={C.mut}>Gift card code</T><Input value={code} autoFocus autoCapitalize="characters" onChangeText={v => { setCode(v); setErr(""); }} placeholder="The code on the card" accessibilityLabel="Gift card code" /></View>
        {open ? <View style={{ gap: 6 }}><T w="m" size={14} color={C.mut}>Amount</T><Input value={amt} keyboardType="decimal-pad" onChangeText={v => setAmt(v.replace(/[^0-9.]/g, ""))} placeholder="0" accessibilityLabel="Gift card amount" /></View>
          : t ? <T color={C.mut}>{t.name} · {money(amount)}</T> : null}
        {err ? <T w="s" color={C.bad}>{err}</T> : null}
      </View>
    </Sheet>
  );
}
