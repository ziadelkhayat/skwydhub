// Booking a table from the ordering page (Reservations → Online Booking in the back office): the store, how many guests, the day and a time
// that's free, then the customer's name and phone. Signed in, as for orders. "Your bookings" lists them and cancels one that's still to come.
// The server works out the times and checks everything again (skwyd_web_book_slots / skwyd_web_book).
import { RiCalendarCheckLine, RiCalendarEventLine, RiSubtractLine, RiAddLine } from "@remixicon/react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { useFocusBack } from "@/lib/focus-back";
import { sb } from "@/lib/supabase";
import { addDay, wall } from "@/skwyd/ui/date-lib";
import { PREVIEW } from "../lib/data";
import { useBookInfo, type MyBooking, type Slot } from "../lib/book";
import { dayLbl, dmy, timeLbl, zone } from "../lib/logic";
import { useOrder } from "../lib/store";
import { Field, PhoneField } from "./Fields";
import { Sheet } from "./Sheet";
import { dLoc, nm, t as tr } from "../lib/i18n";

const KEEP = "skwydBookPick";   // the booking as picked, kept across the sign-in round trip
const chip = "h-auto shrink-0 flex-col gap-0 rounded-lg px-3 py-2 text-sm font-semibold";
const STATUS: Record<string, [string, "default" | "success" | "error" | "neutral"]> = { booked: ["Booked", "default"], seated: ["Visited", "success"], no_show: ["Missed", "error"], cancelled: ["Cancelled", "neutral"] };

// the server's own reasons, in the page's language (the guest count in "For more than …" filled in)
const srvMsg = (m: string) => { const x = /^For more than (\d+) guests, please call us$/.exec(m); return (x ? tr("For more than {n} guests, please call us", { n: x[1] }) : tr(m)) + "."; };

