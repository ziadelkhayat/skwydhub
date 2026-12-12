// Pickup and delivery: the customer (looked up by phone), the order source, and the delivery address (saved ones or a new one).
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { TextInput } from "./Keyboard";
import { addrJoin, addrParts, custMissing, money, normPhone, phoneVariants, posSources, type Addr, type Cust, type OType } from "../lib/pos";
import { useKbHeight } from "./Keyboard";
import { chName, srcName } from "./Boards";
import { useStore } from "../lib/store";
import { C, F, R } from "../lib/theme";
import { Btn, Pill, T } from "./kit";
import { Icon } from "./Icon";
import { Sheet } from "./Pickers";
import { notify } from "./Bubble";

const Field = ({ label, value, onChange, kb, half }: { label: string; value: string; onChange: (v: string) => void; kb?: "phone-pad"; half?: boolean }) => (
  <View style={{ width: half ? "48.5%" : "100%", gap: 4 }}>
    <T size={13} color={C.ink2}>{label}</T>
    <TextInput value={value} onChangeText={onChange} keyboardType={kb} accessibilityLabel={label.replace(" *", "")}
      style={{ height: 46, borderWidth: 1, borderColor: C.field, borderRadius: R.sm, paddingHorizontal: 12, fontFamily: F.r, fontSize: 16, color: C.ink }} />
  </View>);

// country codes for the phone (Lebanon first); the phone is saved with its code, e.g. +96171123456
const CC: [string, string][] = [["+961", "Lebanon"], ["+971", "UAE"], ["+966", "Saudi Arabia"], ["+965", "Kuwait"], ["+974", "Qatar"], ["+973", "Bahrain"], ["+968", "Oman"], ["+962", "Jordan"], ["+20", "Egypt"], ["+963", "Syria"], ["+964", "Iraq"], ["+90", "Türkiye"], ["+33", "France"], ["+44", "UK"], ["+49", "Germany"], ["+1", "US / Canada"], ["+61", "Australia"]];
const splitPhone = (p: string) => { const v = String(p || "").replace(/\s/g, ""); const k = CC.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => v.startsWith(c)); return k ? { cc: k, n: v.slice(k.length) } : { cc: "+961", n: v.replace(/^\+/, "") }; };
// how many digits each country's numbers have after its code (Lebanon: +961 then 8); countries not listed take 6–12
const PHONE_LEN: Record<string, [number, number]> = { "+961": [8, 8], "+971": [9, 9], "+966": [9, 9], "+974": [8, 8], "+965": [8, 8], "+973": [8, 8], "+968": [8, 8], "+962": [9, 9], "+963": [9, 9], "+964": [10, 10],
  "+20": [10, 10], "+90": [10, 10], "+33": [9, 9], "+44": [10, 10], "+1": [10, 10], "+49": [10, 11], "+61": [9, 9] };
// "" when the number has the right number of digits for its country, otherwise what's wrong (e.g. "Lebanon numbers have 8 digits after +961")
export function phoneCheck(phone: string): string {
  const p = String(phone || "").replace(/[^\d+]/g, ""); if (!p.replace(/\D/g, "")) return "Enter the phone number";
  const d = p.startsWith("+") ? CC.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => p.startsWith(c)) || "" : ""; if (!d) return p.replace(/\D/g, "").length >= 7 ? "" : "Enter a valid phone number";
  const n = p.slice(d.length).replace(/\D/g, "").length, [a, b] = PHONE_LEN[d] || [6, 12]; if (n >= a && n <= b) return "";
  return `${CC.find(c => c[0] === d)?.[1] || d} numbers have ${a === b ? a : a + " to " + b} digits after ${d}`;
}
const phoneOk = (p: string) => !phoneCheck(p);
function PhoneField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [cc, setCc] = useState(splitPhone(value).cc), [open, setOpen] = useState(false), n = splitPhone(value).n;
  const local = (v: string) => { const d = v.replace(/[^\d+]/g, ""); if (d.startsWith("+")) return onChange(d); onChange(d ? cc + d.replace(/^0+/, "") : ""); };
  return (
    <View style={{ width: "100%", gap: 4 }}>
      <T size={13} color={C.ink2}>Phone number *</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={"Country code " + cc} onPress={() => setOpen(o => !o)}
          style={({ pressed }) => ({ height: 46, minWidth: 92, paddingHorizontal: 12, borderRadius: R.sm, borderWidth: 1, borderColor: open ? C.brand : C.field, backgroundColor: pressed ? C.brand50 : "#fff", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 })}>
          <T w="m" size={16}>{cc}</T><T size={12} color={C.mut}>▼</T></Pressable>
        <TextInput value={n} onChangeText={local} keyboardType="phone-pad" accessibilityLabel="Phone number" placeholder="71 123 456" placeholderTextColor={C.mut2}
          style={{ flex: 1, height: 46, borderWidth: 1, borderColor: C.field, borderRadius: R.sm, paddingHorizontal: 12, fontFamily: F.r, fontSize: 16, color: C.ink }} />
      </View>
      {open ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 4 }}>{CC.map(([k, name]) => (
        <Pressable key={k} accessibilityRole="button" onPress={() => { setCc(k); setOpen(false); if (n) onChange(k + n.replace(/^0+/, "")); }}
          style={({ pressed }) => ({ height: 38, paddingHorizontal: 10, borderRadius: R.sm, borderWidth: k === cc ? 2 : 1, borderColor: k === cc ? C.brand : C.line, backgroundColor: pressed || k === cc ? C.brand50 : "#fff", flexDirection: "row", alignItems: "center", gap: 6 })}>
          <T w="s" size={14}>{k}</T><T size={13} color={C.mut}>{name}</T></Pressable>))}</View> : null}
    </View>);
}

