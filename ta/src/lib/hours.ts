// A store's opening hours: a special day (holiday) first, then its weekly day, then its open/close times, all in the
// business's time zone, with overnight hours running past midnight. The same rules as the database's check on online
// orders (skwyd_store_open); the ordering page and the call center use these.
import { addDay, dowOf, wall } from "@/skwyd/ui/date-lib";

export interface DayHours { open?: string; close?: string; closed?: boolean }
export interface SpecialDay extends DayHours { date: string; name?: string }   // date: yyyy-mm-dd
export interface HoursStore { open_time?: string | null; close_time?: string | null; open?: string | null; close?: string | null;
  settings?: { hours?: Record<string, DayHours> | null; special?: SpecialDay[] | null } | null }

export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
/** "18:30" → "6:30 PM" */
export const t12 = (s?: string | null) => { const x = /^(\d{1,2}):(\d{2})/.exec(String(s || "")); if (!x) return s || ""; const h = +x[1]; return `${h % 12 || 12}:${x[2]} ${h < 12 ? "AM" : "PM"}`; };
const hm = (s?: string | null) => { const x = /^(\d{1,2}):(\d{2})/.exec(String(s || "")); return x ? +x[1] * 60 + +x[2] : null; };

/** the special day set for a date, if any */
export const specialOn = (b: HoursStore, date: string) => (Array.isArray(b.settings?.special) ? b.settings.special.find(x => x?.date === date) : undefined);
/** a store's hours on a date: the special day, else the weekly day (undefined when neither is set: its open/close times count) */
const dayHours = (b: HoursStore, date: string): DayHours | undefined => specialOn(b, date) || b.settings?.hours?.[DAYS[dowOf(date)]] || undefined;

/** is the store open at a time? */
export function openAt(b: HoursStore, t: Date, tz: string) {
  const day = (date: string): [number | null, number | null] | null => { const d = dayHours(b, date); if (d) return d.closed ? null : [hm(d.open), hm(d.close)]; return [hm(b.open_time ?? b.open), hm(b.close_time ?? b.close)]; };
  const w = wall(t, tz), now = w.h * 60 + w.m, a = day(w.date), y = day(addDay(w.date, -1));
  if (a && (a[0] == null || a[1] == null || a[0] === a[1])) return true;   // no hours set: open all day
  if (a && a[0] != null && a[1] != null && (a[1] > a[0] ? now >= a[0] && now < a[1] : now >= a[0])) return true;
  if (y && y[0] != null && y[1] != null && y[1] < y[0] && now < y[1]) return true;   // yesterday's overnight hours
  return false;
}

/** the day's hours as text: "9:00 AM – 5:00 PM", "Christmas · closed today", "" when none are set */
export function hoursText(b: HoursStore | undefined, t: Date, tz: string) {
  if (!b) return "";
  const date = wall(t, tz).date, sp = specialOn(b, date), d = dayHours(b, date), nm = sp?.name ? sp.name + " · " : "";
  if (d) return d.closed ? nm + "closed today" : d.open && d.close && d.open !== d.close ? `${nm}${t12(d.open)} – ${t12(d.close)}` : nm + "open all day";
  const o = b.open_time ?? b.open, c = b.close_time ?? b.close; return o && c ? `${t12(o)} – ${t12(c)}` : "";
}
