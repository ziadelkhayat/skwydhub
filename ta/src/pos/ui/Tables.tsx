"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Tables (pos.html openTables): the store's tables by section (Manage → Store → Sections & Tables), free or occupied
// with the open order's amount and time. A free table starts an In Store order on it; an occupied one opens its order. Hold one to move it.
import { RiUserLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { cx } from "@/components/tremor/utils";
import { useEffect, useState } from "react";
import type { Row } from "../lib/db";
import { money, orderCharges, orderDisc, orderFields, totals, type Ctx } from "../lib/pos";
import { printerHas, printJob } from "../lib/print";
import { useStore } from "../lib/store-lib";
import { useHold } from "./hold";
import { Panel } from "./Touch";
import { freeTx, tblLbl, tblLblEn, tblParts } from "./tables-lib";
import { ltr, t as tr } from "@/lib/i18n";
import { BookingsList } from "./Bookings";
import { WaitList } from "./Waitlist";
import { waiting } from "../lib/waitlist";
import { resTime, resTz, upcoming } from "../lib/reservations";

// a table's colour (the dot by its name, and its text) shows how long it has been open
const AGE = [{ l: "Free", c: "bg-blue-200 dark:bg-blue-500/40", t: "text-emerald-700 dark:text-emerald-400" }, { l: "Under 15 min", c: "bg-emerald-500", t: "text-emerald-700 dark:text-emerald-400" },
  { l: "15 – 30 min", c: "bg-amber-500", t: "text-amber-700 dark:text-amber-400" }, { l: "30 min – 1 hour", c: "bg-orange-500", t: "text-orange-700 dark:text-orange-400" },
  { l: "Over 1 hour", c: "bg-red-500", t: "text-red-700 dark:text-red-400" }], MERGED = { l: "Merged", c: "bg-violet-500", t: "text-violet-700 dark:text-violet-400" };
// onSeat: a booking arrives (at its own tables, or the free one picked for it)
export function TablesDialog({ x: x0, onFree, onOpen, onSeat, onClose, area }: { x: Ctx; onFree: (name: string) => void; onOpen: (o: Row) => void; onSeat: (r: Row, table?: string) => void; onClose: () => void; area: { cartW: string } }) {
  // the live data (the window was opened with a snapshot): a move or merge shows at once
  const { write, S } = useStore(), x: Ctx = { ...x0, S }, [tm, setTm] = useState<{ mode: "move" | "merge"; from?: string } | null>(null), [msg, setMsg] = useState(""), [confirm, setConfirm] = useState<string | null>(null);
  const press = useHold();
  // reservations: the list (Reservations), or a booking with no table waiting for one to be picked
  const [view, setView] = useState<"tables" | "res" | "wait">("tables"), [seatFor, setSeatFor] = useState<Row | null>(null), tz = resTz(S);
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
    if (!tm!.from) { if (!busy) return setMsg(tr("Pick a table with an open order")); return setTm({ ...tm!, from: k }); }
    if (k === tm!.from) return setTm({ mode: tm!.mode });
    if (tm!.mode === "move") { if (busy) return setMsg(tr("Pick a free table")); return setConfirm(k); }
    if (!busy) return setMsg(tr("Pick a table with an open order"));
    const dst = orders(k)[0]; if (!orders(tm!.from).some(o => o.id !== dst.id)) return setMsg(tr("These tables are already on one order"));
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
      const slip = ["*** TABLES MERGED ***", `${tblLblEn(from)} -> ${tblLblEn(k)}`, `Order ${srcs.map(o => o.ref || o.no || "").filter(Boolean).join(", ")} -> ${dst.ref || dst.no || ""}`, hm, "",
        `Serve on ${tblLblEn(k)}:`, ...moved.map((i: any) => `${+i.qty || 1} x ${i.name}`)].join("\n");
      printJob(x.device, "kitchen", pr => (moved.some((i: any) => printerHas(x.S, pr, i)) ? slip : null)).catch(() => {}); }
    setMsg(tr(tm!.mode === "move" ? "{a} moved to {b}" : "{a} merged into {b}", { a: tblLbl(from), b: tblLbl(k) })); setTm(null); setConfirm(null); };
  const mins = (t: string) => Math.max(0, Math.round((Date.now() - +new Date(t)) / 60000)), dur = (m: number) => m < 60 ? tr("{n} min", { n: m }) : tr("{h} h {m} min", { h: Math.floor(m / 60), m: m % 60 });
  const [sec, setSec] = useState("");
  const busyN = all.filter(t => orders(t.name).length).length;
  const [, tick] = useState(0); useEffect(() => { const h = setInterval(() => tick(n => n + 1), 30000); return () => clearInterval(h); }, []);   // colours follow the clock
  // the next booking on each table (from an hour ago to 3 hours on), and how many are still to come today and tomorrow
  const books = upcoming(S.reservations, x.device.branchId, Date.now(), 3 * 60, 60), nextOf = (k: string) => books.find(r => (r.tables || []).includes(k));
  const resN = upcoming(S.reservations, x.device.branchId, Date.now(), 2 * 24 * 60, 3 * 60).length, waitN = waiting(S.reservations, x.device.branchId).length;
  const tap = (k: string) => { if (seatFor) { if (orders(k).length) return setMsg(tr("Pick a free table")); const r = seatFor; setSeatFor(null); return onSeat(r, k); }
    if (tm) return pick(k); const os = orders(k), own = os.filter(o => tblParts(o.table)[0] === k); if (!os.length) return onFree(k); onOpen(own[0] || os[0]); };
  const hold = (k: string) => { if (tm) return; if (orders(k).length) { setMsg(""); setTm({ mode: "move", from: k }); } };
  const shown = all.filter(t => !sec || (t.section || "") === sec);
  return (
    // opens in the menu's place like Discount: the cart stays on the left
    <Panel area={area} onClose={onClose} className="flex flex-col p-0" title={seatFor ? (seatFor.customerName || seatFor.phone ? tr("Pick a table for {name} ({n})", { name: seatFor.customerName || ltr(seatFor.phone), n: seatFor.party }) : tr("Pick a table for the guests ({n})", { n: seatFor.party })) : view === "res" ? tr("Reservations") : view === "wait" ? tr("Waitlist") : !tm ? tr("Tables") : tm.mode === "move" ? (tm.from ? tr("Move {t} to a free table", { t: tblLbl(tm.from) }) : tr("Pick the table to move")) : (tm.from ? tr("Merge {t} into another table", { t: tblLbl(tm.from) }) : tr("Pick the first table to merge"))}
      action={seatFor ? <Button variant="secondary" onClick={() => { setSeatFor(null); setMsg(""); }} className="h-12 shrink-0 px-6 text-base">{tr("Cancel")}</Button> : view !== "tables" ? <Button variant="secondary" onClick={() => { setMsg(""); setView("tables"); }} className="h-12 shrink-0 px-6 text-base">{tr("Tables")}</Button> : <>
        <Button variant={waitN ? "primary" : "secondary"} disabled={!!tm} onClick={() => { setMsg(""); setView("wait"); }} className="h-12 shrink-0 gap-2 px-6 text-base">{tr("Waitlist")}{waitN ? ` (${waitN})` : ""}</Button>
        <Button variant="secondary" disabled={!!tm} onClick={() => { setMsg(""); setView("res"); }} className="h-12 shrink-0 gap-2 px-6 text-base">{tr("Reservations")}{resN ? ` (${resN})` : ""}</Button>
        <Button variant={tm?.mode === "move" ? "primary" : "secondary"} disabled={tm?.mode !== "move" && !busyN} onClick={() => { setMsg(""); setConfirm(null); setTm(tm?.mode === "move" ? null : { mode: "move" }); }} className="h-12 shrink-0 gap-2 px-6 text-base">{tr(tm?.mode === "move" ? "Cancel" : "Change table")}</Button>
        <Button variant={tm?.mode === "merge" ? "primary" : "secondary"} disabled={tm?.mode !== "merge" && open.length < 2} onClick={() => { setMsg(""); setConfirm(null); setTm(tm?.mode === "merge" ? null : { mode: "merge" }); }} className="h-12 shrink-0 gap-2 px-6 text-base">{tr(tm?.mode === "merge" ? "Cancel" : "Merge")}</Button></>}>
      {msg || confirm ? <Callout className="mx-4 mt-3 text-base" variant={confirm ? "default" : "neutral"} title={confirm ? tr(tm!.mode === "move" ? "Move {a} to {b}?" : "Merge {a} into {b}?", { a: tblLbl(tm!.from), b: tblLbl(confirm) }) : msg}>
        {confirm ? <>{tm!.mode === "merge" ? <p>{tr("Its items move to {b} and {a} becomes free.", { a: tblLbl(tm!.from), b: tblLbl(confirm) })}</p> : null}
          <div className="mt-3 flex gap-2.5 [&>button]:h-14 [&>button]:rounded-md [&>button]:px-7 [&>button]:text-base"><Button variant="secondary" onClick={() => setConfirm(null)}>{tr("Cancel")}</Button><Button onClick={() => run(confirm)}>{tr(tm!.mode === "move" ? "Move" : "Merge")}</Button></div></> : null}</Callout> : null}
      <div className="flex min-h-0 flex-1 flex-col p-4">
        {view === "wait" && !seatFor ? <WaitList tables={all} busy={k => orders(k).length > 0} onSeat={(r, k) => onSeat(r, k)} onPick={r => { setMsg(""); setSeatFor(r); setView("tables"); }} />
          : view === "res" && !seatFor ? <BookingsList busy={k => orders(k).length > 0} onSeat={r => onSeat(r)} onPick={r => { setMsg(""); setSeatFor(r); setView("tables"); }} /> : <>
        {secs.length > 1 ? <div className="mb-4 flex flex-wrap gap-2.5">{["", ...secs].map(k => { const l = all.filter(t => !k || (t.section || "") === k);
          return <Button key={k || "all"} variant={sec === k ? "primary" : "secondary"} aria-pressed={sec === k} onClick={() => setSec(k)} className="h-12 shrink-0 gap-2 px-4 text-base">{`${k === "Other" ? tr("Other") : k || tr("All")} ${l.filter(t => orders(t.name).length).length}/${l.length}`}</Button>; })}</div> : null}
        {/* the colours: how long a table has been occupied */}
        <div className="mb-3 flex flex-wrap items-center gap-4">{[...AGE, MERGED].map(a => <span key={a.l} className="flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400"><span className={cx("size-2.5 rounded-full", a.c)} />{a === AGE[0] ? freeTx() : tr(a.l)}</span>)}</div>
        {!all.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("No tables set up for this store yet. Add them in the back office under Manage → Stores → the store → Sections & Tables.")}</p> :
          <div className="grid flex-1 grid-cols-4 content-start gap-3.5 overflow-y-auto pb-3">{shown.map(t => { const os = orders(t.name), own = os.filter(o => tblParts(o.table)[0] === t.name), m = os[0] ? mins(os[0].createdAt) : 0;
            const busy = os.length > 0, merged = busy && !own.length, on = tm?.from === t.name;
            const age = !busy ? AGE[0] : merged ? MERGED : AGE[m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4];
            return <Card key={t.name} asChild className={cx("flex h-[140px] select-none flex-col justify-between rounded-lg p-4 text-start", on && "border-blue-500 dark:border-blue-500")}>
              <button type="button" aria-label={tr(busy ? "{t}, occupied" : "{t}, free", { t: tblLbl(t.name) })} {...press(() => tap(t.name), () => hold(t.name))}>
                <span className="flex items-center justify-between"><span className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-gray-50"><span aria-hidden="true" className={cx("size-2.5 shrink-0 rounded-full", age.c)} />{tblLbl(t.name)}</span>
                  {busy && +(own[0] || os[0]).guests ? <span className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400"><RiUserLine className="size-3.5" aria-hidden="true" />{+(own[0] || os[0]).guests}</span> : null}</span>
                {!busy ? (() => { const b = nextOf(t.name); return b ? <span className="block text-sm"><span className="block font-semibold text-blue-700 dark:text-blue-400">{tr("Booked {x}", { x: resTime(b.at, tz) })}</span>
                  <span className="block truncate text-xs text-gray-600 dark:text-gray-400">{b.customerName || ltr(b.phone) || tr("Guest")} · {b.party}</span></span> : <span className={cx("text-sm font-medium", age.t)}>{freeTx()}</span>; })() : merged ? <span>
                  <span className="block text-xl font-semibold text-gray-900 dark:text-gray-50">{money(x.S, os.reduce((a, o) => a + (+o.total || 0), 0))}</span>
                  <span className={cx("block text-sm font-semibold", age.t)}>{tr("Merged with {t}", { t: tblLbl(tblParts(os[0].table)[0]) })}</span>
                  <span className="block text-xs text-gray-600 dark:text-gray-400">#{os[0].no || "—"} · {dur(m)}</span></span> : <span>
                  <span className="block text-xl font-semibold text-gray-900 dark:text-gray-50">{money(x.S, own.reduce((a, o) => a + (+o.total || 0), 0))}</span>
                  <span className={cx("block text-sm font-semibold", age.t)}>#{own[0].no || "—"}{own.length > 1 ? ` +${own.length - 1}` : ""} · {dur(m)}</span>
                  {tblParts(own[0].table).length > 1 ? <span className="block text-xs text-violet-700 dark:text-violet-400">{tr("With {t}", { t: tblParts(own[0].table).filter(y => y !== t.name).map(y => tblLbl(y)).join(", ") })}</span> : null}</span>}
              </button></Card>; })}</div>}</>}
      </div>
    </Panel>);
}
