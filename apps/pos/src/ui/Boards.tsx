// Full screens on the register (inside the 16:10 frame on the web):
// - Pickup & Delivery: columns of order tiles as on the call center board (Pending, Active, Done, Declined)
// - Orders: every order as a list with status tabs, Filters (type, channel), a search and a date filter; a row opens the order in the cart
import { useEffect, useRef, useState } from "react";
import { fetchOrders } from "../lib/db";
import { useStore } from "../lib/store";
import { Sheet } from "./Pickers";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { TextInput } from "./Keyboard";
import type { Row } from "../lib/db";
import { bizDate, money, type Ctx } from "../lib/pos";
import { C, F, R } from "../lib/theme";
import { Icon } from "./Icon";
import { Btn, Pill, T } from "./kit";
import { ordRef } from "./Orders";
import { DriverPick } from "./Drivers";
import { note } from "./Bubble";

const TYPE: Record<string, string> = { dinein: "In Store", pickup: "Pickup", takeaway: "Pickup", delivery: "Delivery" };
// the sales channel and the order source, as everywhere: POS, Call Center, Web Ordering or the marketplace's own name; Web Ordering and marketplace orders come from API
const ONLINE = ["online", "web"], MARKET = ["marketplace", "api"];
export const chName = (o: Row) => !o.channel || o.channel === "pos" ? "POS" : o.channel === "callcenter" ? "Call Center" : ONLINE.includes(o.channel) ? "Web Ordering" : String(o.marketplace || o.aggregator || (MARKET.includes(o.channel) ? "Marketplace" : o.channel));
export const srcName = (o: Row) => ONLINE.includes(String(o.channel)) || MARKET.includes(String(o.channel)) ? "API" : String(o.source || "").trim();
const tm = (t: any) => t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "—";
type Tone = "gray" | "ok" | "brand" | "warn" | "bad";
type St = { label: string; tone: Tone };
// statuses that come from more than the status itself: Scheduled (an open order set for later)
export const extraSt = (o: any): string => !o ? "" : ["draft", "pending", "active"].includes(o.status) && o.scheduledAt && +new Date(o.scheduledAt) > Date.now() ? "Scheduled" : "";
export const stOf = (o: Row): St => o.editRequest?.status === "pending" ? { label: "Edit request", tone: "warn" } : extraSt(o) ? { label: extraSt(o), tone: "gray" } : o.status === "pending" ? { label: "Pending", tone: "warn" }
  : o.status === "active" ? (o.dispatchedAt ? { label: "Dispatched" + (o.driverName ? " · " + o.driverName : ""), tone: "brand" } : { label: "Preparing", tone: "brand" }) : o.status === "closed" ? { label: "Done", tone: "ok" }
  : o.status === "void" ? { label: "Void", tone: "bad" } : o.status === "returned" || o.status === "refund" ? { label: "Returned", tone: "bad" } : o.status === "declined" ? { label: "Declined", tone: "bad" } : o.status === "merged" ? { label: "Merged", tone: "gray" } : { label: o.status, tone: "gray" };
// the order's own status (no delivery progress), for the Orders list
const ordSt = (o: Row): St => o.status === "active" && o.editRequest?.status !== "pending" ? { label: "Active", tone: "brand" } : o.status === "draft" ? { label: "Draft", tone: "gray" } : stOf(o);
// the delivery status on a board tile: Pending, Preparing, Dispatched, Delivered (Done for pickup)
const delSt = (o: Row) => o.status === "pending" || o.editRequest?.status === "pending" ? "Pending" : o.status === "active" ? (o.dispatchedAt ? "Dispatched" : "Preparing") : o.status === "closed" ? (o.type === "delivery" ? "Delivered" : "Done") : "";
const toneOf = (l: string): Tone => /^(Pending|Edit request)/.test(l) ? "warn" : /^(Preparing|Dispatched|Active)/.test(l) ? "brand" : /^(Done|Delivered)/.test(l) ? "ok" : /^(Void|Returned|Declined)/.test(l) ? "bad" : "gray";
const today = (x: Ctx) => { const d = bizDate(x); return x.S.orders.filter(o => o.branchId === x.device.branchId && !o.deleted && (["pending", "active"].includes(o.status) || bizDate(x, o.createdAt) === d)); };
// the order's number in brackets after its reference; a declined order (or one without a number) shows "-"
const noOf = (o: Row) => "(" + (o.status === "declined" || !o.no ? "-" : o.no) + ")";

