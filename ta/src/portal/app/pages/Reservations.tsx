// Reservations: table bookings for a store at a time, for a party, on its tables (Stores → Sections & Tables), plus the register's walk-in
// waitlist and the online booking settings. Same data and rules as the previous back office (skwyd/pages/Reservations.tsx).
// A reservation can be cancelled (stays in the day's list) or deleted (moves to Deleted, where it can be restored).
import { useState } from "react";
import { RiAddLine, RiArrowLeftSLine, RiArrowRightSLine, RiGlobalLine } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { type S } from "@/skwyd/crud/CrudPage";
import { addDay, dayStart, tzOf, wall } from "@/skwyd/ui/date-lib";
import { dmy, today, who } from "@/skwyd/pages/em";
import { clashes } from "@/pos/lib/reservations";
import { avgWait, isWalkin, waitedMins } from "@/pos/lib/waitlist";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { say as toast } from "../cc-lib";
import { DateField } from "../ui/Form";
import { None } from "../ui/Sections";
import { Toasts } from "../ui/Toasts";
import { RestoreButton } from "../ui/Deleted";
import { useDeleted } from "../ui/deleted-lib";
import { Confirm, StoreFilter } from "./Team";

const Fld = ({ l, req, full, help, children }: { l: string; req?: boolean; full?: boolean; help?: string; children?: React.ReactNode }) =>
  <div className={cx("space-y-2", full && "col-span-full")}><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{l}{req && <span className="text-red-600 dark:text-red-500"> *</span>}</span>{children}{help && <p className="text-xs text-gray-500">{help}</p>}</div>;
const STATUS: Record<string, [string, "default" | "success" | "warning" | "error" | "neutral"]> = {
  booked: ["Booked", "default"], seated: ["Seated", "success"], no_show: ["No-show", "error"], cancelled: ["Cancelled", "neutral"],
  waiting: ["Waiting", "warning"], left: ["Left", "neutral"] };
