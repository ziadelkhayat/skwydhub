import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine } from "@remixicon/react";
import { Card } from "@/components/tremor/Card";
import { FilterSelect, inSel } from "@/components/tremor/data-table/FilterSelect";
import { Toggle } from "@/components/tremor/Toggle";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Employee Management → Schedule: shifts per store by day / week / month (draft → publish), open shifts, labor cost vs sales,
// time off and clock-ins shown in the grid, drag a shift to move it (Ctrl / Alt copies). Same rules as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { put, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { money } from "@/lib/util";
import { cx } from "@/components/tremor/utils";
import { useEffect, useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { addDays, d10s, dayOf, dmy, isoOf, LEAVE_T, monOf, overlaps, rqOffOn, shCost, shHrs, t5, tcHrs, tMin, today } from "./em";
import { dayStart, tzOf } from "../ui/date-lib";
import { t as tr, nm, ltr, dLoc } from "@/lib/i18n";

/** a shift time ("17:30") on screen, in the user's language (AM/PM in English, ص/م in Arabic) */
const t12L = (t?: string) => { const [h, m] = String(t || "").split(":").map(Number); return isNaN(h) ? "" : new Date(2000, 0, 1, h, m || 0).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }); };
/** "Mon 15-12" in the user's language */
const wdDay = (d: string) => new Date(d + "T12:00:00").toLocaleDateString(dLoc(), { weekday: "short" }) + " " + ltr(dmy(d).slice(0, 5));

const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
const ini = (n: string) => String(n || "?").trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();

