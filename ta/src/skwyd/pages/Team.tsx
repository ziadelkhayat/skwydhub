import { RiCloseLine, RiDownload2Line } from "@remixicon/react";
import { Card } from "@/components/tremor/Card";
import { TitleActions } from "@/components/shared/page-title";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { FilterSelect, inSel } from "@/components/tremor/data-table/FilterSelect";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Employee Management → Time Clock and Requests: same data (settings "timeclock", table staff_requests), tabs, filters, rules and actions
// as the current portal, in the Tremor layout.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useAuth } from "@/lib/auth-context";
import { put, refresh, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { money, isoNow } from "@/lib/util";
import { useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput, RangeInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { addDays, csv, d10s, dayOf, dmy, empStores, hm, inBrand, inStore, LEAVE_T, monOf, overlaps, offOf, rqDays, rqUsed, t12, tcHrs, brkHrs, today, who } from "./em";
import { dayStart, tzOf } from "../ui/date-lib";


export function StoreFilter({ s, brand, setBrand, branch, setBranch }: { s: S; brand: string; setBrand: (v: string) => void; branch: string; setBranch: (v: string) => void }) {
  const bl = s.brands.filter(b => live(b) && b.active !== false);
  return <TitleActions>
    <FilterSelect multiple title="Brand" value={brand} onChange={v => { setBrand(v); setBranch(branch.split(",").filter(id => id && inBrand(s.branches, id, v)).join(",")); }} all="All Brands" options={bl.map(b => ({ value: String(b.id), label: String(b.name) }))} />
    <FilterSelect multiple title="Store" value={branch} onChange={v => setBranch(v)} all="All Stores" options={s.branches.filter(b => live(b) && b.active !== false && inBrand(s.branches, b.id, brand)).map(b => ({ value: String(b.id), label: String(b.name) }))} />
  </TitleActions>;
}
const Flags = ({ x }: { x: any }) => <>{x.source === "manual" && <Badge variant="default" className="ms-1" title={x.addedBy ? "Added by " + x.addedBy : undefined}>Added by hand</Badge>}{x.unscheduled && <Badge variant="neutral" className="ms-1">Unscheduled</Badge>}{x.late ? <Badge variant="error" className="ms-1">Late {+x.late}m</Badge> : null}{x.earlyOut ? <Badge variant="warning" className="ms-1">Left {+x.earlyOut}m early</Badge> : null}</>;

/* ---------------- Time Clock ---------------- */
export function TimeClockPage() {
  const s = useS(["settings", "users", "branches", "brands", "work_requests"]), { staff } = useAuth();
  const tz = tzOf(s?.settings.find(x => x.id === "company"));   // dates and times in the business's time zone
  const [tab, setTab] = useState("now"), [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [emp, setEmp] = useState("");
  const [from, setFrom] = useState(monOf(today(tz))), [to, setTo] = useState(today(tz)), [edit, setEdit] = useState<any>(null), [adding, setAdding] = useState(false);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const doc: any = s.settings.find(x => x.id === "timeclock") || {}, log: any[] = (doc.log || []);
  const byId = Object.fromEntries(s.users.map(u => [u.id, u])), bName = (id: string) => s.branches.find(b => b.id === id)?.name || "—";
  // the cashier and team apps write this document too: each change is one step in the database (skwyd_tc_edit), which finds a punch by who and when it clocked in
  const tcEdit = async (op: "clockout" | "edit" | "delete", x: { userId: string; in: string }, a?: string, b?: string) => {
    const r = await sb.rpc("skwyd_tc_edit", { p_op: op, p_user: x.userId, p_in: x.in, p_new_in: a ?? null, p_new_out: b ?? null, p_by: who(staff) }); if (r.error) throw r.error; refresh("settings"); };
  const open = Object.entries(doc.open || {}).map(([userId, o]: any) => ({ userId, ...o })).filter(o => inStore(branch, o.branchId) && inBrand(s.branches, o.branchId, brand)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const clockOut = async (o: any) => {
    const u = byId[o.userId]; if (!(await askYes(`Clock out ${u?.name || o.name || "this employee"} now?`, "Clock Out"))) return;
    try { await tcEdit("clockout", { userId: o.userId, in: o.at }); toast("Clocked out"); }
    catch (e: any) { toast(/clocked in anymore/.test(e?.message || "") ? "They're not clocked in anymore." : "Couldn't clock out. Check your connection.", "error"); }
  };
  const rows = log.map((x, i) => ({ ...x, i })).filter(x => x && x.in && (() => { const d = dayOf(x.in, tz); return d >= from && d <= to; })() && inStore(branch, x.branchId) && inBrand(s.branches, x.branchId, brand) && inSel(emp, x.userId)).sort((a, b) => String(b.in).localeCompare(String(a.in)));
  // totals per employee: hours, overtime over 8 h a day, estimated pay for hourly / daily rates
  const tot: Record<string, { hrs: number; brk: number; days: Record<string, number>; late: number }> = {};
  rows.forEach(x => { const t = tot[x.userId] ||= { hrs: 0, brk: 0, days: {}, late: 0 }; if (x.late) t.late++; const h = tcHrs(x); t.hrs += h; t.brk += brkHrs(x); const d = dayOf(x.in, tz); t.days[d] = (t.days[d] || 0) + h; });
  const sum = Object.entries(tot).map(([id, t]) => { const u = byId[id], ot = Object.values(t.days).reduce((a, v) => a + Math.max(0, v - 8), 0);
    const p = !u || u.payRate == null || u.payRate === "" ? null : u.payType === "hourly" ? +u.payRate * t.hrs : u.payType === "daily" ? +u.payRate * Object.keys(t.days).length : null;
    return { name: u?.name || rows.find(r => r.userId === id)?.name || "—", job: u?.jobTitle || "—", days: Object.keys(t.days).length, hrs: t.hrs, brk: t.brk, ot, p, late: t.late }; }).sort((a, b) => a.name.localeCompare(b.name));
  // entries: overtime per clock-in (hours past 8 in that employee's day, in clock-in order) plus approved paid leave days (8 h each)
  const used: Record<string, number> = {}, otOf = new Map<any, number>();
  rows.slice().sort((a, b) => String(a.in).localeCompare(String(b.in))).forEach(x => { const k = x.userId + "|" + dayOf(x.in, tz), h = tcHrs(x), b0 = used[k] || 0; used[k] = b0 + h; otOf.set(x, Math.max(0, b0 + h - 8) - Math.max(0, b0 - 8)); });
  const leave: { at: string; r: Row; day: string }[] = [];
  s.work_requests.filter(r => !r.deleted && r.status === "approved" && r.kind === "time_off" && (r.leaveType === "annual" || r.leaveType === "sick") && inSel(emp, r.employeeId)
    && empStores(byId[r.employeeId], s.branches).some((b: string) => inStore(branch, b) && inBrand(s.branches, b, brand))).forEach(r => {
    for (let d = d10s(r.fromDay); d <= d10s(r.toDay || r.fromDay); d = addDays(d, 1)) if (d >= from && d <= to) leave.push({ at: d + "T00:00:00", r, day: d }); });
  const items = [...rows.map(x => ({ at: x.in, x })), ...leave].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const nm = (n: string) => { const p = String(n || "—").trim().split(/\s+/); return [p[0] || "—", p.slice(1).join(" ") || "—"]; };
  const exportCsv = () => csv(`timesheet-${from}-${to}.csv`, [["Employee", "Employee Number", "Store", "Date", "Clock In", "Clock Out", "Hours"],
    ...rows.map(x => [byId[x.userId]?.name || x.name, byId[x.userId]?.employeeNo || "", bName(x.branchId), dmy(dayOf(x.in, tz)), hm(x.in, tz), hm(x.out, tz), tcHrs(x).toFixed(2)])]);
  const emps = s.users.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return (
    <>
      <PageBreadcrumb pageTitle="Time Clock" />
      <div className="space-y-3 in-[.bo]:space-y-0 in-[.bo]:overflow-hidden in-[.bo]:rounded-lg in-[.bo]:bg-white in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:border dark:in-[.bo]:border-gray-800 dark:in-[.bo]:bg-gray-950 in-[.bo]:[&>*:not(:last-child)]:px-5 in-[.bo]:[&>*:not(:last-child)]:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <SegTabs value={tab} onChange={setTab} items={[["now", `Clocked In Now (${open.length})`], ["sheet", "Timesheets"]]} />
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center">
            <StoreFilter s={s} brand={brand} setBrand={setBrand} branch={branch} setBranch={setBranch} />
            {tab === "sheet" && <>
              <FilterSelect multiple title="Employee" value={emp} onChange={v => setEmp(v)} all="All Employees" options={emps.map(u => ({ value: String(u.id), label: String(u.name) }))} />
              <div className="sm:w-60"><RangeInput from={from} to={to} onChange={(a, b) => { setFrom(a || monOf(today(tz))); setTo(b || today(tz)); }} /></div>
              <Button type="button" variant="secondary" onClick={exportCsv} className="gap-2"><RiDownload2Line className="size-5" />Export CSV</Button>
              <Button type="button" onClick={() => setAdding(true)}>Add Punch</Button></>}
          </div>
        </div>
        <div className="relative overflow-x-auto">
          {tab === "now" ? (!open.length ? <EmptyState text={`Nobody is clocked in${branch ? " at this store" : ""}. Employees clock in on the cashier app: they type their PIN, then Clock In.`} />
            : <Table className="min-w-full"><TableHead><TableRow>{["Employee", "Job Title", "Store", "Clocked In"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell className="text-end">Hours So Far</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
              <TableBody>{open.map(o => { const u = byId[o.userId]; return (
                <TableRow key={o.userId}><TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{u?.name || o.name || "—"}</span><Flags x={o} /></TableCell><TableCell>{u?.jobTitle || "—"}</TableCell><TableCell>{bName(o.branchId)}</TableCell>
                  <TableCell>{dmy(dayOf(o.at, tz))} {hm(o.at, tz)}</TableCell><TableCell className="text-end">{tcHrs({ in: o.at }).toFixed(2)}</TableCell>
                  <TableCell className="text-end"><Button type="button" variant="secondary" onClick={() => clockOut(o)} className="gap-1.5 px-2.5 py-1.5">Clock Out</Button></TableCell></TableRow>); })}</TableBody></Table>)
          : !sum.length ? <EmptyState text="No clock-ins in this period." />
          : <Table className="min-w-full"><TableHead><TableRow><TableHeaderCell>Employee</TableHeaderCell><TableHeaderCell>Job Title</TableHeaderCell>{["Days", "Hours", "Breaks", "Overtime", "Late", "Estimated Pay"].map(h => <TableHeaderCell key={h} className="text-end">{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{sum.map(r => <TableRow key={r.name}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{r.name}</TableCell><TableCell>{r.job}</TableCell>
              <TableCell className="text-end">{r.days}</TableCell><TableCell className="text-end">{r.hrs.toFixed(2)}</TableCell><TableCell className="text-end">{r.brk ? r.brk.toFixed(2) : "—"}</TableCell><TableCell className="text-end">{r.ot ? r.ot.toFixed(2) : "—"}</TableCell><TableCell className="text-end">{r.late || "—"}</TableCell><TableCell className="text-end">{r.p != null ? money(r.p) : "—"}</TableCell></TableRow>)}</TableBody>
            <TableFoot><TableRow className="font-semibold"><TableCell className="font-semibold text-gray-900 dark:text-gray-50">Total</TableCell><TableCell /><TableCell /><TableCell className="text-end">{sum.reduce((a, r) => a + r.hrs, 0).toFixed(2)}</TableCell><TableCell className="text-end">{sum.reduce((a, r) => a + r.brk, 0).toFixed(2)}</TableCell><TableCell className="text-end">{sum.reduce((a, r) => a + r.ot, 0).toFixed(2)}</TableCell>
              <TableCell className="text-end">{sum.reduce((a, r) => a + r.late, 0) || "—"}</TableCell><TableCell className="text-end">{sum.some(r => r.p) ? money(sum.reduce((a, r) => a + (r.p || 0), 0)) : "—"}</TableCell></TableRow></TableFoot></Table>}
        </div>
        {tab === "sheet" && <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:text-gray-400 sm:px-6 dark:border-gray-800">Hours are the time on the clock, breaks included; Breaks are those taken in the Team app (Payroll takes unpaid ones off). Overtime counts hours over 8 in a day. Late means clocking in more than 5 minutes after the published shift starts; Unscheduled means no published shift. Estimated pay uses each employee's hourly or daily rate (Edit Employee → Pay).</p>}
      </div>
      {tab === "sheet" && <Card className="overflow-hidden mt-6 p-0">
        <h3 className="px-5 py-4 text-lg font-semibold text-gray-800 sm:px-6 dark:text-gray-50">Entries</h3>
        <div className="max-w-full overflow-x-auto border-t border-gray-200 dark:border-gray-800">
          {!items.length ? <EmptyState text="No clock-ins in this period." /> : <Table className="min-w-full"><TableHead><TableRow>
            {["First Name", "Last Name", "Store", "Job", "Clock In", "Clock Out"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}{["Total Hours", "Breaks", "Regular Hours", "Overtime", "Paid Leave"].map(h => <TableHeaderCell key={h} className="text-end">{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
            <TableBody>{items.map((it: any, k) => {
              if (it.r) { const u = byId[it.r.employeeId], [f, l] = nm(u?.name);
                return <TableRow key={"l" + k}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{f}</TableCell><TableCell className="font-medium text-gray-900 dark:text-gray-50">{l}</TableCell><TableCell>{(u?.branchIds || []).filter((b: string) => b && b !== "-").map(bName).join(", ") || "All Stores"}</TableCell><TableCell>{u?.jobTitle || "—"}</TableCell>
                  <TableCell colSpan={2}><Badge variant="success">{LEAVE_T[it.r.leaveType]}</Badge> <span className="text-gray-500 dark:text-gray-400">{dmy(it.day)}</span></TableCell><TableCell className="text-end">—</TableCell><TableCell className="text-end">—</TableCell><TableCell className="text-end">—</TableCell><TableCell className="text-end">—</TableCell><TableCell className="text-end">8.00</TableCell><TableCell /></TableRow>; }
              const x = it.x, u = byId[x.userId], [f, l] = nm(u?.name || x.name), h = tcHrs(x), o = otOf.get(x) || 0;
              return <TableRow key={x.i}><TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{f}</span><Flags x={x} />{x.editedBy && <span className="ms-1 text-xs text-gray-500 dark:text-gray-400" title={"Edited by " + x.editedBy}>edited</span>}</TableCell><TableCell className="font-medium text-gray-900 dark:text-gray-50">{l}</TableCell>
                <TableCell>{bName(x.branchId)}</TableCell><TableCell>{u?.jobTitle || "—"}</TableCell><TableCell>{dmy(dayOf(x.in, tz))} {hm(x.in, tz)}</TableCell><TableCell>{x.out ? dmy(dayOf(x.out, tz)) + " " + hm(x.out, tz) : "—"}</TableCell>
                <TableCell className="text-end">{h.toFixed(2)}</TableCell><TableCell className="text-end" title={(x.breaks || []).map((b: any) => hm(b.start, tz) + " – " + (b.end ? hm(b.end, tz) : "…")).join(", ") || undefined}>{brkHrs(x) ? brkHrs(x).toFixed(2) : "—"}</TableCell><TableCell className="text-end">{(h - o).toFixed(2)}</TableCell><TableCell className="text-end">{o ? o.toFixed(2) : "—"}</TableCell><TableCell className="text-end">—</TableCell>
                <TableCell className="text-end"><Button type="button" variant="secondary" onClick={() => setEdit(x)} className="gap-1.5 px-2 py-1 text-xs">Edit</Button></TableCell></TableRow>; })}</TableBody></Table>}
        </div></Card>}
      {adding && <AddClock emps={emps} stores={s.branches.filter(b => live(b) && b.active !== false && inBrand(s.branches, b.id, brand))} tz={tz} onClose={() => setAdding(false)}
        onSave={async (u, b, a, z) => { const r = await sb.rpc("skwyd_tc_edit", { p_op: "add", p_user: u, p_in: null, p_new_in: a, p_new_out: z, p_by: who(staff), p_branch: b }); if (r.error) throw r.error; refresh("settings"); }} />}
      {edit && <EditClock x={edit} who={byId[edit.userId]?.name || edit.name} store={bName(edit.branchId)} onClose={() => setEdit(null)}
        onSave={(a, b) => tcEdit("edit", edit, a, b)}
        onDelete={() => tcEdit("delete", edit)} />}
    </>
  );
}
/** a punch the employee forgot (no clock-in on the tablet or app): the store, the day and the two times, in the business's time zone */
function AddClock({ emps, stores, tz, onClose, onSave }: { emps: any[]; stores: any[]; tz: string; onClose: () => void; onSave: (user: string, branch: string, inIso: string, outIso: string) => Promise<void> }) {
  const [v, setV] = useState({ u: "", b: stores.length === 1 ? stores[0].id : "", d: today(tz), a: "09:00", z: "17:00" }), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, x: string) => setV(o => ({ ...o, [k]: x }));
  const at = (d: string, hm: string) => { const [h, m] = hm.split(":").map(Number); return new Date(+dayStart(d, tz) + (h * 60 + m) * 60000); };
  const next = !!v.a && !!v.z && v.z <= v.a;   // out earlier than in: the shift ended the next day
  async function go() {
    if (!v.u || !v.b || !v.d || !v.a || !v.z) return setErr("Fill in every field.");
    const ia = at(v.d, v.a), ib = next ? at(addDays(v.d, 1), v.z) : at(v.d, v.z);
    setBusy(true); setErr("");
    try { await onSave(v.u, v.b, ia.toISOString(), ib.toISOString()); toast("Punch added"); onClose(); }
    catch (e: any) { setErr(e?.message || "Couldn't add."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>Add Punch</DialogTitle></DialogHeader>
        <p className="text-gray-500 dark:text-gray-400">For a shift someone worked but didn't clock in for. It's marked as added in the back office, with your name.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <F l="Employee" req><SelectNative value={v.u} onChange={e => set("u", e.target.value)}><option value="">Choose…</option>{emps.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</SelectNative></F>
          <F l="Store" req><SelectNative value={v.b} onChange={e => set("b", e.target.value)}><option value="">Choose…</option>{stores.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</SelectNative></F>
          <F l="Day" req><DateInput value={v.d} max={today(tz)} onChange={x => set("d", x)} /></F><span className="hidden sm:block" />
          <F l="Clock In" req><Input type="time" value={v.a} onChange={e => set("a", e.target.value)} /></F>
          <F l="Clock Out" req help={next ? "Ends the next day" : undefined}><Input type="time" value={v.z} onChange={e => set("z", e.target.value)} /></F></div>
        {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>Close</Button><Button type="button" disabled={busy} onClick={() => void go()}>{busy ? "Adding…" : "Add Punch"}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
function EditClock({ x, who: name, store, onClose, onSave, onDelete }: { x: any; who: string; store: string; onClose: () => void; onSave: (a: string, b: string) => Promise<void>; onDelete: () => Promise<void> }) {
  const loc = (t?: string) => { if (!t) return ""; const d = new Date(t); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const [a, setA] = useState(loc(x.in)), [b, setB] = useState(loc(x.out)), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function go() {
    if (!a || !b) return setErr("Enter both times."); const ia = new Date(a).toISOString(), ib = new Date(b).toISOString(); if (ib <= ia) return setErr("Clock Out must be after Clock In.");
    setBusy(true); try { await onSave(ia, ib); toast("Clock-in saved"); onClose(); } catch { setErr("Couldn't save."); } setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>Edit Clock-In</DialogTitle></DialogHeader>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{name} · {store}</p>
        <div className="mt-5 space-y-5"><F l="Clock In" req><Input type="datetime-local" value={a} onChange={e => setA(e.target.value)} /></F>
          <F l="Clock Out" req><Input type="datetime-local" value={b} onChange={e => setB(e.target.value)} /></F>{err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="destructive" className="sm:me-auto" onClick={async () => { if (!(await askYes("Delete this clock-in? Its hours are removed from the timesheet.", "Delete", true))) return; try { await onDelete(); toast("Clock-in deleted"); onClose(); } catch { toast("Couldn't delete.", "error"); } }}>Delete</Button>
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button><Button type="button" disabled={busy} onClick={go}>{busy ? "Saving…" : "Save"}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/* ---------------- Requests ---------------- */
export function RequestsPage() {
  const s = useS(["work_requests", "work_shifts", "users", "branches", "brands", "settings"]), { staff } = useAuth();
  const [tab, setTab] = useState("all"), [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [year, setYear] = useState(() => new Date().getFullYear()), [thisYear] = useState(() => new Date().getFullYear()), [dec, setDec] = useState<Row | null>(null);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const reqs = s.work_requests.filter(r => !r.deleted), byId = Object.fromEntries(s.users.map(u => [u.id, u])), off = offOf(s.settings);   // weekly days off aren't counted as leave
  const userIn = (u?: Row) => !brand && !branch ? true : empStores(u, s.branches).some((id: string) => inStore(branch, id) && inBrand(s.branches, id, brand));
  const rqIn = (r: Row) => { if (r.kind === "swap") { const sh = s.work_shifts.find(x => x.id === r.shiftId); if (sh?.branchId) return inStore(branch, sh.branchId) && inBrand(s.branches, sh.branchId, brand); } return userIn(byId[r.employeeId]); };
  const all = reqs.filter(rqIn).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))), n = (k: string) => all.filter(r => r.status === k).length;
  const what = (r: Row) => { if (r.kind === "swap") { const sh = s.work_shifts.find(x => x.id === r.shiftId), w = byId[r.swapWith];
      return <>Swap Shift{sh ? ` · ${dmy(sh.day)} ${t12(sh.startTime)} – ${t12(sh.endTime)}` : ""}{w && <> with <b className="font-medium text-gray-900 dark:text-gray-50">{w.name}</b></>}</>; }
    const a = d10s(r.fromDay), b = d10s(r.toDay || r.fromDay); return <>{LEAVE_T[r.leaveType] || "Time Off"} · {dmy(a)}{b !== a ? " – " + dmy(b) : ""} <span className="text-gray-500 dark:text-gray-400">({rqDays(r, off)} day{rqDays(r, off) === 1 ? "" : "s"})</span></>; };
  const st = (r: Row) => r.status === "approved" ? <Badge variant="success">Approved</Badge> : r.status === "declined" ? <Badge variant="error">Declined</Badge> : r.status === "cancelled" ? <Badge variant="neutral">Cancelled</Badge> : <Badge variant="warning">Pending</Badge>;
  // approving time off: their shifts on those days can become open shifts; approving a swap gives the shift to the colleague
  async function approve(r: Row) {
    try {
      if (r.kind === "swap") { const sh = s!.work_shifts.find(x => x.id === r.shiftId && !x.deleted);
        if (!sh) return toast("That shift no longer exists", "error");
        if (s!.work_shifts.some(y => !y.deleted && y.id !== sh.id && y.employeeId === r.swapWith && overlaps(sh, y))) return toast(`${byId[r.swapWith]?.name || "The colleague"} already works at that time`, "error");
        await put("work_shifts", sh.id, { employeeId: r.swapWith }); }
      else { const a = d10s(r.fromDay), b = d10s(r.toDay || r.fromDay), sh = s!.work_shifts.filter(x => !x.deleted && x.employeeId === r.employeeId && d10s(x.day) >= a && d10s(x.day) <= b);
        if (sh.length && await askYes(`${byId[r.employeeId]?.name || "They"} ha${sh.length === 1 ? "s a shift" : "ve " + sh.length + " shifts"} on these days. Make ${sh.length === 1 ? "it an open shift" : "them open shifts"} so someone else can take ${sh.length === 1 ? "it" : "them"}?`, "Yes"))
          for (const x of sh) await put("work_shifts", x.id, { employeeId: null, published: false }); }
      await put("work_requests", r.id, { status: "approved", decidedBy: who(staff), decidedAt: isoNow(), decisionNote: null }); toast("Request approved");
    } catch { toast("Couldn't approve. Check your connection.", "error"); }
  }
  const emps = s.users.filter(u => live(u) && userIn(u)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const rows = tab === "all" ? all : all.filter(r => r.status === tab);
  return (
    <>
      <PageBreadcrumb pageTitle="Requests" />
      <div className="space-y-3 in-[.bo]:space-y-0 in-[.bo]:overflow-hidden in-[.bo]:rounded-lg in-[.bo]:bg-white in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:border dark:in-[.bo]:border-gray-800 dark:in-[.bo]:bg-gray-950 in-[.bo]:[&>*:not(:last-child)]:px-5 in-[.bo]:[&>*:not(:last-child)]:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <SegTabs value={tab} onChange={setTab} items={[["all", "All Requests"], ["pending", "Pending" + (n("pending") ? ` (${n("pending")})` : "")], ["declined", "Declined"], ["approved", "Approved"], ["balances", "Leave Balances"]]} />
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center"><StoreFilter s={s} brand={brand} setBrand={setBrand} branch={branch} setBranch={setBranch} />
            {tab === "balances" && <SelectNative aria-label="Year" className="sm:w-28" value={year} onChange={e => setYear(+e.target.value)}>{[0, 1, 2].map(i => thisYear - i).map(y => <option key={y}>{y}</option>)}</SelectNative>}</div>
        </div>
        <div className="relative overflow-x-auto">
          {tab === "balances" ? (!emps.length ? <EmptyState text="No employees yet." /> : <Table className="min-w-full"><TableHead><TableRow><TableHeaderCell>Employee</TableHeaderCell><TableHeaderCell>Job Title</TableHeaderCell>
            {["Annual Leave Days", "Annual Used", "Annual Left", "Sick Days", "Unpaid Days"].map(h => <TableHeaderCell key={h} className="text-end">{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{emps.map(u => { const al = u.leaveDays == null || u.leaveDays === "" ? null : +u.leaveDays, used = rqUsed(reqs, u.id, "annual", year, off);
              return <TableRow key={u.id}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{u.name}</TableCell><TableCell>{u.jobTitle || "—"}</TableCell><TableCell className="text-end">{al ?? "—"}</TableCell><TableCell className="text-end">{used || "—"}</TableCell>
                <TableCell className="text-end">{al == null ? "—" : <b className={al - used < 0 ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50"}>{al - used}</b>}</TableCell><TableCell className="text-end">{rqUsed(reqs, u.id, "sick", year, off) || "—"}</TableCell><TableCell className="text-end">{rqUsed(reqs, u.id, "unpaid", year, off) || "—"}</TableCell></TableRow>; })}</TableBody></Table>)
          : !rows.length ? <EmptyState text={tab === "pending" || tab === "all" ? "No requests yet. Staff ask for time off or a shift swap through the app." : "Nothing here yet."} />
          : <Table className="min-w-full"><TableHead><TableRow>{["Employee", "Request", "Note", "Asked", "Status"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
            <TableBody>{rows.map(r => { const u = byId[r.employeeId], al = u && u.leaveDays != null && u.leaveDays !== "" ? +u.leaveDays : null;
              return <TableRow key={r.id}><TableCell><span className="block font-medium text-gray-900 dark:text-gray-50">{u?.name || "—"}</span><span className="text-xs text-gray-500 dark:text-gray-400">{u?.jobTitle || ""}</span></TableCell>
                <TableCell>{what(r)}{r.kind === "time_off" && r.leaveType === "annual" && al != null && <span className="block text-xs text-gray-500 dark:text-gray-400">Annual left: {al - rqUsed(reqs, r.employeeId, "annual", d10s(r.fromDay).slice(0, 4), off)}</span>}</TableCell>
                <TableCell className="whitespace-normal">{r.note || "—"}{r.decisionNote && <span className="block text-xs text-gray-500 dark:text-gray-400">Reply: {r.decisionNote}</span>}</TableCell><TableCell>{dmy(r.createdAt)}</TableCell>
                <TableCell>{st(r)}{r.decidedBy && <span className="block text-xs text-gray-500 dark:text-gray-400">{r.decidedBy}</span>}</TableCell>
                <TableCell className="text-end"><div className="flex justify-end gap-2">{r.status === "pending" ? <><Button type="button" onClick={() => approve(r)} className="gap-1.5 px-2.5 py-1.5">Approve</Button><Button type="button" variant="secondary" onClick={() => setDec(r)} className="gap-1.5 px-2.5 py-1.5">Decline</Button></>
                  : r.status === "approved" ? <Button type="button" variant="secondary" onClick={async () => { if (!(await askYes("Cancel this approved request? Shifts already changed stay as they are.", "Cancel Request", true))) return;
                    try { await put("work_requests", r.id, { status: "cancelled", decidedBy: who(staff), decidedAt: new Date().toISOString() }); toast("Request cancelled"); } catch { toast("Couldn't save.", "error"); } }} className="gap-1.5 px-2.5 py-1.5">Cancel</Button> : null}</div></TableCell></TableRow>; })}</TableBody></Table>}
        </div>
        {tab === "balances" && <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:text-gray-400 sm:px-6 dark:border-gray-800">Set each employee's Annual Leave Days on Edit Employee. Approved requests count on the year they start.</p>}
      </div>
      {dec && <DeclineDialog name={byId[dec.employeeId]?.name || ""} onClose={() => setDec(null)} onGo={async why => { await put("work_requests", dec.id, { status: "declined", decidedBy: who(staff), decidedAt: isoNow(), decisionNote: why || null }); toast("Request declined"); }} />}
    </>
  );
}
function DeclineDialog({ name, onClose, onGo }: { name: string; onClose: () => void; onGo: (why: string) => Promise<void> }) {
  const [why, setWhy] = useState("");
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>Decline Request</DialogTitle></DialogHeader>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{name}</p>
        <div className="mt-5"><F l="Reason"><Input autoFocus placeholder="Shown to the employee (optional)" value={why} onChange={e => setWhy(e.target.value)} /></F></div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>Close</Button>
          <Button type="button" variant="destructive" onClick={async () => { try { await onGo(why.trim()); onClose(); } catch { toast("Couldn't save.", "error"); } }}>Decline</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
