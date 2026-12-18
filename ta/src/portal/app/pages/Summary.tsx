// Summary: the Tremor Dashboard template's Overview, fed by the business's sales (rpc skwyd_dashboard).
// Each card shows a figure for the picked business day, its change against the comparison day and its hours as a line.
import { useMemo, useState } from "react";
import { addDays, subDays, subYears } from "date-fns";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";
import { DatePicker } from "@/portal/dashboard/src/components/DatePicker";
import { useBrandStore } from "../ui/BrandStore";
import { getBadgeType } from "@/portal/dashboard/src/components/ui/overview/DashboardChartCard";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Card } from "@/portal/dashboard/src/components/Card";
import { LineChart } from "@/portal/dashboard/src/components/LineChart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { BarList } from "@/portal/insights/src/components/BarList";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { TYPE_LBL } from "@/skwyd/pages/orders-lib";
import { bizToday } from "@/skwyd/ui/date-lib";
import { count, cutFor, daysBetween, iso, money, useBiz, useSummary, type Summary as S } from "../lib";

type Metric = { title: string; type: "currency" | "unit"; of: (s: S) => number; at: (p: Record<string, number>) => number };
const METRICS: Metric[] = [
  { title: "Net Sales", type: "currency", of: s => +s.net || 0, at: p => +p.net || 0 },
  { title: "Orders", type: "unit", of: s => +s.orders || 0, at: p => +p.n || 0 },
  { title: "Average Order", type: "currency", of: s => (+s.orders ? (+s.net || 0) / +s.orders : 0), at: p => (+p.n ? (+p.net || 0) / +p.n : 0) },
  { title: "Net Payments", type: "currency", of: s => +s.payments || 0, at: p => +p.pay || 0 },
  { title: "Discounts", type: "currency", of: s => +s.discount || 0, at: p => +p.disc || 0 },
  { title: "Returns", type: "currency", of: s => +s.refunds?.v || 0, at: p => +p.ret || 0 },
];
const fmt = (m: Metric, v: number) => m.type === "currency" ? money(v) : count(v);
const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
const label = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

type PeriodValue = "previous-day" | "last-week" | "last-year" | "no-comparison";
const PERIODS: [PeriodValue, string][] = [["previous-day", "Compare with the day before"], ["last-week", "Compare with the same day last week"], ["last-year", "Compare with the same day last year"], ["no-comparison", "No comparison"]];
/** the business day to compare with */
function compareOf(day: string, p: PeriodValue): [string, string] | null {
  if (p === "no-comparison") return null;
  const a = new Date(day + "T12:00:00Z"), d = iso(p === "last-year" ? subYears(a, 1) : subDays(a, p === "last-week" ? 7 : 1));
  return [d, d];
}

