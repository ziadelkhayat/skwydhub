// Summary › General, built only from Tremor Raw. Every number appears once:
// 1. (comparing) a callout with the net sales of both periods
// 2. the report cards: Net Sales, Orders, Average Ticket, Net Payments, Returns, Discounts, each with its value, its change, a chart and View Report
// 3. the figures that have no chart: active orders, declined, voids, taxes, delivery fees
import { AreaChart } from "@/components/tremor/AreaChart";
import { Badge } from "@/components/tremor/Badge";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { ProgressBar } from "@/components/tremor/ProgressBar";
import { Tooltip } from "@/components/tremor/Tooltip";
import type { Row } from "@/lib/db";
import { money } from "@/lib/util";
import { RiArrowDownLine, RiArrowRightLine, RiArrowRightUpLine, RiArrowUpLine, RiInformationLine } from "@remixicon/react";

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
/** a label with an info icon that explains it */
const Info = ({ t, tip }: { t: string; tip: string }) => (
  <span className="flex items-center gap-1">{t}<Tooltip content={tip}><RiInformationLine className="size-4 shrink-0 text-gray-400" aria-label={tip} /></Tooltip></span>);

export function SummaryGeneral({ D, P, cur, old, ch, series, perLabel, cmpLabel, rpt }: GeneralProps) {
  const cmp = !!P && !!old;

  // the report cards: [title, index in cur, series key, format, report, explanation, lower is better]
  const cards: { t: string; j: number; k: string; f: (v: number) => string; r: string; tip: string; inv?: boolean }[] = [
    { t: "Net Sales", j: 1, k: "net", f: money, r: "sales", tip: "Sales after discounts and returns, without tax" },
    { t: "Orders", j: 0, k: "n", f: fmtN, r: "sales", tip: "Closed orders" },
    { t: "Average Ticket", j: 3, k: "avg", f: money, r: "sales", tip: "Net sales ÷ orders" },
    { t: "Net Payments", j: 2, k: "pay", f: money, r: "payments", tip: "Money collected, tax included, returns taken off" },
    { t: "Returns", j: 8, k: "ret", f: money, r: "voids", tip: "Money given back on returns", inv: true },
    { t: "Discounts", j: 6, k: "disc", f: money, r: "sales", tip: "Discounts given on closed orders", inv: true }];

  const counts: [string, string, number, string, boolean?][] = [
    ["Active orders", fmtN(cur[4]), 4, "Orders still open in this period"], ["Declined", fmtN(cur[5]), 5, "Web and call center orders the store declined", true],
    ["Voids", money(cur[9]), 9, "Voided orders and items", true], ["Taxes", money(cur[7]), 7, "Tax collected, returns taken off"], ["Delivery fees", money(+D.deliveryFees || 0), -1, "Delivery fees on closed orders"]];
  const up = cmp ? ch(1) : null, empty = !cur[0] && !cur[1], big = Math.max(cur[1], old?.[1] || 0) || 1;

  return (
    <div className="space-y-8">
      {!empty && up != null && old ? <Callout variant={Math.abs(up) < 0.0005 || up > 0 ? "success" : "warning"}
            title={Math.abs(up) < 0.0005 ? `Net sales unchanged against ${cmpLabel}` : `Net sales ${up > 0 ? "up" : "down"} ${Math.abs(up * 100).toFixed(1)}% against ${cmpLabel}`}>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center gap-3"><span className="w-40 shrink-0 truncate">{perLabel}</span><ProgressBar value={cur[1] / big * 100} variant={up >= 0 ? "success" : "warning"} /><span className="w-28 shrink-0 text-right tabular-nums">{money(cur[1])}</span></div>
              <div className="flex items-center gap-3"><span className="w-40 shrink-0 truncate">{cmpLabel}</span><ProgressBar value={old[1] / big * 100} variant="neutral" /><span className="w-28 shrink-0 text-right tabular-nums">{money(old[1])}</span></div>
            </div></Callout> : null}

      {/* the report cards: each number once, with its chart and its report (opens in a new window) */}
      <dl className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(c => {
          const data = series(c.k, c.k === "avg").map(p => ({ date: p.label, [perLabel]: p.value, ...(cmp ? { [cmpLabel]: p.previousValue } : {}) }));
          return (
            <Card key={c.t} className="flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-sm font-medium text-gray-500"><Info t={c.t} tip={c.tip} /></dt>
                <a href={location.pathname + location.search + "#" + rpt(c.r)} target="_blank" rel="noopener" className="flex items-center gap-0.5 whitespace-nowrap text-sm font-medium text-blue-600 hover:underline dark:text-blue-500">View Report<RiArrowRightUpLine className="size-4" aria-hidden="true" /></a>
              </div>
              <dd className="mt-1 flex items-center gap-2"><span data-count className="whitespace-nowrap text-2xl font-semibold text-gray-900 dark:text-gray-50">{c.f(cur[c.j])}</span>{cmp && <Change v={ch(c.j)} invert={c.inv} />}</dd>
              {cmp && <p className="truncate text-xs text-gray-500">from {c.f(old![c.j])} on {cmpLabel}</p>}
              <AreaChart className="mt-4 h-36" data={data} index="date" categories={cmp ? [cmpLabel, perLabel] : [perLabel]} colors={cmp ? ["gray", "blue"] : ["blue"]}
                valueFormatter={c.j === 0 ? fmtN : c.f} showLegend={false} showYAxis={false} showGridLines={false} tickGap={28} fill="gradient" connectNulls />
            </Card>); })}
      </dl>

      {/* the other figures of the period */}
      <Card>
        <dl className="grid grid-cols-2 gap-6 sm:grid-cols-5">
          {counts.map(([t, v, j, tip, inv]) => (
            <div key={t}>
              <dt className="text-xs text-gray-500"><Info t={t} tip={tip} /></dt>
              <dd className="mt-1 flex flex-wrap items-center gap-1.5"><span className="text-base font-semibold text-gray-900 dark:text-gray-50">{v}</span>{cmp && j >= 0 && <Change v={ch(j)} invert={inv} />}</dd>
            </div>))}
        </dl>
      </Card>
    </div>
  );
}
