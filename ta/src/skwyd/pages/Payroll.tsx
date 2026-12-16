import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine, RiDownload2Line, RiSettings5Line } from "@remixicon/react";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
// Employee Management → Payroll: a month's pay from clock-ins, overtime and leave, plus bonuses, deductions, social security and tax;
// close / reopen the month, payslips, CSV, cost by store. Same formulas and settings documents as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useAuth } from "@/lib/auth-context";
import { put, putSetting, type Row } from "@/lib/db";
import { coSet, money, isoNow } from "@/lib/util";
import { useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { toast } from "../ui/toast-lib";
import { addDays, brkHrs, csv, d10s, dayOf, dmy, inBrand, offDays, tcHrs, today, who } from "./em";
import { StoreFilter } from "./Team";
import { dowOf, tzOf } from "../ui/date-lib";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Label } from "@/components/tremor/Label";
import { t as tr, tc, dLoc, ltr, nm, arPage } from "@/lib/i18n";

const DEF = { otAfter: 8, otRate: 1.5, workDays: 26, ssEmp: 0, ssEr: 0, ssCap: 0, taxRate: 0, taxFree: 0, breakMin: 0, breakAfter: 6, breaksPaid: false, weekOff: [0] as number[] };
const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// the pay shown beside the rate (the type itself is saved as hourly / daily / monthly)
const TY: Record<string, string> = { hourly: "{rate} hourly", daily: "{rate} daily", monthly: "{rate} monthly" };
/** a month's name and year in the page's language */
const monthName = (m: string) => new Date(m + "-15T12:00:00").toLocaleDateString(dLoc() === "en-US" ? "en-GB" : dLoc(), { month: "long", year: "numeric" });
const esc = (v: any) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function compute(s: S, m: string, st: any) {
  const tz = tzOf(s.settings.find(x => x.id === "company"));   // which day a punch counts on: the business's time zone
  const [y, mo] = m.split("-").map(Number), a = m + "-01", b = m + "-" + String(new Date(y, mo, 0).getDate()).padStart(2, "0");
  const doc: any = s.settings.find(x => x.id === "payroll_" + m) || {}, adj = doc.lines || {}, wd = +st.workDays || 26, otA = +st.otAfter || 8, otR = +st.otRate || 1.5;
  // a clock-in with no clock-out isn't paid (it would count up to now): it is shown as a missing clock-out to fix on the Time Clock
  const per: Record<string, { days: Record<string, number>; rec: Record<string, number>; br: Record<string, number>; miss: number }> = {}, off = offDays(st), bMin = Math.max(0, +st.breakMin || 0), bAft = Math.max(0, +(st.breakAfter ?? 6) || 0);
  (((s.settings.find(x => x.id === "timeclock") as any)?.log) || []).filter((x: any) => x?.in).forEach((x: any) => { const d = dayOf(x.in, tz); if (d < a || d > b) return; const p = per[x.userId] ||= { days: {}, rec: {}, br: {}, miss: 0 }; if (!x.out) { p.miss++; return; } const h = tcHrs(x), bk = brkHrs(x); p.days[d] = (p.days[d] || 0) + h; if (bk) p.rec[d] = (p.rec[d] || 0) + bk; p.br[x.branchId || ""] = (p.br[x.branchId || ""] || 0) + h; });
  // breaks: a day with breaks taken in the Team app takes those off (unless Payroll Settings say breaks are paid); a day without
  // takes the set unpaid break off when worked longer than the set hours
  const brk: Record<string, number> = {};
  Object.entries(per).forEach(([id, p]) => Object.keys(p.days).forEach(d => { let x = 0;
    if (p.rec[d]) x = st.breaksPaid ? 0 : Math.min(p.days[d], p.rec[d]);
    else if (bMin && p.days[d] > bAft) x = Math.min(p.days[d], bMin / 60);
    if (x) { p.days[d] -= x; brk[id] = (brk[id] || 0) + x; } }));
  // leave days in this month, not counting the weekly days off
  const leaveIn = (id: string, type: string) => s.work_requests.filter(r => !r.deleted && r.status === "approved" && r.kind === "time_off" && r.employeeId === id && r.leaveType === type).reduce((n0, r) => { let n = 0; for (let d = d10s(r.fromDay); d <= d10s(r.toDay || r.fromDay); d = addDays(d, 1)) if (d >= a && d <= b && !off.includes(dowOf(d))) n++; return n0 + n; }, 0);
  const leaveAny = (id: string) => ["annual", "sick", "unpaid"].some(t => leaveIn(id, t) > 0);
  // an employee who was deleted is still paid for the month's clock-ins and leave
  return s.users.filter(u => live(u) ? ((u.payRate != null && u.payRate !== "") || per[u.id]) : !!per[u.id] || leaveAny(u.id)).sort((x, z) => String(x.name).localeCompare(String(z.name))).map(u => {
    const p = per[u.id] || { days: {}, br: {}, miss: 0 }, hrs = Object.values(p.days).reduce((q, v) => q + v, 0), ot = Object.values(p.days).reduce((q, v) => q + Math.max(0, v - otA), 0), days = Object.keys(p.days).length;
    const r = +u.payRate || 0, t = u.payType || "", paidLeave = leaveIn(u.id, "annual") + leaveIn(u.id, "sick"), unpaid = leaveIn(u.id, "unpaid");
    const hourly = t === "hourly" ? r : t === "daily" ? r / otA : t === "monthly" ? r / wd / otA : 0;
    const base = t === "hourly" ? r * (hrs - ot) : t === "daily" ? r * days : t === "monthly" ? Math.max(0, r - unpaid * r / wd) : 0;
    const otPay = hourly * otR * ot, leavePay = t === "hourly" ? paidLeave * otA * r : t === "daily" ? paidLeave * r : 0;
    const j = adj[u.id] || {}, bonus = +j.bonus || 0, deduction = +j.deduction || 0, advance = +j.advance || 0, gross = base + otPay + leavePay + bonus;
    // social security (registered employees) on pay up to the cap; income tax on what is left after it and the tax-free amount
    const ssBase = u.socialSecurity ? (+st.ssCap > 0 ? Math.min(gross, +st.ssCap) : gross) : 0, ssE = ssBase * (+st.ssEmp || 0) / 100, ssR = ssBase * (+st.ssEr || 0) / 100;
    const tax = Math.max(0, gross - ssE - (+st.taxFree || 0)) * (+st.taxRate || 0) / 100;
    return { id: u.id, name: u.name, left: !!u.deleted, brk: brk[u.id] || 0, no: u.employeeNo || "", job: u.jobTitle || "", type: t, rate: r, days, hrs, ot, paidLeave, unpaid, base, otPay, leavePay, bonus, deduction, advance, note: j.note || "", gross, ssE, ssR, tax, cost: gross + ssR, net: gross - ssE - tax - deduction - advance, br: p.br, miss: p.miss };
  });
}

