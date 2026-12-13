// Tables (pos.html openTables): the store's tables by section (Manage → Store → Sections & Tables), free or occupied
// with the open order's amount and time. A free table starts an In Store order on it; an occupied one opens its order. Hold one to move it.
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useStore } from "../lib/store";
import { money, orderCharges, orderDisc, orderFields, totals, type Ctx } from "../lib/pos";
import { printerHas, printJob } from "../lib/print";
import type { Row } from "../lib/db";
import { C, R, isDark } from "../lib/theme";
import { Btn, T } from "./kit";
import { Full, Head } from "./Boards";
import { Icon } from "./Icon";

export const tblParts = (n: any) => String(n || "").split("+").map(x => x.trim()).filter(Boolean);   // merged tables are saved as "3+4"
export const tblLbl = (n: any) => { const l = tblParts(n); if (!l.length) return String(n || ""); return l.every(x => /^\d+$/.test(x)) ? (l.length > 1 ? "Tables " : "Table ") + l.join(" + ") : l.join(" + "); };

// a table's colour shows how long it has been open
// (dark: the web POS's x-500/10 tints over gray-950 and x-400 text; the borders stay)
const AGE_L = [{ l: "Free", bg: "#fff", bd: "#E5E7EB", tx: "#374151" }, { l: "Under 15 min", bg: "#ECFDF3", bd: "#32D583", tx: "#027A48" }, { l: "15 – 30 min", bg: "#FFFAEB", bd: "#FDB022", tx: "#B54708" },
  { l: "30 min – 1 hour", bg: "#FFF6ED", bd: "#FB6514", tx: "#C4320A" }, { l: "Over 1 hour", bg: "#FEF3F2", bd: "#F04438", tx: "#B42318" }], MERGED_L = { l: "Merged", bg: "#F2F7FC", bd: "#7A5AF8", tx: "#5925DC" };
const AGE_D = [{ l: "Free", bg: "#030712", bd: "#1F2937", tx: "#D1D5DB" }, { l: "Under 15 min", bg: "#04191D", bd: "#32D583", tx: "#34D399" }, { l: "15 – 30 min", bg: "#1B1611", bd: "#FDB022", tx: "#FBBF24" },
  { l: "30 min – 1 hour", bg: "#1C1212", bd: "#FB6514", tx: "#FB923C" }, { l: "Over 1 hour", bg: "#1B0D17", bd: "#F04438", tx: "#F87171" }], MERGED_D = { l: "Merged", bg: "#111029", bd: "#7A5AF8", tx: "#A78BFA" };