// the header of a full screen: back, title, and the screen's own buttons
export function Head({ title, onClose, children, back = "Register" }: { title: string; onClose: () => void; children?: React.ReactNode; back?: string }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, height: 68, backgroundColor: C.card, borderBottomWidth: 1, borderColor: C.line }}>
    <Btn height={44} label={"‹ " + back} onPress={onClose} /><T w="s" size={19} style={{ flex: 1 }}>{title}</T>{children}</View>;
}
export const Full = ({ children }: { children: React.ReactNode }) => <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, zIndex: 20 }}>{children}</View>;

// an order card as on the call center board: reference (number) and status, then one icon per line — type; customer over the phone;
// created over modified; channel over the source; who took it (POS and call center orders only); the driver
const TYPE_IC: Record<string, string> = { dinein: "table", pickup: "bag", takeaway: "bag", delivery: "scooter" };
function Tile({ o, onOpen, onDriver, onDispatch }: { o: Row; onOpen: () => void; onDriver?: () => void; onDispatch?: () => void }) {
  const lbl = o.editRequest?.status !== "pending" && extraSt(o) || delSt(o) || stOf(o).label;   // no brand or store on the POS: the tablet is one store
  const src = srcName(o), ch = chName(o), mod = o.updatedAt && o.updatedAt !== o.createdAt && tm(o.updatedAt) !== tm(o.createdAt) ? "Modified " + tm(o.updatedAt) : undefined;
  const who = ["pos", "callcenter"].includes(o.channel || "pos") && o.agent ? String(o.agent).replace(/\s*\(auto\)\s*$/i, "") : "";
  const Ln = ({ ic, l, v, sub }: { ic: string; l: string; v: string; sub?: string }) => <View style={{ flexDirection: "row", gap: 10 }} accessibilityLabel={l}>
    <View style={{ width: 18, alignItems: "center", paddingTop: 1 }}><Icon name={ic as any} size={16} color={C.mut2} /></View>
    <View style={{ flex: 1 }}><T size={14} numberOfLines={1}>{v}</T>{sub ? <T size={12} color={C.mut2} numberOfLines={1}>{sub}</T> : null}</View></View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={"Order " + (o.ref || ordRef(o))} onPress={onOpen} style={({ pressed }) => ({ backgroundColor: C.card, borderRadius: 6, borderWidth: 1, borderColor: pressed ? C.pressRing : C.line, padding: 12, gap: 8, shadowColor: "#000000", shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } })}>
    <View style={{ gap: 4, alignItems: "flex-start" }}><T w="s" size={16}>{o.ref || ordRef(o)} <T w="b" size={16} color={C.ink2}>{noOf(o)}</T></T><Pill text={lbl} tone={toneOf(lbl)} /></View>
    <Ln ic={TYPE_IC[o.type] || "bag"} l="Order type" v={TYPE[o.type] || o.type} />
    <Ln ic="user" l="Customer" v={o.customerName || "Guest"} sub={o.phone || undefined} />
    <Ln ic="clock" l="Created" v={tm(o.createdAt)} sub={mod} />
    <Ln ic="device" l="Sales channel" v={ch} sub={src && src.toLowerCase() !== ch.toLowerCase() ? src : undefined} />
    {who ? <Ln ic="headset" l="Created by" v={who} /> : null}
    {o.driverName ? <Ln ic="scooter" l="Driver" v={o.driverName} /> : null}
    {/* a delivery being prepared: pick its driver, then dispatch it */}
    {onDriver ? <View style={{ gap: 8, paddingTop: 4 }}>
      <Btn height={44} label={o.driverName ? "Driver: " + o.driverName : "Assign Driver"} onPress={onDriver} />
      <Btn kind="primary" height={44} label="Dispatch" onPress={onDispatch} /></View> : null}
  </Pressable>;
}