export function BookSheet() {
  const o = useOrder(), info = useBookInfo(), open = o.sheet?.k === "book", stores = info?.stores || [];
  const today = wall(o.now, zone.tz).date, days = Array.from({ length: Math.min(info?.days || 14, 180) }, (_, i) => addDay(today, i));
  const [store, setStore] = useState(""), [party, setParty] = useState(2), [day, setDay] = useState(today), [res, setRes] = useState<{ k: string; l: Slot[] } | null>(null), [pick, setAt] = useState("");
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [note, setNote] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState<{ at: string; store: string } | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) { setWasOpen(open);   // opening the window starts afresh, with the customer's details and the store they're ordering from
    if (open) { setDone(null); setErr(""); setAt(""); setDay(today); setName(o.fullName()); setPhone(o.prof?.phone || ""); setStore(stores.some(s => s.id === o.curBranch) ? o.curBranch || "" : stores[0]?.id || "");
      let k: any = null; try { k = JSON.parse(sessionStorage.getItem(KEEP) || "null"); sessionStorage.removeItem(KEEP); } catch { /* */ }
      if (k && k.day >= today) { setStore(k.store || ""); setParty(+k.party || 2); setDay(k.day); setAt(k.at || ""); setNote(k.note || ""); if (k.name) setName(k.name); if (k.phone) setPhone(k.phone); } } }
  const st = store || stores[0]?.id || "", key = st + "|" + day + "|" + party;
  // the times for this store, day and party (a change shows "Finding…" until they come); the time picked counts only while it's one of them
  const fetchSlots = () => sb.rpc("skwyd_web_book_slots", { p_brand: o.m.brand.id, p_branch: st, p_day: day, p_party: party }).then(r => setRes({ k: key, l: (r.data as Slot[]) || [] }), () => setRes({ k: key, l: [] }));
  useEffect(() => { if (open && st) void fetchSlots(); }, [open, key]);   // eslint-disable-line react-hooks/exhaustive-deps -- the times follow the store, day and party
  const slots = res?.k === key ? res.l : null, at = slots?.some(x => x.at === pick && x.ok) ? pick : "";
  const maxP = info?.maxParty || 8, sName = nm(stores.find(s => s.id === st));
  async function book() {
    setErr("");
    if (!at) return setErr(tr("Pick a time."));
    if (!name.trim() || phone.replace(/\D/g, "").length < 8) return setErr(tr("Enter your name and phone number."));
    if (PREVIEW) return setErr(tr("This is a preview. Tables can't be booked here."));
    if (!o.user) { try { sessionStorage.setItem(KEEP, JSON.stringify({ store: st, party, day, at, note, name, phone })); } catch { /* */ }
      return o.openAuth(tr("Sign in or create an account to book a table."), () => o.setSheet({ k: "book" })); }
    setBusy(true);
    const r = await sb.rpc("skwyd_web_book", { p_brand: o.m.brand.id, p_branch: st, p_at: at, p_party: party, p_name: name.trim(), p_phone: phone, p_notes: note.trim() || null });
    setBusy(false);
    if (r.error) { const msg = String(r.error.message || ""); setErr(/^(Sign in|This store|Choose how|For more than|Enter your|Pick one|That time|That day|The store|You already|We can.t take)/.test(msg) ? srvMsg(msg) : tr("We couldn't book your table. Please try again or call us."));
      if (/fully booked/.test(msg)) void fetchSlots();
      return; }
    setDone({ at, store: sName });
  }
  if (!info?.online) return null;
  return (
    <Sheet open={open} onClose={() => o.setSheet(null)} title={done ? tr("You're booked") : tr("Book a table")} wide
      footer={done ? <Button className="h-11 w-full" onClick={() => o.setSheet({ k: "bookings" })}>{tr("Your bookings")}</Button>
        : <Button className="h-11 w-full" disabled={busy || !at} isLoading={busy} onClick={() => void book()}>{at ? tr("Book for {n} · {day} {time}", { n: party, day: dayLbl(new Date(at)), time: timeLbl(new Date(at)) }) : tr("Pick a time")}</Button>}>
      {done ? <div className="py-6 text-center">
          <RiCalendarCheckLine className="mx-auto size-12 text-emerald-500" aria-hidden="true" />
          <b className="mt-3 block text-lg font-semibold text-gray-900 dark:text-gray-50">{done.store} · {dayLbl(new Date(done.at))} at {timeLbl(new Date(done.at))}</b>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{tr("A table for {n}, under {name}.", { n: party, name: name.trim() })} {info.note || tr("See you then!")}</p></div>
        : <div className="space-y-5">
          {stores.length > 1 && <Field label={tr("Store")}><div className="flex flex-wrap gap-2">{stores.map(s => <Button key={s.id} type="button" variant="secondary" aria-pressed={s.id === st} onClick={() => setStore(s.id)} className={cx("h-10", s.id === st && "border-blue-500 dark:border-blue-500")}>{nm(s)}</Button>)}</div></Field>}
          <Field label={tr("Guests")}><div className="flex items-center gap-3">
            <Button type="button" variant="secondary" aria-label={tr("Fewer guests")} disabled={party <= 1} onClick={() => setParty(p => Math.max(1, p - 1))} className="size-10 p-0"><RiSubtractLine className="size-5" /></Button>
            <span className="w-10 text-center text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50" aria-live="polite">{party}</span>
            <Button type="button" variant="secondary" aria-label={tr("More guests")} disabled={party >= maxP} onClick={() => setParty(p => Math.min(maxP, p + 1))} className="size-10 p-0"><RiAddLine className="size-5" /></Button>
            {party >= maxP && <small className="text-xs text-gray-500 dark:text-gray-400">{tr("More than {n}? Please call us.", { n: maxP })}</small>}</div></Field>
          <Field label={tr("Day")}><div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">{days.map(d => { const dt = new Date(d + "T12:00:00Z"), on = d === day;
            return <Button key={d} type="button" variant="secondary" aria-pressed={on} onClick={() => setDay(d)} className={cx(chip, on && "border-blue-500 dark:border-blue-500")}>
              <span>{d === today ? tr("Today") : d === addDay(today, 1) ? tr("Tomorrow") : dt.toLocaleDateString(dLoc(), { weekday: "short", timeZone: "UTC" })}</span>
              <span className="text-xs font-normal text-gray-500 dark:text-gray-400">{d.slice(8, 10)}-{d.slice(5, 7)}-{d.slice(0, 4)}</span></Button>; })}</div></Field>
          <Field label={tr("Time")}>{!slots ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Finding free tables…")}</p>
            : !slots.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{day === today ? tr("No times left today. Try another day.") : tr("No times left that day. Try another day.")}</p>
            : <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4 sm:grid-cols-6">{slots.map(s => <Button key={s.at} type="button" variant="secondary" aria-pressed={s.at === at} disabled={!s.ok} onClick={() => { setErr(""); setAt(s.at); }}
                className={cx("h-10 px-0 tabular-nums", s.at === at && "border-blue-500 dark:border-blue-500", !s.ok && "line-through")} aria-label={timeLbl(new Date(s.at)) + (s.ok ? "" : ", full")}>{timeLbl(new Date(s.at))}</Button>)}</div>}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="bkName" label={tr("Name *")}><Input id="bkName" autoComplete="name" maxLength={120} value={name} onChange={e => setName(e.target.value)} /></Field>
            <PhoneField id="bkPhone" label={tr("Phone *")} value={phone} pub={o.m.pub} onChange={setPhone} /></div>
          <Field id="bkNote" label={tr("Anything we should know?")}><Textarea id="bkNote" rows={2} maxLength={300} placeholder={tr("e.g. Birthday, high chair, outdoor seating")} value={note} onChange={e => setNote(e.target.value)} /></Field>
          {info.note && <p className="text-sm text-gray-600 dark:text-gray-400">{info.note}</p>}
          {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
        </div>}
    </Sheet>);
}

