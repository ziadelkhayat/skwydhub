import { FxDate } from "../ui/FxDate";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
import { TabRow } from "../ui/Section";
import { FilterPop } from "../ui/ListFilters";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
// Summary: the same live numbers as the current portal (rpc skwyd_dashboard), laid out like the Tremor dashboard template Overview.
// Filters: brand, store, business dates (from – to, with quick picks), and comparing with other dates
// (the same number of days just before by default, or dates picked on the second calendar).
import { useCol, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { useEffect, useState } from "react";
import { RangeInput } from "../ui/DateInput";
import { bizToday, cutOf, tzOf } from "../ui/date-lib";
import { Label } from "@/components/tremor/Label";
import { Switch } from "@/components/tremor/Switch";
import { TabNavigationLink } from "@/components/tremor/TabNavigation";
import { SummaryGeneral } from "./SummaryGeneral";
import { BrandsTab, CallCenterTab, InventoryTab, StoresTab } from "./SummaryTabs";
import { useStoreLive } from "./store-live";
import { useSearchParams } from "react-router";
import { useAuth } from "@/lib/auth-context";

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);


/** charges and voided amounts of a period, from its orders (the dashboard rpc has no charges, and voids only as a total):
 *  same rules as skwyd_dashboard: closed orders count at their close, voided orders at their creation, the business day starts at the cut */
type OrdCV = { status: string; total: number | null; charges_total: number | null; voided_items: { qty?: number; price?: number; disc?: number }[] | null; closed_at: string | null; created_at: string };
type Pt = { h?: number; d?: string; [k: string]: unknown };
async function chargesVoids(start: Date, n: number, br: string[] | null, brand: string, tz: string, cut: number) {
  const first = iso(start), last = iso(new Date(+start + (n - 1) * 86400000));
  const a = new Date(+new Date(first + "T00:00:00Z") - 2 * 86400000).toISOString(), b = new Date(+new Date(last + "T00:00:00Z") + 3 * 86400000).toISOString();
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const rows: OrdCV[] = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from("orders").select("status,total,charges_total,voided_items,closed_at,created_at").or(`and(created_at.gte.${a},created_at.lt.${b}),and(closed_at.gte.${a},closed_at.lt.${b})`).in("status", ["closed", "void", "refund", "pending", "active", "declined"]);
    if (br && br.length) q = q.in("branch_id", br); if (brand && !brand.includes(",")) q = q.eq("brand_id", brand);
    const { data, error } = await q.range(from, from + 999); if (error) throw error; rows.push(...((data || []) as OrdCV[])); if (!data || data.length < 1000) break;
  }
  const hours = new Map<number, { chg: number; void: number }>(), days = new Map<string, { chg: number; void: number }>(); let charges = 0;
  const add = (t: string, k: "chg" | "void", v: number) => { if (!v) return;
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map(x => [x.type, x.value])), h = +p.hour % 24;
    const bd = iso(new Date(+new Date(`${p.year}-${p.month}-${p.day}T12:00:00`) - (h * 60 + +p.minute < cut ? 86400000 : 0)));
    if (bd < first || bd > last) return;
    const H = hours.get(h) || { chg: 0, void: 0 }; H[k] += v; hours.set(h, H); const Dd = days.get(bd) || { chg: 0, void: 0 }; Dd[k] += v; days.set(bd, Dd);
    if (k === "chg") charges += v; };
  for (const o of rows) {
    if (o.status === "closed") add(o.closed_at || o.created_at, "chg", Number(o.charges_total) || 0);
    if (o.status === "void") add(o.created_at, "void", Number(o.total) || 0);
    else if (Array.isArray(o.voided_items)) add(o.status === "closed" ? o.closed_at || o.created_at : o.created_at, "void", o.voided_items.reduce((s: number, v) => s + (Number(v.qty) || 1) * (Number(v.price) || 0) - (Number(v.disc) || 0), 0));
  }
  return { charges, hours, days };
}
/** put the charges and voids into the rpc's numbers and its hour / day series */
const withCV = (X: Record<string, unknown>, cv: Awaited<ReturnType<typeof chargesVoids>>) => {
  const hours: Pt[] = [...((X.hours as Pt[]) || [])], days: Pt[] = [...((X.days as Pt[]) || [])];
  cv.hours.forEach((v, h) => { const i = hours.findIndex(x => Number(x.h) === h); if (i < 0) hours.push({ h, ...v }); else hours[i] = { ...hours[i], ...v }; });
  cv.days.forEach((v, d) => { const i = days.findIndex(x => String(x.d).slice(0, 10) === d); if (i < 0) days.push({ d, ...v }); else days[i] = { ...days[i], ...v }; });
  return { ...X, charges: cv.charges, hours, days }; };

