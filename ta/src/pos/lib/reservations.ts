// Table reservations (the reservations table): shared by the portal's Reservations page and the register's Tables screen.
import { addDay, tzOf, wall } from "@/skwyd/ui/date-lib";
import { ltr, t as tr } from "@/lib/i18n";
type Res = { id: string; branchId?: string; at?: string; minutes?: number; tables?: string[]; status?: string; deleted?: boolean; [k: string]: any };
export const resEnd = (r: Res) => +new Date(r.at || 0) + (+(r.minutes || 0) || 90) * 60000;
/** other active bookings at the store holding one of these tables at an overlapping time */
export const clashes = <T extends Res>(all: T[], r: { id?: string; branchId: string; at: string; minutes: number; tables: string[] }) => {
  const a = +new Date(r.at), b = a + r.minutes * 60000;
  return all.filter(x => !x.deleted && x.id !== r.id && x.branchId === r.branchId && ["booked", "seated"].includes(String(x.status)) && (x.tables || []).some(t => r.tables.includes(t))
    && +new Date(x.at || 0) < b && resEnd(x) > a);
};
/** a store's bookings still to come (booked, from `before` minutes ago up to `ahead` minutes on), soonest first */
export const upcoming = <T extends Res>(all: T[], branchId: string, now = Date.now(), ahead = 24 * 60, before = 60) => all.filter(r => !r.deleted && r.branchId === branchId && r.status === "booked"
  && +new Date(r.at || 0) >= now - before * 60000 && +new Date(r.at || 0) <= now + ahead * 60000).sort((a, b) => String(a.at).localeCompare(String(b.at)));
const p2 = (n: number) => String(n).padStart(2, "0");
/** the business's time zone (Account → Time Zone) */
export const resTz = (S: { settings: { id: string }[] }) => tzOf(S.settings.find(x => x.id === "company") as any);
/** a booking's time on the business's clock: "7:30 PM", "Tomorrow 7:30 PM" or "16-12-2026 7:30 PM" */
export const resTime = (at: string, tz: string, now = Date.now()) => { const w = wall(at, tz), d = wall(now, tz).date;
  return (w.date === d ? "" : w.date === addDay(d, 1) ? tr("Tomorrow") + " " : ltr(w.date.slice(8, 10) + "-" + w.date.slice(5, 7) + "-" + w.date.slice(0, 4)) + " ") + ltr((w.h % 12 || 12) + ":" + p2(w.m)) + " " + tr(w.h < 12 ? "AM" : "PM"); };
/** a phone number as guests are matched: its last 8 digits, however it was written ("" when it has under 6) */
export const phoneKey = (p?: string | null) => { const d = String(p || "").replace(/\D/g, ""); return d.length >= 6 ? d.slice(-8) : ""; };
/** no-shows in the last 12 months, by guest: their phone ("p:" + phoneKey) and their ordering-page account ("u:" + id) */
export const noShowIndex = (all: Res[], now = Date.now()) => { const m = new Map<string, number>(), since = now - 365 * 864e5;
  for (const r of all) { if (r.deleted || r.status !== "no_show" || +new Date(r.at || 0) < since) continue;
    for (const k of new Set([phoneKey(r.phone) && "p:" + phoneKey(r.phone), r.webUser && "u:" + r.webUser].filter(Boolean) as string[])) m.set(k, (m.get(k) || 0) + 1); }
  return m; };
/** a guest's no-shows (by phone or account, whichever has more) */
export const noShowsOf = (m: Map<string, number>, r: { phone?: string | null; webUser?: string | null; [k: string]: any }) =>
  Math.max(phoneKey(r.phone) ? m.get("p:" + phoneKey(r.phone)) || 0 : 0, r.webUser ? m.get("u:" + r.webUser) || 0 : 0);
