// Team → Payroll: a month's pay per employee (payroll-lib.ts: clock-ins, overtime, breaks, leave, bonuses, deductions, social
// security and tax), close / reopen the month (settings "payroll_<month>" keeps a snapshot), payslips, CSV and cost by store.
// Payroll settings in settings "payroll_settings". Same as the previous back office (skwyd/pages/Payroll.tsx).
import { xl } from "../ui/io-lib";
import { useState } from "react";
import { RiArrowLeftSLine, RiArrowRightSLine, RiDownload2Line, RiSettings3Line } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { put, putSetting, type Row } from "@/lib/db";
import { coSet, money, isoNow } from "@/lib/util";
import { useS } from "@/skwyd/crud/crud-lib";
import { dmy, inBrand, offDays, today, who } from "@/skwyd/pages/em";
import { tzOf } from "@/skwyd/ui/date-lib";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { compute, DEF, payslip, TY, WD } from "../payroll-lib";
import { Err, None } from "../ui/Sections";
import { Confirm, Fld, StoreFilter } from "./Team";

const R = "text-right tabular-nums";
const H = ({ children }: { children: React.ReactNode }) => <h4 className="mt-2 font-semibold text-gray-900 sm:col-span-2 dark:text-gray-50">{children}</h4>;

export default function Payroll() {
  const s = useS(["settings", "users", "work_requests", "branches", "brands"]), { staff } = useAuth();
  const [m, setM] = useState(() => today(tzOf(coSet())).slice(0, 7)), [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [adj, setAdj] = useState<Row | null>(null), [setOpen, setSetOpen] = useState(false);
  const [ask, setAsk] = useState<{ title: string; text?: string; ok: string; go: () => Promise<void> } | null>(null), [err, setErr] = useState("");
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const st = { ...DEF, ...((s.settings.find(x => x.id === "payroll_settings") as any) || {}) }, doc: any = s.settings.find(x => x.id === "payroll_" + m), closed = doc?.status === "closed";
  // only the keys changed are sent: the database merges them into the stored month, so another manager's change isn't lost
  const saveDoc = async (patch: any) => { await put("settings", "payroll_" + m, doc ? patch : { month: m, status: "draft", ...patch }); };
  let lines: any[] = closed && doc.snapshot ? doc.snapshot : compute(s, m, st);
  if (branch) lines = lines.filter(l => branch.split(",").some(id => (l.br || {})[id])); else if (brand) lines = lines.filter(l => Object.keys(l.br || {}).some(b => inBrand(s.branches, b, brand)));
  const tot = (k: string) => lines.reduce((a, l) => a + (+l[k] || 0), 0), ml = new Date(m + "-15T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const step = (n: number) => { const [y, mo] = m.split("-").map(Number), d = new Date(y, mo - 1 + n, 15); setM(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")); };
  // cost by store: each person's gross split by the hours they worked at each store
  const byBr: Record<string, number> = {}; lines.forEach(l => { const h = Object.values(l.br || {}).reduce((a: number, v: any) => a + v, 0) as number; if (!h) { byBr[""] = (byBr[""] || 0) + l.gross; return; } Object.entries(l.br).forEach(([b, v]: any) => byBr[b] = (byBr[b] || 0) + l.gross * v / h); });
  const neg = (v: number) => v ? "−" + money(v) : "—";
  const close = () => { const l = compute(s, m, st); if (!l.length) return;
    setAsk({ title: `Close ${ml}?`, text: `The pay of ${l.length} employee${l.length === 1 ? "" : "s"} (net ${money(l.reduce((a, x) => a + x.net, 0))}) is frozen, so later timesheet edits don't change it.`, ok: "Close month",
      go: () => saveDoc({ status: "closed", snapshot: l, closedAt: isoNow(), closedBy: who(staff) }).catch(() => setErr("Couldn't close the month.")) }); };
  const exportCsv = () => xl(`payroll-${m}.csv`, [["Employee", "Employee number", "Job title", "Pay type", "Rate", "Days", "Hours", "Overtime hours", "Base", "Overtime pay", "Paid leave", "Bonus", "Gross", "Social security (employee)", "Income tax", "Deductions", "Advance", "Net", "Social security (employer)", "Employer cost", "Note"],
    ...lines.map(l => [l.name, l.no, l.job, l.type, l.rate, l.days, (+l.hrs).toFixed(2), (+l.ot).toFixed(2), (+l.base).toFixed(2), (+l.otPay).toFixed(2), (+l.leavePay).toFixed(2), l.bonus, (+l.gross).toFixed(2), (+(l.ssE || 0)).toFixed(2), (+(l.tax || 0)).toFixed(2), l.deduction, l.advance, (+l.net).toFixed(2), (+(l.ssR || 0)).toFixed(2), (+(l.cost || l.gross)).toFixed(2), l.note])]);
  const kpis: [string, string][] = [["Employees", String(lines.length)], ["Hours", tot("hrs").toFixed(1)], ["Overtime hours", tot("ot").toFixed(1)], ["Gross pay", money(tot("gross"))], ["Social security & tax", money(tot("ssE") + tot("tax"))], ["Deductions & advances", money(tot("deduction") + tot("advance"))], ["Net pay", money(tot("net"))], ["Employer cost", money(tot("cost") || tot("gross"))]];
  const nums = ["Days", "Hours", "Overtime", "Base", "Overtime pay", "Paid leave", "Bonus", "Gross", "Social sec.", "Tax", "Deductions", "Advance", "Net pay"];
  return (
    <>
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2"><StoreFilter s={s} brand={brand} setBrand={setBrand} branch={branch} setBranch={setBranch} />
          <div className="flex items-center gap-1.5"><Button variant="secondary" className="p-2" aria-label="Previous month" onClick={() => step(-1)}><RiArrowLeftSLine className="size-4" aria-hidden="true" /></Button>
            <b className="min-w-40 text-center text-sm font-semibold text-gray-900 dark:text-gray-50">{ml}</b><Button variant="secondary" className="p-2" aria-label="Next month" onClick={() => step(1)}><RiArrowRightSLine className="size-4" aria-hidden="true" /></Button></div></div>
        <div className="flex flex-wrap gap-2"><Button variant="secondary" className="gap-2" onClick={() => setSetOpen(true)}><RiSettings3Line className="-ml-1 size-4" aria-hidden="true" />Settings</Button>
          <Button variant="secondary" className="gap-2" disabled={!lines.length} onClick={exportCsv}><RiDownload2Line className="-ml-1 size-4" aria-hidden="true" />Export</Button>
          {closed ? <Button variant="secondary" onClick={() => setAsk({ title: "Reopen this month?", text: "Its figures are worked out again from the timesheets.", ok: "Reopen", go: () => saveDoc({ status: "draft", snapshot: null }).catch(() => setErr("Couldn't reopen.")) })}>Reopen month</Button>
            : <Button disabled={!lines.length} onClick={close}>Close month</Button>}</div>
      </div>
      <Err t={err} />
      {closed && <p className="mt-4 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400"><b className="font-semibold">Closed by {doc.closedBy || "—"} on {dmy(doc.closedAt)}.</b> The figures are frozen; reopen the month to change them.</p>}
      <dl className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">{kpis.map(([l, v]) => <Card key={l}><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</dd></Card>)}</dl>
      <h3 className="mt-10 font-semibold text-gray-900 dark:text-gray-50">Employees</h3>
      <div className="mt-3">{!lines.length ? <None t="Nobody to pay this month. Set each employee's pay on their user; hours come from clock-ins on the cashier app." /> :
        <TableRoot><Table className="min-w-[1400px]">
          <TableHead><TableRow><TableHeaderCell>Employee</TableHeaderCell><TableHeaderCell>Pay</TableHeaderCell>{nums.map(h => <TableHeaderCell key={h} className="text-right">{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
          <TableBody>{lines.map(l => <TableRow key={l.id}>
            <TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{l.name}</span>{l.no && <span className="ml-1.5 text-xs text-gray-500">{l.no}</span>}{l.left && <span className="ml-1.5 text-xs font-medium text-amber-600 dark:text-amber-500">Left</span>}<span className="block text-xs text-gray-500">{l.job}</span>{l.miss ? <span className="block text-xs text-red-600 dark:text-red-500">{l.miss} missing clock-out{l.miss === 1 ? "" : "s"} (not paid)</span> : null}</TableCell>
            <TableCell>{l.type ? money(l.rate) + " " + (TY[l.type] || "").toLowerCase() : <span className="text-gray-500">No pay rate</span>}{l.unpaid ? <span className="block text-xs text-gray-500">{l.unpaid} unpaid day{l.unpaid === 1 ? "" : "s"}</span> : null}</TableCell>
            <TableCell className={R}>{l.days}</TableCell><TableCell className={R}>{(+l.hrs).toFixed(1)}</TableCell><TableCell className={R}>{l.ot ? (+l.ot).toFixed(1) : "—"}</TableCell><TableCell className={R}>{money(l.base)}</TableCell>
            <TableCell className={R}>{l.otPay ? money(l.otPay) : "—"}</TableCell><TableCell className={R}>{l.leavePay ? money(l.leavePay) : l.paidLeave ? l.paidLeave + "d" : "—"}</TableCell><TableCell className={R}>{l.bonus ? money(l.bonus) : "—"}</TableCell>
            <TableCell className={R}>{money(l.gross)}</TableCell><TableCell className={R}>{neg(l.ssE)}</TableCell><TableCell className={R}>{neg(l.tax)}</TableCell><TableCell className={R}>{neg(l.deduction)}</TableCell><TableCell className={R}>{neg(l.advance)}</TableCell>
            <TableCell className={R + " font-semibold text-gray-900 dark:text-gray-50"}>{money(l.net)}</TableCell>
            <TableCell className="text-right"><div className="flex justify-end gap-2">{!closed && <Button variant="secondary" className="py-1" onClick={() => setAdj(s.users.find(u => u.id === l.id) || null)}>Adjust</Button>}
              <Button variant="secondary" className="py-1" onClick={() => { if (!payslip(l, m)) setErr("Allow pop-ups to open the payslip."); }}>Payslip</Button></div></TableCell></TableRow>)}</TableBody>
          <TableFoot><TableRow><TableHeaderCell>Total</TableHeaderCell><TableHeaderCell /><TableHeaderCell /><TableHeaderCell className={R}>{tot("hrs").toFixed(1)}</TableHeaderCell><TableHeaderCell className={R}>{tot("ot").toFixed(1)}</TableHeaderCell>
            {["base", "otPay", "leavePay", "bonus", "gross"].map(k => <TableHeaderCell key={k} className={R}>{money(tot(k))}</TableHeaderCell>)}{["ssE", "tax", "deduction", "advance"].map(k => <TableHeaderCell key={k} className={R}>{neg(tot(k))}</TableHeaderCell>)}
            <TableHeaderCell className={R}>{money(tot("net"))}</TableHeaderCell><TableHeaderCell /></TableRow></TableFoot>
        </Table></TableRoot>}</div>
      <p className="mt-2 text-xs leading-5 text-gray-500">Hourly: rate × regular hours. Daily: rate × days worked. Monthly: salary less unpaid leave days (salary ÷ {+st.workDays || 26}). Overtime is hours over {+st.otAfter || 8} a day at {+st.otRate || 1.5}× the hourly equivalent. Paid leave (annual and sick) is paid at {+st.otAfter || 8} hours a day for hourly and daily staff. Leave isn't counted on {offDays(st).length ? offDays(st).map(d => WD[d]).join(", ") : "any day"} (weekly days off).{" "}
        {st.breaksPaid ? "Breaks taken in the Team app are paid. " : "Breaks taken in the Team app come off the hours. "}{+st.breakMin ? `On days without them, an unpaid break of ${+st.breakMin} minutes comes off each day worked over ${+(st.breakAfter ?? 6)} hours. ` : ""}Employees who were deleted are still paid for the month's clock-ins and leave.{" "}
        {+st.ssEmp || +st.taxRate ? `Social security: ${+st.ssEmp || 0}% employee, ${+st.ssEr || 0}% employer${+st.ssCap ? ` on pay up to ${money(st.ssCap)}` : ""}, for employees marked as registered. Tax: ${+st.taxRate || 0}% above ${money(st.taxFree)}.` : "Social security and tax are off: set their rates in Settings."}</p>
      <h3 className="mt-10 font-semibold text-gray-900 dark:text-gray-50">Cost by store</h3>
      <TableRoot className="mt-3"><Table>
        <TableHead><TableRow><TableHeaderCell>Store</TableHeaderCell><TableHeaderCell className="text-right">Gross pay</TableHeaderCell><TableHeaderCell className="text-right">Share</TableHeaderCell></TableRow></TableHead>
        <TableBody>{Object.entries(byBr).sort((x, z) => z[1] - x[1]).map(([b, v]) => <TableRow key={b}><TableCell>{b ? String(s.branches.find(x => x.id === b)?.name || "—") : <span className="text-gray-500">No clock-ins (salary only)</span>}</TableCell>
          <TableCell className={R}>{money(v)}</TableCell><TableCell className={R}>{tot("gross") ? (v / tot("gross") * 100).toFixed(1) + "%" : "—"}</TableCell></TableRow>)}
          {!Object.keys(byBr).length && <TableRow><TableCell colSpan={3} className="text-center">—</TableCell></TableRow>}</TableBody>
      </Table></TableRoot>
      <p className="mt-2 text-xs text-gray-500">Each employee's gross pay is split across stores by the hours they clocked at each.</p>
      {adj && <Adjust u={adj} j={(doc?.lines || {})[adj.id] || {}} onClose={() => setAdj(null)} onSave={j => putSetting("payroll_" + m, ["lines", adj.id], j)} />}
      {setOpen && <PaySettings st={st} onClose={() => setSetOpen(false)} />}
      {ask && <Confirm title={ask.title} text={ask.text} ok={ask.ok} onClose={() => setAsk(null)} onGo={ask.go} />}
    </>
  );
}

function Adjust({ u, j, onClose, onSave }: { u: Row; j: any; onClose: () => void; onSave: (j: any) => Promise<void> }) {
  const [v, setV] = useState({ b: String(j.bonus ?? ""), d: String(j.deduction ?? ""), a: String(j.advance ?? ""), n: j.note || "" }), [err, setErr] = useState(""), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const n = (x: any) => x === "" ? 0 : Math.max(0, +x || 0);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form noValidate onSubmit={e => { e.preventDefault(); void onSave({ bonus: n(v.b), deduction: n(v.d), advance: n(v.a), note: v.n.trim() }).then(onClose, () => setErr("Couldn't save. Check your connection.")); }}>
          <DialogHeader><DialogTitle>Adjust · {u.name}</DialogTitle><DialogDescription className="mt-1 text-sm">This month only.</DialogDescription></DialogHeader>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Fld l="Bonus"><Input type="number" min={0} step="any" value={v.b} onChange={e => set("b", e.target.value)} /></Fld><Fld l="Deductions"><Input type="number" min={0} step="any" value={v.d} onChange={e => set("d", e.target.value)} /></Fld>
            <Fld l="Advance paid"><Input type="number" min={0} step="any" value={v.a} onChange={e => set("a", e.target.value)} /></Fld><Fld l="Note"><Input placeholder="Shown on the payslip" value={v.n} onChange={e => set("n", e.target.value)} /></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
function PaySettings({ st, onClose }: { st: any; onClose: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(st).filter(([k]) => k !== "weekOff").map(([k, x]) => [k, +(x as any) ? String(x) : x === true ? "true" : ""]))), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const [wo, setWo] = useState<number[]>(offDays(st)), [err, setErr] = useState("");
  const num = (k: string, l: string, ph?: string, help?: string) => <Fld l={l} help={help}><Input type="number" min={0} step="any" placeholder={ph} value={v[k] ?? ""} onChange={e => set(k, e.target.value)} /></Fld>;
  const save = () => put("settings", "payroll_settings", { otAfter: +v.otAfter || 8, otRate: +v.otRate || 1.5, workDays: +v.workDays || 26, ssEmp: +v.ssEmp || 0, ssEr: +v.ssEr || 0, ssCap: +v.ssCap || 0, taxRate: +v.taxRate || 0, taxFree: +v.taxFree || 0,
    breakMin: Math.max(0, Math.round(+v.breakMin || 0)), breakAfter: v.breakAfter === "" || v.breakAfter == null ? 6 : Math.max(0, +v.breakAfter || 0), breaksPaid: v.breaksPaid === "true", weekOff: wo });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save().then(onClose, () => setErr("Couldn't save.")); }}>
          <DialogHeader><DialogTitle>Payroll settings</DialogTitle></DialogHeader>
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            {num("otAfter", "Overtime after (hours a day)", "8")}{num("otRate", "Overtime rate (×)", "1.5")}
            {num("workDays", "Working days a month", "26", "Turns a monthly salary into a day's pay (unpaid leave) and an hour's pay (overtime).")}<div />
            <H>Breaks and days off</H>
            {num("breakMin", "Unpaid break (minutes)", "None", "Taken off each day worked longer than the hours beside it, on days without breaks taken in the Team app.")}{num("breakAfter", "For days over (hours)", "6")}
            <Label className="flex cursor-pointer items-start gap-3 sm:col-span-2"><Checkbox className="mt-0.5" checked={v.breaksPaid === "true"} onCheckedChange={c => set("breaksPaid", c === true ? "true" : "")} />
              <span>Breaks taken in the Team app are paid<span className="block text-xs font-normal text-gray-500">Off: those breaks come off the hours. On: they're paid; the unpaid break above still applies to days without them.</span></span></Label>
            <div className="sm:col-span-2"><p className="text-sm font-medium text-gray-900 dark:text-gray-50">Weekly days off</p><p className="mb-3 text-xs text-gray-500">Annual, sick and unpaid leave isn't counted on these days.</p>
              <div className="flex flex-wrap gap-x-5 gap-y-2">{WD.map((d, i) => <Label key={d} className="flex cursor-pointer items-center gap-2"><Checkbox checked={wo.includes(i)} onCheckedChange={c => setWo(w => c === true ? [...w.filter(x => x !== i), i].sort((x, y) => x - y) : w.filter(x => x !== i))} />{d}</Label>)}</div></div>
            <H>Social security</H>
            {num("ssEmp", "Employee share (%)", "0")}{num("ssEr", "Employer share (%)", "0")}
            {num("ssCap", "Monthly pay cap", "No cap", "Only for employees marked as registered for social security.")}<div />
            <H>Income tax</H>
            {num("taxRate", "Tax rate (%)", "0")}{num("taxFree", "Tax-free amount a month", "0")}
            <p className="text-xs text-gray-500 sm:col-span-2">Rates change by law; check them with your accountant. Leave at 0 to turn a deduction off.</p>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