// a delivery being prepared has Assign Driver and Dispatch on its tile; Drivers and + New Order at the top
export function PDBoard({ x: x0, onOpen, onClose, onNew, onDrivers }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; onNew?: () => void; onDrivers?: () => void }) {
  const { write, S } = useStore(), x: Ctx = { ...x0, S }, [pick, setPick] = useState<Row | null>(null);   // the live data: a new order or a dispatch shows at once
  const dispatch = (o: Row) => { const now = new Date().toISOString(); write("orders", o.id, { dispatchedAt: now, updatedAt: now }); note("Order " + ordRef(o) + " dispatched" + (o.driverName ? " with " + o.driverName : "")); };
  const mine = today(x).filter(o => ["pickup", "takeaway", "delivery"].includes(o.type)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  // the call center board's columns, without Drafts: Pending, Active (being prepared or on the way), Done, Declined
  const COLS: [string, string, (o: Row) => boolean][] = [["pending", "Pending", o => o.status === "pending" || o.editRequest?.status === "pending"],
    ["active", "Active", o => o.status === "active" && o.editRequest?.status !== "pending"], ["closed", "Done", o => o.status === "closed"], ["declined", "Declined", o => o.status === "declined"]];
  return <Full><Head title="Pickup & Delivery" onClose={onClose}>
    {onDrivers ? <Btn height={44} label="Drivers" onPress={onDrivers} /> : null}{onNew ? <Btn kind="primary" height={44} label="+ New Order" onPress={onNew} /> : null}</Head>
    <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, padding: 12, gap: 10 }}>
      {COLS.map(([k, t, f]) => { const col = mine.filter(f); return <View key={k} style={{ flex: 1, minWidth: 190, backgroundColor: C.bg2, borderRadius: 6, borderWidth: 1, borderColor: C.line, padding: 12 }}>
        {/* as on the call center board: the column name, its count (blue only for Active), "You don't have … orders" when empty */}
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, marginBottom: 12 }}><T w="s" size={14}>{t}</T>
          <View style={{ minWidth: 24, height: 22, borderRadius: 11, backgroundColor: col.length && k === "active" ? C.brand : C.line, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }}><T w="m" size={12} color={col.length && k === "active" ? "#fff" : C.ink3}>{col.length}</T></View></View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
          {col.length ? col.map(o => { const d = o.type === "delivery" && o.status === "active" && !o.dispatchedAt;
            return <Tile key={o.id} o={o} onOpen={() => onOpen(o)} onDriver={d ? () => setPick(o) : undefined} onDispatch={d ? () => dispatch(o) : undefined} />; }) : <T size={12} color={C.mut2} style={{ textAlign: "center", paddingVertical: 24 }}>You don't have {t.toLowerCase()} orders</T>}
        </ScrollView></View>; })}
    </ScrollView>{pick ? <DriverPick x={x} o={pick} onDone={m => { setPick(null); if (m) note(m); }} /> : null}</Full>;
}

