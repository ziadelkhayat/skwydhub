"use no memo"; // as the rest of the POS: runs without the React Compiler
// Walk-in waitlist on the register's Tables screen: the walk-ins waiting at this store, first come first served, with how long they've waited
// against the wait they were told; the free tables that fit each party (tap one to seat them there); Called (their table is ready) and Left.
// Adding one suggests the wait from the store's recent walk-ins and offers a free table that fits now instead.
import { RiTimeLine, RiUserLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { cx } from "@/components/tremor/utils";
import { F } from "@/skwyd/ui/kit";
import { dayStart, wall } from "@/skwyd/ui/date-lib";
import { useEffect, useState } from "react";
import type { Row } from "../lib/db";
import { resTz } from "../lib/reservations";
import { avgWait, fitTables, suggestQuote, waitedMins, waiting } from "../lib/waitlist";
import { useStore } from "../lib/store-lib";
import { tblLbl } from "./tables-lib";
import { ltr, t as tr } from "@/lib/i18n";

type Tbl = { name: string; seats?: number | null; section?: string };
const QUOTES = [5, 10, 15, 20, 30, 45, 60, 90];
const minsTxt = (m: number) => (m < 60 ? tr("{n} min", { n: m }) : tr("{h} h {n} min", { h: Math.floor(m / 60), n: m % 60 }));
const ago = (m: number) => (m < 1 ? tr("just now") : tr("{t} ago", { t: minsTxt(m) }));

export function WaitList({ tables, busy, onSeat, onPick }: { tables: Tbl[]; busy: (t: string) => boolean; onSeat: (r: Row, table: string) => void; onPick: (r: Row) => void }) {
  const { S, device, write } = useStore(), branchId = device?.branchId || "", tz = resTz(S), [form, setForm] = useState(false), [msg, setMsg] = useState("");
  const [now, setNow] = useState(() => Date.now()); useEffect(() => { const h = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(h); }, []);   // the waits follow the clock
  const list = waiting(S.reservations, branchId), avg = avgWait(S.reservations, branchId, +dayStart(wall(now, tz).date, tz));
  if (form) return <WaitForm tables={tables} busy={busy} onSeat={onSeat} onDone={m => { setForm(false); setMsg(m || ""); }} />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-gray-600 dark:text-gray-400">{tr("Walk-ins waiting at this store, first come first served.")}{avg != null ? " " + tr("Today's average wait: {t}.", { t: minsTxt(avg) }) : ""}</p>
        <Button onClick={() => setForm(true)} className="h-12 shrink-0 px-6 text-base">{tr("Add to Waitlist")}</Button></div>
      {msg ? <Callout variant="neutral" title={msg} role="status" /> : null}
      {!list.length ? <p className="text-base text-gray-500 dark:text-gray-400">{tr("No one is waiting.")}</p> :
        <div className="grid flex-1 content-start gap-2.5 overflow-y-auto pb-3">{list.map((r, i) => { const m = waitedMins(r, now), over = r.quoted != null && m > +r.quoted;
          const who = r.customerName || (r.phone ? ltr(r.phone) : tr("Guest")), fits = fitTables(tables, +r.party || 1, busy, S.reservations, branchId, now).slice(0, 3), called = r.calledAt ? waitedMins({ id: r.id, at: r.calledAt }, now) : null;
          return <Card key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg p-4">
            <span className="w-8 shrink-0 text-xl font-semibold tabular-nums text-gray-500 dark:text-gray-400">{i + 1}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold text-gray-900 dark:text-gray-50">{who}</span>
              <span className="flex flex-wrap items-center gap-x-3 text-sm text-gray-600 dark:text-gray-400"><span className="flex items-center gap-1"><RiUserLine className="size-3.5" aria-hidden="true" />{r.party}</span>
                <span className={cx("flex items-center gap-1", over && "font-semibold text-red-600 dark:text-red-500")}><RiTimeLine className="size-3.5" aria-hidden="true" />{r.quoted != null ? tr("Waited {t} of {q}", { t: minsTxt(m), q: r.quoted }) : tr("Waited {t}", { t: minsTxt(m) })}</span>
                {r.phone && r.customerName ? <span>{ltr(r.phone)}</span> : null}
                {called != null ? <span className="font-semibold text-blue-700 dark:text-blue-400">{tr("Called {t}", { t: ago(called) })}</span> : null}</span>
              {r.notes ? <span className="block truncate text-sm text-gray-600 dark:text-gray-400">{r.notes}</span> : null}</span>
            <span className="flex flex-wrap items-center gap-2">
              {fits.map(t => <Button key={t.name} variant="secondary" onClick={() => onSeat(r, t.name)} className="h-12 shrink-0 px-4 text-base" title={tr("Seat at {t}", { t: tblLbl(t.name) })}
                aria-label={(t.seats ? tr("{t}, {n} seats", { t: tblLbl(t.name), n: t.seats }) : tblLbl(t.name)) + ": " + tr("seat {name}", { name: who })}>
                {tblLbl(t.name)}{t.seats ? <span className="ms-1 text-sm font-normal text-gray-500 dark:text-gray-400">· {t.seats}</span> : null}</Button>)}
              <Button variant="secondary" onClick={() => { write("reservations", r.id, { calledAt: r.calledAt ? null : new Date().toISOString() }); setMsg(r.calledAt ? "" : r.customerName ? tr("{name} called: their table is ready", { name: r.customerName }) : tr("The guest called: their table is ready")); }}
                className="h-12 shrink-0 px-4 text-base" aria-label={(r.calledAt ? tr("Not Called") : tr("Called")) + ": " + who}>{r.calledAt ? tr("Not Called") : tr("Called")}</Button>
              <Button variant="secondary" onClick={() => { write("reservations", r.id, { status: "left" }); setMsg(r.customerName ? tr("{name} left the waitlist", { name: r.customerName }) : tr("The guest left the waitlist")); }} className="h-12 shrink-0 px-4 text-base" aria-label={tr("Left") + ": " + who}>{tr("Left")}</Button>
              <Button onClick={() => onPick(r)} className="h-12 shrink-0 px-6 text-base" aria-label={(fits.length ? tr("Other Table") : tr("Seat")) + ": " + who}>{fits.length ? tr("Other Table") : tr("Seat")}</Button></span></Card>; })}</div>}
    </div>);
}

