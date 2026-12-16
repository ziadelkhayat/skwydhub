// Reservations: table bookings for a store at a time, for a party, on its tables (Manage → Stores → Sections & Tables).
// The day's bookings by time; the register shows the next ones on its Tables screen and seats them. Times are the business's (Account → Time Zone).
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { RiAddLine, RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine, RiGlobalLine } from "@remixicon/react";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
import { Searchbar } from "@/components/tremor/Searchbar";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { cx } from "@/components/tremor/utils";
import { useState } from "react";
import { Switch } from "@/components/tremor/Switch";
import { Label } from "@/components/tremor/Label";
import { Checkbox } from "@/components/tremor/Checkbox";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { sb } from "@/lib/supabase";
import { addDay, dayStart, tzOf, wall } from "../ui/date-lib";
import { dmy, today, who } from "./em";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { clashes, noShowIndex, noShowsOf } from "@/pos/lib/reservations";
import { avgWait, isWalkin, waitedMins } from "@/pos/lib/waitlist";
import { t as tr, nm, ltr } from "@/lib/i18n";

// the English label is the key: shown with tr()
const STATUS: Record<string, [string, "default" | "success" | "warning" | "error" | "neutral"]> = {
  booked: ["Booked", "default"], seated: ["Seated", "success"], no_show: ["No-show", "error"], cancelled: ["Cancelled", "neutral"],
  waiting: ["Waiting", "warning"], left: ["Left", "neutral"] };