function payslip(l: any, m: string) {
  // the payslip is in the page's language (right to left in Arabic); amounts and numbers keep the digits 0-9
  const co = coSet(), ar = arPage(), ml = monthName(m), row = (k: string, v: any, b?: boolean) => `<tr><td>${esc(tr(k))}</td><td style="text-align:end">${b ? "<b>" + v + "</b>" : v}</td></tr>`, M = (v: number) => `<bdi>${esc(money(v))}</bdi>`, neg = (v: number) => `<bdi>−${esc(money(v))}</bdi>`;
  const w = window.open("", "_blank"); if (!w) return toast(tr("Allow pop-ups to open the payslip"), "error");
  w.document.write(`<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(tr("Payslip"))} ${esc(l.name)} ${esc(m)}</title><style>body{font:14px/1.5 Inter,system-ui,sans-serif;color:#1d2939;max-width:640px;margin:32px auto;padding:0 20px}h1{font-size:22px;margin:0}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#667085;margin:24px 0 6px}table{width:100%;border-collapse:collapse}td{padding:7px 0;border-bottom:1px solid #eaecf0}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #3b82f6;padding-bottom:14px}.net{background:#3b82f6;color:#fff;border-radius:12px;padding:14px 18px;display:flex;justify-content:space-between;font-size:18px;margin-top:20px}@media print{button{display:none}}</style></head><body>
    <div class="top"><div><h1>${esc(tr("Payslip"))}</h1><div>${esc(ml)}</div></div><div style="text-align:end"><b>${esc(co.name || "")}</b></div></div>
    <h2>${esc(tr("Employee"))}</h2><table>${row("Name", esc(l.name))}${l.no ? row("Employee Number", esc(l.no)) : ""}${l.job ? row("Job Title", esc(l.job)) : ""}${row("Days Worked", l.days)}${row("Hours", (+l.hrs).toFixed(2))}${l.brk ? row("Unpaid Breaks (Hours)", (+l.brk).toFixed(2)) : ""}${l.ot ? row("Overtime Hours", (+l.ot).toFixed(2)) : ""}${l.paidLeave ? row("Paid Leave Days", l.paidLeave) : ""}${l.unpaid ? row("Unpaid Leave Days", l.unpaid) : ""}</table>
    <h2>${esc(tr("Earnings"))}</h2><table>${row("Base Pay", M(l.base))}${l.otPay ? row("Overtime", M(l.otPay)) : ""}${l.leavePay ? row("Paid Leave", M(l.leavePay)) : ""}${l.bonus ? row("Bonus", M(l.bonus)) : ""}${row("Gross Pay", M(l.gross), true)}</table>
    ${l.deduction || l.advance || l.ssE || l.tax ? `<h2>${esc(tr("Deductions"))}</h2><table>${l.ssE ? row("Social Security", neg(l.ssE)) : ""}${l.tax ? row("Income Tax", neg(l.tax)) : ""}${l.deduction ? row("Deductions", neg(l.deduction)) : ""}${l.advance ? row("Advance", neg(l.advance)) : ""}</table>` : ""}
    <div class="net"><span>${esc(tr("Net Pay"))}</span><b>${M(l.net)}</b></div>${l.note ? `<p style="color:#667085">${esc(l.note)}</p>` : ""}
    <p style="margin-top:40px;display:flex;justify-content:space-between;color:#667085"><span>${esc(tr("Employee signature"))} ____________</span><span>${esc(tr("Date"))} ____________</span></p><button onclick="print()" style="margin-top:16px;padding:10px 18px;border-radius:10px;border:0;background:#3b82f6;color:#fff;font-size:14px">${esc(tr("Print"))}</button></body></html>`);
  w.document.close();
}

