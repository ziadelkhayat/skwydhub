// The business day: its start time and today's business date (kept out of DateInput.tsx so it only exports components).
/** a date as yyyy-mm-dd in local time */
export const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// the business day ends at the day start (e.g. 04:00): before it, it is still the day before
export const cutOf = (v?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? Math.min(719, (+m[1]) * 60 + (+m[2])) : 0; };
/** today's business date (noon) in the time zone, after the day start `cut` (minutes) */
export const bizToday = (cut = 0, tz?: string) => { const now = new Date(Date.now() - cut * 60000);
  const p = tz ? new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now) : iso(now);
  return new Date(p + "T12:00:00"); };
