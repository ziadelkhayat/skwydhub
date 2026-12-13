// Supabase for the Team app: a normal sign-in (phone + WhatsApp code), kept on the phone.
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

export const sb = createClient("https://akrezmxgtorkuwxxctyk.supabase.co", "sb_publishable_tL62keD2HdovsMpI8XAkWg_TPdjaUVh", {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
export const rpc = async <T = any>(fn: string, args?: Record<string, any>): Promise<T> => { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data as T; };
export const isNet = (e: any) => /fetch|network|Failed to fetch|Load failed|timeout|offline/i.test(String(e?.message || e || ""));
export const LS = {
  async get<T>(k: string, d: T): Promise<T> { try { const v = await AsyncStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k: string, v: any) { AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {}); },
  del(...k: string[]) { AsyncStorage.multiRemove(k).catch(() => {}); },
};
// dates as dd-mm-yyyy, times as hh:mm (the system's display rules)
export const p2 = (n: number) => String(n).padStart(2, "0");
// the business time zone (the server's skwyd_team_* functions use it): "today", days and times of a moment follow it, not the phone's clock
export const TZ = "Asia/Beirut";
let BIZ: Intl.DateTimeFormat | null = null;
try { BIZ = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }); BIZ.formatToParts(new Date()); } catch { BIZ = null; }   // no time zone support: the phone's clock
const bizP = (v: any) => { const d = new Date(v), o: Record<string, string> = {};
  if (!BIZ) return { year: String(d.getFullYear()), month: p2(d.getMonth() + 1), day: p2(d.getDate()), hour: p2(d.getHours()), minute: p2(d.getMinutes()) };
  BIZ.formatToParts(d).forEach(x => { o[x.type] = x.value; }); return o; };
export const bizYmd = (v: any) => { const o = bizP(v); return o.year + "-" + o.month + "-" + o.day; };   // a moment's business day, yyyy-mm-dd
export const bizHm = (v: any) => { const o = bizP(v); return (o.hour === "24" ? "00" : o.hour) + ":" + o.minute; };   // a moment's business time, hh:mm (24-hour)
export const bizToday = () => bizYmd(Date.now());
export const bizNow = () => bizToday() + "T" + bizHm(Date.now());   // to compare with a shift's day + time (already business-local)
export const todayD = () => new Date(bizToday() + "T12:00:00");   // the business day as a calendar date (for week / day steps)
// calendar dates (Date objects, yyyy-mm-dd) as they are; a moment (a timestamp) on its business day / time
export const ymd = (d: Date) => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
export const dmy = (v: any) => { if (!v) return "—"; const s = v instanceof Date ? ymd(v) : typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : isNaN(+new Date(v)) ? "" : bizYmd(v); return s ? s.slice(8, 10) + "-" + s.slice(5, 7) + "-" + s.slice(0, 4) : "—"; };
export const hm = (v: any) => { if (isNaN(+new Date(v))) return "—"; const [h, m] = bizHm(v).split(":").map(Number); return ((h % 12) || 12) + ":" + p2(m) + (h < 12 ? " AM" : " PM"); };   // 12-hour, AM / PM
export const t5 = (s: any) => String(s || "").slice(0, 5);
export const mon = (d: Date) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const addD = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const distM = (a: number, b: number, c: number, d: number) => { const r = (x: number) => x * Math.PI / 180, h = Math.sin(r(c - a) / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(r(d - b) / 2) ** 2; return 6371000 * 2 * Math.asin(Math.sqrt(h)); };