export default function PayrollPage() {
  const s = useS(["settings", "users", "work_requests", "branches", "brands"]), { staff } = useAuth();
  const tz = tzOf(s?.settings.find(x => x.id === "company"));   // dates and times in the business's time zone
  const [m, setM] = useState(today(tz).slice(0, 7)), [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [adj, setAdj] = useState<Row | null>(null), [setOpen, setSetOpen] = useState(false);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const st = { ...DEF, ...((s.settings.find(x => x.id === "payroll_settings") as any) || {}) }, doc: any = s.settings.find(x => x.id === "payroll_" + m), closed = doc?.status === "closed";
  // only the keys changed are sent: the database merges them into the stored month, so another manager's change isn't lost
  const saveDoc = async (patch: any) => { await put("settings", "payroll_" + m, doc ? patch : { month: m, status: "draft", ...patch }); };
  let lines: any[] = closed && doc.snapshot ? doc.snapshot : compute(s, m, st);
  if (branch) lines = lines.filter(l => branch.split(",").some(id => (l.br || {})[id])); else if (brand) lines = lines.filter(l => Object.keys(l.br || {}).some(b => inBrand(s.branches, b, brand)));
  const tot = (k: string) => lines.reduce((a, l) => a + (+l[k] || 0), 0), ml = monthName(m);
  const step = (n: number) => { const [y, mo] = m.split("-").map(Number), d = new Date(y, mo - 1 + n, 15); setM(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")); };
  // cost by store: each person's gross split by the hours they worked at each store
  const byBr: Record<string, number> = {}; lines.forEach(l => { const h = Object.values(l.br || {}).reduce((a: number, v: any) => a + v, 0) as number; if (!h) { byBr[""] = (byBr[""] || 0) + l.gross; return; } Object.entries(l.br).forEach(([b, v]: any) => byBr[b] = (byBr[b] || 0) + l.gross * v / h); });
  const neg = (v: number) => v ? "−" + money(v) : "—";
  async function close() {
    const l = compute(s!, m, st); if (!l.length) return;
    const net = money(l.reduce((a, x) => a + x.net, 0));
    if (!(await askYes(l.length === 1 ? tr("Close {month}? The pay of 1 employee (net {net}) is frozen so later timesheet edits don't change it.", { month: ml, net }) : tr("Close {month}? The pay of {n} employees (net {net}) is frozen so later timesheet edits don't change it.", { month: ml, n: l.length, net }), tr("Close Month")))) return;
    try { await saveDoc({ status: "closed", snapshot: l, closedAt: isoNow(), closedBy: who(staff) }); toast(tr("Month closed")); } catch { toast(tr("Couldn't close the month."), "error"); }
  }
  // the CSV keeps English headers (other tools read it)
  const exportCsv = () => csv(`payroll-${m}.csv`, [["Employee", "Employee Number", "Job Title", "Pay Type", "Rate", "Days", "Hours", "Overtime Hours", "Base", "Overtime Pay", "Paid Leave", "Bonus", "Gross", "Social Security (Employee)", "Income Tax", "Deductions", "Advance", "Net", "Social Security (Employer)", "Employer Cost", "Note"],
    ...lines.map(l => [l.name, l.no, l.job, l.type, l.rate, l.days, (+l.hrs).toFixed(2), (+l.ot).toFixed(2), (+l.base).toFixed(2), (+l.otPay).toFixed(2), (+l.leavePay).toFixed(2), l.bonus, (+l.gross).toFixed(2), (+(l.ssE || 0)).toFixed(2), (+(l.tax || 0)).toFixed(2), l.deduction, l.advance, (+l.net).toFixed(2), (+(l.ssR || 0)).toFixed(2), (+(l.cost || l.gross)).toFixed(2), l.note])]);
  const kpis: [string, string][] = [["Employees", String(lines.length)], ["Hours", tot("hrs").toFixed(1)], ["Overtime Hours", tot("ot").toFixed(1)], ["Gross Pay", money(tot("gross"))], ["Social Security & Tax", money(tot("ssE") + tot("tax"))], ["Deductions & Advances", money(tot("deduction") + tot("advance"))], ["Net Pay", money(tot("net"))], ["Employer Cost", money(tot("cost") || tot("gross"))]];   // labels translated where shown
  const nums = ["Days", "Hours", "Overtime", "Base", "Overtime Pay", "Paid Leave", "Bonus", "Gross", "Social Sec.", "Tax", "Deductions", "Advance", "Net Pay"];
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Payroll")} />
      <div className="mb-6 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center"><StoreFilter s={s} brand={brand} setBrand={setBrand} branch={branch} setBranch={setBranch} />
          <div className="flex items-center gap-2"><Button type="button" variant="secondary" aria-label={tr("Previous month")} onClick={() => step(-1)} className="aspect-square p-2.5"><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" /></Button>
            <b className="min-w-40 text-center text-sm font-semibold text-gray-900 dark:text-gray-50">{ml}</b><Button type="button" variant="secondary" aria-label={tr("Next month")} onClick={() => step(1)} className="aspect-square p-2.5"><RiArrowRightSLine className="size-5 rtl:-scale-x-100" /></Button></div></div>
        <div className="flex flex-wrap gap-3"><Button type="button" variant="secondary" onClick={() => setSetOpen(true)} className="gap-2"><RiSettings5Line className="size-5" />{tr("Settings")}</Button><Button type="button" variant="secondary" onClick={exportCsv} className="gap-2"><RiDownload2Line className="size-5" />{tr("Export CSV")}</Button>
          {closed ? <Button type="button" variant="secondary" onClick={async () => { if (!(await askYes(tr("Reopen this month? Its figures are worked out again from the timesheets."), tr("Reopen")))) return; try { await saveDoc({ status: "draft", snapshot: null }); toast(tr("Month reopened")); } catch { toast(tr("Couldn't reopen."), "error"); } }}>{tr("Reopen Month")}</Button>
            : <Button type="button" disabled={!lines.length} onClick={close}>{tr("Close Month")}</Button>}</div>
      </div>
      {closed && <Callout className="mb-6" variant="success" title={tr("Closed by {name} on {date}", { name: doc.closedBy || "—", date: ltr(dmy(doc.closedAt)) })}>{tr("The figures are frozen; Reopen Month to change them.")}</Callout>}
      <dl className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">{kpis.map(([l, v]) => <Card key={l}>
        <dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{tr(l)}</dt><dd className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{v}</dd></Card>)}</dl>
      <div className="space-y-3">
        <h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Employees")}</h3>
        <div className="relative overflow-x-auto">
          {!lines.length ? <EmptyState text={tr("Nobody to pay this month. Set each employee's pay on Edit Employee; hours come from clock-ins on the cashier app.")} />
            : <Table className="min-w-[1400px]"><TableHead><TableRow><TableHeaderCell>{tr("Employee")}</TableHeaderCell><TableHeaderCell>{tr("Pay")}</TableHeaderCell>{nums.map(h => <TableHeaderCell key={h} className="text-end">{tr(h)}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
              <TableBody>{lines.map(l => <TableRow key={l.id}>
                <TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{l.name}</span>{l.no && <span className="ms-1 text-xs text-gray-500 dark:text-gray-400">{l.no}</span>}{l.left && <span className="ms-1.5 text-xs font-medium text-amber-600 dark:text-amber-500">{tc("Left", "employee")}</span>}<span className="block text-xs text-gray-500 dark:text-gray-400">{l.job}</span>{l.miss ? <span className="block text-xs text-red-600 dark:text-red-500">{l.miss === 1 ? tr("1 missing clock-out (not paid)") : tr("{n} missing clock-outs (not paid)", { n: l.miss })}</span> : null}</TableCell>
                <TableCell>{l.type ? (TY[l.type] ? tr(TY[l.type], { rate: money(l.rate) }) : money(l.rate)) : <span className="text-gray-500 dark:text-gray-400">{tr("No pay rate")}</span>}{l.unpaid ? <span className="block text-xs text-gray-500 dark:text-gray-400">{l.unpaid === 1 ? tr("1 unpaid day") : tr("{n} unpaid days", { n: l.unpaid })}</span> : null}</TableCell>
                <TableCell className="text-end">{l.days}</TableCell><TableCell className="text-end">{(+l.hrs).toFixed(1)}</TableCell><TableCell className="text-end">{l.ot ? (+l.ot).toFixed(1) : "—"}</TableCell><TableCell className="text-end">{money(l.base)}</TableCell>
                <TableCell className="text-end">{l.otPay ? money(l.otPay) : "—"}</TableCell><TableCell className="text-end">{l.leavePay ? money(l.leavePay) : l.paidLeave ? tr("{n}d", { n: l.paidLeave }) : "—"}</TableCell><TableCell className="text-end">{l.bonus ? money(l.bonus) : "—"}</TableCell>
                <TableCell className="text-end">{money(l.gross)}</TableCell><TableCell className="text-end">{neg(l.ssE)}</TableCell><TableCell className="text-end">{neg(l.tax)}</TableCell><TableCell className="text-end">{neg(l.deduction)}</TableCell><TableCell className="text-end">{neg(l.advance)}</TableCell>
                <TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{money(l.net)}</TableCell>
                <TableCell className="text-end"><div className="flex justify-end gap-2">{!closed && <Button type="button" variant="secondary" onClick={() => setAdj(s.users.find(u => u.id === l.id) || null)} className="gap-1.5 px-2 py-1 text-xs">{tr("Adjust")}</Button>}<Button type="button" variant="secondary" onClick={() => payslip(l, m)} className="gap-1.5 px-2 py-1 text-xs">{tr("Payslip")}</Button></div></TableCell></TableRow>)}</TableBody>
              <TableFoot><TableRow><TableCell className="font-semibold text-gray-900 dark:text-gray-50">{tr("Total")}</TableCell><TableCell /><TableCell /><TableCell className="text-end">{tot("hrs").toFixed(1)}</TableCell><TableCell className="text-end">{tot("ot").toFixed(1)}</TableCell>
                {["base", "otPay", "leavePay", "bonus", "gross"].map(k => <TableCell key={k} className="text-end">{money(tot(k))}</TableCell>)}{["ssE", "tax", "deduction", "advance"].map(k => <TableCell key={k} className="text-end">{neg(tot(k))}</TableCell>)}
                <TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{money(tot("net"))}</TableCell><TableCell /></TableRow></TableFoot></Table>}
        </div>
        <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:text-gray-400 sm:px-6 dark:border-gray-800">{tr("Hourly: rate × regular hours. Daily: rate × days worked. Monthly: salary less unpaid leave days (salary ÷ {wd}). Overtime is hours over {ot} a day at {rate}× the hourly equivalent. Paid leave (annual and sick) is paid at {ot} hours a day for hourly and daily staff.", { wd: +st.workDays || 26, ot: +st.otAfter || 8, rate: +st.otRate || 1.5 })}{" "}
          {offDays(st).length ? tr("Leave isn't counted on {days} (weekly days off).", { days: offDays(st).map(d => tr(WD[d])).join(tr(", ")) }) : tr("Leave isn't counted on any day (weekly days off).")}{" "}
          {st.breaksPaid ? tr("Breaks taken in the Team app are paid.") : tr("Breaks taken in the Team app come off the hours.")}{" "}{+st.breakMin ? tr("On days without them, an unpaid break of {min} minutes comes off each day worked over {h} hours.", { min: +st.breakMin, h: +(st.breakAfter ?? 6) }) + " " : ""}{tr("Employees who were deleted are still paid for the month's clock-ins and leave.")}{" "}
          {+st.ssEmp || +st.taxRate ? (+st.ssCap ? tr("Social security: {emp}% employee, {er}% employer on pay up to {cap}, for employees marked as registered.", { emp: +st.ssEmp || 0, er: +st.ssEr || 0, cap: money(st.ssCap) }) : tr("Social security: {emp}% employee, {er}% employer, for employees marked as registered.", { emp: +st.ssEmp || 0, er: +st.ssEr || 0 })) + " " + tr("Tax: {rate}% above {free}.", { rate: +st.taxRate || 0, free: money(st.taxFree) }) : tr("Social security and tax are off: set their rates in Settings.")}</p>
      </div>
      <Card className="overflow-hidden mt-6 p-0">
        <h3 className="px-5 py-4 text-lg font-semibold text-gray-800 sm:px-6 dark:text-gray-50">{tr("Cost By Store")}</h3>
        <div className="max-w-full overflow-x-auto border-t border-gray-200 dark:border-gray-800"><Table className="min-w-full"><TableHead><TableRow><TableHeaderCell>{tr("Store")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Gross Pay")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Share")}</TableHeaderCell></TableRow></TableHead>
          <TableBody>{Object.entries(byBr).sort((x, z) => z[1] - x[1]).map(([b, v]) => <TableRow key={b}><TableCell>{b ? nm(s.branches.find(x => x.id === b)) || "—" : <span className="text-gray-500 dark:text-gray-400">{tr("No clock-ins (salary only)")}</span>}</TableCell>
            <TableCell className="text-end">{money(v)}</TableCell><TableCell className="text-end">{tot("gross") ? (v / tot("gross") * 100).toFixed(1) + "%" : "—"}</TableCell></TableRow>)}
            {!Object.keys(byBr).length && <TableRow><TableCell colSpan={3}>—</TableCell></TableRow>}</TableBody></Table></div>
        <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:text-gray-400 sm:px-6 dark:border-gray-800">{tr("Each employee's gross pay is split across stores by the hours they clocked at each.")}</p>
      </Card>
      {adj && <AdjustDialog u={adj} j={(doc?.lines || {})[adj.id] || {}} onClose={() => setAdj(null)} onSave={async j => { await putSetting("payroll_" + m, ["lines", adj.id], j); }} />}
      {setOpen && <PaySettings st={st} onClose={() => setSetOpen(false)} />}
    </>
  );
}

function AdjustDialog({ u, j, onClose, onSave }: { u: Row; j: any; onClose: () => void; onSave: (j: any) => Promise<void> }) {
  const [v, setV] = useState({ b: j.bonus ?? "", d: j.deduction ?? "", a: j.advance ?? "", n: j.note || "" }), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const n = (x: any) => x === "" ? 0 : Math.max(0, +x || 0);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr("Adjust · {name}", { name: u.name })}</DialogTitle></DialogHeader>
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <F l={tr("Bonus")}><Input type="number" min="0" step="any" value={v.b} onChange={e => set("b", e.target.value)} /></F><F l={tr("Deductions")}><Input type="number" min="0" step="any" value={v.d} onChange={e => set("d", e.target.value)} /></F>
          <F l={tr("Advance Paid")}><Input type="number" min="0" step="any" value={v.a} onChange={e => set("a", e.target.value)} /></F><F l={tr("Note")}><Input placeholder={tr("Shown on the payslip")} value={v.n} onChange={e => set("n", e.target.value)} /></F></div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>{tr("Cancel")}</Button>
          <Button type="button" onClick={async () => { try { await onSave({ bonus: n(v.b), deduction: n(v.d), advance: n(v.a), note: v.n.trim() }); toast(tr("Saved")); onClose(); } catch { toast(tr("Couldn't save. Check your connection."), "error"); } }}>{tr("Save")}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
function PaySettings({ st, onClose }: { st: any; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(Object.entries(st).filter(([k]) => k !== "weekOff").map(([k, x]) => [k, +(x as any) ? String(x) : ""]))), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const [wo, setWo] = useState<number[]>(offDays(st));
  const num = (k: string, l: string, ph?: string) => <F l={tr(l)}><Input type="number" min="0" step="any" placeholder={ph} value={v[k] ?? ""} onChange={e => set(k, e.target.value)} /></F>;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr("Payroll Settings")}</DialogTitle></DialogHeader>
        <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          {num("otAfter", "Overtime After (Hours A Day)", "8")}{num("otRate", "Overtime Rate (×)", "1.5")}
          <F l={tr("Working Days A Month")} help={tr("Used to turn a monthly salary into a day's pay (unpaid leave) and an hour's pay (overtime).")}><Input type="number" min="1" max="31" placeholder="26" value={v.workDays ?? ""} onChange={e => set("workDays", e.target.value)} /></F><div />
          <h4 className="col-span-full mt-2 text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Breaks And Days Off")}</h4>
          <F l={tr("Unpaid Break (Minutes)")} help={tr("Taken off each day worked longer than the hours beside it, on days without breaks taken in the Team app. Leave empty for none.")}><Input type="number" min="0" step="1" placeholder={tr("None")} value={v.breakMin ?? ""} onChange={e => set("breakMin", e.target.value)} /></F>
          <F l={tr("For Days Over (Hours)")}><Input type="number" min="0" step="any" placeholder="6" value={v.breakAfter ?? ""} onChange={e => set("breakAfter", e.target.value)} /></F>
          <Label className="col-span-full flex cursor-pointer items-start gap-3 text-sm text-gray-700 dark:text-gray-300"><Checkbox className="mt-0.5" checked={v.breaksPaid === "true"} onCheckedChange={c => set("breaksPaid", c === true ? "true" : "")} />
            <span>{tr("Breaks taken in the Team app are paid")}<span className="block text-xs text-gray-500 dark:text-gray-400">{tr("Off: the breaks employees start and end in the Team app come off their hours. On: they are paid; the unpaid break above still applies to days without them.")}</span></span></Label>
          <div className="col-span-full"><p className="mb-2 text-sm font-medium text-gray-900 dark:text-gray-50">{tr("Weekly Days Off")}</p><p className="mb-3 text-xs text-gray-500 dark:text-gray-400">{tr("Annual, sick and unpaid leave isn't counted on these days.")}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-2">{WD.map((d, i) => <Label key={d} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={wo.includes(i)} onCheckedChange={c => setWo(w => c === true ? [...w.filter(x => x !== i), i].sort((x, y) => x - y) : w.filter(x => x !== i))} />{tr(d)}</Label>)}</div></div>
          <h4 className="col-span-full mt-2 text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Social Security")}</h4>
          {num("ssEmp", "Employee Share (%)", "0")}{num("ssEr", "Employer Share (%)", "0")}
          <F l={tr("Monthly Pay Cap")} help={tr('Only for employees ticked "Registered for social security" on Edit Employee.')}><Input type="number" min="0" step="any" placeholder={tr("No cap")} value={v.ssCap ?? ""} onChange={e => set("ssCap", e.target.value)} /></F><div />
          <h4 className="col-span-full mt-2 text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Income Tax")}</h4>
          {num("taxRate", "Tax Rate (%)", "0")}{num("taxFree", "Tax-Free Amount A Month", "0")}
          <p className="col-span-full text-xs text-gray-500 dark:text-gray-400">{tr("Rates change by law; check them with your accountant. Leave at 0 to turn a deduction off.")}</p>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>{tr("Cancel")}</Button>
          <Button type="button" onClick={async () => { try { await put("settings", "payroll_settings", { otAfter: +v.otAfter || 8, otRate: +v.otRate || 1.5, workDays: +v.workDays || 26, ssEmp: +v.ssEmp || 0, ssEr: +v.ssEr || 0, ssCap: +v.ssCap || 0, taxRate: +v.taxRate || 0, taxFree: +v.taxFree || 0, breakMin: Math.max(0, Math.round(+v.breakMin || 0)), breakAfter: v.breakAfter === "" || v.breakAfter == null ? 6 : Math.max(0, +v.breakAfter || 0), breaksPaid: v.breaksPaid === "true", weekOff: wo }); toast(tr("Payroll settings saved")); onClose(); } catch { toast(tr("Couldn't save."), "error"); } }}>{tr("Save")}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