export function TablesDialog({ x: x0, onFree, onOpen, onClose }: { x: Ctx; onFree: (name: string) => void; onOpen: (o: Row) => void; onClose: () => void }) {
  // the live data (the window was opened with a snapshot): a move or merge shows at once
  const AGE = isDark() ? AGE_D : AGE_L, MERGED = isDark() ? MERGED_D : MERGED_L;
  const { write, S } = useStore(), x: Ctx = { ...x0, S }, [tm, setTm] = useState<{ mode: "move" | "merge"; from?: string } | null>(null), [msg, setMsg] = useState(""), [confirm, setConfirm] = useState<string | null>(null);
  const cfg = ((x.S.settings.find(s => s.id === "tables") || {}) as any)[x.device.branchId] || [];
  const open = x.S.orders.filter(o => o.branchId === x.device.branchId && ["active", "pending"].includes(o.status) && o.type === "dinein" && String(o.table || "").trim());
  const known = new Set(cfg.map((t: any) => String(t.name).trim()));
  const all: { name: string; section?: string }[] = [...cfg.filter((t: any) => String(t?.name || "").trim()).map((t: any) => ({ ...t, name: String(t.name).trim() })),
    ...[...new Set(open.flatMap(o => tblParts(o.table)))].filter(k => !known.has(k)).map(k => ({ name: k, section: "Other" }))];
  const orders = (k: string) => open.filter(o => tblParts(o.table).includes(k)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const secs = [...new Set(all.map(t => t.section || ""))];
  // Change Table: an occupied table moves to a free one. Merge Tables: the first table's orders join the second's order, and the first becomes free.
  const pick = (k: string) => {
    const busy = orders(k).length; setMsg("");
    if (!tm!.from) { if (!busy) return setMsg("Pick a table with an open order"); return setTm({ ...tm!, from: k }); }
    if (k === tm!.from) return setTm({ mode: tm!.mode });
    if (tm!.mode === "move") { if (busy) return setMsg("Pick a free table"); return setConfirm(k); }
    if (!busy) return setMsg("Pick a table with an open order");
    const dst = orders(k)[0]; if (!orders(tm!.from).some(o => o.id !== dst.id)) return setMsg("These tables are already on one order");
    setConfirm(k);
  };
  const run = (k: string) => { const from = tm!.from!, now = new Date().toISOString();
    if (tm!.mode === "move") orders(from).forEach(o => write("orders", o.id, { table: tblParts(o.table).map(y => (y === from ? k : y)).join("+"), updatedAt: now }));
    else { const dst = orders(k)[0], srcs = orders(from).filter(o => o.id !== dst.id), items = [...(dst.items || []), ...srcs.flatMap(o => o.items || [])];
      // worked out again with the order's own discount (as it was picked: an amount stays an amount, saved ones follow the items) and its own charges
      const y: Ctx = { ...x, otype: "dinein" }, d = orderDisc(dst), t = totals(y, items, d, (dst.charges || []).map((c: any) => c.id), Object.fromEntries((dst.charges || []).filter((c: any) => c.type === "open").map((c: any) => [c.id, +c.amount])), 0, orderCharges(dst));
      // the merged table becomes free: the order keeps only its own table
      const f: any = orderFields(y, items, t, { table: String(dst.table || k), guests: [dst, ...srcs].reduce((a, o) => a + (+o.guests || 0), 0), disc: d, receiptNotes: dst.receiptNotes, notes: dst.notes }); delete f.customerName; delete f.phone; delete f.address;
      write("orders", dst.id, { ...f, updatedAt: now });
      // the other order is kept as "Merged" (its reference and number stay, $0, out of sales and reports) and points to this one; it never gets a check number
      srcs.forEach(o => write("orders", o.id, { status: "merged", mergedInto: dst.id, mergedAt: now, total: 0, subtotal: 0, tax: 0, chargesTotal: 0, updatedAt: now }));
      // a slip for the kitchen printers that make these items: where the food goes now
      const moved = srcs.flatMap(o => o.items || []), hm = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
      const slip = ["*** TABLES MERGED ***", `${tblLbl(from)} -> ${tblLbl(k)}`, `Order ${srcs.map(o => o.ref || o.no || "").filter(Boolean).join(", ")} -> ${dst.ref || dst.no || ""}`, hm, "",
        `Serve on ${tblLbl(k)}:`, ...moved.map((i: any) => `${+i.qty || 1} x ${i.name}`)].join("\n");
      printJob(x.device, "kitchen", pr => (moved.some((i: any) => printerHas(x.S, pr, i)) ? slip : null)).catch(() => {}); }
    setMsg(tm!.mode === "move" ? `${tblLbl(from)} moved to ${tblLbl(k)}` : `${tblLbl(from)} merged into ${tblLbl(k)}`); setTm(null); setConfirm(null); };
  const mins = (t: string) => Math.max(0, Math.round((Date.now() - +new Date(t)) / 60000)), dur = (m: number) => m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min";
  const [sec, setSec] = useState("");
  const busyN = all.filter(t => orders(t.name).length).length;
  const [, tick] = useState(0); useEffect(() => { const h = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(h); }, []);   // colours follow the clock
  // a free table starts an order on it, an occupied one opens its order in the cart
  const tap = (k: string) => { if (tm) return pick(k); const os = orders(k), own = os.filter(o => tblParts(o.table)[0] === k); if (!os.length) return onFree(k); onOpen(own[0] || os[0]); };
  const hold = (k: string) => { if (tm) return; if (orders(k).length) { setMsg(""); setTm({ mode: "move", from: k }); } };   // holding an occupied table starts moving it
  const shown = all.filter(t => !sec || (t.section || "") === sec);
  return (
    <Full><Head title={!tm ? "Tables" : tm.mode === "move" ? (tm.from ? `Move ${tblLbl(tm.from)} to a free table` : "Pick the table to move") : (tm.from ? `Merge ${tblLbl(tm.from)} into another table` : "Pick the first table to merge")} onClose={onClose}>
      <Btn kind={tm?.mode === "move" ? "primary" : "outline"} height={44} label={tm?.mode === "move" ? "Cancel" : "Change table"} disabled={tm?.mode !== "move" && !busyN} onPress={() => { setMsg(""); setConfirm(null); setTm(tm?.mode === "move" ? null : { mode: "move" }); }} />
      <Btn kind={tm?.mode === "merge" ? "primary" : "outline"} height={44} label={tm?.mode === "merge" ? "Cancel" : "Merge"} disabled={tm?.mode !== "merge" && open.length < 2} onPress={() => { setMsg(""); setConfirm(null); setTm(tm?.mode === "merge" ? null : { mode: "merge" }); }} /></Head>
      {msg || confirm ? <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 14, marginTop: 12, padding: 12, borderRadius: R.md, backgroundColor: confirm ? C.brand50 : C.card, borderWidth: 1, borderColor: confirm ? C.brand : C.line }}>
        <T w="m" style={{ flex: 1 }}>{confirm ? (tm!.mode === "move" ? `Move ${tblLbl(tm!.from)} to ${tblLbl(confirm)}?` : `Merge ${tblLbl(tm!.from)} into ${tblLbl(confirm)}? Its items move to ${tblLbl(confirm)} and ${tblLbl(tm!.from)} becomes free.`) : msg}</T>
        {confirm ? <><Btn label="Cancel" height={42} onPress={() => setConfirm(null)} /><Btn kind="primary" height={42} label={tm!.mode === "move" ? "Move" : "Merge"} onPress={() => run(confirm)} /></> : null}</View> : null}
      <View style={{ flex: 1, flexDirection: "row", padding: 14, gap: 14 }}>
        {/* the floor */}
        <View style={{ flex: 1 }}>
          {secs.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginBottom: 12 }} contentContainerStyle={{ gap: 8 }}>
            {["", ...secs].map(k => { const l = all.filter(t => !k || (t.section || "") === k); return <Btn key={k || "all"} kind={sec === k ? "primary" : "outline"} height={40} label={`${k || "All"} ${l.filter(t => orders(t.name).length).length}/${l.length}`} onPress={() => setSec(k)} />; })}</ScrollView> : null}
          {!all.length ? <T color={C.mut}>No tables set up for this store yet. Add them in the back office under Manage → Stores → the store → Sections & Tables.</T> :
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingBottom: 10 }}>{shown.map(t => { const os = orders(t.name), own = os.filter(o => tblParts(o.table)[0] === t.name), m = os[0] ? mins(os[0].createdAt) : 0;
            const busy = os.length > 0, merged = busy && !own.length, long = busy && m >= 60, on = tm?.from === t.name;
            const age = !busy ? AGE[0] : merged ? MERGED : AGE[m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4], bg = age.bg, bd = on ? C.brand : age.bd;
            return (
              <Pressable key={t.name} accessibilityRole="button" accessibilityLabel={tblLbl(t.name) + (busy ? ", occupied" : ", free")} onPress={() => tap(t.name)} onLongPress={() => hold(t.name)} delayLongPress={400}
                style={{ width: 150, height: 118, borderRadius: R.lg, borderWidth: on ? 3 : 1.5, borderColor: bd, backgroundColor: bg, padding: 12, justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><T w="s" size={17}>{tblLbl(t.name)}</T>{busy && +(own[0] || os[0]).guests ? <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}><Icon name="user" size={14} color={C.ink2} /><T size={12} color={C.ink2}>{+(own[0] || os[0]).guests}</T></View> : null}</View>
                {!busy ? <T size={13} color={C.ok}>Free</T> : merged ? <>
                  <T w="s">{money(x.S, os.reduce((a, o) => a + (+o.total || 0), 0))}</T>
                  <T w="s" size={12} color={C.violet}>Merged with {tblLbl(tblParts(os[0].table)[0])}</T>
                  <T size={11} color={C.ink2}>#{os[0].no || "—"} · {dur(m)}</T></> : <>
                  <T w="s">{money(x.S, own.reduce((a, o) => a + (+o.total || 0), 0))}</T>
                  <T size={12} color={long ? C.bad : age.tx}>#{own[0].no || "—"}{own.length > 1 ? ` +${own.length - 1}` : ""} · {dur(m)}</T>
                  {tblParts(own[0].table).length > 1 ? <T size={11} color={C.violet}>With {tblParts(own[0].table).filter(y => y !== t.name).map(y => tblLbl(y)).join(", ")}</T> : null}</>}
              </Pressable>); })}</ScrollView>}
          <View style={{ flexDirection: "row", gap: 16, paddingTop: 8, flexWrap: "wrap" }}>{[...AGE, MERGED].map(a =>
            <View key={a.l} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: a.bg, borderWidth: 1.5, borderColor: a.bd }} /><T size={12} color={C.ink2}>{a.l}</T></View>)}
</View>
        </View>
      </View>
    </Full>
  );
}
