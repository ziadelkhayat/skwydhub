// Team → Schedule: shifts per store by day / week / month (drafts, then Publish), open shifts, labor cost against sales,
// approved time off and clock-ins shown in the grid, drag a shift to move it (hold Ctrl or Alt to copy). Same data and rules
// as the previous back office (skwyd/pages/Schedule.tsx): table work_shifts.
import { useEffect, useState } from "react";
import { RiAddLine, RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { put, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet, money } from "@/lib/util";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { addDays, d10s, dayOf, dmShort, dmy, isoOf, LEAVE_T, monOf, overlaps, rqOffOn, shCost, shHrs, t12, t5, tcHrs, tMin, today } from "@/skwyd/pages/em";
import { dayStart, tzOf } from "@/skwyd/ui/date-lib";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { DateField } from "../ui/Form";
import { Err, None } from "../ui/Sections";
import { Confirm, Fld } from "./Team";

type S = Record<string, Row[]>;
const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
const ini = (n: string) => String(n || "?").trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
const Pill = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) =>
  <button type="button" aria-pressed={on} onClick={onClick} className={cx("rounded-md border px-3 py-1.5 text-sm font-medium", on ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-400" : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-900")}>{children}</button>;

export default function Schedule() {
  const s = useS(["work_shifts", "work_requests", "users", "branches", "brands", "settings"]);
  const tz = tzOf(s?.settings.find(x => x.id === "company"));
  const [brand, setBrand] = useState(""), [br0, setBr] = useState(""), [view, setView] = useState("week"), [at, setAt] = useState(() => today(tzOf(coSet())));
  const [form, setForm] = useState<{ id?: string; emp?: string; day: string } | null>(null), [sales, setSales] = useState<Record<string, number>>({}), [over, setOver] = useState("");
  const [ask, setAsk] = useState<{ title: string; ok: string; go: () => Promise<void> } | null>(null), [err, setErr] = useState(""), [note, setNote] = useState("");
  const brs = (s?.branches || []).filter(b => live(b) && b.active !== false && (!brand || !b.brandId || b.brandId === brand));
  const br = brs.some(b => b.id === br0) ? br0 : brs[0]?.id || "";
  const mStart = at.slice(0, 8) + "01", mLen = new Date(+at.slice(0, 4), +at.slice(5, 7), 0).getDate();
  const first = view === "day" ? at : view === "month" ? mStart : monOf(at), nDays = view === "day" ? 1 : view === "month" ? mLen : 7;
  const days = [...Array(nDays)].map((_, i) => addDays(first, i)), last = days[days.length - 1];
  // this store's sales per day, for labor %
  useEffect(() => { if (!br) return; let off = false;
    void (async () => { const { data, error } = await sb.from("orders").select("total,status,created_at,brand_id").eq("branch_id", br).in("status", ["closed", "returned"]).gte("created_at", dayStart(first, tz).toISOString()).lt("created_at", dayStart(addDays(first, nDays), tz).toISOString()).limit(10000);
      if (off || error) return; const m: Record<string, number> = {}; (data || []).filter((o: any) => !brand || o.brand_id === brand).forEach((o: any) => { const d = dayOf(o.created_at, tz); m[d] = (m[d] || 0) + (+o.total || 0); }); setSales(m); })();
    return () => { off = true; }; }, [br, first, nDays, brand, tz]);
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  if (!brs.length) return <None t="No stores yet. Add a store first (Settings → Stores)." />;
  const shifts = s.work_shifts.filter(x => !x.deleted), reqs = s.work_requests, wd = +(s.settings.find(x => x.id === "payroll_settings") as any)?.workDays || 26;
  const week = shifts.filter(x => x.branchId === br && d10s(x.day) >= days[0] && d10s(x.day) <= last), drafts = week.filter(x => !x.published);
  const emps = s.users.filter(u => live(u) && ((!(u.branchIds || []).length && !isAdminRow(u)) || (u.branchIds || []).includes(br) || week.some(x => x.employeeId === u.id))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const clash = (x: Row) => !!x.employeeId && shifts.some(y => y.id !== x.id && y.employeeId === x.employeeId && overlaps(x, y));
  // hours worked from the time clock, per employee and day
  const tc: any = s.settings.find(x => x.id === "timeclock") || {}, worked: Record<string, number> = {}, wflag: Record<string, string> = {};
  const addW = (uid: string, x: any, inAt: string) => { if (x.branchId && x.branchId !== br) return; const d = dayOf(inAt, tz); if (d < days[0] || d > last) return; const k = uid + "|" + d;
    worked[k] = (worked[k] || 0) + tcHrs({ in: inAt, out: x.out }); if (x.late || x.unscheduled) wflag[k] = (wflag[k] ? wflag[k] + ", " : "") + (x.late ? `late ${+x.late}m` : "unscheduled"); };
  (tc.log || []).filter((x: any) => x?.in).forEach((x: any) => addW(x.userId, x, x.in)); Object.entries(tc.open || {}).forEach(([id, o]: any) => addW(id, o, o.at));
  const t0 = today(tz), wHrs = week.reduce((a, x) => a + shHrs(x), 0), wCost = week.reduce((a, x) => a + shCost(x, s.users, wd), 0), wSales = Object.values(sales).reduce((a, v) => a + v, 0);
  const step = (dir: 1 | -1) => { if (view === "month") { const d = new Date(at.slice(0, 8) + "01T12:00:00"); d.setMonth(d.getMonth() + dir); setAt(isoOf(d)); } else setAt(addDays(at, dir * (view === "day" ? 1 : 7))); };
  const label = view === "day" ? new Date(at + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long" }) + " " + dmy(at) : view === "month" ? new Date(at + "T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : dmy(days[0]) + " – " + dmy(last);
  const isNow = days.includes(t0), nowLbl = view === "day" ? "Today" : view === "month" ? "This month" : "This week", bName = String(s.branches.find(b => b.id === br)?.name || "");
  const publish = () => setAsk({ title: `Publish ${drafts.length} shift${drafts.length === 1 ? "" : "s"} for ${bName}? Employees can then see them.`, ok: "Publish",
    go: async () => { setErr(""); try { for (const x of drafts) await put("work_shifts", x.id, { published: true }); setNote("Shifts published."); } catch { setErr("Couldn't publish. Check your connection."); } } });
  const copyLast = () => {
    const wk = monOf(at), from = addDays(wk, -7), to = addDays(wk, -1), src = shifts.filter(x => x.branchId === br && d10s(x.day) >= from && d10s(x.day) <= to);
    if (!src.length) return setErr("Last week has no shifts at this store.");
    const have = shifts.filter(x => x.branchId === br && d10s(x.day) >= wk && d10s(x.day) <= addDays(wk, 6)).length;
    setAsk({ title: `Copy ${src.length} shift${src.length === 1 ? "" : "s"} from last week as drafts${have ? ` (this week already has ${have}; they stay)` : ""}?`, ok: "Copy",
      go: async () => { setErr(""); try { for (const x of src) { const n = { employeeId: x.employeeId || null, branchId: x.branchId, day: addDays(d10s(x.day), 7), startTime: x.startTime, endTime: x.endTime, breakMin: x.breakMin || 0, jobTitle: x.jobTitle || null, note: x.note || null, published: false, deleted: false };
        if (n.employeeId && clash({ ...n, id: "-" } as Row)) continue; await put("work_shifts", null, n); } setNote("Last week copied."); } catch { setErr("Couldn't copy every shift. Check your connection."); } } });
  };
  async function drop(e: React.DragEvent, emp: string, d: string) {
    const id = e.dataTransfer.getData("text/shift"); setOver(""); if (!id) return; e.preventDefault();
    const x = shifts.find(y => y.id === id); if (!x) return; const copy = e.ctrlKey || e.altKey;
    if (!copy && (x.employeeId || "") === emp && d10s(x.day) === d) return;
    const n = { employeeId: emp || null, day: d, published: false };
    if (n.employeeId && shifts.some(y => y.id !== (copy ? "-" : x.id) && y.employeeId === n.employeeId && overlaps({ ...x, ...n }, y))) return setErr("That would overlap another shift of this employee.");
    setErr("");
    try { if (copy) await put("work_shifts", null, { employeeId: n.employeeId, branchId: x.branchId, day: d, startTime: x.startTime, endTime: x.endTime, breakMin: x.breakMin || 0, jobTitle: x.jobTitle || null, note: x.note || null, published: false, deleted: false });
      else await put("work_shifts", x.id, n); } catch { setErr("Couldn't move the shift."); }
  }
  const cell = (empId: string, d: string) => {
    const list = week.filter(x => (x.employeeId || "") === empId && d10s(x.day) === d).sort((a, b) => tMin(a.startTime) - tMin(b.startTime)), k = empId + "|" + d, w = empId && worked[k], off = empId && rqOffOn(reqs, empId, d);
    return (
      <TableCell key={d} onClick={() => setForm({ emp: empId, day: d })} onDragOver={e => { if (!e.dataTransfer.types.includes("text/shift")) return; e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey || e.altKey ? "copy" : "move"; setOver(k); }}
        onDragLeave={() => setOver(o => o === k ? "" : o)} onDrop={e => { void drop(e, empId, d); }}
        className={cx("h-16 min-w-28 cursor-pointer border-l border-gray-100 p-1.5 align-top whitespace-normal transition-colors hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900", over === k && "bg-blue-50 dark:bg-blue-500/10", d === t0 && "bg-blue-50/40 dark:bg-blue-500/5")}
        style={off ? { background: "repeating-linear-gradient(135deg,rgba(59,130,246,.10) 0 8px,transparent 8px 16px)" } : undefined}>
        {off && <span className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">{LEAVE_T[off.leaveType] || "Time off"}</span>}
        {list.map(x => { const c = clash(x); return (
          <span key={x.id} draggable onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData("text/shift", x.id); e.dataTransfer.effectAllowed = "copyMove"; }} onClick={e => { e.stopPropagation(); setForm({ id: x.id, day: d10s(x.day) }); }}
            title={(x.published ? "Published" : "Draft · not published yet") + (c ? " · overlaps another shift" : "") + (x.note ? " · " + x.note : "")}
            className={cx("mb-1 block cursor-grab rounded-md border border-l-4 bg-white px-2 py-1 text-xs select-none dark:bg-gray-950", x.published ? "border-gray-200 border-l-blue-500 text-gray-900 dark:border-gray-800 dark:border-l-blue-500 dark:text-gray-50" : "border-dashed border-gray-300 border-l-gray-400 text-gray-700 dark:border-gray-700 dark:text-gray-300", c && "ring-2 ring-red-500")}>
            <b className="font-semibold">{t12(x.startTime)} – {t12(x.endTime)}</b><span className="block">{x.jobTitle || ""}{x.breakMin ? ` · ${+x.breakMin}m break` : ""}{x.published ? "" : " · Draft"}</span></span>); })}
        {!w && empId && d < t0 && list.some(x => x.published) && <span className="block text-xs text-red-600 dark:text-red-500" title="Published shift with no clock-in">✗ No clock-in</span>}
        {w ? <span className={cx("block text-xs", wflag[k] ? "text-red-600 dark:text-red-500" : "text-emerald-600 dark:text-emerald-500")} title="Clocked in on the cashier app">✓ {w.toFixed(1)}h worked{wflag[k] ? " · " + wflag[k] : ""}</span> : null}
      </TableCell>);
  };
  const row = (u: Row | null) => { const mine = week.filter(x => u ? x.employeeId === u.id : !x.employeeId), hrs = mine.reduce((a, x) => a + shHrs(x), 0), cost = mine.reduce((a, x) => a + shCost(x, s.users, wd), 0);
    return (
      <TableRow key={u?.id || "open"}>
        <TableCell className="sticky left-0 z-[1] w-52 min-w-52 bg-white dark:bg-gray-950">
          <div className="flex items-center gap-3"><span className={cx("flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold", u ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400" : "bg-gray-100 text-gray-600 dark:bg-gray-900 dark:text-gray-400")}>{u ? ini(u.name) : <RiAddLine className="size-4" aria-hidden="true" />}</span>
            <div className="min-w-0"><b className="block truncate text-sm font-medium text-gray-900 dark:text-gray-50">{u ? u.name : "Open shifts"}</b><span className="block truncate text-xs text-gray-500">{u ? u.jobTitle || "—" : "Not given to anyone yet"}</span>
              <span className="block text-xs text-gray-500">{hrs ? hrs.toFixed(1) + "h" : "0h"}{cost ? " · " + money(cost) : ""}</span></div></div></TableCell>
        {days.map(d => cell(u ? u.id : "", d))}</TableRow>); };
  const cards: [string, string, string][] = [["Scheduled hours", wHrs.toFixed(1) + "h", `${week.length} shift${week.length === 1 ? "" : "s"}`], ["Labor cost", money(wCost), "From pay rates"], ["Sales", money(wSales), view === "day" ? "This day" : view === "month" ? "This month" : "This week"],
    ["Labor %", wSales ? (wCost / wSales * 100).toFixed(1) + "%" : "—", "Labor ÷ sales"], ["Drafts", String(drafts.length), drafts.length ? "Not published yet" : "All published"]];
  const bl = s.brands.filter(b => live(b) && b.active !== false);
  return (
    <>
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {bl.length > 1 && <Select value={brand || "all"} onValueChange={v => setBrand(v === "all" ? "" : v)}><SelectTrigger className="w-full sm:w-44" aria-label="Brand"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All brands</SelectItem>{bl.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
          <Select value={br} onValueChange={setBr}><SelectTrigger className="w-full sm:w-48" aria-label="Store"><SelectValue /></SelectTrigger><SelectContent>{brs.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>
          <Tabs value={view} onValueChange={setView}><TabsList variant="solid">{[["day", "Day"], ["week", "Week"], ["month", "Month"]].map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList></Tabs>
          <div className="flex items-center gap-1.5"><Button variant="secondary" className="p-2" aria-label="Previous" onClick={() => step(-1)}><RiArrowLeftSLine className="size-4" aria-hidden="true" /></Button>
            <span className="min-w-44 text-center text-sm font-medium text-gray-900 dark:text-gray-50">{label}</span>
            <Button variant="secondary" className="p-2" aria-label="Next" onClick={() => step(1)}><RiArrowRightSLine className="size-4" aria-hidden="true" /></Button>
            {!isNow && <Button variant="ghost" onClick={() => setAt(t0)}>{nowLbl}</Button>}</div>
        </div>
        <div className="flex flex-wrap gap-2">{view === "week" && <Button variant="secondary" onClick={copyLast}>Copy last week</Button>}
          <Button variant="secondary" className="gap-2" onClick={() => setForm({ emp: "", day: view === "day" ? at : days.includes(t0) ? t0 : days[0] })}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />Add shift</Button>
          <Button disabled={!drafts.length} onClick={publish}>Publish{drafts.length ? ` (${drafts.length})` : ""}</Button></div>
      </div>
      <Err t={err} />{note && !err && <p role="status" className="mt-3 text-sm text-emerald-600 dark:text-emerald-500">{note}</p>}
      <dl className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{cards.map(([l, v, d]) => (
        <Card key={l}><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</dd><p className="mt-1 text-xs text-gray-500">{d}</p></Card>))}</dl>
      <TableRoot className="mt-6"><Table style={{ minWidth: nDays > 7 ? 208 + nDays * 120 : nDays === 1 ? 0 : 1000 }}>
        <TableHead><TableRow><TableHeaderCell className="sticky left-0 z-[1] bg-white dark:bg-gray-950">Employee</TableHeaderCell>{days.map(d => { const ds = week.filter(x => d10s(x.day) === d), hrs = ds.reduce((a, x) => a + shHrs(x), 0), cost = ds.reduce((a, x) => a + shCost(x, s.users, wd), 0), sl = sales[d] || 0, dt = new Date(d + "T12:00:00");
          return <TableHeaderCell key={d} className={cx("border-l border-gray-100 align-top text-xs font-normal dark:border-gray-800", d === t0 ? "text-blue-600 dark:text-blue-500" : "text-gray-500")}>
            <b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{dt.toLocaleDateString("en-GB", { weekday: "short" })} {dmShort(d)}</b>
            <span className="mt-1 block">{hrs.toFixed(1)}h · {ds.length} shift{ds.length === 1 ? "" : "s"}</span><span className="block">Labor {money(cost)} · Sales {money(sl)}</span><span className="block">Labor % {sl ? (cost / sl * 100).toFixed(1) + "%" : "—"}</span></TableHeaderCell>; })}</TableRow></TableHead>
        <TableBody>{row(null)}{emps.map(u => row(u))}</TableBody>
      </Table></TableRoot>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-500">
        <span className="flex items-center gap-2"><i className="inline-block size-3 rounded-sm border border-l-4 border-gray-200 border-l-blue-500 dark:border-gray-800" />Published</span>
        <span className="flex items-center gap-2"><i className="inline-block size-3 rounded-sm border border-dashed border-gray-300 dark:border-gray-700" />Draft (not published yet)</span>
        <span className="flex items-center gap-2"><i className="inline-block size-3 rounded-sm ring-2 ring-red-500" />Overlaps another shift</span><span>Click a day to add · drag a shift to move it, hold Ctrl or Alt to copy it</span></div>
      {!emps.length && <p className="mt-3 text-sm text-gray-500">No employees work at this store yet. Pick their stores on each user (Settings → Users).</p>}
      {form && <ShiftForm s={s} br={br} f={form} onClose={() => setForm(null)} onDone={setNote} />}
      {ask && <Confirm title={ask.title} ok={ask.ok} onClose={() => setAsk(null)} onGo={ask.go} />}
    </>
  );
}

function ShiftForm({ s, br, f, onClose, onDone }: { s: S; br: string; f: { id?: string; emp?: string; day: string }; onClose: () => void; onDone: (m: string) => void }) {
  const x = f.id ? s.work_shifts.find(y => y.id === f.id) : null, shifts = s.work_shifts.filter(y => !y.deleted);
  const cur: any = x || { employeeId: f.emp || "", day: f.day, startTime: "09:00", endTime: "17:00", breakMin: 0, jobTitle: (f.emp && s.users.find(u => u.id === f.emp)?.jobTitle) || "" };
  const [v, setV] = useState({ emp: cur.employeeId || "", job: cur.jobTitle || "", a: t5(cur.startTime), b: t5(cur.endTime), brk: String(+cur.breakMin || 0), note: cur.note || "" });
  const [ds, setDs] = useState<string[]>([d10s(cur.day)]), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  const set = (k: string, val: string) => setV(p => ({ ...p, [k]: val }));
  const used: Record<string, number> = {}; shifts.filter(y => y.branchId === br).forEach(y => { const k = t5(y.startTime) + "-" + t5(y.endTime); used[k] = (used[k] || 0) + 1; });
  const pre = Object.entries(used).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]); ["09:00-17:00", "12:00-20:00", "16:00-00:00"].forEach(p => { if (pre.length < 6 && !pre.includes(p)) pre.push(p); });
  const wk = [...Array(7)].map((_, i) => addDays(monOf(d10s(cur.day)), i));
  const jobs = [...new Set(s.users.map(u => u.jobTitle).filter(Boolean).concat(["Cashier", "Waiter", "Cook", "Chef", "Driver", "Store Manager", "Supervisor", "Cleaner"]))];
  const len = shHrs({ startTime: v.a, endTime: v.b, breakMin: v.brk }), nextDay = !!v.b && tMin(v.b) <= tMin(v.a);
  const nameOf = (id: string) => String(s.users.find(u => u.id === id)?.name || "This employee");
  async function save() {
    if (!v.a || !v.b) return setErr("Enter the start and end times."); if (v.a === v.b) return setErr("The shift needs a length."); if (!ds.length) return setErr("Pick a day.");
    const base = { employeeId: v.emp || null, branchId: br, startTime: v.a, endTime: v.b, breakMin: +v.brk || 0, jobTitle: v.job.trim() || null, note: v.note.trim() || null, published: false };
    if (shHrs(base) <= 0) return setErr("The break is longer than the shift.");
    for (const d of ds) { const off = base.employeeId && rqOffOn(s.work_requests, base.employeeId, d); if (off) return setErr(`${nameOf(base.employeeId!)} has approved ${(LEAVE_T[off.leaveType] || "time off").toLowerCase()} on ${dmy(d)}.`); }
    for (const d of ds) { const c = shifts.find(y => y.id !== x?.id && base.employeeId && y.employeeId === base.employeeId && overlaps({ ...base, day: d }, y));
      if (c) return setErr(`${nameOf(base.employeeId!)} already works ${t12(c.startTime)} – ${t12(c.endTime)} on ${dmy(c.day)}${c.branchId !== br ? " at " + (s.branches.find(b => b.id === c.branchId)?.name || "another store") : ""}.`); }
    setBusy(true);
    try { if (x) await put("work_shifts", x.id, { ...base, day: ds[0] }); else for (const d of ds) await put("work_shifts", null, { ...base, day: d, deleted: false });
      onDone(x ? "Shift saved." : ds.length > 1 ? ds.length + " shifts added." : "Shift added."); onClose(); } catch { setErr("Couldn't save. Check your connection."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{x ? "Edit shift" : "Add shift"}</DialogTitle></DialogHeader>
          <div className="mt-4 flex flex-wrap gap-2">{pre.map(p => <Pill key={p} on={v.a + "-" + v.b === p} onClick={() => { const [a, b] = p.split("-"); setV(o => ({ ...o, a, b })); }}>{p.split("-").map(t12).join(" – ")}</Pill>)}</div>
          <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Fld l="Employee"><Select value={v.emp || "open"} onValueChange={val => { const id = val === "open" ? "" : val, u = s.users.find(y => y.id === id); setV(o => ({ ...o, emp: id, job: o.job || u?.jobTitle || "" })); }}>
              <SelectTrigger aria-label="Employee"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open shift (anyone)</SelectItem>
                {s.users.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(u => <SelectItem key={u.id} value={u.id}>{String(u.name)}{u.jobTitle ? " · " + u.jobTitle : ""}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld l="Job title"><Input list="shJobDl" placeholder="e.g. Cashier" value={v.job} onChange={e => set("job", e.target.value)} /><datalist id="shJobDl">{jobs.map(j => <option key={String(j)} value={String(j)} />)}</datalist></Fld>
            <Fld l="Start"><Input type="time" value={v.a} onChange={e => set("a", e.target.value)} /></Fld>
            <Fld l="End"><Input type="time" value={v.b} onChange={e => set("b", e.target.value)} /></Fld>
            <Fld l="Break (minutes)"><Input type="number" min={0} step={5} value={v.brk} onChange={e => set("brk", e.target.value)} /></Fld>
            <Fld l="Length"><p className="flex h-9 items-center text-sm font-semibold text-gray-900 dark:text-gray-50">{len.toFixed(2)} hours{nextDay ? " (ends next day)" : ""}</p></Fld>
            <div className="sm:col-span-2"><Fld l={x ? "Day" : "Days"} help={x ? undefined : "Pick several days to add the same shift on each."}>
              {x ? <DateField value={ds[0]} onChange={d => { if (d) setDs([d]); }} />
                : <div className="flex flex-wrap gap-2">{wk.map(d => { const on = ds.includes(d); return <Pill key={d} on={on} onClick={() => setDs(on ? ds.filter(y => y !== d) : [...ds, d])}>{new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" })} {dmShort(d)}</Pill>; })}</div>}</Fld></div>
            <div className="sm:col-span-2"><Fld l="Note"><Input placeholder="Shown to the employee" value={v.note} onChange={e => set("note", e.target.value)} /></Fld></div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{x && <Button type="button" variant="destructive" onClick={async () => { if (!sure) return setSure(true); try { await put("work_shifts", x.id, { deleted: true }); onDone("Shift deleted."); onClose(); } catch { setErr("Couldn't delete."); } }}>{sure ? "Delete for sure?" : "Delete"}</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
