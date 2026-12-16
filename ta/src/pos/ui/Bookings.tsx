"use no memo"; // as the rest of the POS: runs without the React Compiler
// Reservations on the register's Tables screen: this store's bookings still to come today and tomorrow, soonest first, to seat or mark as no-show;
// and a quick booking form (the portal's Reservations page has the rest). Times are the business's (Account → Time Zone).
import { RiCalendarEventLine, RiUserLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { cx } from "@/components/tremor/utils";
import { F } from "@/skwyd/ui/kit";
import { addDay, dayStart, wall } from "@/skwyd/ui/date-lib";
import { useState } from "react";
import type { Row } from "../lib/db";
import { clashes, noShowIndex, noShowsOf, resTime, resTz, upcoming } from "../lib/reservations";
import { useStore } from "../lib/store-lib";
import { tblLbl } from "./tables-lib";
import { ltr, t as tr } from "@/lib/i18n";

export function BookingsList({ busy, onSeat, onPick }: { busy: (table: string) => boolean; onSeat: (r: Row) => void; onPick: (r: Row) => void }) {
  const { S, device, write } = useStore(), tz = resTz(S), [form, setForm] = useState(false), [msg, setMsg] = useState("");
  const [now] = useState(() => Date.now()), ns = noShowIndex(S.reservations, now), list = upcoming(S.reservations, device?.branchId || "", now, 2 * 24 * 60, 3 * 60).filter(r => wall(r.at, tz).date <= addDay(wall(now, tz).date, 1));
  const seat = (r: Row) => { const taken = (r.tables || []).filter((t: string) => busy(t)); if (taken.length) return setMsg(tr(taken.length > 1 ? "{t} are still occupied. Seat them when they're free, or change the booking's tables." : "{t} is still occupied. Seat them when it's free, or change the booking's tables.", { t: taken.map(tblLbl).join(", ") }));
    if (!(r.tables || []).length) return onPick(r); onSeat(r); };
  if (form) return <BookingForm onDone={m => { setForm(false); setMsg(m || ""); }} />;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-gray-600 dark:text-gray-400">{tr("Today and tomorrow at this store. Book more in the back office under Reservations.")}</p>
        <Button onClick={() => setForm(true)} className="h-12 shrink-0 px-6 text-base">{tr("New Booking")}</Button></div>
      {msg ? <Callout variant="neutral" title={msg} role="status" /> : null}
      {!list.length ? <p className="text-base text-gray-500 dark:text-gray-400">{tr("No bookings coming up.")}</p> :
        <div className="grid flex-1 content-start gap-2.5 overflow-y-auto pb-3">{list.map(r => { const late = +new Date(r.at) < now - 15 * 60000, who = r.customerName || r.phone || tr("Guest");
          return <Card key={r.id} className="flex items-center gap-4 rounded-lg p-4">
            <span className={cx("w-28 shrink-0 text-xl font-semibold tabular-nums", late ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50")}>{resTime(r.at, tz, now)}{late ? <span className="block text-xs font-medium">{tr("Late")}</span> : null}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-base font-semibold text-gray-900 dark:text-gray-50">{r.customerName || ltr(r.phone) || tr("Guest")}</span>
              <span className="flex flex-wrap items-center gap-x-3 text-sm text-gray-600 dark:text-gray-400"><span className="flex items-center gap-1"><RiUserLine className="size-3.5" aria-hidden="true" />{r.party}</span>
                <span>{(r.tables || []).length ? r.tables.map(tblLbl).join(", ") : tr("Any table")}</span>{r.phone && r.customerName ? <span>{ltr(r.phone)}</span> : null}
                {noShowsOf(ns, r) ? <span className="font-semibold text-red-600 dark:text-red-500">{noShowsOf(ns, r) === 1 ? tr("1 no-show") : tr("{n} no-shows", { n: noShowsOf(ns, r) })}</span> : null}</span>
              {r.notes ? <span className="block truncate text-sm text-gray-600 dark:text-gray-400">{r.notes}</span> : null}</span>
            <Button variant="secondary" onClick={() => { write("reservations", r.id, { status: "no_show" }); setMsg(r.customerName ? tr("{name} marked as a no-show", { name: r.customerName }) : tr("The booking marked as a no-show")); }} className="h-12 shrink-0 px-4 text-base" aria-label={tr("No-show") + ": " + who}>{tr("No-show")}</Button>
            <Button onClick={() => seat(r)} className="h-12 shrink-0 px-6 text-base" aria-label={tr("Seat") + ": " + who}>{tr("Seat")}</Button></Card>; })}</div>}
    </div>);
}

function BookingForm({ onDone }: { onDone: (msg?: string) => void }) {
  const { S, device: dev, write, cashier } = useStore(), device = dev || { id: "", branchId: "", name: "" }, tz = resTz(S), d0 = wall(Date.now(), tz).date;
  const tables = ((((S.settings.find(x => x.id === "tables") || {}) as any)[device.branchId] || []) as any[]).map(t => String(t?.name || "").trim()).filter(Boolean);
  const [v, setV] = useState({ day: d0, time: "", party: "2", name: "", phone: "", notes: "" }), [tbl, setTbl] = useState<string[]>([]), [err, setErr] = useState("");
  const set = (k: string, x: string) => { setErr(""); setV(p => ({ ...p, [k]: x })); };
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.time), at = m ? dayStart(v.day, tz, +m[1] * 60 + +m[2]).toISOString() : "";
  // a guest who missed bookings before (the last 12 months, by phone): said while booking them
  const missed = noShowsOf(noShowIndex(S.reservations), { phone: v.phone });
  const clash = at && tbl.length ? clashes(S.reservations, { branchId: device.branchId, at, minutes: 90, tables: tbl }) : [];
  const save = () => { const party = Math.round(+v.party);
    if (!at) return setErr(tr("Enter the time.")); if (!(party >= 1 && party <= 500)) return setErr(tr("Enter how many guests."));
    if (!v.name.trim() && !v.phone.trim()) return setErr(tr("Enter the guest's name or phone."));
    const id = "rs_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    write("reservations", id, { branchId: device.branchId, at, party, minutes: 90, customerName: v.name.trim() || null, phone: v.phone.trim() || null, tables: tbl, notes: v.notes.trim() || null,
      status: "booked", source: "pos", createdBy: cashier?.name || device.name || "Register", deleted: false }, "set");
    onDone(tr("Booked {name} at {time}", { name: v.name.trim() || ltr(v.phone.trim()), time: resTime(at, tz) })); };
  return (
    <form className="grid min-h-0 flex-1 grid-cols-2 content-start gap-x-6 gap-y-4 overflow-y-auto pb-3 [&_input]:h-12 [&_input]:text-base" onSubmit={e => { e.preventDefault(); save(); }}>
      <F l={tr("Day")} req full><div className="flex gap-2.5">{[[d0, "Today"], [addDay(d0, 1), "Tomorrow"], [addDay(d0, 2), "In 2 days"]].map(([d, l]) =>
        <Button key={d} type="button" variant={v.day === d ? "primary" : "secondary"} aria-pressed={v.day === d} onClick={() => set("day", d)} className="h-12 px-5 text-base">{tr(l)}</Button>)}</div></F>
      <F l={tr("Time")} req><Input type="time" value={v.time} onChange={e => set("time", e.target.value)} /></F>
      <F l={tr("Guests")} req><Input type="number" inputMode="numeric" min={1} max={500} value={v.party} onChange={e => set("party", e.target.value)} /></F>
      <F l={tr("Name")}><Input maxLength={120} value={v.name} onChange={e => set("name", e.target.value)} /></F>
      <F l={tr("Phone")}><Input type="tel" maxLength={40} value={v.phone} onChange={e => set("phone", e.target.value)} /></F>
      {missed ? <Callout role="status" className="col-span-full" variant="warning" title={missed === 1 ? tr("This guest missed 1 booking in the last 12 months.") : tr("This guest missed {n} bookings in the last 12 months.", { n: missed })} /> : null}
      {tables.length ? <F l={tr("Tables")} full help={tr("None picked: any free table when they arrive.")}><div className="flex flex-wrap gap-2">{tables.map(t => { const on = tbl.includes(t);
        return <Button key={t} type="button" variant={on ? "primary" : "secondary"} aria-pressed={on} onClick={() => setTbl(on ? tbl.filter(x => x !== t) : [...tbl, t])} className="h-12 min-w-16 px-4 text-base">{tblLbl(t)}</Button>; })}</div></F> : null}
      <F l={tr("Notes")} full><Input maxLength={300} placeholder={tr("e.g. Birthday, high chair")} value={v.notes} onChange={e => set("notes", e.target.value)} /></F>
      {clash.length ? <Callout className="col-span-full" variant="warning" title={tr("A table is already booked then")}>{clash.map(x => <p key={x.id}>{(x.tables || []).filter((t: string) => tbl.includes(t)).map(tblLbl).join(", ")}: {tr("{name} at {time}", { name: x.customerName || ltr(x.phone) || tr("a booking"), time: resTime(String(x.at), tz) })}</p>)}</Callout> : null}
      {err ? <p className="col-span-full text-base text-red-600 dark:text-red-500">{err}</p> : null}
      <div className="col-span-full flex justify-end gap-2.5"><Button type="button" variant="secondary" onClick={() => onDone()} className="h-12 px-6 text-base">{tr("Back")}</Button>
        <Button type="submit" className="h-12 gap-2 px-6 text-base"><RiCalendarEventLine className="size-5" aria-hidden="true" />{tr("Book")}</Button></div>
    </form>);
}
