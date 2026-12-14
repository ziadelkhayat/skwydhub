// The business day: its start time and today's business date (kept out of DateInput.tsx so it only exports components).
/** a date as yyyy-mm-dd in local time */
export const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// the business day ends at the day start (e.g. 04:00): before it, it is still the day before
export const cutOf = (v?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? Math.min(719, (+m[1]) * 60 + (+m[2])) : 0; };
/** today's business date (noon) in the time zone, after the day start `cut` (minutes) */
export const bizToday = (cut = 0, tz?: string) => { const now = new Date(Date.now() - cut * 60000);
  const p = tz ? new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now) : iso(now);
  return new Date(p + "T12:00:00"); };

// ---------- business time: dates and hours in the business's time zone (Account → Time Zone), the same on every device ----------
const DEF_TZ = "Asia/Beirut";
const FMT = new Map<string, Intl.DateTimeFormat>();
const fmtOf = (tz: string) => { let f = FMT.get(tz); if (!f) { f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }); FMT.set(tz, f); } return f; };
/** the business's time zone from the company settings; a missing or unknown one is Asia/Beirut, as on the server */
export const tzOf = (co?: { timeZone?: unknown } | Record<string, unknown> | null) => { const z = typeof co?.timeZone === "string" ? co.timeZone : ""; if (!z) return DEF_TZ; try { fmtOf(z); return z; } catch { return DEF_TZ; } };
/** the wall clock at a moment in the time zone */
export const wall = (t: Date | string | number, tz: string) => { const p: Record<string, string> = {}; for (const x of fmtOf(tz).formatToParts(new Date(t))) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour % 24, m: +p.minute, s: +p.second }; };
const offsetAt = (ms: number, tz: string) => { const w = wall(ms, tz); return Date.UTC(+w.date.slice(0, 4), +w.date.slice(5, 7) - 1, +w.date.slice(8, 10), w.h, w.m, w.s) - Math.floor(ms / 1000) * 1000; };
/** the moment a business date starts: midnight in the time zone, plus the day start `cut` (minutes) */
export const dayStart = (d: string, tz: string, cut = 0) => { const g = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 0, cut); return new Date(g - offsetAt(g - offsetAt(g, tz), tz)); };
/** the business date of a moment (yyyy-mm-dd): its date in the time zone; before the day start it is still the day before */
export const bizDateOf = (t: Date | string | number, tz: string, cut = 0) => typeof t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : wall(+new Date(t) - cut * 60000, tz).date;   // a plain date is already a date
/** the hour (0–23) of a moment in the time zone */
export const hourOf = (t: Date | string | number, tz: string) => wall(t, tz).h;
/** a date (yyyy-mm-dd) n days later; dates only, so no time zone */
export const addDay = (d: string, n: number) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
/** the weekday of a date (0 = Sunday) */
export const dowOf = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
/** today's business date (yyyy-mm-dd) in the time zone, after the day start `cut` (minutes) */
export const todayOf = (tz: string, cut = 0) => bizDateOf(Date.now(), tz, cut);

const ymd = (y: number, m: number, d: number) => iso(new Date(y, m, d, 12));
export type Preset = { label: string; from: string; to: string };
/** Foodics quick picks for a business-date range (weeks start on Sunday) */
export function fxPresets(today: string): Preset[] {
  const t = new Date(today + "T12:00:00"), y = t.getFullYear(), m = t.getMonth(), d = t.getDate();
  const sun = d - t.getDay();
  return [
    { label: "Today", from: today, to: today },
    { label: "Yesterday", from: ymd(y, m, d - 1), to: ymd(y, m, d - 1) },
    { label: "This Week", from: ymd(y, m, sun), to: today },
    { label: "Last Week", from: ymd(y, m, sun - 7), to: ymd(y, m, sun - 1) },
    { label: "This Month", from: ymd(y, m, 1), to: today },
    { label: "Last Month", from: ymd(y, m - 1, 1), to: ymd(y, m, 0) },
  ];
}
