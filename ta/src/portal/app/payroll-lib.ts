// Payroll workings, unchanged from the previous back office (skwyd/pages/Payroll.tsx): a month's pay from clock-ins, overtime,
// breaks and leave, plus bonuses, deductions, social security and tax; and the printable payslip.
import type { Row } from "@/lib/db";
import { coSet, money } from "@/lib/util";
import { live } from "@/skwyd/crud/crud-lib";
import { addDays, brkHrs, d10s, dayOf, offDays, tcHrs } from "@/skwyd/pages/em";
import { dowOf, tzOf } from "@/skwyd/ui/date-lib";

type S = Record<string, Row[]>;
export const DEF = { otAfter: 8, otRate: 1.5, workDays: 26, ssEmp: 0, ssEr: 0, ssCap: 0, taxRate: 0, taxFree: 0, breakMin: 0, breakAfter: 6, breaksPaid: false, weekOff: [0] as number[] };
export const WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const TY: Record<string, string> = { hourly: "Hourly", daily: "Daily", monthly: "Monthly" };
const esc = (v: any) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function compute(s: S, m: string, st: any) {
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

/** the payslip in a new window, ready to print; false when the browser blocked the window */
export function payslip(l: any, m: string): boolean {
  const co = coSet(), ml = new Date(m + "-15T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }), row = (k: string, v: any, b?: boolean) => `<tr><td>${k}</td><td style="text-align:right">${b ? "<b>" + v + "</b>" : v}</td></tr>`, M = (v: number) => esc(money(v));
  const w = window.open("", "_blank"); if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${esc(l.name)} ${esc(m)}</title><style>body{font:14px/1.5 Inter,system-ui,sans-serif;color:#1d2939;max-width:640px;margin:32px auto;padding:0 20px}h1{font-size:22px;margin:0}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#667085;margin:24px 0 6px}table{width:100%;border-collapse:collapse}td{padding:7px 0;border-bottom:1px solid #eaecf0}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #3b82f6;padding-bottom:14px}.net{background:#3b82f6;color:#fff;border-radius:12px;padding:14px 18px;display:flex;justify-content:space-between;font-size:18px;margin-top:20px}@media print{button{display:none}}</style></head><body>
    <div class="top"><div><h1>Payslip</h1><div>${esc(ml)}</div></div><div style="text-align:right"><b>${esc(co.name || "")}</b></div></div>
    <h2>Employee</h2><table>${row("Name", esc(l.name))}${l.no ? row("Employee Number", esc(l.no)) : ""}${l.job ? row("Job Title", esc(l.job)) : ""}${row("Days Worked", l.days)}${row("Hours", (+l.hrs).toFixed(2))}${l.brk ? row("Unpaid Breaks (Hours)", (+l.brk).toFixed(2)) : ""}${l.ot ? row("Overtime Hours", (+l.ot).toFixed(2)) : ""}${l.paidLeave ? row("Paid Leave Days", l.paidLeave) : ""}${l.unpaid ? row("Unpaid Leave Days", l.unpaid) : ""}</table>
    <h2>Earnings</h2><table>${row("Base Pay", M(l.base))}${l.otPay ? row("Overtime", M(l.otPay)) : ""}${l.leavePay ? row("Paid Leave", M(l.leavePay)) : ""}${l.bonus ? row("Bonus", M(l.bonus)) : ""}${row("Gross Pay", M(l.gross), true)}</table>
    ${l.deduction || l.advance || l.ssE || l.tax ? `<h2>Deductions</h2><table>${l.ssE ? row("Social Security", "−" + M(l.ssE)) : ""}${l.tax ? row("Income Tax", "−" + M(l.tax)) : ""}${l.deduction ? row("Deductions", "−" + M(l.deduction)) : ""}${l.advance ? row("Advance", "−" + M(l.advance)) : ""}</table>` : ""}
    <div class="net"><span>Net Pay</span><b>${M(l.net)}</b></div>${l.note ? `<p style="color:#667085">${esc(l.note)}</p>` : ""}
    <p style="margin-top:40px;display:flex;justify-content:space-between;color:#667085"><span>Employee signature ____________</span><span>Date ____________</span></p><button onclick="print()" style="margin-top:16px;padding:10px 18px;border-radius:10px;border:0;background:#3b82f6;color:#fff;font-size:14px">Print</button></body></html>`);
  w.document.close(); return true;
}