export default function Summary() {
  const { ready, co, tz, stores } = useBiz();
  const BS = useBrandStore(), ids = BS.storeIds;
  const cut = cutFor(stores, co, ids);
  const today = bizToday(cut, tz);
  const [day, setDay] = useState<Date>(() => today);
  const [period, setPeriod] = useState<PeriodValue>("last-week");
  const shown = METRICS.map(m => m.title);

  const from = iso(day), to = from, isToday = from === iso(today);
  const cmp = compareOf(from, period);
  const cur = useSummary(from, to, ids, tz, cut, ready);
  const old = useSummary(cmp?.[0] || null, cmp?.[1] || null, ids, tz, cut, ready);
  const oneDay = from === to;

  // one point per day (per hour when one day is picked), the comparison lined up by position
  const series = useMemo(() => {
    if (!cur.data || !from || !to) return null;
    const pts = (s: S | null, keys: (string | number)[], hours: boolean) => keys.map(k => (hours ? s?.hours?.find(x => +x.h === k) : s?.days?.find(x => String(x.d).slice(0, 10) === k)) as Record<string, number> | undefined || {});
    if (oneDay) { const H = Array.from({ length: 24 }, (_, h) => h); return { labels: H.map(h => `${String(h).padStart(2, "0")}:00`), a: pts(cur.data, H, true), b: pts(old.data, H, true) }; }
    const A = daysBetween(from, to), B = cmp ? daysBetween(cmp[0], cmp[1]) : [];
    return { labels: A.map(label), a: pts(cur.data, A, false), b: pts(old.data, B, false) };
  }, [cur.data, old.data, from, to, oneDay, cmp?.[0], cmp?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const S0 = cur.data;
  const bars = (rows: { name: string; value: number }[]) => rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 6);
  const storeName = (id: string) => String(stores.find(s => String(s.id) === String(id))?.name || "Store");

  return (
    <>
      <section aria-labelledby="summary-title">
        <h1 id="summary-title" className="scroll-mt-10 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Summary</h1>
        <div className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-white pb-4 pt-4 sm:pt-6 lg:top-0 lg:pt-8 dark:border-gray-800 dark:bg-gray-950">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Button variant="secondary" aria-label="Day before" className="p-2" onClick={() => setDay(d => subDays(d, 1))}><RiArrowLeftSLine className="size-4" aria-hidden="true" /></Button>
              <div className="w-44"><DatePicker value={day} onChange={d => d && setDay(d)} toDate={today} fromDate={new Date(2023, 0, 1)} className="w-full" /></div>
              <Button variant="secondary" aria-label="Day after" className="p-2" disabled={isToday} onClick={() => setDay(d => addDays(d, 1))}><RiArrowRightSLine className="size-4" aria-hidden="true" /></Button>
              {!isToday && <Button variant="ghost" onClick={() => setDay(today)}>Today</Button>}
            </div>
            <Select value={period} onValueChange={v => setPeriod(v as PeriodValue)}><SelectTrigger className="w-full sm:w-72" aria-label="Compare with"><SelectValue /></SelectTrigger>
              <SelectContent>{PERIODS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="flex flex-wrap gap-2">{BS.filter}</div>
        </div>
        {cur.error && <p className="mt-6 text-sm text-red-600 dark:text-red-500">{cur.error}</p>}
        <dl className="mt-10 grid grid-cols-1 gap-14 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {METRICS.filter(m => shown.includes(m.title)).map(m => {
            const v = S0 ? m.of(S0) : 0, pv = old.data ? m.of(old.data) : 0, ev = pv ? ((v - pv) / Math.abs(pv)) * 100 : 0;
            const data = series ? series.labels.map((l, i) => ({ date: l, [m.title]: m.at(series.a[i]), ...(cmp ? { Previous: m.at(series.b[i] || {}) } : {}) })) : [];
            return (
              <div key={m.title} className={cx("transition", !S0 && "animate-pulse")}>
                <div className="flex items-center gap-x-2">
                  <dt className="font-bold text-gray-900 sm:text-sm dark:text-gray-50">{m.title}</dt>
                  {cmp && S0 && <Badge variant={getBadgeType(ev)}>{pct(ev)}</Badge>}
                </div>
                <div className="mt-2 flex items-baseline justify-between">
                  <dd className="text-xl text-gray-900 dark:text-gray-50">{S0 ? fmt(m, v) : "—"}</dd>
                  {cmp && old.data && <dd className="text-sm text-gray-500">from {fmt(m, pv)}</dd>}
                </div>
                <LineChart className="mt-6 h-32" data={data} index="date" colors={["blue", "gray"]} startEndOnly={data.length > 0} valueFormatter={x => fmt(m, x as number)}
                  showYAxis={false} showLegend={false} categories={cmp ? [m.title, "Previous"] : [m.title]} autoMinValue />
              </div>
            );
          })}
        </dl>
      </section>

      <section aria-labelledby="breakdown" className="mt-16">
        <h2 id="breakdown" className="scroll-mt-8 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Breakdown</h2>
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {([
            ["Top items by sales", bars((S0?.products || []).map(p => ({ name: p.name, value: +p.v || 0 }))), money],
            ["Order types", bars((S0?.types || []).map(t => ({ name: TYPE_LBL[t.k] || t.k, value: +t.n || 0 }))), count],
            ["Payment methods", bars((S0?.payMethods || []).map(p => ({ name: p.k.replace(/^./, c => c.toUpperCase()), value: +p.v || 0 }))), money],
            ["Stores by net sales", bars((S0?.branches || []).map(b => ({ name: storeName(b.id), value: +b.net || 0 }))), money],
          ] as [string, { name: string; value: number }[], (n: unknown) => string][]).map(([t, rows, f]) => (
            <Card key={t}>
              <h3 className="text-sm font-medium text-gray-900 dark:text-gray-50">{t}</h3>
              {rows.length ? <BarList className="mt-4" data={rows} valueFormatter={n => f(n)} />
                : <p className="mt-4 text-sm text-gray-500 dark:text-gray-500">{S0 ? "No sales on this business day." : "Loading…"}</p>}
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}