export function BookingsSheet() {
  const o = useOrder(), info = useBookInfo(), open = o.sheet?.k === "bookings", [list, setList] = useState<MyBooking[] | null>(null), [err, setErr] = useState("");
  const [wasOpen, setWasOpen] = useState(open), [ask, setAsk] = useState<MyBooking | null>(null), fb = useFocusBack();
  if (open !== wasOpen) { setWasOpen(open); if (open) { setList(null); setErr(""); } }
  const load = () => { void sb.rpc("skwyd_my_bookings", { p_brand: o.m.brand.id }).then(r => setList((r.data as MyBooking[]) || []), () => setList([])); };
  useEffect(() => { if (open && o.user) load(); }, [open, o.user]);   // eslint-disable-line react-hooks/exhaustive-deps -- loads when the window opens
  const cancel = async (b: MyBooking) => { setAsk(null);
    const r = await sb.rpc("skwyd_web_book_cancel", { p_id: b.id }); if (r.error) return setErr(r.error.message ? srvMsg(String(r.error.message)) : tr("We couldn't cancel it. Please call us.")); load(); };
  return <Sheet open={open} onClose={() => o.setSheet(null)} title={tr("Your bookings")}
    footer={info?.online ? <Button variant="secondary" className="h-11 w-full gap-2" onClick={() => o.setSheet({ k: "book" })}><RiCalendarEventLine className="size-5" />{tr("Book a table")}</Button> : undefined}>
    {!o.user ? <div className="py-6 text-center"><p className="text-sm text-gray-500 dark:text-gray-400">{tr("Sign in to see your bookings.")}</p>
        <Button variant="secondary" className="mt-4 h-11 px-6" onClick={() => o.openAuth(tr("Sign in to see your bookings."), () => o.setSheet({ k: "bookings" }))}>{tr("Sign In")}</Button></div>
      : !list ? <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{tr("Loading your bookings…")}</p>
      : !list.length ? <div className="py-10 text-center"><RiCalendarEventLine className="mx-auto size-10 text-gray-300 dark:text-gray-700" /><b className="mt-3 block text-base font-semibold text-gray-900 dark:text-gray-50">{tr("No bookings yet")}</b></div>
      : <div className="space-y-3">{err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}{list.map(b => { const d = new Date(b.at), st = STATUS[b.status] || STATUS.booked, ahead = b.status === "booked" && +d > o.now;
        return <Card key={b.id} className="flex items-start justify-between gap-3 p-4">
          <div className="min-w-0"><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{nm(o.m.branches.find(x => x.id === b.branch_id)) || nm(o.m.brand)}</b>
            <small className="block text-xs text-gray-500 dark:text-gray-400">{dayLbl(d) === dmy(d) ? dmy(d) : dayLbl(d) + " · " + dmy(d)} · {timeLbl(d)} · {b.party} {b.party === 1 ? tr("guest") : tr("guests")}</small>
            {b.notes && <small className="mt-1 block truncate text-xs text-gray-500 dark:text-gray-400">{b.notes}</small>}</div>
          <div className="flex shrink-0 flex-col items-end gap-2"><Badge variant={st[1]}>{ahead ? tr("Booked") : tr(st[0])}</Badge>
            {ahead && <Button variant="ghost" type="button" onClick={() => setAsk(b)} className="h-auto border-0 p-0 text-sm font-semibold text-red-600 hover:bg-transparent dark:text-red-500 dark:hover:bg-transparent">{tr("Cancel")}</Button>}</div></Card>; })}</div>}
    <Dialog open={!!ask} onOpenChange={v => !v && setAsk(null)}>
      <DialogContent className="max-w-sm" onOpenAutoFocus={fb.remember} onCloseAutoFocus={fb.restore}>
        <DialogHeader><DialogTitle>{tr("Cancel this booking?")}</DialogTitle>
          <DialogDescription className="mt-1">{ask ? tr("{day} at {time} · {n} {guests}. The table will be given to someone else.", { day: dayLbl(new Date(ask.at)), time: timeLbl(new Date(ask.at)), n: ask.party, guests: ask.party === 1 ? tr("guest") : tr("guests") }) : ""}</DialogDescription></DialogHeader>
        <DialogFooter className="mt-6 gap-2 sm:gap-0">
          <DialogClose asChild><Button variant="secondary" className="w-full sm:w-fit">{tr("Keep it")}</Button></DialogClose>
          <Button variant="destructive" className="w-full sm:w-fit" onClick={() => ask && void cancel(ask)}>{tr("Cancel booking")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </Sheet>;
}