// the table, and "(Merged)" when another table's order was merged into it: Table 1+2 (Merged)
const tblOf = (y: Row, l: Row[] = []) => { const p = [...new Set([...String(y.table || "").split("+"), ...l.filter(z => z.mergedInto === y.id).flatMap(z => String(z.table || "").split("+"))].map(s => s.trim()).filter(Boolean))]; return "Table " + (p.join("+") || y.table) + (p.length > 1 ? " (Merged)" : ""); };
// area: on the register (as the web POS) it opens in the menu's place, the cart stays in view; an order tapped shows in the cart and the list stays open
export function OrdersList({ x: x0, onOpen, onClose, area }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; area?: { left: number; top: number; bottom: number } }) {
  const { S: liveS, reload, sb } = useStore(), x: Ctx = { ...x0, S: liveS };   // the live data: a saved or paid order shows at once
  const mineAll = x.S.orders.filter(o => o.branchId === x.device.branchId && !o.deleted), todayD = bizDate(x);
  // every order by default; the date filter picks one business day or a from–to range. The tablet keeps the last week, older orders come from the server 200 at a time
  const [rng, setRng] = useState<{ from: string; to: string } | null>(null), [pick, setPick] = useState(false);
  const [far, setFar] = useState<Row[]>([]), [more, setMore] = useState(false), [loading, setLoading] = useState(false), [pulling, setPulling] = useState(false);
  const keep = (() => { const d = new Date(todayD + "T12:00:00"); d.setDate(d.getDate() - 6); return d.toISOString().slice(0, 10); })();
  const needFar = !rng || rng.from < keep;
  // only the newest request's answer is shown (a slower, older one that comes in later is dropped)
  const req = useRef(0);
  const load = async (off: number) => { const n = ++req.current; if (!sb || !needFar) { setLoading(false); return; } setLoading(true);
    try { const r = await fetchOrders(sb, x.device.branchId, rng?.from || null, rng?.to || null, off); if (n !== req.current) return; setFar(p => off ? [...p, ...r] : r); setMore(r.length === 200); }
    catch { if (n === req.current) setMore(false); } finally { if (n === req.current) setLoading(false); } };
  useEffect(() => { setFar([]); setMore(false); load(0); }, [rng?.from, rng?.to, !!sb]); // eslint-disable-line react-hooks/exhaustive-deps
  // pull the list down to refresh it
  const refresh = () => { setPulling(true); reload(); if (needFar) load(0); setTimeout(() => setPulling(false), 900); };
  const shift = (n: number) => { if (!rng || rng.from !== rng.to) return; const d = new Date(rng.from + "T12:00:00"); d.setDate(d.getDate() + n); const v = d.toISOString().slice(0, 10); if (v <= todayD) setRng({ from: v, to: v }); };
  const dmy = (d: string) => d.split("-").reverse().join("-");
  const dayLbl = !rng ? "All dates" : rng.from === rng.to ? (rng.from === todayD ? "Today · " : "") + dmy(rng.from) : dmy(rng.from) + " → " + dmy(rng.to);
  const ids = new Set(mineAll.map(o => o.id)), pool = [...mineAll, ...far.filter(o => o.branchId === x.device.branchId && !o.deleted && !ids.has(o.id))];
  const inRng = (o: Row) => { if (!rng) return true; const d = bizDate(x, o.createdAt); return (d >= rng.from && d <= rng.to) || (rng.to >= todayD && ["pending", "active"].includes(o.status)); };
  const all = pool.filter(inRng).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  // the same tabs as the back office Orders page: All, Today, Draft, Pending, Active, Dispatched, Ahead, API
  const API = ["online", "web", "marketplace", "api"], sched = (o: any) => !!o.scheduledAt && ["draft", "pending", "active"].includes(o.status);
  const TABS: [string, string, (o: Row) => boolean][] = [["all", "ALL", () => true], ["today", "TODAY", o => bizDate(x, o.createdAt) === todayD], ["draft", "DRAFT", o => o.status === "draft"],
    ["pending", "PENDING", o => o.status === "pending" || o.editRequest?.status === "pending"], ["active", "ACTIVE", o => o.status === "active"], ["dispatched", "DISPATCHED", o => o.status === "active" && !!o.dispatchedAt],
    ["ahead", "AHEAD", sched], ["api", "API", o => API.includes(o.channel)]];
  // orders waiting to be accepted come first
  const [tab, setTab] = useState(() => mineAll.some(o => o.status === "pending" || o.editRequest?.status === "pending") ? "pending" : "all"), [q, setQ] = useState(""), s = q.trim().toLowerCase();
  // Filters: order type and channel (any ticked one matches; none ticked = all)
  const [types, setTypes] = useState<string[]>([]), [chans, setChans] = useState<string[]>([]), [fOpen, setFOpen] = useState(false);
  const TYP: [string, string, (o: Row) => boolean][] = [["dinein", "In Store", o => o.type === "dinein"], ["pickup", "Pickup", o => o.type === "pickup" || o.type === "takeaway"], ["delivery", "Delivery", o => o.type === "delivery"]];
  const CHN: [string, string, (o: Row) => boolean][] = [["pos", "POS", o => !o.channel || o.channel === "pos"], ["callcenter", "Call Center", o => o.channel === "callcenter"], ["api", "API", o => API.includes(o.channel)]];
  const fPass = (o: Row, ty = types, ch = chans) => (!ty.length || TYP.some(t => ty.includes(t[0]) && t[2](o))) && (!ch.length || CHN.some(c => ch.includes(c[0]) && c[2](o)));
  const nOn = types.length + chans.length;
  const list = all.filter(TABS.find(t => t[0] === tab)![2]).filter(o => fPass(o)).filter(o => !s || [ordRef(o), o.ref, o.customerName, o.phone, o.table, o.invoiceNo].some(v => String(v || "").toLowerCase().includes(s)));
  const n = (k: string) => all.filter(o => fPass(o)).filter(TABS.find(z => z[0] === k)![2]).length;
  // the whole screen is the list; tapping an order opens it in the cart
  const COLS: [string, number, "left" | "right"][] = [["Reference", 1, "left"], ["Type", 1.15, "left"], ["Channel", 1, "left"], ["Customer / Table", 1.4, "left"], ["Status", 1, "right"]];
  const one = !!rng && rng.from === rng.to;
  const navBtn = (lbl: string, d: number, off: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={d < 0 ? "Day before" : "Day after"} disabled={off} onPress={() => shift(d)}
    style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.bg : C.surface })}><T w="s" size={20} color={off ? C.mut2 : C.ink2}>{lbl}</T></Pressable>;
  const body = <><Head title="Orders" onClose={onClose} />
    {pick ? <DateFilter rng={rng} today={todayD} count={d => mineAll.filter(o => bizDate(x, o.createdAt) === d).length} onPick={r => { setRng(r); setPick(false); }} onClose={() => setPick(false)} /> : null}
    <View style={{ flex: 1, margin: 14, backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: "hidden" }}>
      {/* the search with Filters and the date beside it */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingTop: 14 }}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, height: 46, paddingHorizontal: 12, borderRadius: R.sm, borderWidth: 1, borderColor: C.field }}>
          <Icon name="search" size={18} color={C.mut} /><TextInput value={q} onChangeText={setQ} placeholder="Search reference, number, check, customer, table" placeholderTextColor={C.mut2} accessibilityLabel="Search orders" style={{ flex: 1, fontFamily: F.r, fontSize: 15, color: C.ink, height: 44 }} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Filters" onPress={() => setFOpen(true)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 46, paddingHorizontal: 16, borderRadius: R.sm, borderWidth: 1, borderColor: nOn ? C.brand : C.field, backgroundColor: pressed || nOn ? C.brand50 : C.surface })}>
          <Icon name="filter" size={18} color={nOn ? C.brand : C.ink2} /><T w="s" size={15} color={nOn ? C.brand : C.ink}>Filters{nOn ? " · " + nOn : ""}</T></Pressable>
        {/* the date: ‹ the day › in one box; the day opens the calendar */}
        <View style={{ flexDirection: "row", alignItems: "center", height: 46, borderRadius: R.sm, borderWidth: 1, borderColor: C.field, overflow: "hidden" }}>
          {one ? navBtn("‹", -1, false) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Date filter" onPress={() => setPick(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 14, borderLeftWidth: one ? 1 : 0, borderRightWidth: one ? 1 : 0, borderColor: C.line, backgroundColor: pressed ? C.bg : C.surface })}>
            <Icon name="cal" size={18} color={C.brand600} /><T w="m" size={15}>{dayLbl}</T></Pressable>
          {one ? navBtn("›", 1, rng!.to >= todayD) : null}</View>
        {rng ? <Btn kind="ghost" height={46} label="All dates" onPress={() => setRng(null)} /> : null}
      </View>
      {/* the status tabs, each with its count */}
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 14, paddingVertical: 12 }}>{TABS.map(([k, t]) => { const on = tab === k, c = n(k);
        return <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(k)} style={{ flex: 1, height: 46, borderRadius: R.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: on ? C.surface : C.grayBg, borderWidth: on ? 1 : 0, borderColor: C.field }}>
          <T w="s" size={13} color={on ? C.ink : C.ink2} numberOfLines={1}>{t}</T>{c ? <T size={12} color={C.mut}>{c}</T> : null}</Pressable>; })}</View>
      <View style={{ flexDirection: "row", paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.bg }}>
        {COLS.map(([h, f, al]) => <T key={h} size={12} w="m" color={C.mut} style={{ flex: f, textAlign: al }}>{h}</T>)}</View>
      <ScrollView showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} progressBackgroundColor={C.card} />}>{list.length ? list.map(y => { const st = ordSt(y);
        return <Pressable key={y.id} accessibilityRole="button" accessibilityLabel={"Open order " + ordRef(y)} onPress={() => onOpen(y)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 18, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line2, backgroundColor: pressed ? C.brand50 : C.surface })}>
          <View style={{ flex: 1 }}><T w="s" size={14} numberOfLines={1}>{y.ref || "—"}</T><T size={12} color={C.mut}>{"Check " + (y.invoiceNo ? String(y.invoiceNo).padStart(6, "0") : "-")}</T></View>
          <View style={{ flex: 1.15 }}><T w="s" size={14} numberOfLines={1}>{TYPE[y.type] || y.type} <T w="b" size={14} color={C.ink2}>{noOf(y)}</T></T><T size={12} color={C.mut}>{tm(y.createdAt)}</T></View>
          <View style={{ flex: 1 }}><T w="s" size={14} numberOfLines={1}>{chName(y)}</T><T size={12} color={C.mut} numberOfLines={1}>{srcName(y) || "—"}</T></View>
          <View style={{ flex: 1.4 }}><T w="s" size={14} numberOfLines={1}>{y.customerName || (y.table ? tblOf(y, pool) : "—")}</T><T size={12} color={C.mut} numberOfLines={1}>{y.phone || "—"}</T></View>
          <View style={{ flex: 1, alignItems: "flex-end", gap: 3 }}><Pill text={st.label} tone={st.tone} /><T w="m" size={14} color={C.ink2}>{money(x.S, y.total)}</T></View></Pressable>; })
        : <T color={C.mut} style={{ textAlign: "center", padding: 40 }}>{loading ? "Loading orders…" : !all.length ? "No orders for these dates." : "No orders here."}</T>}
        {more ? <View style={{ alignItems: "center", padding: 16 }}><Btn height={44} label={loading ? "Loading…" : "Load older orders"} disabled={loading} onPress={() => load(far.length)} /></View> : null}</ScrollView>
    </View>
    {fOpen ? <FilterPanel typ={TYP} chn={CHN} init={{ types, chans }} count={(ty, ch) => all.filter(TABS.find(t => t[0] === tab)![2]).filter(o => fPass(o, ty, ch)).length}
      onApply={r => { setTypes(r.types); setChans(r.chans); setFOpen(false); }} onClose={() => setFOpen(false)} /> : null}</>;
  return area ? <View style={{ position: "absolute", left: area.left, top: area.top, right: 0, bottom: area.bottom, backgroundColor: C.bg, zIndex: 20 }}>{body}</View> : <Full>{body}</Full>;
}

