// Team (Tremor Dashboard frame): the tabs, the store filter they share, Time clock and Requests. Same data and rules as the previous
// back office (skwyd/pages/Team.tsx): settings "timeclock" (open punches and the log, changed through rpc skwyd_tc_edit, which the
// cashier and team apps use too) and table work_requests (time off and shift swaps).
import { xl } from "../ui/io-lib";
import { Info } from "../ui/Info";
import { useState } from "react";
import { RiDownload2Line } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { put, refresh, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet, money, isoNow } from "@/lib/util";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { addDays, brkHrs, d10s, dayOf, dmy, empStores, hm, inBrand, inStore, LEAVE_T, monOf, offOf, overlaps, rqDays, rqUsed, t12, tcHrs, today, who } from "@/skwyd/pages/em";
import { dayStart, tzOf } from "@/skwyd/ui/date-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { DateRangePicker } from "@/portal/insights/src/components/DatePicker";
import { dateOf, isoOf } from "../marketing-lib";
import { DateField } from "../ui/Form";
import { Err, None } from "../ui/Sections";
import { Section } from "./Catalog";

type S = Record<string, Row[]>;
export const TeamLayout = () => <Section title="Team" tabs={[["/team/time-clock", "Time clock"], ["/team/requests", "Requests"], ["/team/schedule", "Schedule"], ["/team/payroll", "Payroll"],
  ["/team/documents", "Documents"], ["/team/tasks", "Tasks"], ["/team/chat", "Team chat"], ["/team/knowledge", "Knowledge base"]]} />;