function WaitForm({ tables, busy, onSeat, onDone }: { tables: Tbl[]; busy: (t: string) => boolean; onSeat: (r: Row, table: string) => void; onDone: (msg?: string) => void }) {
  const { S, device: dev, write, cashier } = useStore(), device = dev || { id: "", branchId: "", name: "" };
  const [now] = useState(() => Date.now()), sug = suggestQuote(S.reservations, device.branchId, now);
  const [v, setV] = useState({ party: "2", name: "", phone: "", notes: "" }), [quote, setQuote] = useState(sug), [err, setErr] = useState("");
  const set = (k: string, x: string) => { setErr(""); setV(p => ({ ...p, [k]: x })); };
  const party = Math.round(+v.party), ok = party >= 1 && party <= 500;
  const free = ok ? fitTables(tables, party, busy, S.reservations, device.branchId, now)[0] : undefined;
  const row = (status: string, extra: Record<string, unknown> = {}) => {
    if (!ok) { setErr(tr("Enter how many guests.")); return null; }
    if (status === "waiting" && !v.name.trim() && !v.phone.trim()) { setErr(tr("Enter the guest's name or phone, to call them when their table is ready.")); return null; }
    const id = "rs_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), r = { id, branchId: device.branchId, at: new Date().toISOString(), party, minutes: 90,
      customerName: v.name.trim() || null, phone: v.phone.trim() || null, tables: [], notes: v.notes.trim() || null, status, source: "walkin", createdBy: cashier?.name || device.name || "Register", deleted: false, ...extra };
    write("reservations", id, r, "set"); return r as Row; };
  const add = () => { const r = row("waiting", { quoted: quote }); if (r) onDone(tr("{name} added to the waitlist: about {n} min", { name: r.customerName || ltr(String(r.phone)), n: quote })); };
  // a free table fits now: seat them at once (kept as a walk-in with no wait, so the averages stay true)
  const seatNow = () => { if (!free) return; const r = row("seated", { quoted: 0, tables: [free.name] }); if (r) onSeat(r, free.name); };
  return (
    <form className="grid min-h-0 flex-1 grid-cols-2 content-start gap-x-6 gap-y-4 overflow-y-auto pb-3 [&_input]:h-12 [&_input]:text-base" onSubmit={e => { e.preventDefault(); add(); }}>
      <F l={tr("Guests")} req full><div className="flex flex-wrap gap-2.5">{[1, 2, 3, 4, 5, 6, 8].map(n =>
        <Button key={n} type="button" variant={party === n ? "primary" : "secondary"} aria-pressed={party === n} onClick={() => set("party", String(n))} className="h-12 min-w-14 px-4 text-base">{n}</Button>)}
        <Input type="number" inputMode="numeric" min={1} max={500} aria-label={tr("Guests")} value={v.party} onChange={e => set("party", e.target.value)} className="w-24" /></div></F>
      {free ? <div className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-emerald-50 p-4 text-base text-emerald-900 dark:bg-emerald-400/10 dark:text-emerald-300">
        <span className="flex-1"><b className="font-semibold">{free.seats ? tr("{t} is free and seats {n}.", { t: tblLbl(free.name), n: free.seats }) : tr("{t} is free.", { t: tblLbl(free.name) })}</b> {tr("No need to wait: seat them now.")}</span>
        <Button type="button" onClick={seatNow} className="h-12 shrink-0 px-6 text-base">{tr("Seat at {t}", { t: tblLbl(free.name) })}</Button></div> : null}
      <F l={tr("Name")}><Input maxLength={120} value={v.name} onChange={e => set("name", e.target.value)} /></F>
      <F l={tr("Phone")} help={tr("To call or text them when their table is ready.")}><Input type="tel" maxLength={40} value={v.phone} onChange={e => set("phone", e.target.value)} /></F>
      <F l={tr("Wait to Tell Them")} full help={tr("Suggested {n} min, from the last 3 hours of walk-ins at this store and the {w} waiting.", { n: sug, w: waiting(S.reservations, device.branchId).length })}>
        <div className="flex flex-wrap gap-2.5">{QUOTES.map(n => <Button key={n} type="button" variant={quote === n ? "primary" : "secondary"} aria-pressed={quote === n} onClick={() => setQuote(n)}
          className={cx("h-12 min-w-16 px-4 text-base", n === sug && quote !== n && "border-blue-500 dark:border-blue-500")}>{tr("{n} min", { n })}</Button>)}
          {!QUOTES.includes(quote) ? <Button type="button" variant="primary" aria-pressed className="h-12 min-w-16 px-4 text-base">{tr("{n} min", { n: quote })}</Button> : null}</div></F>
      <F l={tr("Notes")} full><Input maxLength={300} placeholder={tr("e.g. Outside, high chair")} value={v.notes} onChange={e => set("notes", e.target.value)} /></F>
      {err ? <p role="alert" className="col-span-full text-base text-red-600 dark:text-red-500">{err}</p> : null}
      <div className="col-span-full flex justify-end gap-2.5"><Button type="button" variant="secondary" onClick={() => onDone()} className="h-12 px-6 text-base">{tr("Back")}</Button>
        <Button type="submit" className="h-12 gap-2 px-6 text-base"><RiTimeLine className="size-5" aria-hidden="true" />{tr("Add to Waitlist")}</Button></div>
    </form>);
}
