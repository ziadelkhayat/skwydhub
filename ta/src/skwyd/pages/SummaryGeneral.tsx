// Summary › General, built only from Tremor Raw. Every number appears once:
// 1. (comparing) a callout with the net sales of both periods
// 2. the report cards: Orders, Net Sales, Net Payments, Average Ticket, Charges, Discounts, Voids, Returns, each with its value, its change, a chart and View Report
import { AreaChart } from "@/components/tremor/AreaChart";
import { Badge } from "@/components/tremor/Badge";
import { pageHref } from "@/lib/route";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { ProgressBar } from "@/components/tremor/ProgressBar";
import { Tooltip } from "@/components/tremor/Tooltip";
import type { Row } from "@/lib/db";
import { money } from "@/lib/util";
import { t as tr } from "@/lib/i18n";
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
  return <Badge variant={flat ? "neutral" : good ? "success" : "error"} className="gap-0.5 px-1.5"><Icon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />{(Math.abs(v) * 100).toFixed(1)}%</Badge>;
}
/** a label with an info icon that explains it */
const Info = ({ t, tip }: { t: string; tip: string }) => (
  <span className="flex items-center gap-1">{t}<Tooltip content={tip}><RiInformationLine className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-label={tip} /></Tooltip></span>);

export function SummaryGeneral({ P, cur, old, ch, series, perLabel, cmpLabel, rpt }: GeneralProps) {
  const cmp = !!P && !!old;

  // the report cards: [title, index in cur, series key, format, report, explanation, lower is better]
  const cards: { t: string; j: number; k: string; f: (v: number) => string; r: string; tip: string; inv?: boolean }[] = [
    { t: tr("Orders"), j: 0, k: "n", f: fmtN, r: "sales", tip: tr("Closed orders") },
    { t: tr("Net Sales"), j: 1, k: "net", f: money, r: "sales", tip: tr("Sales after discounts and returns, without tax") },
    { t: tr("Net Payments"), j: 2, k: "pay", f: money, r: "payments", tip: tr("Money collected, tax included, returns taken off") },
    { t: tr("Average Ticket"), j: 3, k: "avg", f: money, r: "sales", tip: tr("Net sales ÷ orders") },
    { t: tr("Charges Amount"), j: 10, k: "chg", f: money, r: "sales", tip: tr("Charges (service, delivery…) on closed orders") },
    { t: tr("Discount Amount"), j: 6, k: "disc", f: money, r: "sales", tip: tr("Discounts given on closed orders"), inv: true },
    { t: tr("Void Amount"), j: 9, k: "void", f: money, r: "voids", tip: tr("Voided orders and voided items"), inv: true },
    { t: tr("Return Amount"), j: 8, k: "ret", f: money, r: "voids", tip: tr("Money given back on returns"), inv: true }];

  const up = cmp ? ch(1) : null, empty = !cur[0] && !cur[1], big = Math.max(cur[1], old?.[1] || 0) || 1;

  return (
    <div className="space-y-8">
      {!empty && up != null && old ? <Callout variant={Math.abs(up) < 0.0005 || up > 0 ? "success" : "warning"}
            title={Math.abs(up) < 0.0005 ? tr("Net sales unchanged against {period}", { period: cmpLabel }) : tr(up > 0 ? "Net sales up {pct}% against {period}" : "Net sales down {pct}% against {period}", { pct: Math.abs(up * 100).toFixed(1), period: cmpLabel })}>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center gap-3"><span className="w-40 shrink-0 truncate">{perLabel}</span><ProgressBar value={cur[1] / big * 100} variant={up >= 0 ? "success" : "warning"} /><span className="w-28 shrink-0 text-end tabular-nums">{money(cur[1])}</span></div>
              <div className="flex items-center gap-3"><span className="w-40 shrink-0 truncate">{cmpLabel}</span><ProgressBar value={old[1] / big * 100} variant="neutral" /><span className="w-28 shrink-0 text-end tabular-nums">{money(old[1])}</span></div>
            </div></Callout> : null}

      {/* the report cards: each number once, with its chart and its report (opens in a new window) */}
      <dl className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {cards.map(c => {
          const data = series(c.k, c.k === "avg").map(p => ({ date: p.label, [perLabel]: p.value, ...(cmp ? { [cmpLabel]: p.previousValue } : {}) }));
          return (
            <Card key={c.t} className="flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-sm font-medium text-gray-500 dark:text-gray-400"><Info t={c.t} tip={c.tip} /></dt>
                <a href={pageHref(rpt(c.r))} target="_blank" rel="noopener" className="flex items-center gap-0.5 whitespace-nowrap text-sm font-medium text-blue-600 hover:underline dark:text-blue-500">{tr("View Report")}<RiArrowRightUpLine className="size-4 rtl:-scale-x-100" aria-hidden="true" /></a>
              </div>
              <dd className="mt-1 flex items-center gap-2"><span data-count className="whitespace-nowrap text-2xl font-semibold text-gray-900 dark:text-gray-50">{c.f(cur[c.j])}</span>{cmp && <Change v={ch(c.j)} invert={c.inv} />}</dd>
              {cmp && <p className="truncate text-xs text-gray-500 dark:text-gray-400">{tr("from {value} on {period}", { value: c.f(old![c.j]), period: cmpLabel })}</p>}
              <AreaChart className="mt-4 h-36" data={data} index="date" categories={cmp ? [cmpLabel, perLabel] : [perLabel]} colors={cmp ? ["gray", "blue"] : ["blue"]}
                valueFormatter={c.j === 0 ? fmtN : c.f} showLegend={false} showYAxis={false} showGridLines={false} tickGap={28} fill="gradient" connectNulls />
            </Card>); })}
      </dl>

    </div>
  );
}