/** brand and store, as single picks (the old multi-pick values are comma lists, so the same helpers apply) */
export function StoreFilter({ s, brand, setBrand, branch, setBranch }: { s: S; brand: string; setBrand: (v: string) => void; branch: string; setBranch: (v: string) => void }) {
  const bl = s.brands.filter(b => live(b) && b.active !== false), stores = s.branches.filter(b => live(b) && b.active !== false && inBrand(s.branches, b.id, brand));
  return (
    <>
      {bl.length > 1 && <Select value={brand || "all"} onValueChange={v => { const x = v === "all" ? "" : v; setBrand(x); if (branch && !inBrand(s.branches, branch, x)) setBranch(""); }}>
        <SelectTrigger className="w-full sm:w-44" aria-label="Brand"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All brands</SelectItem>{bl.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
      <Select value={branch || "all"} onValueChange={v => setBranch(v === "all" ? "" : v)}>
        <SelectTrigger className="w-full sm:w-48" aria-label="Store"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All stores</SelectItem>{stores.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>
    </>);
}
export function Fld({ l, children, help }: { l: string; children: React.ReactNode; help?: string }) {
  return <div className="space-y-2"><span className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50">{l}<Info text={help} /></span>{children}</div>;
}
const Flags = ({ x }: { x: any }) => <>{x.source === "manual" && <Badge variant="default" className="ml-1.5" title={x.addedBy ? "Added by " + x.addedBy : undefined}>Added by hand</Badge>}{x.unscheduled && <Badge variant="neutral" className="ml-1.5">Unscheduled</Badge>}
  {x.late ? <Badge variant="error" className="ml-1.5">Late {+x.late}m</Badge> : null}{x.earlyOut ? <Badge variant="warning" className="ml-1.5">Left {+x.earlyOut}m early</Badge> : null}</>;
const R = "text-right tabular-nums";

/* ---------------- Time clock ---------------- */
export function TimeClock() {
  const s = useS(["settings", "users", "branches", "brands", "work_requests"]), { staff } = useAuth();
  const tz = tzOf(s?.settings.find(x => x.id === "company"));
  const [tab, setTab] = useState("now"), [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [emp, setEmp] = useState("");
  const [r0] = useState(() => { const t = today(tzOf(coSet())); return { from: monOf(t), to: t }; }), [from, setFrom] = useState(r0.from), [to, setTo] = useState(r0.to);
  const [edit, setEdit] = useState<any>(null), [adding, setAdding] = useState(false), [ask, setAsk] = useState<any>(null), [err, setErr] = useState("");
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const doc: any = s.settings.find(x => x.id === "timeclock") || {}, log: any[] = doc.log || [];
  const byId = Object.fromEntries(s.users.map(u => [u.id, u])), bName = (id: string) => String(s.branches.find(b => b.id === id)?.name || "—");
  const tcEdit = async (op: "clockout" | "edit" | "delete", x: { userId: string; in: string }, a?: string, b?: string) => {
    const r = await sb.rpc("skwyd_tc_edit", { p_op: op, p_user: x.userId, p_in: x.in, p_new_in: a ?? null, p_new_out: b ?? null, p_by: who(staff) }); if (r.error) throw r.error; refresh("settings"); };
  const open = Object.entries(doc.open || {}).map(([userId, o]: any) => ({ userId, ...o })).filter(o => inStore(branch, o.branchId) && inBrand(s.branches, o.branchId, brand)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const rows = log.map((x, i) => ({ ...x, i })).filter(x => x && x.in && (() => { const d = dayOf(x.in, tz); return d >= from && d <= to; })() && inStore(branch, x.branchId) && inBrand(s.branches, x.branchId, brand) && (!emp || x.userId === emp)).sort((a, b) => String(b.in).localeCompare(String(a.in)));
  // totals per employee: hours, breaks, overtime over 8 h a day, late, estimated pay for hourly / daily rates
  const tot: Record<string, { hrs: number; brk: number; days: Record<string, number>; late: number }> = {};
  rows.forEach(x => { const t = tot[x.userId] ||= { hrs: 0, brk: 0, days: {}, late: 0 }; if (x.late) t.late++; const h = tcHrs(x); t.hrs += h; t.brk += brkHrs(x); const d = dayOf(x.in, tz); t.days[d] = (t.days[d] || 0) + h; });
  const sum = Object.entries(tot).map(([id, t]) => { const u = byId[id], ot = Object.values(t.days).reduce((a, v) => a + Math.max(0, v - 8), 0);
    const p = !u || u.payRate == null || u.payRate === "" ? null : u.payType === "hourly" ? +u.payRate * t.hrs : u.payType === "daily" ? +u.payRate * Object.keys(t.days).length : null;
    return { id, name: String(u?.name || rows.find(r => r.userId === id)?.name || "—"), job: u?.jobTitle || "—", days: Object.keys(t.days).length, hrs: t.hrs, brk: t.brk, ot, p, late: t.late }; }).sort((a, b) => a.name.localeCompare(b.name));
  const used: Record<string, number> = {}, otOf = new Map<any, number>();
  rows.slice().sort((a, b) => String(a.in).localeCompare(String(b.in))).forEach(x => { const k = x.userId + "|" + dayOf(x.in, tz), h = tcHrs(x), b0 = used[k] || 0; used[k] = b0 + h; otOf.set(x, Math.max(0, b0 + h - 8) - Math.max(0, b0 - 8)); });
  const leave: { at: string; r: Row; day: string }[] = [];
  s.work_requests.filter(r => !r.deleted && r.status === "approved" && r.kind === "time_off" && (r.leaveType === "annual" || r.leaveType === "sick") && (!emp || r.employeeId === emp)
    && empStores(byId[r.employeeId], s.branches).some((b: string) => inStore(branch, b) && inBrand(s.branches, b, brand))).forEach(r => {
    for (let d = d10s(r.fromDay); d <= d10s(r.toDay || r.fromDay); d = addDays(d, 1)) if (d >= from && d <= to) leave.push({ at: d + "T00:00:00", r, day: d }); });
  const items = [...rows.map(x => ({ at: x.in, x })), ...leave].sort((a: any, b: any) => String(b.at).localeCompare(String(a.at)));
  const exportCsv = () => xl(`timesheet-${from}-${to}.csv`, [["Employee", "Employee number", "Store", "Date", "Clock in", "Clock out", "Hours"],
    ...rows.map(x => [byId[x.userId]?.name || x.name, byId[x.userId]?.employeeNo || "", bName(x.branchId), dmy(dayOf(x.in, tz)), hm(x.in, tz), hm(x.out, tz), tcHrs(x).toFixed(2)])]);
  const emps = s.users.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={setTab}><TabsList variant="solid"><TabsTrigger value="now">Clocked in now ({open.length})</TabsTrigger><TabsTrigger value="sheet">Timesheets</TabsTrigger></TabsList></Tabs>
        {tab === "sheet" && <div className="flex gap-2"><Button variant="secondary" className="gap-2" disabled={!rows.length} onClick={exportCsv}><RiDownload2Line className="-ml-1 size-4" aria-hidden="true" />Export</Button><Button onClick={() => setAdding(true)}>Add punch</Button></div>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <StoreFilter s={s} brand={brand} setBrand={setBrand} branch={branch} setBranch={setBranch} />
        {tab === "sheet" && <>
          <Select value={emp || "all"} onValueChange={v => setEmp(v === "all" ? "" : v)}><SelectTrigger className="w-full sm:w-48" aria-label="Employee"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All employees</SelectItem>{emps.map(u => <SelectItem key={u.id} value={u.id}>{String(u.name)}</SelectItem>)}</SelectContent></Select>
          <DateRangePicker value={{ from: dateOf(from), to: dateOf(to) }} onChange={r => { if (r?.from) { setFrom(isoOf(r.from)); setTo(isoOf(r.to || r.from)); } }} className="w-full sm:w-fit" /></>}
      </div>
      <Err t={err} />
      <div className="mt-4">
        {tab === "now" ? (!open.length ? <None t={`Nobody is clocked in${branch ? " at this store" : ""}. Employees clock in on the cashier app with their PIN.`} /> :
          <TableRoot><Table>
            <TableHead><TableRow>{["Employee", "Job title", "Store", "Clocked in"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell className="text-right">Hours so far</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
            <TableBody>{open.map(o => { const u = byId[o.userId]; return (
              <TableRow key={o.userId}><TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{u?.name || o.name || "—"}</span><Flags x={o} /></TableCell><TableCell>{u?.jobTitle || "—"}</TableCell><TableCell>{bName(o.branchId)}</TableCell>
                <TableCell>{dmy(dayOf(o.at, tz))} {hm(o.at, tz)}</TableCell><TableCell className={R}>{tcHrs({ in: o.at }).toFixed(2)}</TableCell>
                <TableCell className="text-right"><Button variant="secondary" className="py-1" onClick={() => setAsk(o)}>Clock out</Button></TableCell></TableRow>); })}</TableBody>
          </Table></TableRoot>)
        : !sum.length ? <None t="No clock-ins in this period." /> : <>
          <TableRoot><Table>
            <TableHead><TableRow><TableHeaderCell>Employee</TableHeaderCell><TableHeaderCell>Job title</TableHeaderCell>{["Days", "Hours", "Breaks", "Overtime", "Late", "Estimated pay"].map(h => <TableHeaderCell key={h} className="text-right">{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{sum.map(r => <TableRow key={r.id}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{r.name}</TableCell><TableCell>{r.job}</TableCell>
              <TableCell className={R}>{r.days}</TableCell><TableCell className={R}>{r.hrs.toFixed(2)}</TableCell><TableCell className={R}>{r.brk ? r.brk.toFixed(2) : "—"}</TableCell><TableCell className={R}>{r.ot ? r.ot.toFixed(2) : "—"}</TableCell><TableCell className={R}>{r.late || "—"}</TableCell><TableCell className={R}>{r.p != null ? money(r.p) : "—"}</TableCell></TableRow>)}</TableBody>
            <TableFoot><TableRow><TableHeaderCell>Total</TableHeaderCell><TableHeaderCell /><TableHeaderCell /><TableHeaderCell className={R}>{sum.reduce((a, r) => a + r.hrs, 0).toFixed(2)}</TableHeaderCell><TableHeaderCell className={R}>{sum.reduce((a, r) => a + r.brk, 0).toFixed(2)}</TableHeaderCell>
              <TableHeaderCell className={R}>{sum.reduce((a, r) => a + r.ot, 0).toFixed(2)}</TableHeaderCell><TableHeaderCell className={R}>{sum.reduce((a, r) => a + r.late, 0) || "—"}</TableHeaderCell><TableHeaderCell className={R}>{sum.some(r => r.p) ? money(sum.reduce((a, r) => a + (r.p || 0), 0)) : "—"}</TableHeaderCell></TableRow></TableFoot>
          </Table></TableRoot>
          <p className="mt-2 text-xs text-gray-500">Hours are the time on the clock, breaks included; Payroll takes unpaid breaks off. Overtime counts hours over 8 in a day. Late means clocking in more than 5 minutes after the published shift starts. Estimated pay uses each employee's hourly or daily rate.</p>
          <h3 className="mt-10 font-semibold text-gray-900 dark:text-gray-50">Entries</h3>
          <TableRoot className="mt-3"><Table>
            <TableHead><TableRow>{["Employee", "Store", "Job", "Clock in", "Clock out"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}{["Total hours", "Breaks", "Regular", "Overtime", "Paid leave"].map(h => <TableHeaderCell key={h} className="text-right">{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
            <TableBody>{items.map((it: any, k) => {
              if (it.r) { const u = byId[it.r.employeeId];
                return <TableRow key={"l" + k}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{u?.name || "—"}</TableCell><TableCell>{(u?.branchIds || []).filter((b: string) => b && b !== "-").map(bName).join(", ") || "All stores"}</TableCell><TableCell>{u?.jobTitle || "—"}</TableCell>
                  <TableCell colSpan={2}><Badge variant="success">{LEAVE_T[it.r.leaveType]}</Badge> <span className="text-gray-500">{dmy(it.day)}</span></TableCell>{[0, 1, 2, 3].map(i => <TableCell key={i} className={R}>—</TableCell>)}<TableCell className={R}>8.00</TableCell><TableCell /></TableRow>; }
              const x = it.x, u = byId[x.userId], h = tcHrs(x), o = otOf.get(x) || 0;
              return <TableRow key={x.i}><TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{u?.name || x.name || "—"}</span><Flags x={x} />{x.editedBy && <span className="ml-1.5 text-xs text-gray-500" title={"Edited by " + x.editedBy}>edited</span>}</TableCell>
                <TableCell>{bName(x.branchId)}</TableCell><TableCell>{u?.jobTitle || "—"}</TableCell><TableCell className="whitespace-nowrap">{dmy(dayOf(x.in, tz))} {hm(x.in, tz)}</TableCell><TableCell className="whitespace-nowrap">{x.out ? dmy(dayOf(x.out, tz)) + " " + hm(x.out, tz) : "—"}</TableCell>
                <TableCell className={R}>{h.toFixed(2)}</TableCell><TableCell className={R} title={(x.breaks || []).map((b: any) => hm(b.start, tz) + " – " + (b.end ? hm(b.end, tz) : "…")).join(", ") || undefined}>{brkHrs(x) ? brkHrs(x).toFixed(2) : "—"}</TableCell>
                <TableCell className={R}>{(h - o).toFixed(2)}</TableCell><TableCell className={R}>{o ? o.toFixed(2) : "—"}</TableCell><TableCell className={R}>—</TableCell>
                <TableCell className="text-right"><Button variant="secondary" className="py-1" onClick={() => setEdit(x)}>Edit</Button></TableCell></TableRow>; })}</TableBody>
          </Table></TableRoot></>}
      </div>
      {ask && <Confirm title={`Clock out ${byId[ask.userId]?.name || ask.name || "this employee"} now?`} ok="Clock out" onClose={() => setAsk(null)}
        onGo={async () => { setErr(""); try { await tcEdit("clockout", { userId: ask.userId, in: ask.at }); } catch (e: any) { setErr(/clocked in anymore/.test(e?.message || "") ? "They're not clocked in anymore." : "Couldn't clock out. Check your connection."); } }} />}
      {adding && <AddPunch emps={emps} stores={s.branches.filter(b => live(b) && b.active !== false && inBrand(s.branches, b.id, brand))} tz={tz} onClose={() => setAdding(false)}
        onSave={async (u, b, a, z) => { const r = await sb.rpc("skwyd_tc_edit", { p_op: "add", p_user: u, p_in: null, p_new_in: a, p_new_out: z, p_by: who(staff), p_branch: b }); if (r.error) throw r.error; refresh("settings"); }} />}
      {edit && <EditPunch x={edit} name={String(byId[edit.userId]?.name || edit.name || "")} store={bName(edit.branchId)} onClose={() => setEdit(null)} onSave={(a, b) => tcEdit("edit", edit, a, b)} onDelete={() => tcEdit("delete", edit)} />}
    </>
  );
}

export function Confirm({ title, text, ok, danger, onClose, onGo }: { title: string; text?: string; ok: string; danger?: boolean; onClose: () => void; onGo: () => Promise<void> | void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open onOpenChange={v => !v && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle>{text && <DialogDescription className="mt-1 text-sm">{text}</DialogDescription>}</DialogHeader>
        <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
          <Button variant={danger ? "destructive" : "primary"} isLoading={busy} onClick={async () => { setBusy(true); try { await onGo(); } finally { setBusy(false); onClose(); } }}>{ok}</Button></DialogFooter>
      </DialogContent>
    </Dialog>);
}

/** a punch someone worked but didn't clock in for: the store, the day and the two times, in the business's time zone */
function AddPunch({ emps, stores, tz, onClose, onSave }: { emps: Row[]; stores: Row[]; tz: string; onClose: () => void; onSave: (user: string, branch: string, inIso: string, outIso: string) => Promise<void> }) {
  const [v, setV] = useState(() => ({ u: "", b: stores.length === 1 ? stores[0].id : "", d: today(tz), a: "09:00", z: "17:00" })), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, x: string) => setV(o => ({ ...o, [k]: x }));
  const at = (d: string, t: string) => { const [h, m] = t.split(":").map(Number); return new Date(+dayStart(d, tz) + (h * 60 + m) * 60000); };
  const next = !!v.a && !!v.z && v.z <= v.a;
  async function go() {
    if (!v.u || !v.b || !v.d || !v.a || !v.z) return setErr("Fill in every field.");
    const ia = at(v.d, v.a), ib = next ? at(addDays(v.d, 1), v.z) : at(v.d, v.z);
    setBusy(true); setErr("");
    try { await onSave(v.u, v.b, ia.toISOString(), ib.toISOString()); onClose(); } catch (e: any) { setErr(e?.message || "Couldn't add."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void go(); }}>
          <DialogHeader><DialogTitle>Add punch</DialogTitle><DialogDescription className="mt-1 text-sm">For a shift someone worked but didn't clock in for. It's marked as added by hand, with your name.</DialogDescription></DialogHeader>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Fld l="Employee"><Select value={v.u} onValueChange={x => set("u", x)}><SelectTrigger aria-label="Employee"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{emps.map(u => <SelectItem key={u.id} value={u.id}>{String(u.name)}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld l="Store"><Select value={v.b} onValueChange={x => set("b", x)}><SelectTrigger aria-label="Store"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{stores.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>
            <div className="sm:col-span-2"><Fld l="Day"><DateField value={v.d} onChange={x => set("d", x || v.d)} /></Fld></div>
            <Fld l="Clock in"><Input type="time" value={v.a} onChange={e => set("a", e.target.value)} /></Fld>
            <Fld l="Clock out" help={next ? "Ends the next day" : undefined}><Input type="time" value={v.z} onChange={e => set("z", e.target.value)} /></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Add punch</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
function EditPunch({ x, name, store, onClose, onSave, onDelete }: { x: any; name: string; store: string; onClose: () => void; onSave: (a: string, b: string) => Promise<void>; onDelete: () => Promise<void> }) {
  const loc = (t?: string) => { if (!t) return ""; const d = new Date(t); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const [a, setA] = useState(loc(x.in)), [b, setB] = useState(loc(x.out)), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  async function go() {
    if (!a || !b) return setErr("Enter both times."); const ia = new Date(a).toISOString(), ib = new Date(b).toISOString(); if (ib <= ia) return setErr("Clock out must be after clock in.");
    setBusy(true); try { await onSave(ia, ib); onClose(); } catch { setErr("Couldn't save."); } setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void go(); }}>
          <DialogHeader><DialogTitle>Edit clock-in</DialogTitle><DialogDescription className="mt-1 text-sm">{name} · {store}</DialogDescription></DialogHeader>
          <div className="mt-4 space-y-4"><Fld l="Clock in"><Input type="datetime-local" value={a} onChange={e => setA(e.target.value)} /></Fld><Fld l="Clock out"><Input type="datetime-local" value={b} onChange={e => setB(e.target.value)} /></Fld></div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <Button type="button" variant="destructive" onClick={async () => { if (!sure) return setSure(true); try { await onDelete(); onClose(); } catch { setErr("Couldn't delete."); } }}>{sure ? "Delete for sure?" : "Delete"}</Button>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

/* ---------------- Requests ---------------- */
export function Requests() {
  const s = useS(["work_requests", "work_shifts", "users", "branches", "brands", "settings"]), { staff } = useAuth();
  const [tab, setTab] = useState("all"), [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [thisYear] = useState(() => new Date().getFullYear()), [year, setYear] = useState(thisYear);
  const [dec, setDec] = useState<Row | null>(null), [ask, setAsk] = useState<{ title: string; text?: string; ok: string; danger?: boolean; go: () => Promise<void> } | null>(null), [err, setErr] = useState("");
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const reqs = s.work_requests.filter(r => !r.deleted), byId = Object.fromEntries(s.users.map(u => [u.id, u])), off = offOf(s.settings);
  const userIn = (u?: Row) => !brand && !branch ? true : empStores(u, s.branches).some((id: string) => inStore(branch, id) && inBrand(s.branches, id, brand));
  const rqIn = (r: Row) => { if (r.kind === "swap") { const sh = s.work_shifts.find(x => x.id === r.shiftId); if (sh?.branchId) return inStore(branch, sh.branchId) && inBrand(s.branches, sh.branchId, brand); } return userIn(byId[r.employeeId]); };
  const all = reqs.filter(rqIn).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))), n = (k: string) => all.filter(r => r.status === k).length;
  const what = (r: Row) => { if (r.kind === "swap") { const sh = s.work_shifts.find(x => x.id === r.shiftId), w = byId[r.swapWith];
      return <>Swap shift{sh ? ` · ${dmy(sh.day)} ${t12(sh.startTime)} – ${t12(sh.endTime)}` : ""}{w && <> with <b className="font-medium text-gray-900 dark:text-gray-50">{w.name}</b></>}</>; }
    const a = d10s(r.fromDay), b = d10s(r.toDay || r.fromDay), dd = rqDays(r, off); return <>{LEAVE_T[r.leaveType] || "Time off"} · {dmy(a)}{b !== a ? " – " + dmy(b) : ""} <span className="text-gray-500">({dd} day{dd === 1 ? "" : "s"})</span></>; };
  const st = (r: Row) => r.status === "approved" ? <Badge variant="success">Approved</Badge> : r.status === "declined" ? <Badge variant="error">Declined</Badge> : r.status === "cancelled" ? <Badge variant="neutral">Cancelled</Badge> : <Badge variant="warning">Pending</Badge>;
  const doApprove = async (r: Row, freeShifts: Row[]) => {
    for (const x of freeShifts) await put("work_shifts", x.id, { employeeId: null, published: false });
    await put("work_requests", r.id, { status: "approved", decidedBy: who(staff), decidedAt: isoNow(), decisionNote: null }); };
  // approving time off: their shifts on those days can become open shifts; approving a swap gives the shift to the colleague
  async function approve(r: Row) {
    setErr("");
    try {
      if (r.kind === "swap") { const sh = s!.work_shifts.find(x => x.id === r.shiftId && !x.deleted);
        if (!sh) return setErr("That shift no longer exists.");
        if (s!.work_shifts.some(y => !y.deleted && y.id !== sh.id && y.employeeId === r.swapWith && overlaps(sh, y))) return setErr(`${byId[r.swapWith]?.name || "The colleague"} already works at that time.`);
        await put("work_shifts", sh.id, { employeeId: r.swapWith }); await doApprove(r, []); return; }
      const a = d10s(r.fromDay), b = d10s(r.toDay || r.fromDay), sh = s!.work_shifts.filter(x => !x.deleted && x.employeeId === r.employeeId && d10s(x.day) >= a && d10s(x.day) <= b);
      if (!sh.length) return await doApprove(r, []);
      setAsk({ title: `Approve and free ${sh.length === 1 ? "their shift" : "their " + sh.length + " shifts"}?`, text: `${byId[r.employeeId]?.name || "They"} ha${sh.length === 1 ? "s a shift" : "ve " + sh.length + " shifts"} on these days. Approving makes ${sh.length === 1 ? "it an open shift" : "them open shifts"} so someone else can take ${sh.length === 1 ? "it" : "them"}.`,
        ok: "Approve", go: () => doApprove(r, sh).catch(() => setErr("Couldn't approve. Check your connection.")) });
    } catch { setErr("Couldn't approve. Check your connection."); }
  }
  const emps = s.users.filter(u => live(u) && userIn(u)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const rows = tab === "all" ? all : all.filter(r => r.status === tab);
  return (
    <>
      <Tabs value={tab} onValueChange={setTab}><TabsList variant="solid">{[["all", "All"], ["pending", "Pending" + (n("pending") ? ` (${n("pending")})` : "")], ["approved", "Approved"], ["declined", "Declined"], ["balances", "Leave balances"]].map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList></Tabs>
      <div className="mt-4 flex flex-wrap gap-2"><StoreFilter s={s} brand={brand} setBrand={setBrand} branch={branch} setBranch={setBranch} />
        {tab === "balances" && <Select value={String(year)} onValueChange={v => setYear(+v)}><SelectTrigger className="w-28" aria-label="Year"><SelectValue /></SelectTrigger><SelectContent>{[0, 1, 2].map(i => thisYear - i).map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>}</div>
      <Err t={err} />
      <div className="mt-4">
        {tab === "balances" ? (!emps.length ? <None t="No employees yet." /> : <>
          <TableRoot><Table>
            <TableHead><TableRow><TableHeaderCell>Employee</TableHeaderCell><TableHeaderCell>Job title</TableHeaderCell>{["Annual leave days", "Annual used", "Annual left", "Sick days", "Unpaid days"].map(h => <TableHeaderCell key={h} className="text-right">{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{emps.map(u => { const al = u.leaveDays == null || u.leaveDays === "" ? null : +u.leaveDays, used = rqUsed(reqs, u.id, "annual", year, off);
              return <TableRow key={u.id}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{u.name}</TableCell><TableCell>{u.jobTitle || "—"}</TableCell><TableCell className={R}>{al ?? "—"}</TableCell><TableCell className={R}>{used || "—"}</TableCell>
                <TableCell className={R}>{al == null ? "—" : <b className={al - used < 0 ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50"}>{al - used}</b>}</TableCell><TableCell className={R}>{rqUsed(reqs, u.id, "sick", year, off) || "—"}</TableCell><TableCell className={R}>{rqUsed(reqs, u.id, "unpaid", year, off) || "—"}</TableCell></TableRow>; })}</TableBody>
          </Table></TableRoot>
          <p className="mt-2 text-xs text-gray-500">Set each employee's annual leave days on their user (Settings → Users). Approved requests count on the year they start.</p></>)
        : !rows.length ? <None t={tab === "pending" || tab === "all" ? "No requests yet. Staff ask for time off or a shift swap in the team app." : "Nothing here yet."} /> :
          <TableRoot><Table>
            <TableHead><TableRow>{["Employee", "Request", "Note", "Asked", "Status"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
            <TableBody>{rows.map(r => { const u = byId[r.employeeId], al = u && u.leaveDays != null && u.leaveDays !== "" ? +u.leaveDays : null;
              return <TableRow key={r.id}>
                <TableCell><span className="block font-medium text-gray-900 dark:text-gray-50">{u?.name || "—"}</span><span className="text-xs text-gray-500">{u?.jobTitle || ""}</span></TableCell>
                <TableCell>{what(r)}{r.kind === "time_off" && r.leaveType === "annual" && al != null && <span className="block text-xs text-gray-500">Annual left: {al - rqUsed(reqs, r.employeeId, "annual", d10s(r.fromDay).slice(0, 4), off)}</span>}</TableCell>
                <TableCell className="whitespace-normal">{r.note || "—"}{r.decisionNote && <span className="block text-xs text-gray-500">Reply: {r.decisionNote}</span>}</TableCell><TableCell>{dmy(r.createdAt)}</TableCell>
                <TableCell>{st(r)}{r.decidedBy && <span className="block text-xs text-gray-500">{r.decidedBy}</span>}</TableCell>
                <TableCell className="text-right"><div className="flex justify-end gap-2">{r.status === "pending" ? <><Button className="py-1" onClick={() => { void approve(r); }}>Approve</Button><Button variant="secondary" className="py-1" onClick={() => setDec(r)}>Decline</Button></>
                  : r.status === "approved" ? <Button variant="secondary" className="py-1" onClick={() => setAsk({ title: "Cancel this approved request?", text: "Shifts already changed stay as they are.", ok: "Cancel request", danger: true,
                    go: () => put("work_requests", r.id, { status: "cancelled", decidedBy: who(staff), decidedAt: isoNow() }).catch(() => setErr("Couldn't save.")) })}>Cancel</Button> : null}</div></TableCell>
              </TableRow>; })}</TableBody>
          </Table></TableRoot>}
      </div>
      {ask && <Confirm title={ask.title} text={ask.text} ok={ask.ok} danger={ask.danger} onClose={() => setAsk(null)} onGo={ask.go} />}
      {dec && <Decline name={String(byId[dec.employeeId]?.name || "")} onClose={() => setDec(null)} onGo={why => put("work_requests", dec.id, { status: "declined", decidedBy: who(staff), decidedAt: isoNow(), decisionNote: why || null })} />}
    </>
  );
}
function Decline({ name, onClose, onGo }: { name: string; onClose: () => void; onGo: (why: string) => Promise<void> }) {
  const [why, setWhy] = useState(""), [err, setErr] = useState("");
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void onGo(why.trim()).then(onClose, () => setErr("Couldn't save.")); }}>
          <DialogHeader><DialogTitle>Decline request</DialogTitle><DialogDescription className="mt-1 text-sm">{name}</DialogDescription></DialogHeader>
          <div className="mt-4 space-y-2"><Label htmlFor="dec-why">Reason</Label><Input id="dec-why" autoFocus placeholder="Shown to the employee (optional)" value={why} onChange={e => setWhy(e.target.value)} /></div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" variant="destructive">Decline</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
