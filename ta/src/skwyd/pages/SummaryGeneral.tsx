// Summary › General, built only from Tremor Raw. Every number appears once:
// the Foodics Console dashboard cards: Orders, Net Sales, Net Payments, Return Amount, Discount Amount — each with its value,
// its change when comparing, a line chart with a dot on every point, and View Report
import { RiArrowDownLine, RiArrowRightLine, RiArrowUpLine } from "@remixicon/react";
import { AreaChart } from "@/components/tremor/AreaChart";
import { BarChart } from "@/components/tremor/BarChart";
import { DonutChart } from "@/components/tremor/DonutChart";
import { chartColors, type AvailableChartColorsKeys } from "@/components/tremor/lib/chartUtils";
import { cx } from "@/components/tremor/utils";
import { TYPE_LBL } from "./orders-lib";
import { Badge } from "@/components/tremor/Badge";
import { Card } from "@/components/tremor/Card";
import type { Row } from "@/lib/db";
import { money } from "@/lib/util";

type Pt = { label: string; value: number | null; previousValue?: number | null };
type GeneralProps = {
  D: any; P: any; cur: number[]; old: number[] | null; ch: (j: number) => number | null;
  series: (k: string, avg?: boolean) => Pt[]; perLabel: string; cmpLabel: string; byHour: boolean;
  stores: Row[]; rpt: (r: string) => string;
};

const fmtN = (v: number) => Math.round(+v || 0).toLocaleString();

/** change against the compared period: a Tremor badge with an arrow (green when it's good news) */
function Change({ v, invert }: { v: number | null; invert?: boolean }) {
  if (v == null || !isFinite(v)) return null;
  const flat = Math.abs(v) < 0.0005, good = invert ? v <= 0 : v >= 0, Icon = flat ? RiArrowRightLine : v > 0 ? RiArrowUpLine : RiArrowDownLine;
  return <Badge variant={flat ? "neutral" : good ? "success" : "error"} className="gap-0.5 px-1.5"><Icon className="size-3.5" aria-hidden="true" />{(Math.abs(v) * 100).toFixed(1)}%</Badge>;
}
export function SummaryGeneral({ D, P, cur, old, ch, series, perLabel, cmpLabel, rpt, stores }: GeneralProps) {
  const cmp = !!P && !!old;

  // the report cards: [title, index in cur, series key, format, report, explanation, lower is better]
  const cards: { t: string; j: number; k: string; f: (v: number) => string; r: string; tip: string; inv?: boolean }[] = [
    { t: "Orders", j: 0, k: "n", f: fmtN, r: "sales", tip: "Closed orders" },
    { t: "Net Sales", j: 1, k: "net", f: money, r: "sales", tip: "Sales after discounts and returns, without tax" },
    { t: "Net Payments", j: 2, k: "pay", f: money, r: "payments", tip: "Money collected, tax included, returns taken off" },
    { t: "Return Amount", j: 8, k: "ret", f: money, r: "voids", tip: "Money given back on returns", inv: true },
    { t: "Discount Amount", j: 6, k: "disc", f: money, r: "sales", tip: "Discounts given on closed orders", inv: true }];


  return (
    <div className="space-y-8">


      {/* the report cards: each number once, with its chart and its report (opens in a new window) */}
      <dl className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(c => {
          const data = series(c.k, c.k === "avg").map(p => ({ date: p.label, [perLabel]: p.value, ...(cmp ? { [cmpLabel]: p.previousValue } : {}) }));
          return (
            <Card key={c.t} className="flex flex-col sm:px-6 sm:py-8">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-base font-semibold text-gray-900 dark:text-gray-100" title={c.tip}>{c.t}</dt>
                <a href={"#" + rpt(c.r)} className="flex items-center gap-0.5 whitespace-nowrap text-[15px] font-normal text-[#1877f2] hover:underline dark:text-blue-400">View Report</a>
              </div>
              <dd className="mt-1 flex items-center gap-2"><span data-count className="whitespace-nowrap text-[28px] leading-10 font-normal text-gray-900 dark:text-gray-50">{c.f(cur[c.j])}</span>{cmp && <Change v={ch(c.j)} invert={c.inv} />}</dd>
              {cmp && <p className="truncate text-xs text-gray-500 dark:text-gray-400">from {c.f(old![c.j])} on {cmpLabel}</p>}
              <AreaChart className="mt-4 h-36" data={data} index="date" categories={cmp ? [cmpLabel, perLabel] : [perLabel]} colors={cmp ? ["gray", "blue"] : ["blue"]}
                valueFormatter={c.j === 0 ? fmtN : c.f} showLegend={false} showYAxis={false} showGridLines={false} tickGap={28} fill="none" dots connectNulls />
            </Card>); })}
      </dl>

      {/* Foodics, under the cards: Order Types, Hourly Sales, then the top products, payments and stores as pies */}
      <Breakdowns D={D} rpt={rpt} stores={stores} />
    </div>
  );
}