export default function SchedulePage() {
  const s = useS(["work_shifts", "work_requests", "users", "branches", "brands", "settings"]);
  const tz = tzOf(s?.settings.find(x => x.id === "company"));   // dates and times in the business's time zone
  const [brand, setBrand] = useState(""), [br0, setBr] = useState(""), [view, setView] = useState("week"), [at, setAt] = useState(today(tz));
  const [form, setForm] = useState<{ id?: string; emp?: string; day: string } | null>(null), [sales, setSales] = useState<Record<string, number>>({}), [over, setOver] = useState("");
  const brs = (s?.branches || []).filter(b => live(b) && b.active !== false && (!brand || !b.brandId || inSel(brand, b.brandId)));
  const br = brs.some(b => b.id === br0) ? br0 : brs[0]?.id || "";
  const mStart = at.slice(0, 8) + "01", mLen = new Date(+at.slice(0, 4), +at.slice(5, 7), 0).getDate();
  const first = view === "day" ? at : view === "month" ? mStart : monOf(at), nDays = view === "day" ? 1 : view === "month" ? mLen : 7;
  const days = [...Array(nDays)].map((_, i) => addDays(first, i)), last = days[days.length - 1];
  // sales per day of this store, for labor %
  useEffect(() => { if (!br) return; let off = false;
    void (async () => { const { data, error } = await sb.from("orders").select("total,status,created_at,brand_id").eq("branch_id", br).in("status", ["closed", "returned"]).gte("created_at", dayStart(first, tz).toISOString()).lt("created_at", dayStart(addDays(first, nDays), tz).toISOString()).limit(10000);
      if (off || error) return; const m: Record<string, number> = {}; (data || []).filter((o: any) => !brand || inSel(brand, o.brand_id)).forEach((o: any) => { const d = dayOf(o.created_at, tz); m[d] = (m[d] || 0) + (+o.total || 0); }); setSales(m); })();
    return () => { off = true; }; }, [br, first, nDays, brand, tz]);   // days in the business's time zone
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  if (!brs.length) return <><PageBreadcrumb pageTitle={tr("Schedule")} /><EmptyState text={tr("No stores yet. Add a store first (Manage → Stores).")} /></>;
  const shifts = s.work_shifts.filter(x => !x.deleted), reqs = s.work_requests, wd = +(s.settings.find(x => x.id === "payroll_settings") as any)?.workDays || 26;
  const week = shifts.filter(x => x.branchId === br && d10s(x.day) >= days[0] && d10s(x.day) <= last);
  const drafts = week.filter(x => !x.published);
  const emps = s.users.filter(u => live(u) && ((!(u.branchIds || []).length && !isAdminRow(u)) || (u.branchIds || []).includes(br) || week.some(x => x.employeeId === u.id))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const clash = (x: Row) => !!x.employeeId && shifts.some(y => y.id !== x.id && y.employeeId === x.employeeId && overlaps(x, y));
  // hours worked from the time clock, per employee and day
  const tc: any = s.settings.find(x => x.id === "timeclock") || {}, worked: Record<string, number> = {}, wflag: Record<string, string> = {};
  const addW = (uid: string, x: any, inAt: string) => { if (x.branchId && x.branchId !== br) return; const d = dayOf(inAt, tz); if (d < days[0] || d > last) return; const k = uid + "|" + d;
    worked[k] = (worked[k] || 0) + tcHrs({ in: inAt, out: x.out }); if (x.late || x.unscheduled) wflag[k] = (wflag[k] ? wflag[k] + ", " : "") + (x.late ? tr("late {n}m", { n: +x.late }) : tr("unscheduled")); };
  (tc.log || []).filter((x: any) => x?.in).forEach((x: any) => addW(x.userId, x, x.in)); Object.entries(tc.open || {}).forEach(([id, o]: any) => addW(id, o, o.at));
  const t0 = today(tz), wHrs = week.reduce((a, x) => a + shHrs(x), 0), wCost = week.reduce((a, x) => a + shCost(x, s.users, wd), 0), wSales = Object.values(sales).reduce((a, v) => a + v, 0);
  const move = (n: number) => setAt(addDays(at, n));
  const step = (dir: 1 | -1) => { if (view === "month") { const d = new Date(at.slice(0, 8) + "01T12:00:00"); d.setMonth(d.getMonth() + dir); setAt(isoOf(d)); } else move(dir * (view === "day" ? 1 : 7)); };
  const label = view === "day" ? new Date(at + "T12:00:00").toLocaleDateString(dLoc(), { weekday: "long" }) + " " + ltr(dmy(at)) : view === "month" ? new Date(at + "T12:00:00").toLocaleDateString(dLoc(), { month: "long", year: "numeric" }) : ltr(dmy(days[0]) + " – " + dmy(last));
  const isNow = days.includes(t0), nowLbl = view === "day" ? tr("Today") : view === "month" ? tr("This Month") : tr("This Week");

  async function publish() {
    const list = drafts; if (!list.length) return;
    const store = nm(s!.branches.find(b => b.id === br));
    if (!(await askYes(list.length === 1 ? tr("Publish 1 shift for {store}? Employees can then see it.", { store }) : tr("Publish {n} shifts for {store}? Employees can then see them.", { n: list.length, store }), "Publish"))) return;
    try { for (const x of list) await put("work_shifts", x.id, { published: true }); toast(tr("Shifts published")); } catch { toast(tr("Couldn't publish. Check your connection."), "error"); }
  }
  async function copyLast() {
    const wk = monOf(at), from = addDays(wk, -7), to = addDays(wk, -1), src = shifts.filter(x => x.branchId === br && d10s(x.day) >= from && d10s(x.day) <= to);
    if (!src.length) return toast(tr("Last week has no shifts at this store"), "error");
    const have = shifts.filter(x => x.branchId === br && d10s(x.day) >= wk && d10s(x.day) <= addDays(wk, 6)).length;
    const q = have ? (src.length === 1 ? tr("Copy 1 shift from last week as a draft (this week already has {have}; they stay)?", { have }) : tr("Copy {n} shifts from last week as drafts (this week already has {have}; they stay)?", { n: src.length, have }))
      : src.length === 1 ? tr("Copy 1 shift from last week as a draft?") : tr("Copy {n} shifts from last week as drafts?", { n: src.length });
    if (!(await askYes(q, "Copy"))) return;
    try { for (const x of src) { const n = { employeeId: x.employeeId || null, branchId: x.branchId, day: addDays(d10s(x.day), 7), startTime: x.startTime, endTime: x.endTime, breakMin: x.breakMin || 0, jobTitle: x.jobTitle || null, note: x.note || null, published: false, deleted: false };
      if (n.employeeId && clash({ ...n, id: "-" } as Row)) continue; await put("work_shifts", null, n); } toast(tr("Last week copied")); } catch { toast(tr("Couldn't copy every shift. Check your connection."), "error"); }
  }
  async function drop(e: React.DragEvent, emp: string, d: string) {
    const id = e.dataTransfer.getData("text/shift"); setOver(""); if (!id) return; e.preventDefault();
    const x = shifts.find(y => y.id === id); if (!x) return; const copy = e.ctrlKey || e.altKey;
    if (!copy && (x.employeeId || "") === emp && d10s(x.day) === d) return;
    const n = { employeeId: emp || null, day: d, published: false };
    if (n.employeeId && shifts.some(y => y.id !== (copy ? "-" : x.id) && y.employeeId === n.employeeId && overlaps({ ...x, ...n }, y))) return toast(tr("That would overlap another shift of this employee"), "error");
    try { if (copy) await put("work_shifts", null, { employeeId: n.employeeId, branchId: x.branchId, day: d, startTime: x.startTime, endTime: x.endTime, breakMin: x.breakMin || 0, jobTitle: x.jobTitle || null, note: x.note || null, published: false, deleted: false });
      else await put("work_shifts", x.id, n); } catch { toast(tr("Couldn't move the shift."), "error"); }
  }
  const cell = (empId: string, d: string) => {
    const list = week.filter(x => (x.employeeId || "") === empId && d10s(x.day) === d).sort((a, b) => tMin(a.startTime) - tMin(b.startTime)), k = empId + "|" + d, w = empId && worked[k], off = empId && rqOffOn(reqs, empId, d);
    return (
      <TableCell key={d} onClick={() => setForm({ emp: empId, day: d })} onDragOver={e => { if (!e.dataTransfer.types.includes("text/shift")) return; e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey || e.altKey ? "copy" : "move"; setOver(k); }}
        onDragLeave={() => setOver(o => o === k ? "" : o)} onDrop={e => drop(e, empId, d)}
        className={cx("h-16 cursor-pointer border-s border-gray-100 p-1.5 align-top transition-colors hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900", over === k && "bg-blue-50 dark:bg-blue-500/10", d === t0 && "bg-blue-50/30 dark:bg-blue-500/5")}
        style={off ? { background: "repeating-linear-gradient(135deg,rgba(70,95,255,.10) 0 8px,transparent 8px 16px)" } : undefined}>
        {off && <span className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">{tr(LEAVE_T[off.leaveType] || "Time Off")}</span>}
        {list.map(x => { const c = clash(x); return (
          <span key={x.id} draggable onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData("text/shift", x.id); e.dataTransfer.effectAllowed = "copyMove"; }} onClick={e => { e.stopPropagation(); setForm({ id: x.id, day: d10s(x.day) }); }}
            title={(x.published ? tr("Published") : tr("Draft · not published yet")) + (c ? " · " + tr("overlaps another shift") : "") + (x.note ? " · " + x.note : "")}
            className={cx("mb-1 block cursor-grab rounded-lg border-s-3 px-2 py-1 text-xs select-none", x.published ? "border border-s-3 border-gray-200 border-s-blue-500 bg-white text-gray-900 dark:border-gray-800 dark:border-s-blue-500 dark:bg-gray-950 dark:text-gray-50" : "border border-s-3 border-dashed border-gray-300 bg-white text-gray-700 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300", c && "ring-2 ring-red-500")}>
            <b className="font-semibold">{t12L(x.startTime)} – {t12L(x.endTime)}</b><span className="block text-xs">{x.jobTitle || ""}{x.breakMin ? " · " + tr("{n}m break", { n: +x.breakMin }) : ""}{x.published ? "" : " · " + tr("Draft")}</span></span>); })}
        {!w && empId && d < t0 && list.some(x => x.published) && <span className="block text-xs text-red-600 dark:text-red-500" title={tr("Published shift with no clock-in")}>✗ {tr("No clock-in")}</span>}
        {w ? <span className={cx("block text-xs", wflag[k] ? "text-red-600 dark:text-red-500" : "text-emerald-600 dark:text-emerald-500")} title={tr("Clocked in on the cashier app")}>✓ {tr("{n}h worked", { n: w.toFixed(1) })}{wflag[k] ? " · " + wflag[k] : ""}</span> : null}
      </TableCell>);
  };
  const row = (u: Row | null) => { const mine = week.filter(x => u ? x.employeeId === u.id : !x.employeeId), hrs = mine.reduce((a, x) => a + shHrs(x), 0), cost = mine.reduce((a, x) => a + shCost(x, s.users, wd), 0);
    return (
      <TableRow key={u?.id || "open"} className="border-t border-gray-200 dark:border-gray-800">
        <TableCell className="sticky start-0 z-[1] w-52 min-w-52 bg-white px-4 py-2 dark:bg-gray-950">
          <div className="flex items-center gap-3"><span className={cx("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold", u ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400" : "bg-gray-100 text-gray-600 dark:bg-gray-900 dark:text-gray-400")}>{u ? ini(u.name) : <RiAddLine className="size-4"  aria-hidden="true" />}</span>
            <div className="min-w-0"><b className="block truncate text-sm font-medium text-gray-900 dark:text-gray-50">{u ? u.name : tr("Open Shifts")}</b><span className="block truncate text-xs text-gray-500 dark:text-gray-400">{u ? u.jobTitle || "—" : tr("Not given to anyone yet")}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">{tr("{n}h", { n: hrs ? hrs.toFixed(1) : 0 })}{cost ? " · " + money(cost) : ""}</span></div></div></TableCell>
        {days.map(d => cell(u ? u.id : "", d))}</TableRow>); };
  const cards: [string, string, string][] = [["Scheduled Hours", tr("{n}h", { n: wHrs.toFixed(1) }), week.length === 1 ? tr("1 shift") : tr("{n} shifts", { n: week.length })], ["Labor Cost", money(wCost), tr("From pay rates")], ["Sales", money(wSales), view === "day" ? tr("This day") : view === "month" ? tr("This month") : tr("This week")],
    ["Labor %", wSales ? (wCost / wSales * 100).toFixed(1) + "%" : "—", tr("Labor ÷ sales")], ["Drafts", String(drafts.length), drafts.length ? tr("Not published yet") : tr("All published")]];
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Schedule")} />
      <div className="mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <FilterSelect multiple title={tr("Brand")} value={brand} onChange={v => setBrand(v)} all={tr("All Brands")} options={s.brands.filter(b => live(b) && b.active !== false).map(b => ({ value: String(b.id), label: nm(b) }))} />
          <FilterSelect title={tr("Store")} value={br} onChange={v => setBr(v)} required options={brs.map(b => ({ value: String(b.id), label: nm(b) }))} />
          <SegTabs value={view} onChange={setView} items={[["day", tr("Day")], ["week", tr("Week")], ["month", tr("Month")]]} />
          <div className="flex items-center gap-2"><Button type="button" variant="secondary" aria-label={tr("Previous")} onClick={() => step(-1)} className="aspect-square p-2.5"><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" /></Button>
            <span className="min-w-44 text-center text-sm font-medium text-gray-900 dark:text-gray-50">{label}</span>
            <Button type="button" variant="secondary" aria-label={tr("Next")} onClick={() => step(1)} className="aspect-square p-2.5"><RiArrowRightSLine className="size-5 rtl:-scale-x-100" /></Button>
            {!isNow && <Button type="button" variant="secondary" onClick={() => setAt(today(tz))}>{nowLbl}</Button>}</div>
        </div>
        <div className="flex flex-wrap gap-3">{view === "week" && <Button type="button" variant="secondary" onClick={copyLast}>{tr("Copy Last Week")}</Button>}
          <Button type="button" variant="secondary" onClick={() => setForm({ emp: "", day: view === "day" ? at : days.includes(t0) ? t0 : days[0] })} className="gap-2"><RiAddLine className="size-5" />{tr("Add Shift")}</Button>
          <Button type="button" disabled={!drafts.length} onClick={publish}>{drafts.length ? tr("Publish ({n})", { n: drafts.length }) : tr("Publish")}</Button></div>
      </div>
      <dl className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{cards.map(([l, v, d]) => (
        <Card key={l}><dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{tr(l)}</dt>
          <dd className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{v}</dd><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{d}</p></Card>))}</dl>
      <div className="space-y-3">
        <div className="max-w-full overflow-x-auto custom-scrollbar">
          <Table className="w-full" style={{ minWidth: nDays > 7 ? 208 + nDays * 120 : nDays === 1 ? 0 : 1000 }}>
            <TableHead><TableRow><TableHeaderCell className="sticky start-0 z-[1] bg-white px-4 py-3 text-start text-xs font-medium text-gray-500 dark:text-gray-400 dark:bg-gray-950">{tr("Employee")}</TableHeaderCell>{days.map(d => { const ds = week.filter(x => d10s(x.day) === d), hrs = ds.reduce((a, x) => a + shHrs(x), 0), cost = ds.reduce((a, x) => a + shCost(x, s.users, wd), 0), sl = sales[d] || 0;
              return <TableHeaderCell key={d} className={cx("border-s border-gray-100 px-2 py-3 text-start align-top text-xs font-medium dark:border-gray-800", d === t0 ? "text-blue-600 dark:text-blue-500" : "text-gray-500 dark:text-gray-400")}>
                <b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{wdDay(d)}</b>
                <span className="mt-1 block font-normal">{tr("{n}h", { n: hrs.toFixed(1) })} · {ds.length === 1 ? tr("1 shift") : tr("{n} shifts", { n: ds.length })}</span><span className="block font-normal">{tr("Labor {labor} · Sales {sales}", { labor: money(cost), sales: money(sl) })}</span>
                <span className="block font-normal">{tr("Labor % {p}", { p: sl ? (cost / sl * 100).toFixed(1) + "%" : "—" })}</span></TableHeaderCell>; })}</TableRow></TableHead>
            <TableBody>{row(null)}{emps.map(u => row(u))}</TableBody>
          </Table>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:text-gray-400 dark:border-gray-800">
          <span className="flex items-center gap-2"><i className="inline-block h-3 w-3 rounded-sm border border-s-3 border-gray-200 border-s-blue-500 bg-white dark:border-gray-800 dark:bg-gray-950" />{tr("Published")}</span><span className="flex items-center gap-2"><i className="inline-block h-3 w-3 rounded-sm border border-s-3 border-dashed border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-950" />{tr("Draft (not published yet)")}</span>
          <span className="flex items-center gap-2"><i className="inline-block h-3 w-3 rounded-sm ring-2 ring-red-500" />{tr("Overlaps another shift")}</span><span>{tr("Click a day to add · drag a shift to move it, hold Ctrl or Alt to copy it")}</span></div>
      </div>
      {!emps.length && <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">{tr("No employees work at this store yet. Pick their stores on each employee's page (Employee Management → Employees).")}</p>}
      {form && <ShiftForm s={s} br={br} f={form} onClose={() => setForm(null)} />}
    </>
  );
}

function ShiftForm({ s, br, f, onClose }: { s: S; br: string; f: { id?: string; emp?: string; day: string }; onClose: () => void }) {
  const x = f.id ? s.work_shifts.find(y => y.id === f.id) : null, shifts = s.work_shifts.filter(y => !y.deleted);
  const cur: any = x || { employeeId: f.emp || "", day: f.day, startTime: "09:00", endTime: "17:00", breakMin: 0, jobTitle: (f.emp && s.users.find(u => u.id === f.emp)?.jobTitle) || "" };
  const [v, setV] = useState({ emp: cur.employeeId || "", job: cur.jobTitle || "", a: t5(cur.startTime), b: t5(cur.endTime), brk: String(+cur.breakMin || 0), note: cur.note || "" });
  const [ds, setDs] = useState<string[]>([d10s(cur.day)]), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, val: string) => setV(p => ({ ...p, [k]: val }));
  const used: Record<string, number> = {}; shifts.filter(y => y.branchId === br).forEach(y => { const k = t5(y.startTime) + "-" + t5(y.endTime); used[k] = (used[k] || 0) + 1; });
  const pre = Object.entries(used).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]); ["09:00-17:00", "12:00-20:00", "16:00-00:00"].forEach(p => { if (pre.length < 6 && !pre.includes(p)) pre.push(p); });
  const wk = [...Array(7)].map((_, i) => addDays(monOf(d10s(cur.day)), i));
  const jobs = [...new Set(s.users.map(u => u.jobTitle).filter(Boolean).concat(["Cashier", "Waiter", "Cook", "Chef", "Driver", "Store Manager", "Supervisor", "Cleaner"]))];
  const len = shHrs({ startTime: v.a, endTime: v.b, breakMin: v.brk }), nextDay = !!v.b && tMin(v.b) <= tMin(v.a);
  const nameOf = (id: string) => s.users.find(u => u.id === id)?.name || tr("This employee");
  async function save() {
    if (!v.a || !v.b) return setErr(tr("Enter the start and end times.")); if (v.a === v.b) return setErr(tr("The shift needs a length.")); if (!ds.length) return setErr(tr("Pick a day."));
    const base = { employeeId: v.emp || null, branchId: br, startTime: v.a, endTime: v.b, breakMin: +v.brk || 0, jobTitle: v.job.trim() || null, note: v.note.trim() || null, published: false };
    if (shHrs(base) <= 0) return setErr(tr("The break is longer than the shift."));
    for (const d of ds) { const off = base.employeeId && rqOffOn(s.work_requests, base.employeeId, d); if (off) return setErr(tr("{name} has approved {leave} on {date}.", { name: nameOf(base.employeeId!), leave: tr(LEAVE_T[off.leaveType] || "Time Off").toLowerCase(), date: ltr(dmy(d)) })); }
    for (const d of ds) { const c = shifts.find(y => y.id !== x?.id && base.employeeId && y.employeeId === base.employeeId && overlaps({ ...base, day: d }, y));
      if (c) { const v0 = { name: nameOf(base.employeeId!), from: t12L(c.startTime), to: t12L(c.endTime), date: ltr(dmy(c.day)) };
        return setErr(c.branchId !== br ? tr("{name} already works {from} – {to} on {date} at {store}.", { ...v0, store: nm(s.branches.find(b => b.id === c.branchId)) || tr("another store") }) : tr("{name} already works {from} – {to} on {date}.", v0)); } }
    setBusy(true);
    try { if (x) await put("work_shifts", x.id, { ...base, day: ds[0] }); else for (const d of ds) await put("work_shifts", null, { ...base, day: d, deleted: false });
      toast(x ? tr("Shift saved") : ds.length > 1 ? tr("{n} shifts added", { n: ds.length }) : tr("Shift added")); onClose(); } catch { setErr(tr("Couldn't save. Check your connection.")); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{x ? tr("Edit Shift") : tr("Add Shift")}</DialogTitle></DialogHeader>
        <div className="mt-5 flex flex-wrap gap-2">{pre.map(p => <Toggle pressed={v.a + "-" + v.b === p} key={p} onClick={() => { const [a, b] = p.split("-"); setV(o => ({ ...o, a, b })); }}
          className="h-auto min-h-9 py-2 h-9">{p.split("-").map(x => t12L(x)).join(" – ")}</Toggle>)}</div>
        <form className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <F l={tr("Employee")}><SelectNative value={v.emp} onChange={e => { const u = s.users.find(y => y.id === e.target.value); setV(o => ({ ...o, emp: e.target.value, job: o.job || u?.jobTitle || "" })); }}>
            <option value="">{tr("Open Shift (anyone)")}</option>{s.users.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(u => <option key={u.id} value={u.id}>{u.name}{u.jobTitle ? " · " + u.jobTitle : ""}</option>)}</SelectNative></F>
          <F l={tr("Job Title")}><Input list="shJobDl" placeholder={tr("e.g. Cashier")} value={v.job} onChange={e => set("job", e.target.value)} /><datalist id="shJobDl">{jobs.map(j => <option key={j} value={j} />)}</datalist></F>
          <F l={tr("Start")} req><Input type="time" value={v.a} onChange={e => set("a", e.target.value)} /></F>
          <F l={tr("End")} req><Input type="time" value={v.b} onChange={e => set("b", e.target.value)} /></F>
          <F l={tr("Break (Minutes)")}><Input type="number" min="0" step="5" value={v.brk} onChange={e => set("brk", e.target.value)} /></F>
          <F l={tr("Length")}><p className="flex h-9 items-center text-sm font-semibold text-gray-900 dark:text-gray-50">{nextDay ? tr("{n} hours (ends next day)", { n: len.toFixed(2) }) : tr("{n} hours", { n: len.toFixed(2) })}</p></F>
          <F l={x ? tr("Day") : tr("Days")} full help={x ? undefined : tr("Pick several days to add the same shift on each.")}>
            {x ? <DateInput value={ds[0]} onChange={d => d && setDs([d])} />
              : <div className="flex flex-wrap gap-2">{wk.map(d => { const on = ds.includes(d); return <Toggle pressed={on} key={d} aria-pressed={on} onClick={() => setDs(on ? ds.filter(y => y !== d) : [...ds, d])}
                className="h-auto min-h-9 py-2 h-10">
                {wdDay(d)}</Toggle>; })}</div>}</F>
          <F l={tr("Note")} full><Input placeholder={tr("Shown to the employee")} value={v.note} onChange={e => set("note", e.target.value)} /></F>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {x && <Button variant="destructive" type="button" className="sm:me-auto" onClick={async () => { if (!(await askYes(tr("Delete this shift?"), "Delete", true))) return; try { await put("work_shifts", x.id, { deleted: true }); toast(tr("Shift deleted")); onClose(); } catch { toast(tr("Couldn't delete."), "error"); } }}>{tr("Delete")}</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : tr("Save")}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