// Orders History (as the web POS): only finished orders, grouped Done, Void, Returned, Declined, in tiles two across:
// order type with the date and time, the sales channel with the order source, the reference (number) with the check, then the status and the total
const HG: [string, string[]][] = [["Done", ["closed"]], ["Void", ["void"]], ["Returned", ["returned", "refund"]], ["Declined", ["declined"]]];
const histOf = (l: any[]) => l.filter(o => HG.some(g => g[1].includes(o.status)));
const HS: Record<string, [string, "gray" | "ok" | "brand" | "warn" | "bad"]> = { active: ["Active", "brand"], pending: ["Pending", "warn"], review: ["Waiting", "warn"], closed: ["Done", "ok"], returned: ["Returned", "bad"], refund: ["Returned", "bad"],
  declined: ["Declined", "bad"], void: ["Void", "bad"], merged: ["Merged", "gray"], draft: ["Draft", "gray"] };
const fmtD = (t: string) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; };
function HistoryGrid({ list, cur, onPick, on }: { list: any[]; cur: (n: number) => string; onPick?: (o: any) => void; on?: string }) {
  return <View style={{ gap: 18 }}>{HG.map(([g, sts]) => [g, list.filter(o => sts.includes(o.status))] as [string, any[]]).filter(g => g[1].length).map(([g, l]) => <View key={g} style={{ gap: 8 }}>
    <T w="s" size={15}>{g} <T size={15} color={C.mut}>({l.length})</T></T>
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>{l.map(o => { const st = HS[o.status] || [o.status, "gray"], bad = ["void", "declined", "merged"].includes(o.status), d = new Date(o.created_at || o.createdAt), tp = o.type === "delivery" ? "Delivery" : o.type === "pickup" ? "Pickup" : o.type === "dinein" ? "In Store" : o.type;
      const inv = o.invoice_no || o.invoiceNo;
      return <Pressable key={o.id} accessibilityRole="button" disabled={!onPick} onPress={() => onPick?.(o)}
        style={({ pressed }) => ({ width: "49%", padding: 14, gap: 12, borderRadius: R.md, borderWidth: on === o.id ? 2 : 1, borderColor: on === o.id ? C.brand500 : C.line, backgroundColor: pressed ? C.bg2 : "#fff" })}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <View style={{ flex: 1, minWidth: 0 }}><T w="s" size={14.5} numberOfLines={1}>{tp}</T><T size={12} color={C.mut} numberOfLines={1}>{d.toLocaleDateString("en-GB").replace(/\//g, "-")} · {d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</T></View>
          <View style={{ alignItems: "flex-end" }}><T w="s" size={14.5}>{chName(o)}</T><T size={12} color={C.mut}>{srcName(o) || "-"}</T></View>
          <View style={{ alignItems: "flex-end" }}><T w="s" size={14.5}>{o.ref || "—"} <T w="b" size={15} color={C.ink2}>({o.status === "declined" || !o.no ? "-" : o.no})</T></T><T size={12} color={C.mut}>Check {inv ? String(inv).padStart(6, "0") : "-"}</T></View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Pill text={st[0]} tone={st[1]} />
          <T w="s" size={15} color={bad ? C.mut2 : C.ink} style={bad ? { textDecorationLine: "line-through" } : undefined}>{cur(+o.total || 0)}</T></View>
      </Pressable>; })}</View></View>)}</View>;
}

// option A: two columns for delivery: the customer on the left (type, source, phone, name, returning-customer card), the address on the right (saved addresses as cards, or a new one)
// on the register (area, as the web POS): it opens in the menu's place and the cart stays in view. A tap on a past order in Orders History shows
// its items in the cart (onReorder); Reorder at the bottom of the cart saves this window (goRef), the cart's bin undoes the type it took (undoRef).
// onType: the cart shows the type picked here at once; view: a saved order's customer, to look at only
export function CustomerDialog({ type, types, init, onDone, area, onReorder, goRef, undoRef, onType, view }: { type: OType; types: OType[]; init: Cust; onDone: (r: { type: OType; cust: Cust } | null) => void;
  area?: { left: number; top: number }; onReorder?: (items: any[], src?: any) => void; goRef?: { current: (() => void) | null }; undoRef?: { current: (() => void) | null }; onType?: (t: OType) => void; view?: boolean }) {
  const { S, sb } = useStore(), kbH = useKbHeight();
  const [t, setT] = useState<OType>(type);   // dine-in: just the customer's name and phone
  const [c, setC] = useState<Cust>(init), [saved, setSaved] = useState<string[]>([]), [who, setWho] = useState<null | { name: string; notes: string; black: boolean; isNew?: boolean; since?: string }>(null), [loy, setLoy] = useState<any>(null), [err, setErr] = useState("");
  const [newAddr, setNewAddr] = useState(false), [custId, setCustId] = useState(""), [raw, setRaw] = useState<any[]>([]), [editIdx, setEditIdx] = useState(-1), [sureDel, setSureDel] = useState(-1);
  const [ins, setIns] = useState<null | { n: number; spent: number }>(null), [prev, setPrev] = useState<any[]>([]), [hist, setHist] = useState(false), [pk, setPk] = useState("");   // insights; every past order; Orders History open; the past order shown in the cart
  useEffect(() => { setT(type); }, [type]);
  useEffect(() => { onType?.(t); }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof Cust, v: any) => { setC(o => ({ ...o, [k]: v })); setErr(""); };
  const setA = (k: keyof Addr, v: string) => setC(o => ({ ...o, addr: { ...o.addr, [k]: v } }));
  // a returning customer: their name, notes and saved addresses (the first one is picked if none is yet)
  const filled = useRef("");   // the name a found phone number filled in: it goes when the number changes
  const hadNum = useRef(!!String(c.phone || "").replace(/\D/g, ""));   // the number cleared: the name goes with it
  useEffect(() => { const has = !!String(c.phone || "").replace(/\D/g, "");
    if ((hadNum.current && !has) || (filled.current && c.name === filled.current)) { filled.current = ""; setC(o => ({ ...o, name: "" })); }
    hadNum.current = has; }, [c.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const ph = normPhone(c.phone); if (ph.length < 8 || !sb) { setWho(null); setSaved([]); setIns(null); setPrev([]); return; }
    let off = false; const tm = setTimeout(async () => {
      const { data } = await sb.from("customers").select("id,name,phone,addresses,blacklisted,notes,tags,created_at").in("phone", phoneVariants(ph)).limit(1); if (off) return; setLoy(null);
      setEditIdx(-1); setIns(null); setPrev([]);
      const d = data?.[0]; if (!d) { setWho({ name: "", notes: "", black: false, isNew: true }); setSaved([]); setNewAddr(true); return; }
      const all = (d.addresses || []).filter((a: any) => a?.address); setCustId(d.id); setRaw(all);
      const sv = all.map((a: any) => a.address) as string[];
      setWho({ name: d.name || "", notes: d.notes || "", black: !!d.blacklisted, since: d.created_at || "" }); setSaved(sv); setNewAddr(true); setEditIdx(sv.length && !addrJoin(c.addr) ? 0 : -1);   // the first saved address shows in the fields
      sb.rpc("skwyd_loyalty_info", { p_customer: d.id }).then(({ data: l }: any) => { if (!off) setLoy(l || null); });   // loyalty status and points
      // insights: their orders (done ones count) and what they spend; every past order, any type or status, for Orders History
      const { data: os } = await sb.from("orders").select("id,ref,no,invoice_no,channel,source,total,status,created_at,items,type").in("phone", phoneVariants(ph)).order("created_at", { ascending: false }).limit(200); if (off) return;
      const done = (os || []).filter((o: any) => o.status === "closed");
      setIns({ n: done.length, spent: done.reduce((a: number, o: any) => a + (+o.total || 0), 0) }); setPrev(os || []);
      filled.current = d.name || ""; setC(o => ({ ...o, name: d.name || o.name,   // a saved customer: their saved name replaces what was typed
        addr: addrJoin(o.addr) || !sv.length ? o.addr : addrParts(sv[0]) }));
    }, 400); return () => { off = true; clearTimeout(tm); }; }, [c.phone, sb]); // eslint-disable-line react-hooks/exhaustive-deps -- the typed address is read only when the phone changes
  // the customer's saved addresses changed (edit / delete): saved on the customer at once
  const saveAddrs = async (list: any[]) => { if (!sb || !custId) return; const { error } = await sb.from("customers").update({ addresses: list }).eq("id", custId);
    if (error) return notify("Couldn't save the address: " + error.message); setRaw(list); setSaved(list.map(a => a.address)); };
  const src = posSources(S), del = t === "delivery";
  // In Store: a name and a valid phone; Pickup / Delivery: what custMissing asks, and a phone with its country's digits
  const miss = () => t === "dinein" ? (c.phone ? phoneCheck(normPhone(c.phone) || c.phone) : "") : custMissing(t, c, src.length > 0) || phoneCheck(normPhone(c.phone) || c.phone);
  const go = () => { const m = miss(); if (m) return setErr(m);
    if (editIdx >= 0 && addrJoin(c.addr) !== saved[editIdx]) saveAddrs(raw.map((r, j) => (j === editIdx ? { ...r, address: addrJoin(c.addr) } : r)));
    onDone({ type: t, cust: { ...c, phone: normPhone(c.phone) || c.phone } }); };
  if (goRef) goRef.current = go;   // Reorder in the cart saves like Save
  // the cart's bin while a past order shows: Pickup / Delivery goes back to what it was before the tap
  const tBefore = useRef<OType | null>(null);
  if (undoRef) undoRef.current = () => { if (tBefore.current) setT(tBefore.current); tBefore.current = null; };
  const pickPast = (o: any) => { if (tBefore.current === null) tBefore.current = t; const k = (o.type === "pickup" ? "takeaway" : o.type) as OType; if (types.includes(k)) setT(k); onReorder?.(o.items || [], o); setPk(o.id); };   // Orders History stays open; Back returns to Customer Details
  // Save stays greyed until the required fields are filled
  const need = t === "dinein" ? !(phoneOk(normPhone(c.phone) || c.phone) && c.name.trim()) : !!miss();
  const ini = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?";
  const left = (
    <View style={{ gap: 14, flex: 1 }}>
      <View style={[{ gap: 14 }, view ? { opacity: 0.6 } : null]} pointerEvents={view ? "none" : "auto"}>{/* view: the fields can't be changed */}
      {t !== "dinein" && <View style={{ flexDirection: "row", borderWidth: 1, borderColor: C.field, borderRadius: R.sm, overflow: "hidden" }}>
        {types.filter(k => k !== "dinein").map(k => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: t === k }} onPress={() => setT(k)}
          style={{ flex: 1, height: 46, alignItems: "center", justifyContent: "center", backgroundColor: t === k ? C.brand : "#fff" }}><T w="m" size={15} color={t === k ? "#fff" : C.ink}>{k === "delivery" ? "Delivery" : "Pickup"}</T></Pressable>)}
      </View>}
      {src.length > 0 && t !== "dinein" && <View style={{ gap: 6 }}><T size={13} color={C.ink2}>Order source *</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{src.map(s => { const on = c.source === s; return <Pressable key={s} accessibilityRole="button" onPress={() => set("source", s)}
          style={{ height: 42, paddingHorizontal: 16, borderRadius: R.sm, borderWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.field, backgroundColor: on ? C.brand50 : "#fff", justifyContent: "center" }}><T w="m" size={14} color={on ? C.brand : C.ink}>{s}</T></Pressable>; })}</View></View>}
      <PhoneField value={c.phone} onChange={v => set("phone", v)} />
      <Field label="Customer name *" value={c.name} onChange={v => set("name", v)} />
      </View>
      {/* what we know about the customer: their card, their orders, what they spend, their loyalty, and Orders History */}
      {!who ? <T size={13} color={C.mut}>Type the customer's phone to see their orders and details.</T> : null}
      {who ? <View style={{ gap: 10, padding: 12, borderRadius: R.sm, borderWidth: 1, borderColor: who.black ? "#FECACA" : who.isNew ? C.line : "#A7F3D0", backgroundColor: who.black ? C.badBg : who.isNew ? C.line2 : C.okBg }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 44, height: 44, borderRadius: R.sm, backgroundColor: who.black ? C.bad : who.isNew ? C.mut2 : "#059669", alignItems: "center", justifyContent: "center" }}><T w="s" size={16} color="#fff">{ini(c.name || who.name)}</T></View>
          <View style={{ flex: 1 }}><T w="s" size={15} numberOfLines={1}>{who.isNew ? "New customer" : c.name || who.name}</T>
            <T size={13} color={who.black ? C.bad : C.mut} numberOfLines={2}>{who.isNew ? "Enter their name" + (del ? " and address" : "") : (who.black ? "Blacklisted · " : "") + (who.since ? "Customer since " + fmtD(who.since) : "Returning customer")}</T></View>
        </View>
        {who.notes ? <View style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: R.sm, backgroundColor: "rgba(255,255,255,0.7)" }}><T size={13}>{who.notes}</T></View> : null}
        {ins && !who.isNew ? <View style={{ flexDirection: "row", gap: 8 }}>{[["Orders", String(ins.n)], ["Spent", money(S, ins.spent)], ["Average", ins.n ? money(S, ins.spent / ins.n) : "—"]].map(([l, v]) =>
          <View key={l} style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: R.sm, backgroundColor: "rgba(255,255,255,0.7)" }}><T w="s" size={16} numberOfLines={1}>{v}</T><T size={12.5} color={C.mut}>{l}</T></View>)}</View> : null}
        {!who.isNew ? <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: R.sm, backgroundColor: "rgba(255,255,255,0.7)" }}>
          <T size={13} color={C.ink2}>Loyalty</T><T w="s" size={13} style={{ flex: 1, textAlign: "right" }}>{!loy || !loy.found ? "—" : !loy.on ? "Off" : "Active · " + (+loy.points || 0) + (loy.method === "punches" ? " punches" : " points") + (+loy.pending > 0 ? " (+" + (+loy.pending) + " pending)" : "") + ((loy.rewards || []).length ? " · " + loy.rewards.length + (loy.rewards.length === 1 ? " reward" : " rewards") : "")}</T></View> : null}
      </View> : null}
      {/* every past order of this customer: a button opens Orders History (tiles); a tap shows the order in the cart */}
      {histOf(prev).length > 0 && who && !who.isNew ? <Pressable accessibilityRole="button" onPress={() => setHist(true)}
        style={({ pressed }) => ({ height: 48, paddingHorizontal: 14, borderRadius: R.sm, borderWidth: 1, borderColor: C.field, backgroundColor: pressed ? C.bg2 : "#fff", flexDirection: "row", alignItems: "center", gap: 8 })}>
        <Icon name="list" size={18} color={C.ink2} /><T w="m" size={15} style={{ flex: 1 }}>Orders History</T><T size={14} color={C.mut}>{histOf(prev).length}</T></Pressable> : null}
    </View>);
  const right = del ? (
    <View style={[{ gap: 10, flex: 1 }, view ? { opacity: 0.6 } : null]} pointerEvents={view ? "none" : "auto"}>
      <T w="s" size={15}>Delivery address</T>
      {/* a saved address: a tap puts it in the fields to use or change (a change is saved on the customer); the bin deletes it (tap again to be sure) */}
      {saved.map((a, i) => { const p = addrParts(a), on = editIdx === i, body = addrJoin({ ...p, label: "" } as Addr); return (
        <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setNewAddr(true); setEditIdx(i); set("addr", p); }}
            style={{ flex: 1, flexDirection: "row", gap: 12, alignItems: "center", padding: 12, borderRadius: R.sm, borderWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.line, backgroundColor: on ? C.brand50 : "#fff" }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 1.5, borderColor: on ? C.brand600 : C.field, backgroundColor: "#fff" }} />
            <View style={{ flex: 1 }}><T w="s" size={15}>{p.label || "Address " + (i + 1)}</T><T size={13.5} color={C.ink2} numberOfLines={2}>{body}</T></View></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={sureDel === i ? "Tap again to delete this address" : "Delete address"}
            onPress={() => { if (sureDel === i) { setSureDel(-1); if (editIdx === i) setEditIdx(-1); else if (editIdx > i) setEditIdx(editIdx - 1); saveAddrs(raw.filter((_, j) => j !== i)); } else { setSureDel(i); setTimeout(() => setSureDel(-1), 3000); } }}
            style={({ pressed }) => ({ height: 48, minWidth: 48, paddingHorizontal: sureDel === i ? 14 : 0, borderRadius: R.sm, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.badBg : "#fff" })}>
            {sureDel === i ? <T w="s" size={14} color={C.bad}>Delete?</T> : <Icon name="trash" size={18} color={C.bad} />}</Pressable>
        </View>); })}
      <Pressable accessibilityRole="button" onPress={() => { setNewAddr(true); setEditIdx(-1); set("addr", {}); }}
        style={{ height: 46, paddingHorizontal: 14, borderRadius: R.sm, borderWidth: newAddr && editIdx < 0 ? 2 : 1, borderColor: newAddr && editIdx < 0 ? C.brand500 : C.line, backgroundColor: newAddr && editIdx < 0 ? C.brand50 : "#fff", flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="plus" size={16} color={C.brand} /><T w="m" size={14.5} color={C.brand}>New address</T></Pressable>
      {newAddr || !saved.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 }}>
        <Field half label="Address type" value={c.addr.label || ""} onChange={v => setA("label", v)} />
        <Field half label="Area / street *" value={c.addr.street || ""} onChange={v => setA("street", v)} />
        <Field half label="Building name / no. *" value={c.addr.building || ""} onChange={v => setA("building", v)} />
        <Field half label="Floor / Apartment *" value={c.addr.floor || ""} onChange={v => setA("floor", v)} />
        <Field half label="Door / name on intercom" value={c.addr.door || ""} onChange={v => setA("door", v)} />
        <Field half label="Instructions" value={c.addr.extra || ""} onChange={v => setA("extra", v)} />
      </View> : null}
    </View>) : null;
  const histGrid = <HistoryGrid list={prev} cur={n => money(S, n)} onPick={onReorder ? pickPast : undefined} on={pk} />;
  // on the register: in the menu's place (the cart stays in view); Orders History opens over it with Back
  if (area) return (
    <View style={{ position: "absolute", left: area.left, top: area.top, right: 0, bottom: kbH, backgroundColor: "#fff", zIndex: 30 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line }}>
        {hist ? <Btn height={46} label="‹ Back" onPress={() => setHist(false)} />
          : <Pressable accessibilityLabel="Close" onPress={() => onDone(null)} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 6, borderWidth: 1, borderColor: C.line, backgroundColor: pressed ? C.bg2 : "#fff", alignItems: "center", justifyContent: "center" })}><Icon name="x" size={22} /></Pressable>}
        <T w="s" size={18} style={{ flex: 1 }} numberOfLines={1}>{hist ? "Orders History" : "Customer Details"}</T>
        {hist || view ? null : <Btn kind="primary" height={48} style={{ minWidth: 130 }} label="Save" disabled={need} onPress={go} />}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, gap: 14 }} keyboardShouldPersistTaps="handled">
        {hist ? histGrid : <>
          {err ? <View style={{ padding: 12, borderRadius: R.sm, backgroundColor: C.badBg }}><T w="m" size={14} color={C.bad800}>{err}</T></View> : null}
          <View style={{ flexDirection: "row", gap: 24 }}>{left}{right}</View></>}
      </ScrollView>
    </View>);
  return (
    <Sheet title={hist ? "Orders History" : "Customer Details"} width={del || hist ? 1000 : 520} onClose={() => (hist ? setHist(false) : onDone(null))} footer={hist ? <><View style={{ flex: 1 }} /><Btn label="‹ Back" height={52} style={{ minWidth: 120 }} onPress={() => setHist(false)} /></> : <>
      <T size={13} color={C.bad} style={{ flex: 1 }}>{err}</T>
      <Btn label="Cancel" height={52} style={{ minWidth: 120 }} onPress={() => onDone(null)} />{view ? null : <Btn kind="primary" height={52} style={{ minWidth: 150 }} label="Save" disabled={need} onPress={go} />}
    </>}>
      {hist ? histGrid : <View style={{ flexDirection: "row", gap: 24 }}>{left}{right}</View>}
    </Sheet>
  );
}