const PIE: AvailableChartColorsKeys[] = ["blue", "amber", "violet", "cyan", "lime"];
const h12 = (h: number) => (h % 12 || 12) + " " + (h < 12 ? "AM" : "PM");
function Breakdowns({ D, rpt, stores }: { D: any; rpt: (r: string) => string; stores: Row[] }) {
  if (!D) return null;
  const types = (D.types || []).map((t: any) => ({ k: TYPE_LBL[t.k] || "Other", Orders: +t.n || 0 })).filter((t: any) => t.Orders);
  const byH: Record<number, number> = {}; (D.hours || []).forEach((x: any) => { byH[+x.h] = (byH[+x.h] || 0) + (+x.net || 0); });
  const hours = Array.from({ length: 24 }, (_, h) => ({ h: h12(h), "Net Sales": +(byH[h] || 0).toFixed(2) }));
  const top = (l: { name: string; v: number }[]) => l.filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 5);
  const prods = top((D.products || []).map((p: any) => ({ name: String(p.name), v: +p.v || 0 })));
  const pays = top((D.payMethods || []).map((p: any) => ({ name: String(p.k || "Other").replace(/^./, c => c.toUpperCase()), v: +p.v || 0 })));
  const brs = top((D.branches || []).map((b: any) => ({ name: String(stores.find(x => x.id === b.id)?.name || "Store"), v: +b.net || 0 })));
  const head = (t: string, r?: string) => <div className="mb-4 flex items-start justify-between gap-3"><h3 className="text-base font-semibold text-gray-900 dark:text-gray-50">{t}</h3>
    {r && <a href={"#" + rpt(r)} className="shrink-0 text-[15px] text-[#1877f2] hover:underline">View Report</a>}</div>;
  const pie = (t: string, l: { name: string; v: number }[], r?: string) => <Card className="flex flex-col">{head(t, r)}
    {!l.length ? <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">No data to display</p>
      : <div className="flex items-center gap-4"><DonutChart variant="pie" className="size-32 shrink-0" data={l} category="name" value="v" colors={PIE} valueFormatter={money} />
        <ul className="min-w-0 space-y-1.5 text-sm text-gray-900 dark:text-gray-50">{l.map((x, i) => <li key={x.name} className="flex items-center gap-2"><span className={cx("size-3 shrink-0 rounded-sm", chartColors[PIE[i]].bg)} aria-hidden="true" /><span className="truncate">{x.name}</span></li>)}</ul></div>}</Card>;
  return <>
    <Card>{head("Order Types", "sales")}
      {!types.length ? <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">No data to display</p>
        : <BarChart className="h-56" data={types} index="k" categories={["Orders"]} colors={["violet"]} showLegend={false} valueFormatter={v => Math.round(v).toLocaleString()} />}</Card>
    <Card>{head("Hourly Sales")}
      <BarChart className="h-64" data={hours} index="h" categories={["Net Sales"]} colors={["violet"]} showLegend={false} valueFormatter={money} tickGap={6} /></Card>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {pie("Top Items by Net Sales", prods, "sales")}{pie("Top Payments", pays, "payments")}{pie("Top Stores by Net Sales", brs, "sales")}
    </div>
  </>;
}