export default function Dashboard() {
  const sets = useCol("settings") || [], co = (sets.find((x: Row) => x.id === "company") || {}) as any;
  const tz = tzOf(co);   // a missing or unknown zone falls back to the default instead of breaking the dates
  const brands = (useCol("brands") || []).filter((x: Row) => !x.deleted), stores = (useCol("branches") || []).filter((x: Row) => x.active !== false && !x.settings?.deletedAt);

  // business dates from – to, compared with the same number of days just before, or with dates picked on the second calendar
  const [at, setAt] = useState<Date>(() => bizToday()), [to, setTo] = useState<Date>(() => bizToday());
  const [cmp, setCmp] = useState(false), [cmpAt, setCmpAt] = useState<{ from: Date; to: Date } | null>(null);
  const [brand, setBrand] = useState(""), [store, setStore] = useState("");
  const [D, setD] = useState<any>(null), [P, setP] = useState<any>(null), [err, setErr] = useState("");
  const myStores = stores.filter((x: Row) => inSel(brand, x.brandId));
  // tabs: General, Brands, Stores, Inventory, Call Center (?tab= in the address)
  const [sp, setSp] = useSearchParams(), tab = sp.get("tab") || "general";
  const { staff } = useAuth();
  const TABS: [string, string][] = [["general", "General"], ["brands", "Brands"], ["stores", "Stores"], ["inventory", "Inventory"], ["callcenter", "Call Center"]];
  const brIds = store ? selList(store) : brand ? myStores.map((x: Row) => String(x.id)) : null;
  // the day end of the stores shown (the most common one when they differ)
  const cut = (() => { const c: Record<number, number> = {}; (brIds ? stores.filter((x: Row) => brIds.includes(String(x.id))) : stores).forEach((b: Row) => { const k = cutOf(b.settings?.dayStart || co.dayEnd); c[k] = (c[k] || 0) + 1; });
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top ? +top[0] : cutOf(co.dayEnd); })();
  // until the user picks a date, "today" is today's business day (before the day end it is still yesterday)
  const [picked, setPicked] = useState(false);
  const dayKey = JSON.stringify([cut, tz, picked]), [daySeen, setDaySeen] = useState<string | null>(null);
  if (dayKey !== daySeen) { setDaySeen(dayKey); if (!picked) { setAt(bizToday(cut, tz)); setTo(bizToday(cut, tz)); } }
  const L = useStoreLive(brIds, brand, tab === "brands" || tab === "stores" || tab === "callcenter");
  const whs = useCol("warehouses") || [];
  const locIds = store ? selList(store) : brand ? [...myStores.map((x: Row) => String(x.id)), ...whs.filter((w: Row) => !w.brandId || inSel(brand, w.brandId)).map((w: Row) => String(w.id))] : null;
  const noonOf = (d0: Date) => { const d = new Date(d0); d.setHours(12, 0, 0, 0); return d; };
  const span = (a: Date, b: Date) => { const start = noonOf(+a <= +b ? a : b), end = noonOf(+a <= +b ? b : a); return { start, n: Math.round((+end - +start) / 86400000) + 1 }; };
  const per = span(at, to);
  // compared with: the dates picked on the second calendar, or the same number of days just before
  const cmpPer = cmpAt ? span(cmpAt.from, cmpAt.to) : { start: new Date(+per.start - per.n * 86400000), n: per.n };
  const toD = (v: string) => new Date(v + "T12:00:00"), endOf = (x: { start: Date; n: number }) => new Date(+x.start + (x.n - 1) * 86400000);
  const key = JSON.stringify([iso(per.start), per.n, brand, store, cmp, iso(cmpPer.start), cmpPer.n, cut, tz]);
  const [keySeen, setKeySeen] = useState<string | null>(null);
  if (key !== keySeen) { setKeySeen(key); setD(null); setP(null); setErr(""); }
  useEffect(() => { let off = false;
    const br = brIds;
    const call = async (start: Date, n: number) => { const r = await sb.rpc("skwyd_dashboard", { p_day: iso(new Date(+start + (n - 1) * 86400000)), p_days: n, p_branches: br && br.length ? br : null, p_brand: brand && !brand.includes(",") ? brand : null, p_tz: tz, p_cut: cut });
      if (r.error) return r; try { return { data: withCV(r.data || {}, await chargesVoids(start, n, br, brand, tz, cut)) }; } catch { return { data: r.data || {} }; } };   // charges / void charts stay empty if the orders can't be read
    void Promise.all([call(per.start, per.n), cmp ? call(cmpPer.start, cmpPer.n) : Promise.resolve(null)]).then(([a, b]: any[]) => { if (off) return; const e = a.error || b?.error; if (e) setErr(e.message); else { setD(a.data || {}); setP(b ? b.data || {} : null); } });
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const hrsOf = (X: any, k: string) => { const a = Array(24).fill(0); (X?.hours || []).forEach((h: any) => { a[+h.h] = +h[k] || 0; }); return a; };
  const hrs = (k: string) => hrsOf(D, k);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  // the numbers of one period, as values (for the comparison) and as text
  const nums = (X: any) => { const k = +X.orders || sum(hrsOf(X, "n")), ns = +X.net || sum(hrsOf(X, "net")), ps = +X.payments || sum(hrsOf(X, "pay"));
    return [k, ns, ps, k ? ns / k : 0, +(X.active?.n ?? X.open ?? 0), +(X.declined?.n ?? 0), +X.discount || 0, +X.tax || 0, +(X.returns?.v || X.refunds?.v || 0), (+X.voids?.v || 0) + (+X.voidItems || 0), +X.charges || 0]; };
  const cur = D ? nums(D) : [], old = P ? nums(P) : null;
  const fmtD = (d: Date) => document.documentElement.classList.contains("bo") ? iso(d) : iso(d).split("-").reverse().join("-");   // back office: yyyy-mm-dd as in Foodics

  const labels = Array.from({ length: 24 }, (_, h) => (h % 12 || 12) + (h < 12 ? " AM" : " PM"));
  const ch = (j: number) => (old && old[j] ? (cur[j] - old[j]) / Math.abs(old[j]) : null);
  const bucket = per.n === 1 ? "hour" : "day";
  const series = (k: string, avg = false) => {
    if (bucket === "hour") { const a = hrs(k === "avg" ? "net" : k), n = hrs("n"), b = P ? hrsOf(P, k === "avg" ? "net" : k) : null, pn = P ? hrsOf(P, "n") : null;
      return labels.map((l, h) => ({ label: l, value: avg ? (n[h] ? a[h] / n[h] : null) : a[h], previousValue: b ? (avg ? (pn![h] ? b[h] / pn![h] : null) : b[h]) : null })); }
    const day = (X: any) => { const m = new Map<string, any>(); (X?.days || []).forEach((d: any) => m.set(String(d.d).slice(0, 10), d)); return m; };
    const dm = day(D), pm = P ? day(P) : null;
    return Array.from({ length: per.n }, (_, i) => { const d = new Date(+per.start + i * 86400000), pd = new Date(+cmpPer.start + i * 86400000), x = dm.get(iso(d)), y = pm?.get(iso(pd));
      const v = (r: any) => !r ? 0 : k === "avg" ? (+r.n ? +r.net / +r.n : 0) : +r[k] || 0;
      return { label: fmtD(d), value: v(x), previousValue: pm ? v(y) : null }; }); };
  // the report cards; "View Report" opens the matching report, already filtered to this period, brand and store, in a new window
  const rpt = (r: string) => { const q = new URLSearchParams({ r, from: iso(per.start), to: iso(endOf(per)), group: per.n === 1 ? "hour" : "day" });
    if (brand) q.set("brand", brand); if (store) q.set("store", store); return "/" + (r === "voids" ? "business-reports" : "sales-reports") + "?" + q; };

  // sticky filter bar, a report card per number (value + chart + View Report), then the breakdowns
  return (
    <>
      <h1 className="mb-6 text-[28px] leading-10 font-normal break-words text-black dark:text-gray-50">Welcome, {staff?.name || "User"}</h1>
      <TabRow className="mb-4">
        {TABS.map(([k, l]) => <TabNavigationLink key={k} asChild active={tab === k}><button type="button" onClick={() => setSp(k === "general" ? {} : { tab: k })}>{l}</button></TabNavigationLink>)}
      </TabRow>
      {/* Foodics dashboard controls: Day / Week / Month, the date and Compare on the left; Filter (brand, store) on the right */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {tab !== "stores" && <><DayWeekMonth today={bizToday(cut, tz)} from={iso(per.start)} to={iso(endOf(per))} pick={(a, b) => { setPicked(true); setAt(toD(a)); setTo(toD(b)); setCmpAt(null); }} iso={iso} />
        <div className="w-full sm:w-60">{per.n === 1 && document.documentElement.classList.contains("bo")
          ? <FxDate clearable={false} today={iso(bizToday(cut, tz))} max={iso(bizToday(cut, tz))} from={iso(per.start)} onChange={a => { if (a) { setPicked(true); setAt(toD(a)); setTo(toD(a)); setCmpAt(null); } }} />
          : <RangeInput clearable={false} today={bizToday(cut, tz)} noFuture from={iso(per.start)} to={iso(endOf(per))} onChange={(a, b) => { if (a) { setPicked(true); setAt(toD(a)); setTo(toD(b || a)); setCmpAt(null); } }} />}</div>
        {tab === "general" && <div className="flex items-center gap-2"><Switch id="cmp" checked={cmp} onCheckedChange={setCmp} /><Label htmlFor="cmp">Compare</Label></div>}
        {cmp && tab === "general" && <div className="w-full sm:w-60"><RangeInput clearable={false} today={bizToday(cut, tz)} noFuture from={iso(cmpPer.start)} to={iso(endOf(cmpPer))} onChange={(a, b) => { if (a) setCmpAt({ from: toD(a), to: toD(b || a) }); }} /></div>}</>}
        <div className="ms-auto"><FilterPop icon count={(brand ? 1 : 0) + (store ? 1 : 0)} onReset={() => { setBrand(""); setStore(""); }}><FilterSelect multiple title="Brand" value={brand} onChange={v => { setBrand(v); setStore(st => selList(st).filter(id => inSel(v, stores.find((x: Row) => x.id === id)?.brandId)).join(",")); }} all="All brands" options={brands.map(b => ({ value: String(b.id), label: String(b.name) }))} /><FilterSelect multiple title="Store" value={store} onChange={v => setStore(v)} all="All stores" options={myStores.map(b => ({ value: String(b.id), label: String(b.name) }))} /></FilterPop></div>
      </div>
      {tab === "stores" ? <div className="mt-8"><StoresTab L={L} stores={myStores.filter((x: Row) => !store || inSel(store, x.id))} /></div>
        : tab === "inventory" ? <div className="mt-8"><InventoryTab locIds={locIds} from={iso(per.start)} to={iso(endOf(per))} /></div>
        : err ? <p className="mt-8 text-sm text-red-600">Couldn't load the summary: {err}</p>
        : !D ? <p className="mt-8 text-sm text-gray-500 dark:text-gray-400">Loading live numbers…</p>
        : tab === "brands" ? <div className="mt-8"><BrandsTab D={D} L={L} stores={stores} brands={brands} brand={brand} /></div>
        : tab === "callcenter" ? <div className="mt-8"><CallCenterTab D={D} L={L} stores={stores} /></div>
        : <div className="mt-8"><SummaryGeneral D={D} P={P} cur={cur} old={old} ch={ch} series={series} byHour={per.n === 1} stores={stores} rpt={rpt}
            perLabel={per.n === 1 ? fmtD(per.start) : fmtD(per.start) + " – " + fmtD(endOf(per))}
            cmpLabel={per.n === 1 ? fmtD(cmpPer.start) : fmtD(cmpPer.start) + " – " + fmtD(endOf(cmpPer))} /></div>}
    </>
  );
}

/** the Foodics Day / Week / Month switch beside the date: today, the last 7 days or this month so far (the date picker still takes any range) */
function DayWeekMonth({ today, from, to, pick, iso }: { today: Date; from: string; to: string; pick: (from: string, to: string) => void; iso: (d: Date) => string }) {
  const t = iso(today), at = (n: number) => iso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + n));
  const opts: [string, string][] = [["Day", t], ["Week", at(-6)], ["Month", iso(new Date(today.getFullYear(), today.getMonth(), 1))]];
  return (
    <div className="inline-flex" role="group" aria-label="Period">
      {opts.map(([l, a], i) => { const on = from === a && to === t;
        return <Button key={l} type="button" variant={on ? "primary" : "secondary"} aria-pressed={on} onClick={() => pick(a, t)}
          className={cx("rounded-none px-4 font-normal", i === 0 && "rounded-s-md", i === opts.length - 1 && "rounded-e-md", i > 0 && "-ms-px",
            on ? "font-bold in-[.bo]:bg-blue-500 in-[.bo]:border-blue-500" : "bg-gray-100 dark:bg-gray-900")}>{l}</Button>; })}
    </div>
  );
}
