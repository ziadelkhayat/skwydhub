// Summary › General, built only from Tremor Raw. Every number appears once:
// the Foodics Console dashboard cards: Orders, Net Sales, Net Payments, Return Amount, Discount Amount — each with its value,
// its change when comparing, a line chart with a dot on every point, and View Report
import { AreaChart } from "@/components/tremor/AreaChart";
import { Badge } from "@/components/tremor/Badge";
import { Card } from "@/components/tremor/Card";
import type { Row } from "@/lib/db";
import { money } from "@/lib/util";
import { MdArrowDownward, MdArrowForward, MdArrowUpward, MdNorthEast } from "react-icons/md";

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
  const flat = Math.abs(v) < 0.0005, good = invert ? v <= 0 : v >= 0, Icon = flat ? MdArrowForward : v > 0 ? MdArrowUpward : MdArrowDownward;
  return <Badge variant={flat ? "neutral" : good ? "success" : "error"} className="gap-0.5 px-1.5"><Icon className="size-3.5" aria-hidden="true" />{(Math.abs(v) * 100).toFixed(1)}%</Badge>;
}
export function SummaryGeneral({ P, cur, old, ch, series, perLabel, cmpLabel, rpt }: GeneralProps) {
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
                <a href={"#" + rpt(c.r)} className="flex items-center gap-0.5 whitespace-nowrap text-[15px] font-normal text-[#1877f2] hover:underline dark:text-blue-400">View Report<MdNorthEast className="size-4" aria-hidden="true" /></a>
              </div>
              <dd className="mt-1 flex items-center gap-2"><span data-count className="whitespace-nowrap text-[28px] leading-10 font-normal text-gray-900 dark:text-gray-50">{c.f(cur[c.j])}</span>{cmp && <Change v={ch(c.j)} invert={c.inv} />}</dd>
              {cmp && <p className="truncate text-xs text-gray-500 dark:text-gray-400">from {c.f(old![c.j])} on {cmpLabel}</p>}
              <AreaChart className="mt-4 h-36" data={data} index="date" categories={cmp ? [cmpLabel, perLabel] : [perLabel]} colors={cmp ? ["gray", "blue"] : ["blue"]}
                valueFormatter={c.j === 0 ? fmtN : c.f} showLegend={false} showYAxis={false} showGridLines={false} tickGap={28} fill="none" dots connectNulls />
            </Card>); })}
      </dl>

    </div>
  );
}