const p2 = (n: number) => String(n).padStart(2, "0");
/** the time of a moment as HH:MM on the business's clock */
const hm = (t: string, tz: string) => { const w = wall(t, tz); return p2(w.h) + ":" + p2(w.m); };
/** the same, as shown: 12-hour with AM/PM ("7:30 PM") */
const hm12 = (t: string, tz: string) => { const w = wall(t, tz); return (w.h % 12 || 12) + ":" + p2(w.m) + " " + (w.h < 12 ? "AM" : "PM"); };
/** the store's tables (Manage → Stores → Sections & Tables), by name */
const tablesAt = (s: S, b: string) => (((s.settings.find(x => x.id === "tables") || {}) as any)[b] || []).map((t: any) => ({ name: String(t?.name || "").trim(), section: t?.section || "", seats: +t?.seats || 0 })).filter((t: any) => t.name) as { name: string; section: string; seats: number }[];
export default function Reservations() {
  const s = useS(["reservations", "branches", "brands", "settings"]), { staff } = useAuth();
  const [day, setDay] = useState(""), [tab, setTab] = useState("booked"), [br, setBr] = useState(""), [brand, setBrand] = useState(""), [q, setQ] = useState(""), [form, setForm] = useState<Row | null | undefined>(undefined), [cfgOpen, setCfgOpen] = useState(false), D = useDeleted({ col: "reservations", what: "reservations", name: r => String(r.customerName || r.phone || "Guest") + " · " + (+r.party || 0) + " guests", sub: r => (r.at ? new Date(r.at).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "") + (r.phone && r.customerName ? " · " + r.phone : "") });
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const tz = tzOf(s.settings.find(x => x.id === "company")), d = day || today(tz);
  const stores = s.branches.filter(b => live(b) && b.active !== false && (!brand || b.brandId === brand)), qq = q.trim().toLowerCase();
  const ofDay = s.reservations.filter(r => !!r.deleted === D.on && wall(r.at, tz).date === d && stores.some(b => b.id === r.branchId) && (!br || r.branchId === br)
    && (!qq || (String(r.customerName || "") + " " + String(r.phone || "") + " " + String(r.notes || "")).toLowerCase().includes(qq)));
  // walk-ins (the register's waitlist) have their own tab; the others are the bookings
  const inTab = (r: Row, k: string) => k === "walkin" ? isWalkin(r) : !isWalkin(r) && (k === "all" || (k === "other" ? ["no_show", "cancelled"].includes(r.status) : r.status === k));
  const n = (k: string) => ofDay.filter(r => inTab(r, k)).length, guests = (k: string) => ofDay.filter(r => inTab(r, k)).reduce((a, r) => a + (+r.party || 0), 0);
  const rows = ofDay.filter(r => inTab(r, tab)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const setStatus = async (r: Row, status: string) => { try { await put("reservations", r.id, { status }); toast(STATUS[status][0] + ": " + (r.customerName || "the booking")); } catch { toast("Couldn't save.", "error"); } };
  const gone = s.reservations.filter(r => r.deleted).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const walk = ofDay.filter(isWalkin), d0 = +dayStart(d, tz), d1 = +dayStart(addDay(d, 1), tz), wAvg = avgWait(walk, null, d0, d1);
  const told = walk.filter(r => r.status === "seated" && r.quoted != null), tAvg = told.length ? Math.round(told.reduce((a, r) => a + +r.quoted, 0) / told.length) : null;
  const storeName = (id: string) => s.branches.find(b => b.id === id)?.name || "—";
  return (
    <>
      <Toasts />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Reservations</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => setCfgOpen(true)} className="gap-2"><RiGlobalLine className="-ml-1 size-4" aria-hidden="true" />Online booking{bookCfg(s).online ? <Badge variant="success" className="ms-1">On</Badge> : null}</Button>
            {!D.on && <Button type="button" onClick={() => setForm(null)} className="gap-2"><RiAddLine className="-ml-1 size-4" aria-hidden="true" />New reservation</Button>}</div></div>
        {D.button(gone)}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="secondary" aria-label="Day before" className="size-9 p-0" onClick={() => setDay(addDay(d, -1))}><RiArrowLeftSLine className="size-5" aria-hidden="true" /></Button>
            <div className="w-44"><DateField value={d} onChange={v => setDay(v || "")} /></div>
            <Button type="button" variant="secondary" aria-label="Day after" className="size-9 p-0" onClick={() => setDay(addDay(d, 1))}><RiArrowRightSLine className="size-5" aria-hidden="true" /></Button>
            {d !== today(tz) && <Button type="button" variant="ghost" onClick={() => setDay("")}>Today</Button>}
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center">
            <Searchbar type="search" className="w-full sm:w-64" placeholder="Search name or phone..." value={q} onChange={e => setQ(e.target.value)} />
            <StoreFilter s={s} brand={brand} setBrand={setBrand} branch={br} setBranch={setBr} /></div>
        </div>
        <Tabs value={tab} onValueChange={setTab}><TabsList variant="solid">{([["booked", `Booked (${n("booked")})`], ["seated", `Seated (${n("seated")})`], ["other", `No-show & Cancelled (${n("other")})`], ["all", `All (${n("all")})`], ["walkin", `Walk-ins (${n("walkin")})`]] as [string, string][]).map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList></Tabs>
        <p className="text-sm text-gray-500 dark:text-gray-400">{dmy(d)} · {tab === "walkin"
          ? `${walk.length} walk-in${walk.length === 1 ? "" : "s"} on the waitlist · ${walk.filter(r => r.status === "seated").length} seated · ${walk.filter(r => r.status === "left").length} left`
            + (wAvg != null ? ` · average wait ${wAvg} min` + (tAvg != null ? ` (told ${tAvg} min)` : "") : "")
          : `${guests("booked") + guests("seated")} guests booked or seated`}</p>
        <div>
          {tab === "walkin" ? (!rows.length ? <None t="No walk-ins on the waitlist this day. The register adds them under Tables → Waitlist when the tables are full." />
            : <TableRoot><Table><TableHead><TableRow>{["Joined", "Guest", "Party", "Store", "Waited", "Status"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
              <TableBody>{rows.map(r => { const m = waitedMins(r), over = r.quoted != null && r.status !== "left" && m > +r.quoted;
                return <TableRow key={r.id}>
                <TableCell className="font-medium tabular-nums text-gray-900 dark:text-gray-50">{hm12(r.at, tz)}</TableCell>
                <TableCell className="whitespace-normal"><span className="block font-medium text-gray-900 dark:text-gray-50">{r.customerName || "—"}</span>{r.phone && <span className="text-xs text-gray-500 dark:text-gray-400">{r.phone}</span>}{r.notes && <span className="block text-xs text-gray-500 dark:text-gray-400">{String(r.notes).slice(0, 80)}</span>}</TableCell>
                <TableCell className="tabular-nums">{r.party}</TableCell>
                <TableCell>{storeName(r.branchId)}</TableCell>
                <TableCell className={cx("tabular-nums", over && "font-medium text-red-600 dark:text-red-500")}>{r.status === "left" ? "—" : m + " min"}{r.quoted != null ? <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">told {r.quoted} min</span> : null}</TableCell>
                <TableCell><Badge variant={(STATUS[r.status] || STATUS.waiting)[1]}>{(STATUS[r.status] || STATUS.waiting)[0]}</Badge>{r.status === "seated" && r.seatedAt ? <span className="block text-xs text-gray-500 dark:text-gray-400">at {hm12(r.seatedAt, tz)}{(r.tables || []).length ? " · " + r.tables.join(", ") : ""}</span> : null}</TableCell></TableRow>; })}</TableBody></Table></TableRoot>)
          : !rows.length ? <None t={s.reservations.some(r => !r.deleted) ? D.on ? "No deleted reservations this day." : "No reservations here for this day." : "No reservations yet. Book a table here or on the register's Tables screen; the register shows the next ones on its tables."} />
            : <TableRoot><Table><TableHead><TableRow>{["Time", "Guest", "Party", "Store", "Tables", "Status"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
              <TableBody>{rows.map(r => <TableRow key={r.id} className={cx(!D.on && "cursor-pointer hover:bg-gray-50 hover:dark:bg-gray-900")} onClick={() => !D.on && setForm(r)}>
                <TableCell className="font-medium tabular-nums text-gray-900 dark:text-gray-50">{hm12(r.at, tz)}<span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{+r.minutes || 90} min</span></TableCell>
                <TableCell className="whitespace-normal"><span className="block font-medium text-gray-900 dark:text-gray-50">{r.customerName || "—"}</span>{r.phone && <span className="text-xs text-gray-500 dark:text-gray-400">{r.phone}</span>}{r.notes && <span className="block text-xs text-gray-500 dark:text-gray-400">{String(r.notes).slice(0, 80)}</span>}</TableCell>
                <TableCell className="tabular-nums">{r.party}</TableCell>
                <TableCell>{storeName(r.branchId)}</TableCell>
                <TableCell className="whitespace-normal">{(r.tables || []).length ? r.tables.join(", ") : <span className="text-gray-500 dark:text-gray-400">Any</span>}</TableCell>
                <TableCell><Badge variant={(STATUS[r.status] || STATUS.booked)[1]}>{(STATUS[r.status] || STATUS.booked)[0]}</Badge>{r.status === "seated" && r.seatedAt ? <span className="block text-xs text-gray-500 dark:text-gray-400">at {hm12(r.seatedAt, tz)}</span> : null}</TableCell>
                <TableCell className="text-end"><div className="flex justify-end gap-2">{D.on ? <RestoreButton busy={D.busy === r.id} onClick={() => void D.back(r)} /> : r.status === "booked" ? <>
                  <Button type="button" variant="secondary" onClick={e => { e.stopPropagation(); void setStatus(r, "seated"); }} className="px-2.5 py-1.5">Seated</Button>
                  <Button type="button" variant="secondary" onClick={e => { e.stopPropagation(); void setStatus(r, "no_show"); }} className="px-2.5 py-1.5">No-show</Button></>
                  : <Button type="button" variant="ghost" onClick={e => { e.stopPropagation(); void setStatus(r, "booked"); }} className="px-2.5 py-1.5">Back to Booked</Button>}</div></TableCell></TableRow>)}</TableBody></Table></TableRoot>}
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
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [ask, setAsk] = useState<"" | "delete" | "cancel">(""), set = (k: string, x: string) => { setErr(""); setV(p => ({ ...p, [k]: x })); };
  const tables = v.br ? tablesAt(s, v.br) : [], secs = [...new Set(tables.map(t => t.section))];
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.time), at = v.date && m ? dayStart(v.date, tz, +m[1] * 60 + +m[2]).toISOString() : "";
  const seats = tables.filter(t => tbl.includes(t.name)).reduce((a, t) => a + t.seats, 0);
  const clash = at && v.br && tbl.length ? clashes(s.reservations, { id: r?.id, branchId: v.br, at, minutes: +v.minutes || 90, tables: tbl }) : [];
  async function save() {
    if (!v.br) return setErr("Pick the store."); if (!at) return setErr("Enter the date and time.");
    const party = Math.round(+v.party); if (!(party >= 1 && party <= 500)) return setErr("Enter how many guests (1 to 500).");
    if (!v.name.trim() && !v.phone.trim()) return setErr("Enter the guest's name or phone.");
    const d = { branchId: v.br, at, party, minutes: Math.min(720, Math.max(15, Math.round(+v.minutes) || 90)), customerName: v.name.trim() || null, phone: v.phone.trim() || null, tables: tbl.filter(t => tables.some(x => x.name === t)), notes: v.notes.trim() || null };
    setBusy(true);
    try { await put("reservations", r?.id || newId("rs"), r ? d : { ...d, status: "booked", source: "portal", createdBy: by, deleted: false }); toast(r ? "Reservation saved" : "Reservation added"); onClose(); }
    catch { setErr("Couldn't save the reservation."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{r ? "Edit reservation" : "New reservation"}</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <Fld l="Store" req full><Select value={v.br} onValueChange={x => { set("br", x); setTbl([]); }}><SelectTrigger aria-label="Store"><SelectValue placeholder="Pick a store" /></SelectTrigger><SelectContent>{stores.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>
          <Fld l="Date" req><DateField value={v.date} onChange={x => set("date", x)} /></Fld>
          <Fld l="Time" req><Input type="time" value={v.time} onChange={e => set("time", e.target.value)} /></Fld>
          <Fld l="Guests" req><Input type="number" inputMode="numeric" min={1} max={500} value={v.party} onChange={e => set("party", e.target.value)} /></Fld>
          <Fld l="Table Kept For" help="Minutes, from the booked time."><Input type="number" inputMode="numeric" min={15} max={720} step={15} value={v.minutes} onChange={e => set("minutes", e.target.value)} /></Fld>
          <Fld l="Name"><Input maxLength={120} value={v.name} onChange={e => set("name", e.target.value)} /></Fld>
          <Fld l="Phone"><Input type="tel" maxLength={40} value={v.phone} onChange={e => set("phone", e.target.value)} /></Fld>
          <Fld l="Tables" full help={!v.br ? "Pick the store first." : !tables.length ? "This store has no tables yet (Manage → Stores → the store → Sections & Tables). The booking can still be made." : "None picked: any free table." + (seats ? ` Picked tables seat ${seats}.` : "")}>
            {tables.length ? <div className="space-y-2">{secs.map(sec => <div key={sec || "-"}>{secs.length > 1 && <p className="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">{sec || "Other"}</p>}
              <div className="flex flex-wrap gap-1.5">{tables.filter(t => t.section === sec).map(t => { const on = tbl.includes(t.name);
                return <Button key={t.name} type="button" variant="secondary" aria-pressed={on} onClick={() => setTbl(on ? tbl.filter(x => x !== t.name) : [...tbl, t.name])}
                  className={cx("px-2.5 py-1", on && "border-blue-500 dark:border-blue-500")}>{t.name}{t.seats ? <span className="ms-1 text-xs text-gray-500 dark:text-gray-400">· {t.seats}</span> : null}</Button>; })}</div></div>)}</div> : null}</Fld>
          {clash.length > 0 && <div className="col-span-full rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-400"><p className="font-semibold">A table is already booked then</p>
            {clash.map(x => <p key={x.id}>{(x.tables || []).filter((t: string) => tbl.includes(t)).join(", ")}: {x.customerName || x.phone || "a booking"} at {hm12(String(x.at), tz)} ({x.party} guests)</p>)}</div>}
          <Fld l="Notes" full><Textarea rows={2} maxLength={500} placeholder="e.g. Birthday, high chair" value={v.notes} onChange={e => set("notes", e.target.value)} /></Fld>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {r && <div className="flex gap-2 sm:me-auto"><Button variant="destructive" type="button" onClick={() => setAsk("delete")}>Delete</Button>
              {r.status !== "cancelled" && <Button variant="secondary" type="button" onClick={() => setAsk("cancel")}>Cancel reservation</Button>}</div>}
            <Button variant="secondary" type="button" onClick={onClose}>Close</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div>
        </form>
        {r && ask && <Confirm danger title={ask === "delete" ? "Delete this reservation?" : "Cancel this reservation?"} ok={ask === "delete" ? "Delete" : "Cancel reservation"}
          text={(ask === "delete" ? "It moves to Deleted, where it can be restored. " : "") + `The booking for ${r.customerName || r.phone || "this guest"}.`} onClose={() => setAsk("")}
          onGo={async () => { try { await put("reservations", r.id, ask === "delete" ? { deleted: true } : { status: "cancelled" }); toast(ask === "delete" ? "Reservation deleted" : "Reservation cancelled"); onClose(); } catch { toast("Couldn't save the reservation.", "error"); } }} />}
      </DialogContent>
    </Dialog>);
}

/** online booking (settings "reservations"): the ordering page's Book a Table, with its defaults; the server reads the same document */
const BOOK_DEF = { online: false, branchIds: [] as string[], slot: 30, kept: 90, maxParty: 8, maxGuests: 0, lead: 60, days: 30, note: "", mailCustomer: true, remind: 3, storeEmails: [] as string[] };
const bookCfg = (s: S) => ({ ...BOOK_DEF, ...((s.settings.find(x => x.id === "reservations") || {}) as Partial<typeof BOOK_DEF>) });

function BookSettings({ s, onClose }: { s: S; onClose: () => void }) {
  const c0 = bookCfg(s), stores = s.branches.filter(b => live(b) && b.active !== false);
  const [v, setV] = useState({ ...c0, slot: String(c0.slot), kept: String(c0.kept), maxParty: String(c0.maxParty), maxGuests: String(c0.maxGuests || ""), lead: String(c0.lead), days: String(c0.days), remind: String(c0.remind ?? 3), mails: (c0.storeEmails || []).join(", ") });
  const [on, setOn] = useState<string[]>(c0.branchIds || []), [err, setErr] = useState(""), [busy, setBusy] = useState<"" | "save" | "test">(""), [dirty, setDirty] = useState(false);
  const mailList = String(v.mails || "").split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
  const set = (k: string, x: any) => { setErr(""); setDirty(true); setV(p => ({ ...p, [k]: x })); };
  const num = (x: string, lo: number, hi: number, d: number) => { const n = Math.round(+x); return x.trim() === "" || isNaN(n) ? d : Math.min(hi, Math.max(lo, n)); };
  async function save() {
    const bad = mailList.filter(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)); if (bad.length) return setErr("Check " + bad.join(", ") + ": it isn't an email address.");
    if (mailList.length > 5) return setErr("Up to 5 store addresses.");
    const d = { online: !!v.online, branchIds: on.filter(id => stores.some(b => b.id === id)), slot: num(v.slot, 15, 120, 30), kept: num(v.kept, 15, 720, 90), maxParty: num(v.maxParty, 1, 500, 8),
      maxGuests: num(v.maxGuests, 0, 100000, 0), lead: num(v.lead, 0, 10080, 60), days: num(v.days, 1, 180, 30), note: String(v.note || "").trim().slice(0, 500),
      mailCustomer: v.mailCustomer !== false, remind: num(v.remind, 0, 48, 3), storeEmails: [...new Set(mailList)] };
    setBusy("save");
    try { await put("settings", "reservations", d); toast(d.online ? "Online booking is on" : "Online booking saved"); onClose(); }
    catch { setErr("Couldn't save. Only owners and admins can change online booking."); } finally { setBusy(""); }
  }
  async function test() {
    setErr(""); setBusy("test");
    try { const { data, error } = await sb.functions.invoke("booking-emails", { body: { test: true } });
      if (error) { const m = await (error as any).context?.json?.().catch(() => null); return setErr(m?.error || "Couldn't send the test."); }
      toast("Test sent to " + (data?.to || mailList).join(", ")); }
    catch { setErr("Couldn't send the test. Check your connection."); } finally { setBusy(""); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Online booking</DialogTitle></DialogHeader>
        <form className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <div className="col-span-full flex items-start gap-3"><Switch id="bkOn" checked={!!v.online} onCheckedChange={x => set("online", x)} />
            <Label htmlFor="bkOn" className="cursor-pointer"><span className="block font-medium text-gray-900 dark:text-gray-50">Customers can book a table on your ordering page</span>
              <span className="text-gray-500 dark:text-gray-400">A Book a Table link shows on each brand's page. Customers sign in, as for orders; bookings come here and to the register.</span></Label></div>
          <Fld l="Stores" full help="None ticked: every store of the brand.">
            <div className="flex flex-wrap gap-x-5 gap-y-2">{stores.map(b => <Label key={b.id} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <Checkbox checked={on.includes(b.id)} onCheckedChange={x => setOn(x ? [...on, b.id] : on.filter(id => id !== b.id))} />{b.name}</Label>)}</div></Fld>
          <Fld l="Times Every" help="Minutes between the times shown, from opening (15 to 120)."><Input type="number" inputMode="numeric" min={15} max={120} step={15} value={v.slot} onChange={e => set("slot", e.target.value)} /></Fld>
          <Fld l="Table Kept For" help="Minutes per booking; also the default for new reservations."><Input type="number" inputMode="numeric" min={15} max={720} step={15} value={v.kept} onChange={e => set("kept", e.target.value)} /></Fld>
          <Fld l="Largest Party Online" help="Bigger groups are asked to call."><Input type="number" inputMode="numeric" min={1} max={500} value={v.maxParty} onChange={e => set("maxParty", e.target.value)} /></Fld>
          <Fld l="Guests at Once, per Store" help="A time is full when bookings then reach this. Empty: no limit."><Input type="number" inputMode="numeric" min={0} placeholder="No limit" value={v.maxGuests} onChange={e => set("maxGuests", e.target.value)} /></Fld>
          <Fld l="Book at Least" help="Minutes before the time."><Input type="number" inputMode="numeric" min={0} max={10080} step={15} value={v.lead} onChange={e => set("lead", e.target.value)} /></Fld>
          <Fld l="Book up to" help="Days ahead."><Input type="number" inputMode="numeric" min={1} max={180} value={v.days} onChange={e => set("days", e.target.value)} /></Fld>
          <Fld l="Note for Customers" full><Textarea rows={2} maxLength={500} placeholder="e.g. We keep tables for 15 minutes after the booked time." value={v.note} onChange={e => set("note", e.target.value)} /></Fld>
          <div className="col-span-full border-t border-gray-200 pt-5 dark:border-gray-800"><h3 className="font-semibold text-gray-900 dark:text-gray-50">Emails</h3>
            <p className="mt-1 text-gray-500 dark:text-gray-400">For online bookings. Customers who signed in with a phone number and gave no email don't get them.</p></div>
          <div className="col-span-full flex items-start gap-3"><Switch id="bkMail" checked={v.mailCustomer !== false} onCheckedChange={x => set("mailCustomer", x)} />
            <Label htmlFor="bkMail" className="cursor-pointer"><span className="block font-medium text-gray-900 dark:text-gray-50">Email customers about their booking</span>
              <span className="text-gray-500 dark:text-gray-400">When they book, when you change the time or guests, and when it's cancelled.</span></Label></div>
          <Fld l="Reminder" help="Not sent for a booking made within this time.">
            <Select value={v.remind} disabled={v.mailCustomer === false} onValueChange={x => set("remind", x)}><SelectTrigger aria-label="Reminder"><SelectValue /></SelectTrigger>
              <SelectContent>{[["0", "No reminder"], ["1", "1 hour before"], ["2", "2 hours before"], ["3", "3 hours before"], ["6", "6 hours before"], ["24", "1 day before"]].map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></Fld>
          <Fld l="Tell the Store at" help="Email addresses, separated by commas (up to 5): new online bookings, and ones the customer cancels.">
            <Input type="text" inputMode="email" autoComplete="off" placeholder="bookings@example.com" value={v.mails} onChange={e => set("mails", e.target.value)} /></Fld>
          <p className="col-span-full text-gray-500 dark:text-gray-400">Times follow each store's opening hours (Manage → Stores), with the last one 30 minutes before closing.</p>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" className="sm:mr-auto" disabled={!!busy || dirty || !(c0.storeEmails || []).length} isLoading={busy === "test"}
              title={dirty ? "Save first" : ""} onClick={() => void test()}>Send a Test</Button>
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!!busy}>{busy === "save" ? "Saving…" : "Save"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>);
}