// the Filters side panel: order type and channel; Clear filters · Show N orders
type F3 = [string, string, (o: Row) => boolean][];
function FilterPanel({ typ, chn, init, count, onApply, onClose }: { typ: F3; chn: F3; init: { types: string[]; chans: string[] };
  count: (ty: string[], ch: string[]) => number; onApply: (r: { types: string[]; chans: string[] }) => void; onClose: () => void }) {
  const [ty, setTy] = useState(init.types), [ch, setCh] = useState(init.chans), n = count(ty, ch);
  const tog = (l: string[], k: string) => (l.includes(k) ? l.filter(y => y !== k) : [...l, k]);
  const Chip = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) =>
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ height: 42, paddingHorizontal: 14, borderRadius: R.sm, borderWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.field, backgroundColor: on ? C.brand50 : C.surface, flexDirection: "row", alignItems: "center", gap: 6 }}>
      <T w="m" size={14} color={on ? C.brand : C.ink}>{label}</T></Pressable>;
  const Sec = ({ t, children }: { t: string; children: React.ReactNode }) => <View style={{ paddingHorizontal: 18, paddingVertical: 14, gap: 10, borderBottomWidth: 1, borderColor: C.line2 }}>
    <T w="s" size={14}>{t}</T><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View></View>;
  return (
    <Pressable accessibilityLabel="Close filters" onPress={onClose} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrim2, zIndex: 30 }}>
      <Pressable onPress={() => {}} style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 440, backgroundColor: C.card, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 30, elevation: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 18, height: 68, borderBottomWidth: 1, borderColor: C.line }}>
          <T w="s" size={19} style={{ flex: 1 }}>Filters</T>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: R.sm, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.bg : C.surface })}><Icon name="x" size={20} /></Pressable>
        </View>
        <ScrollView style={{ flex: 1 }}>
          <Sec t="Order type">{typ.map(([k, l]) => <Chip key={k} on={ty.includes(k)} label={l} onPress={() => setTy(v => tog(v, k))} />)}</Sec>
          <Sec t="Channel">{chn.map(([k, l]) => <Chip key={k} on={ch.includes(k)} label={l} onPress={() => setCh(v => tog(v, k))} />)}</Sec>
        </ScrollView>
        <View style={{ flexDirection: "row", gap: 10, padding: 16, borderTopWidth: 1, borderColor: C.line }}>
          <Btn height={52} style={{ flex: 1 }} label="Clear filters" disabled={!ty.length && !ch.length} onPress={() => { setTy([]); setCh([]); }} />
          <Btn kind="primary" height={52} style={{ flex: 2 }} label={"Show " + n + (n === 1 ? " order" : " orders")} onPress={() => onApply({ types: ty, chans: ch })} />
        </View>
      </Pressable>
    </Pressable>
  );
}