const p2 = (n: number) => String(n).padStart(2, "0");
/** the time of a moment as HH:MM on the business's clock */
const hm = (t: string, tz: string) => { const w = wall(t, tz); return p2(w.h) + ":" + p2(w.m); };
/** the same, as shown: 12-hour with AM/PM ("7:30 PM") */
const hm12 = (t: string, tz: string) => { const w = wall(t, tz); return (w.h % 12 || 12) + ":" + p2(w.m) + " " + tr(w.h < 12 ? "AM" : "PM"); };
/** the store's tables (Manage → Stores → Sections & Tables), by name */
const tablesAt = (s: S, b: string) => (((s.settings.find(x => x.id === "tables") || {}) as any)[b] || []).map((t: any) => ({ name: String(t?.name || "").trim(), section: t?.section || "", seats: +t?.seats || 0 })).filter((t: any) => t.name) as { name: string; section: string; seats: number }[];
export default function ReservationsPage() {
  const s = useS(["reservations", "branches", "brands", "settings"]), { staff } = useAuth();
  const [day, setDay] = useState(""), [tab, setTab] = useState("booked"), [br, setBr] = useState(""), [brand, setBrand] = useState(""), [q, setQ] = useState(""), [form, setForm] = useState<Row | null | undefined>(undefined), [cfgOpen, setCfgOpen] = useState(false);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const tz = tzOf(s.settings.find(x => x.id === "company")), d = day || today(tz);
  const stores = s.branches.filter(b => live(b) && b.active !== false && inSel(brand, b.brandId)), qq = q.trim().toLowerCase();
  const ofDay = s.reservations.filter(r => !r.deleted && wall(r.at, tz).date === d && stores.some(b => b.id === r.branchId) && (!br || selList(br).includes(r.branchId))
    && (!qq || (String(r.customerName || "") + " " + String(r.phone || "") + " " + String(r.notes || "")).toLowerCase().includes(qq)));
  // walk-ins (the register's waitlist) have their own tab; the others are the bookings
  const inTab = (r: Row, k: string) => k === "walkin" ? isWalkin(r) : !isWalkin(r) && (k === "all" || (k === "other" ? ["no_show", "cancelled"].includes(r.status) : r.status === k));
  const n = (k: string) => ofDay.filter(r => inTab(r, k)).length, guests = (k: string) => ofDay.filter(r => inTab(r, k)).reduce((a, r) => a + (+r.party || 0), 0);
  const rows = ofDay.filter(r => inTab(r, tab)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const setStatus = async (r: Row, status: string) => { try { await put("reservations", r.id, { status }); toast(tr("{status}: {name}", { status: tr(STATUS[status][0]), name: r.customerName || tr("the booking") })); } catch { toast(tr("Couldn't save."), "error"); } };
  const walk = ofDay.filter(isWalkin), d0 = +dayStart(d, tz), d1 = +dayStart(addDay(d, 1), tz), wAvg = avgWait(walk, null, d0, d1);
  const told = walk.filter(r => r.status === "seated" && r.quoted != null), tAvg = told.length ? Math.round(told.reduce((a, r) => a + +r.quoted, 0) / told.length) : null;
  const ns = noShowIndex(s.reservations);   // each guest's no-shows in the last 12 months
  const storeName = (id: string) => { const b = s.branches.find(x => x.id === id); return b ? nm(b) : "—"; };
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Reservations")} />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="secondary" aria-label={tr("Day before")} className="size-9 p-0" onClick={() => setDay(addDay(d, -1))}><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" aria-hidden="true" /></Button>
            <div className="w-40"><DateInput value={d} onChange={v => setDay(v || "")} aria-label={tr("Day")} /></div>
            <Button type="button" variant="secondary" aria-label={tr("Day after")} className="size-9 p-0" onClick={() => setDay(addDay(d, 1))}><RiArrowRightSLine className="size-5 rtl:-scale-x-100" aria-hidden="true" /></Button>
            {d !== today(tz) && <Button type="button" variant="ghost" onClick={() => setDay("")}>{tr("Today")}</Button>}
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center">
            <Searchbar type="search" className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px]" placeholder={tr("Search name or phone...")} value={q} onChange={e => setQ(e.target.value)} />
            <FilterSelect multiple title={tr("Brand")} value={brand} onChange={v => { setBrand(v); setBr(""); }} all={tr("All Brands")} options={s.brands.filter(b => !b.deleted).map(b => ({ value: String(b.id), label: nm(b) }))} />
            <FilterSelect multiple title={tr("Store")} value={br} onChange={v => setBr(v)} all={tr("All Stores")} options={stores.map(b => ({ value: String(b.id), label: nm(b) }))} />
            <Button type="button" variant="secondary" onClick={() => setCfgOpen(true)} className="gap-2"><RiGlobalLine className="size-5" />{tr("Online Booking")}{bookCfg(s).online ? <Badge variant="success" className="ms-1">{tr("On")}</Badge> : null}</Button>
            <Button type="button" onClick={() => setForm(null)} className="gap-2"><RiAddLine className="size-5" />{tr("New Reservation")}</Button></div>
        </div>
        <SegTabs value={tab} onChange={setTab} items={[["booked", tr("Booked ({n})", { n: n("booked") })], ["seated", tr("Seated ({n})", { n: n("seated") })], ["other", tr("No-show & Cancelled ({n})", { n: n("other") })], ["all", tr("All ({n})", { n: n("all") })], ["walkin", tr("Walk-ins ({n})", { n: n("walkin") })]]} />
        <p className="text-sm text-gray-500 dark:text-gray-400">{ltr(dmy(d))} · {tab === "walkin"
          ? (walk.length === 1 ? tr("1 walk-in on the waitlist") : tr("{n} walk-ins on the waitlist", { n: walk.length })) + " · " + tr("{n} seated", { n: walk.filter(r => r.status === "seated").length }) + " · " + tr("{n} left", { n: walk.filter(r => r.status === "left").length })
            + (wAvg != null ? " · " + tr("average wait {n} min", { n: wAvg }) + (tAvg != null ? " " + tr("(told {n} min)", { n: tAvg }) : "") : "")
          : tr("{n} guests booked or seated", { n: guests("booked") + guests("seated") })}</p>
        <div className="relative overflow-x-auto">
          {tab === "walkin" ? (!rows.length ? <EmptyState text={tr("No walk-ins on the waitlist this day. The register adds them under Tables → Waitlist when the tables are full.")} />
            : <Table className="min-w-full"><TableHead><TableRow>{["Joined", "Guest", "Party", "Store", "Waited", "Status"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead>
              <TableBody>{rows.map(r => { const m = waitedMins(r), over = r.quoted != null && r.status !== "left" && m > +r.quoted;
                return <TableRow key={r.id}>
                <TableCell className="font-medium tabular-nums text-gray-900 dark:text-gray-50">{hm12(r.at, tz)}</TableCell>
                <TableCell className="whitespace-normal"><span className="block font-medium text-gray-900 dark:text-gray-50">{r.customerName || "—"}</span>{r.phone && <span className="text-xs text-gray-500 dark:text-gray-400">{ltr(r.phone)}</span>}{r.notes && <span className="block text-xs text-gray-500 dark:text-gray-400">{String(r.notes).slice(0, 80)}</span>}</TableCell>
                <TableCell className="tabular-nums">{r.party}</TableCell>
                <TableCell>{storeName(r.branchId)}</TableCell>
                <TableCell className={cx("tabular-nums", over && "font-medium text-red-600 dark:text-red-500")}>{r.status === "left" ? "—" : tr("{n} min", { n: m })}{r.quoted != null ? <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{tr("told {n} min", { n: r.quoted })}</span> : null}</TableCell>
                <TableCell><Badge variant={(STATUS[r.status] || STATUS.waiting)[1]}>{tr((STATUS[r.status] || STATUS.waiting)[0])}</Badge>{r.status === "seated" && r.seatedAt ? <span className="block text-xs text-gray-500 dark:text-gray-400">{tr("at {time}", { time: hm12(r.seatedAt, tz) })}{(r.tables || []).length ? " · " + r.tables.join(", ") : ""}</span> : null}</TableCell></TableRow>; })}</TableBody></Table>)
          : !rows.length ? <EmptyState text={tr(s.reservations.some(r => !r.deleted) ? "No reservations here for this day." : "No reservations yet. Book a table here or on the register's Tables screen; the register shows the next ones on its tables.")} />
            : <Table className="min-w-full"><TableHead><TableRow>{["Time", "Guest", "Party", "Store", "Tables", "Status"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
              <TableBody>{rows.map(r => <TableRow key={r.id} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => setForm(r)} {...rowKeys(() => setForm(r))}>
                <TableCell className="font-medium tabular-nums text-gray-900 dark:text-gray-50">{hm12(r.at, tz)}<span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{tr("{n} min", { n: +r.minutes || 90 })}</span></TableCell>
                <TableCell className="whitespace-normal"><span className="block font-medium text-gray-900 dark:text-gray-50">{r.customerName || "—"}{noShowsOf(ns, r) > (r.status === "no_show" ? 1 : 0) ? <Badge variant="error" className="ms-2" title={tr("No-shows in the last 12 months, by phone or online account")}>{noShowsOf(ns, r) === 1 ? tr("1 no-show") : tr("{n} no-shows", { n: noShowsOf(ns, r) })}</Badge> : null}</span>{r.phone && <span className="text-xs text-gray-500 dark:text-gray-400">{ltr(r.phone)}</span>}{r.notes && <span className="block text-xs text-gray-500 dark:text-gray-400">{String(r.notes).slice(0, 80)}</span>}</TableCell>
                <TableCell className="tabular-nums">{r.party}</TableCell>
                <TableCell>{storeName(r.branchId)}</TableCell>
                <TableCell className="whitespace-normal">{(r.tables || []).length ? r.tables.join(", ") : <span className="text-gray-500 dark:text-gray-400">{tr("Any table")}</span>}</TableCell>
                <TableCell><Badge variant={(STATUS[r.status] || STATUS.booked)[1]}>{tr((STATUS[r.status] || STATUS.booked)[0])}</Badge>{r.status === "seated" && r.seatedAt ? <span className="block text-xs text-gray-500 dark:text-gray-400">{tr("at {time}", { time: hm12(r.seatedAt, tz) })}</span> : null}</TableCell>
                <TableCell className="text-end"><div className="flex justify-end gap-2">{r.status === "booked" ? <>
                  <Button type="button" variant="secondary" onClick={e => { e.stopPropagation(); void setStatus(r, "seated"); }} className="px-2.5 py-1.5">{tr("Seated")}</Button>
                  <Button type="button" variant="secondary" onClick={e => { e.stopPropagation(); void setStatus(r, "no_show"); }} className="px-2.5 py-1.5">{tr("No-show")}</Button></>
                  : <Button type="button" variant="ghost" onClick={e => { e.stopPropagation(); void setStatus(r, "booked"); }} className="px-2.5 py-1.5">{tr("Back to Booked")}</Button>}</div></TableCell></TableRow>)}</TableBody></Table>}
        </div>
      </div>
      {cfgOpen && <BookSettings s={s} onClose={() => setCfgOpen(false)} />}
      {form !== undefined && <ResForm r={form} s={s} tz={tz} day={d} by={who(staff)} onClose={() => setForm(undefined)} />}
    </>
  );
}

function ResForm({ r, s, tz, day, by, onClose }: { r: Row | null; s: S; tz: string; day: string; by: string; onClose: () => void }) {
  const stores = s.branches.filter(b => live(b) && b.active !== false);
  const [v, setV] = useState({ br: r?.branchId || (stores.length === 1 ? stores[0].id : ""), date: r ? wall(r.at, tz).date : day, time: r ? hm(r.at, tz) : "19:00", party: String(r?.party ?? 2), minutes: String(r?.minutes ?? bookCfg(s).kept),
    name: r?.customerName || "", phone: r?.phone || "", notes: r?.notes || "" }), [tbl, setTbl] = useState<string[]>(r?.tables || []);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: string) => { setErr(""); setV(p => ({ ...p, [k]: x })); };
  // no-shows by this phone in the last 12 months (this booking's own one not counted)
  const missed = noShowsOf(noShowIndex(s.reservations.filter(x => x.id !== r?.id)), { phone: v.phone, webUser: r?.webUser });
  const tables = v.br ? tablesAt(s, v.br) : [], secs = [...new Set(tables.map(t => t.section))];
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.time), at = v.date && m ? dayStart(v.date, tz, +m[1] * 60 + +m[2]).toISOString() : "";
  const seats = tables.filter(t => tbl.includes(t.name)).reduce((a, t) => a + t.seats, 0);
  const clash = at && v.br && tbl.length ? clashes(s.reservations, { id: r?.id, branchId: v.br, at, minutes: +v.minutes || 90, tables: tbl }) : [];
  async function save() {
    if (!v.br) return setErr(tr("Pick the store.")); if (!at) return setErr(tr("Enter the date and time."));
    const party = Math.round(+v.party); if (!(party >= 1 && party <= 500)) return setErr(tr("Enter how many guests (1 to 500)."));
    if (!v.name.trim() && !v.phone.trim()) return setErr(tr("Enter the guest's name or phone."));
    const d = { branchId: v.br, at, party, minutes: Math.min(720, Math.max(15, Math.round(+v.minutes) || 90)), customerName: v.name.trim() || null, phone: v.phone.trim() || null, tables: tbl.filter(t => tables.some(x => x.name === t)), notes: v.notes.trim() || null };
    setBusy(true);
    try { await put("reservations", r?.id || newId("rs"), r ? d : { ...d, status: "booked", source: "portal", createdBy: by, deleted: false }); toast(tr(r ? "Reservation saved" : "Reservation added")); onClose(); }
    catch { setErr(tr("Couldn't save the reservation.")); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] w-full gap-4 overflow-y-auto overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr(r ? "Edit Reservation" : "New Reservation")}</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <F l={tr("Store")} req full><SelectNative value={v.br} onChange={e => { set("br", e.target.value); setTbl([]); }}><option value="">{tr("Pick a store")}</option>{stores.map(b => <option key={b.id} value={b.id}>{nm(b)}</option>)}</SelectNative></F>
          <F l={tr("Date")} req><DateInput value={v.date} onChange={x => set("date", x)} /></F>
          <F l={tr("Time")} req><Input type="time" value={v.time} onChange={e => set("time", e.target.value)} /></F>
          <F l={tr("Guests")} req><Input type="number" inputMode="numeric" min={1} max={500} value={v.party} onChange={e => set("party", e.target.value)} /></F>
          <F l={tr("Table Kept For")} help={tr("Minutes, from the booked time.")}><Input type="number" inputMode="numeric" min={15} max={720} step={15} value={v.minutes} onChange={e => set("minutes", e.target.value)} /></F>
          <F l={tr("Name")}><Input maxLength={120} value={v.name} onChange={e => set("name", e.target.value)} /></F>
          <F l={tr("Phone")}><Input type="tel" maxLength={40} value={v.phone} onChange={e => set("phone", e.target.value)} /></F>
          {missed > 0 && <Callout role="status" className="col-span-full" variant="warning" title={missed === 1 ? tr("This guest missed 1 booking in the last 12 months.") : tr("This guest missed {n} bookings in the last 12 months.", { n: missed })} />}
          <F l={tr("Tables")} full help={!v.br ? tr("Pick the store first.") : !tables.length ? tr("This store has no tables yet (Manage → Stores → the store → Sections & Tables). The booking can still be made.") : tr("None picked: any free table.") + (seats ? " " + tr("Picked tables seat {n}.", { n: seats }) : "")}>
            {tables.length ? <div className="space-y-2">{secs.map(sec => <div key={sec || "-"}>{secs.length > 1 && <p className="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">{sec || tr("Other")}</p>}
              <div className="flex flex-wrap gap-1.5">{tables.filter(t => t.section === sec).map(t => { const on = tbl.includes(t.name);
                return <Button key={t.name} type="button" variant="secondary" aria-pressed={on} onClick={() => setTbl(on ? tbl.filter(x => x !== t.name) : [...tbl, t.name])}
                  className={cx("px-2.5 py-1", on && "border-blue-500 dark:border-blue-500")}>{t.name}{t.seats ? <span className="ms-1 text-xs text-gray-500 dark:text-gray-400">· {t.seats}</span> : null}</Button>; })}</div></div>)}</div> : null}</F>
          {clash.length > 0 && <Callout className="col-span-full" variant="warning" title={tr("A table is already booked then")}>
            {clash.map(x => <p key={x.id}>{tr("{tables}: {who} at {time} ({n} guests)", { tables: (x.tables || []).filter((t: string) => tbl.includes(t)).join(", "), who: x.customerName || (x.phone ? ltr(x.phone) : tr("a booking")), time: hm12(String(x.at), tz), n: x.party })}</p>)}</Callout>}
          <F l={tr("Notes")} full><Textarea rows={2} maxLength={500} placeholder={tr("e.g. Birthday, high chair")} value={v.notes} onChange={e => set("notes", e.target.value)} /></F>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {r && r.status !== "cancelled" && <Button variant="destructive" type="button" className="sm:me-auto" onClick={async () => { if (!(await askYes(tr("Cancel the reservation for {name}?", { name: r.customerName || (r.phone ? ltr(r.phone) : tr("this guest")) }), tr("Cancel Reservation"), true))) return; try { await put("reservations", r.id, { status: "cancelled" }); toast(tr("Reservation cancelled")); onClose(); } catch { toast(tr("Couldn't cancel the reservation."), "error"); } }}>{tr("Cancel Reservation")}</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Close")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : tr("Save")}</Button></div>
        </form>
        <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/** online booking (settings "reservations"): the ordering page's Book a Table, with its defaults; the server reads the same document */
const BOOK_DEF = { online: false, branchIds: [] as string[], slot: 30, kept: 90, maxParty: 8, maxGuests: 0, lead: 60, days: 30, note: "", mailCustomer: true, remind: 3, storeEmails: [] as string[], noShowLimit: 0 };
const bookCfg = (s: S) => ({ ...BOOK_DEF, ...((s.settings.find(x => x.id === "reservations") || {}) as Partial<typeof BOOK_DEF>) });

function BookSettings({ s, onClose }: { s: S; onClose: () => void }) {
  const c0 = bookCfg(s), stores = s.branches.filter(b => live(b) && b.active !== false);
  const [v, setV] = useState({ ...c0, slot: String(c0.slot), kept: String(c0.kept), maxParty: String(c0.maxParty), maxGuests: String(c0.maxGuests || ""), lead: String(c0.lead), days: String(c0.days), remind: String(c0.remind ?? 3), noShowLimit: String(c0.noShowLimit || 0), mails: (c0.storeEmails || []).join(", ") });
  const [on, setOn] = useState<string[]>(c0.branchIds || []), [err, setErr] = useState(""), [busy, setBusy] = useState<"" | "save" | "test">(""), [dirty, setDirty] = useState(false);
  const mailList = String(v.mails || "").split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
  const set = (k: string, x: any) => { setErr(""); setDirty(true); setV(p => ({ ...p, [k]: x })); };
  const num = (x: string, lo: number, hi: number, d: number) => { const n = Math.round(+x); return x.trim() === "" || isNaN(n) ? d : Math.min(hi, Math.max(lo, n)); };
  async function save() {
    const bad = mailList.filter(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)); if (bad.length) return setErr(tr("Check {x}: it isn't an email address.", { x: bad.join(", ") }));
    if (mailList.length > 5) return setErr(tr("Up to 5 store addresses."));
    const d = { online: !!v.online, branchIds: on.filter(id => stores.some(b => b.id === id)), slot: num(v.slot, 15, 120, 30), kept: num(v.kept, 15, 720, 90), maxParty: num(v.maxParty, 1, 500, 8),
      maxGuests: num(v.maxGuests, 0, 100000, 0), lead: num(v.lead, 0, 10080, 60), days: num(v.days, 1, 180, 30), note: String(v.note || "").trim().slice(0, 500),
      mailCustomer: v.mailCustomer !== false, remind: num(v.remind, 0, 48, 3), storeEmails: [...new Set(mailList)], noShowLimit: num(v.noShowLimit, 0, 10, 0) };
    setBusy("save");
    try { await put("settings", "reservations", d); toast(tr(d.online ? "Online booking is on" : "Online booking saved")); onClose(); }
    catch { setErr(tr("Couldn't save. Only owners and admins can change online booking.")); } finally { setBusy(""); }
  }
  async function test() {
    setErr(""); setBusy("test");
    try { const { data, error } = await sb.functions.invoke("booking-emails", { body: { test: true } });
      if (error) { const m = await (error as any).context?.json?.().catch(() => null); return setErr(m?.error || tr("Couldn't send the test.")); }
      toast(tr("Test sent to {x}", { x: (data?.to || mailList).join(", ") })); }
    catch { setErr(tr("Couldn't send the test. Check your connection.")); } finally { setBusy(""); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] w-full gap-4 overflow-y-auto overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr("Online Booking")}</DialogTitle></DialogHeader>
        <form className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <div className="col-span-full flex items-start gap-3"><Switch id="bkOn" checked={!!v.online} onCheckedChange={x => set("online", x)} />
            <Label htmlFor="bkOn" className="cursor-pointer"><span className="block font-medium text-gray-900 dark:text-gray-50">{tr("Customers can book a table on your ordering page")}</span>
              <span className="text-gray-500 dark:text-gray-400">{tr("A Book a Table link shows on each brand's page. Customers sign in, as for orders; bookings come here and to the register.")}</span></Label></div>
          <F l={tr("Stores")} full help={tr("None ticked: every store of the brand.")}>
            <div className="flex flex-wrap gap-x-5 gap-y-2">{stores.map(b => <Label key={b.id} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <Checkbox checked={on.includes(b.id)} onCheckedChange={x => setOn(x ? [...on, b.id] : on.filter(id => id !== b.id))} />{nm(b)}</Label>)}</div></F>
          <F l={tr("Times Every")} help={tr("Minutes between the times shown, from opening (15 to 120).")}><Input type="number" inputMode="numeric" min={15} max={120} step={15} value={v.slot} onChange={e => set("slot", e.target.value)} /></F>
          <F l={tr("Table Kept For")} help={tr("Minutes per booking; also the default for new reservations.")}><Input type="number" inputMode="numeric" min={15} max={720} step={15} value={v.kept} onChange={e => set("kept", e.target.value)} /></F>
          <F l={tr("Largest Party Online")} help={tr("Bigger groups are asked to call.")}><Input type="number" inputMode="numeric" min={1} max={500} value={v.maxParty} onChange={e => set("maxParty", e.target.value)} /></F>
          <F l={tr("Guests at Once, per Store")} help={tr("A time is full when bookings then reach this. Empty: no limit.")}><Input type="number" inputMode="numeric" min={0} placeholder={tr("No limit")} value={v.maxGuests} onChange={e => set("maxGuests", e.target.value)} /></F>
          <F l={tr("Book at Least")} help={tr("Minutes before the time.")}><Input type="number" inputMode="numeric" min={0} max={10080} step={15} value={v.lead} onChange={e => set("lead", e.target.value)} /></F>
          <F l={tr("Book up To")} help={tr("Days ahead.")}><Input type="number" inputMode="numeric" min={1} max={180} value={v.days} onChange={e => set("days", e.target.value)} /></F>
          <F l={tr("No-shows Before Calling")} help={tr("A guest who missed this many bookings in the last 12 months (by their account or phone) is asked to call to book.")}>
            <SelectNative value={v.noShowLimit} onChange={e => set("noShowLimit", e.target.value)}>{[["0", "Never: always book online"], ["1", "1 no-show"], ["2", "2 no-shows"], ["3", "3 no-shows"], ["5", "5 no-shows"]].map(([k, l]) => <option key={k} value={k}>{tr(l)}</option>)}</SelectNative></F>
          <F l={tr("Note for Customers")} full><Textarea rows={2} maxLength={500} placeholder={tr("e.g. We keep tables for 15 minutes after the booked time.")} value={v.note} onChange={e => set("note", e.target.value)} /></F>
          <div className="col-span-full border-t border-gray-200 pt-5 dark:border-gray-800"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Emails")}</h3>
            <p className="mt-1 text-gray-500 dark:text-gray-400">{tr("For online bookings. Customers who signed in with a phone number and gave no email don't get them.")}</p></div>
          <div className="col-span-full flex items-start gap-3"><Switch id="bkMail" checked={v.mailCustomer !== false} onCheckedChange={x => set("mailCustomer", x)} />
            <Label htmlFor="bkMail" className="cursor-pointer"><span className="block font-medium text-gray-900 dark:text-gray-50">{tr("Email customers about their booking")}</span>
              <span className="text-gray-500 dark:text-gray-400">{tr("When they book, when you change the time or guests, and when it's cancelled.")}</span></Label></div>
          <F l={tr("Reminder")} help={tr("Not sent for a booking made within this time.")}>
            <SelectNative value={v.remind} disabled={v.mailCustomer === false} onChange={e => set("remind", e.target.value)}>
              {[["0", "No reminder"], ["1", "1 hour before"], ["2", "2 hours before"], ["3", "3 hours before"], ["6", "6 hours before"], ["24", "1 day before"]].map(([k, l]) => <option key={k} value={k}>{tr(l)}</option>)}</SelectNative></F>
          <F l={tr("Tell the Store At")} help={tr("Email addresses, separated by commas (up to 5): new online bookings, and ones the customer cancels.")}>
            <Input type="text" inputMode="email" autoComplete="off" placeholder="bookings@example.com" value={v.mails} onChange={e => set("mails", e.target.value)} /></F>
          <p className="col-span-full text-gray-500 dark:text-gray-400">{tr("Times follow each store's opening hours (Manage → Stores), with the last one 30 minutes before closing.")}</p>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" className="sm:me-auto" disabled={!!busy || dirty || !(c0.storeEmails || []).length} isLoading={busy === "test"}
              title={dirty ? tr("Save first") : ""} onClick={() => void test()}>{tr("Send a Test")}</Button>
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Cancel")}</Button><Button type="submit" disabled={!!busy}>{busy === "save" ? tr("Saving…") : tr("Save")}</Button></div>
        </form>
        <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
