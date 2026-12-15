// Shared helpers for Employee Management (same rules as the current portal)
import type { Row } from "@/lib/db";
import { dowOf, wall } from "../ui/date-lib";

export const d10s = (x: any) => String(x || "").slice(0, 10);
// a day as the back office writes it: yyyy-mm-dd (Foodics Console); dd-mm-yyyy elsewhere
export const dmy = (iso: string) => { const [y, m, d] = d10s(iso).split("-"); return !y ? "—" : typeof document !== "undefined" && document.documentElement.classList.contains("bo") ? `${y}-${m}-${d}` : `${d}-${m}-${y}`; };
/** a day without its year (a schedule column): mm-dd in the back office, dd-mm elsewhere */
export const dmShort = (iso: string) => { const [y, m, d] = d10s(iso).split("-"); return !y ? "—" : typeof document !== "undefined" && document.documentElement.classList.contains("bo") ? `${m}-${d}` : `${d}-${m}`; };
export const isoOf = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** today's date; with the business's time zone (tzOf), the same on every device */
export const today = (tz?: string) => tz ? wall(Date.now(), tz).date : isoOf(new Date());
export const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoOf(d); };
export const monOf = (iso: string) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d); };
export const hm = (t?: string, tz?: string) => t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...(tz ? { timeZone: tz } : {}) }) : "—";
export const dayOf = (t: string, tz?: string) => tz ? wall(t, tz).date : isoOf(new Date(t));
// time clock
export const tcHrs = (x: any) => Math.max(0, ((x.out ? +new Date(x.out) : Date.now()) - +new Date(x.in)) / 3600000);
/** hours of breaks on a punch (Team app Start Break / End Break), inside the punch; a break still open runs to the clock-out, or now */
export const brkHrs = (x: any) => { const a = +new Date(x.in), z = x.out ? +new Date(x.out) : Date.now();
  return (Array.isArray(x.breaks) ? x.breaks : []).reduce((s: number, b: any) => { const st = Math.max(a, +new Date(b?.start)), en = Math.min(z, b?.end ? +new Date(b.end) : z); return s + (isFinite(st) && isFinite(en) ? Math.max(0, en - st) : 0); }, 0) / 3600000; };
// shifts
export const tMin = (t?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : 0; };
export const shHrs = (x: any) => { const a = tMin(x.startTime); let b = tMin(x.endTime); if (b <= a) b += 1440; return Math.max(0, (b - a - (+x.breakMin || 0)) / 60); };
const shSpan = (x: any) => { const a = tMin(x.startTime); let b = tMin(x.endTime); if (b <= a) b += 1440; const d0 = +new Date(d10s(x.day) + "T00:00:00") / 60000; return [d0 + a, d0 + b]; };
export const t5 = (t?: string) => String(t || "").slice(0, 5);
/** "17:30" as "5:30 PM" (shift times shown on screen) */
export const t12 = (t?: string) => { const [h, m] = String(t || "").split(":").map(Number); return isNaN(h) ? "" : `${(h % 12) || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
// a monthly salary is spread over the payroll's working days (Payroll → Settings, 26 by default)
export const shCost = (x: any, users: Row[], workDays = 26) => { const u = x.employeeId && users.find(e => e.id === x.employeeId); if (!u || u.payRate == null || u.payRate === "") return 0; const r = +u.payRate;
  return u.payType === "hourly" ? r * shHrs(x) : u.payType === "daily" ? r : u.payType === "monthly" ? r / (+workDays || 26) : 0; };
export const overlaps = (x: any, y: any) => { const [a1, b1] = shSpan(x), [a2, b2] = shSpan(y); return a1 < b2 && a2 < b1; };
// requests
export const LEAVE_T: Record<string, string> = { annual: "Annual Leave", sick: "Sick Leave", unpaid: "Unpaid Leave", other: "Other" };
/** the business's weekly days off (Payroll → Settings; 0 = Sunday, the default): leave isn't counted on them */
export const offDays = (st: any): number[] => Array.isArray(st?.weekOff) ? st.weekOff.map(Number).filter((d: number) => d >= 0 && d <= 6) : [0];
export const offOf = (settings: Row[]) => offDays(settings.find(x => x.id === "payroll_settings"));
/** the leave days a request takes, not counting the weekly days off */
export const rqDays = (r: any, off: number[] = []) => { if (!r.fromDay) return 0; let n = 0; for (let d = d10s(r.fromDay), e = d10s(r.toDay || r.fromDay), k = 0; d <= e && k < 400; d = addDays(d, 1), k++) if (!off.includes(dowOf(d))) n++; return n; };
export const rqUsed = (reqs: Row[], empId: string, type: string, year: number | string, off: number[] = []) => reqs.filter(r => !r.deleted && r.status === "approved" && r.kind === "time_off" && r.employeeId === empId && r.leaveType === type && d10s(r.fromDay).slice(0, 4) === String(year)).reduce((s, r) => s + rqDays(r, off), 0);
export const rqOffOn = (reqs: Row[], empId: string, day: string) => reqs.find(r => !r.deleted && r.status === "approved" && r.kind === "time_off" && r.employeeId === empId && d10s(r.fromDay) <= day && day <= d10s(r.toDay || r.fromDay));
/** a store passes when no brand is chosen (brand "") or it belongs to one of the chosen brands (ids joined by commas) */
export const inBrand = (branches: Row[], branchId: string, brand: string) => !brand || brand.split(",").includes(String(branches.find(b => b.id === branchId)?.brandId));
/** store filter: "" (all) or ids joined by commas */
export const inStore = (sel: string, id: unknown) => !sel || sel.split(",").includes(String((id as string | number | boolean | null | undefined) ?? ""));
/** the stores an employee works at (none set = every store) */
export const empStores = (u: Row | undefined, branches: Row[]) => { const ids = (u?.branchIds || []).filter((b: string) => b && b !== "-"); return ids.length ? ids : branches.map(b => b.id); };
export const who = (staff: any) => staff?.name || staff?.email || "Back office";
export const csv = (name: string, rows: any[][]) => { const q = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(",")).join("\n")], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };   // the file is handed over, then its memory freed