// the date filter: all dates, one business day, or a from–to range on a month calendar; days with orders on the tablet show their count
function DateFilter({ rng, today, count, onPick, onClose }: { rng: { from: string; to: string } | null; today: string; count: (d: string) => number; onPick: (r: { from: string; to: string } | null) => void; onClose: () => void }) {
  const [mode, setMode] = useState<"day" | "range">(rng && rng.from !== rng.to ? "range" : "day"), [a, setA] = useState<string | null>(rng?.from || null), [b, setB] = useState<string | null>(rng && rng.from !== rng.to ? rng.to : null);
  const [m, setM] = useState((rng?.from || today).slice(0, 7));   // "yyyy-mm"
  const [y, mo] = m.split("-").map(Number), first = new Date(y, mo - 1, 1), n = new Date(y, mo, 0).getDate(), lead = (first.getDay() + 6) % 7;   // weeks start on Monday
  const iso = (d: number) => `${m}-${String(d).padStart(2, "0")}`, step = (k: number) => { const t = new Date(y, mo - 1 + k, 1); setM(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`); };
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i + 1)]; while (cells.length % 7) cells.push(null);
  const tap = (v: string) => { if (mode === "day") return onPick({ from: v, to: v }); if (!a || b) { setA(v); setB(null); } else if (v < a) { setB(a); setA(v); } else setB(v); };
  const dmy = (d: string) => d.split("-").reverse().join("-"), W = 50;
  return <Sheet title="Date filter" width={7 * W + 40} onClose={onClose} footer={<><Btn height={44} label="All dates" onPress={() => onPick(null)} /><Btn height={44} label="Today" onPress={() => onPick({ from: today, to: today })} /><View style={{ flex: 1 }} />
      {mode === "range" ? <Btn kind="primary" height={44} label="Apply" disabled={!a} onPress={() => onPick({ from: a!, to: b || a! })} /> : <Btn height={44} label="Close" onPress={onClose} />}</>}>
    <View style={{ flexDirection: "row", backgroundColor: C.grayBg, borderRadius: R.md, padding: 4, gap: 2, marginBottom: 10 }}>{([["day", "Business date"], ["range", "From – To"]] as const).map(([k, t]) =>
      <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: mode === k }} onPress={() => setMode(k)} style={{ flex: 1, height: 38, borderRadius: R.sm, alignItems: "center", justifyContent: "center", backgroundColor: mode === k ? C.surface : "transparent", borderWidth: mode === k ? 1 : 0, borderColor: C.line }}>
        <T w="m" size={14} color={mode === k ? C.ink : C.mut}>{t}</T></Pressable>)}</View>
    {mode === "range" ? <T size={13} color={C.mut} style={{ marginBottom: 8, textAlign: "center" }}>{!a ? "Tap the first day" : !b ? "From " + dmy(a) + " · tap the last day" : dmy(a) + " → " + dmy(b)}</T> : null}
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 10 }}>
      <Btn height={40} label="‹" style={{ width: 44 }} onPress={() => step(-1)} />
      <T w="s" size={16} style={{ flex: 1, textAlign: "center" }}>{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</T>
      <Btn height={40} label="›" style={{ width: 44 }} disabled={m >= today.slice(0, 7)} onPress={() => step(1)} /></View>
    <View style={{ flexDirection: "row" }}>{["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map(d => <T key={d} size={12} w="m" color={C.mut} style={{ width: W, textAlign: "center", marginBottom: 6 }}>{d}</T>)}</View>
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>{cells.map((d, i) => { if (!d) return <View key={i} style={{ width: W, height: W }} />;
      const v = iso(d), end = mode === "day" ? !!rng && rng.from === rng.to && v === rng.from : v === a || v === b, mid = mode === "range" && !!a && !!b && v > a && v < b, fut = v > today, c = fut ? 0 : count(v);
      return <Pressable key={i} disabled={fut} accessibilityRole="button" accessibilityLabel={v} onPress={() => tap(v)} style={({ pressed }) => ({ width: W, height: W, alignItems: "center", justifyContent: "center", borderRadius: mid ? 0 : R.md, backgroundColor: end ? C.brand : mid ? C.brand50 : pressed ? C.brand50 : "transparent", borderWidth: v === today && !end ? 1 : 0, borderColor: C.brand, opacity: fut ? 0.35 : 1 })}>
        <T w={end || c ? "s" : "r"} size={15} color={end ? "#fff" : C.ink}>{d}</T>
        {c ? <T size={10} color={end ? "#fff" : C.brand}>{c}</T> : null}</Pressable>; })}</View>
  </Sheet>;
}
