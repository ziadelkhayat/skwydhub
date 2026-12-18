// Summary → Insights: Tremor report cards on the period's sales (the looks of the card preview): sales and orders over
// time, sales by hour, order types, stores, payment methods and top items.
import { Card } from "@/portal/dashboard/src/components/Card";
import { ProgressBar } from "@/portal/dashboard/src/components/ProgressBar";
import { ProgressCircle } from "@/portal/dashboard/src/components/ProgressCircle";
import { BarChart } from "@/portal/insights/src/components/BarChart";
import { BarList } from "@/portal/insights/src/components/BarList";
import { CategoryBar } from "@/portal/insights/src/components/CategoryBar";
import { ComboChart } from "@/portal/planner/src/components/ComboChart";
import { TYPE_LBL } from "@/skwyd/pages/orders-lib";
import { count, money, type Summary as S } from "../lib";

const COL = ["blue", "emerald", "violet", "amber", "cyan", "pink"] as const, DOT = ["bg-blue-500", "bg-emerald-500", "bg-violet-500", "bg-amber-500", "bg-cyan-500", "bg-pink-500"];
const Box = ({ title, children }: { title: string; children: React.ReactNode }) => <Card><h3 className="text-sm font-medium text-gray-900 dark:text-gray-50">{title}</h3>{children}</Card>;
const Empty = () => <p className="mt-4 text-sm text-gray-500">No sales in this period.</p>;

export function Insights({ S, labels, pts, oneDay, name }: { S: S; labels: string[]; pts: Record<string, number>[]; oneDay: boolean; name: (id: string) => string }) {
  const series = labels.map((l, i) => ({ when: l, "Net sales": +(pts[i]?.net || 0), Orders: +(pts[i]?.n || 0) }));
  const types = S.types.filter(x => +x.net > 0).sort((a, b) => +b.net - +a.net), tTot = types.reduce((a, x) => a + +x.net, 0);
  const br = [...S.branches].filter(x => +x.net > 0).sort((a, b) => +b.net - +a.net), bTot = br.reduce((a, x) => a + +x.net, 0);
  const pays = S.payMethods.filter(x => +x.v > 0).sort((a, b) => +b.v - +a.v), pTot = pays.reduce((a, x) => a + +x.v, 0);
  const top = [...S.products].sort((a, b) => +b.v - +a.v).slice(0, 8);
  const hours = Array.from({ length: 24 }, (_, h) => { const x: any = S.hours.find(y => +y.h === h) || {}; return { hour: `${String(h).padStart(2, "0")}:00`, "Net sales": +x.net || 0 }; });
  const share = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);
  return (
    <div className="space-y-6">
      {!oneDay && <Box title="Net sales and orders, day by day">
        <ComboChart className="mt-4 h-56" data={series} index="when" enableBiaxial barSeries={{ categories: ["Net sales"], colors: ["blue"], yAxisWidth: 96, valueFormatter: (n: number) => money(n) }} lineSeries={{ categories: ["Orders"], colors: ["amber"], valueFormatter: (n: number) => count(n) }} /></Box>}
      <Box title="Net sales by hour (busiest hours)">
        <BarChart className="mt-4 h-52" data={hours} index="hour" categories={["Net sales"]} colors={["blue"]} showLegend={false} yAxisWidth={80} valueFormatter={n => money(n)} /></Box>
      <Box title="Net sales by order type">
        {types.length ? <><p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(tTot)}</p>
          <CategoryBar className="mt-4" values={types.map(x => share(+x.net, tTot))} colors={types.map((_, i) => COL[i % COL.length])} showLabels={false} />
          <ul className="mt-4 space-y-2 text-sm">{types.map((x, i) => <li key={x.k} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><span className={"size-2.5 rounded-sm " + DOT[i % DOT.length]} />{TYPE_LBL[x.k] || x.k}</span>
            <span className="tabular-nums text-gray-900 dark:text-gray-50">{money(x.net)} <span className="text-gray-500">({share(+x.net, tTot)}%)</span></span></li>)}</ul></> : <Empty />}</Box>
      <Box title="Stores by net sales">
        {br.length ? <ul className="mt-4 space-y-4">{br.map(x => <li key={x.id}><div className="flex justify-between gap-3 text-sm"><span className="font-medium text-gray-900 dark:text-gray-50">{name(x.id)}</span><span className="tabular-nums text-gray-700 dark:text-gray-300">{money(x.net)}</span></div>
          <ProgressBar className="mt-2" value={share(+x.net, bTot)} label={share(+x.net, bTot) + "%"} /></li>)}</ul> : <Empty />}</Box>
      <Box title="Payment methods">
        {pays.length ? <div className="mt-4 flex flex-wrap gap-6">{pays.map((x, i) => (
          <div key={x.k} className="flex items-center gap-3"><ProgressCircle value={share(+x.v, pTot)} radius={28} strokeWidth={6} variant={i % 2 ? "success" : "default"}><span className="text-xs font-medium text-gray-900 dark:text-gray-50">{share(+x.v, pTot)}%</span></ProgressCircle>
            <div><p className="text-sm font-medium capitalize text-gray-900 dark:text-gray-50">{x.k}</p><p className="text-sm tabular-nums text-gray-500">{money(x.v)}</p></div></div>))}</div> : <Empty />}</Box>
      <Box title="Top items by sales">
        {top.length ? <BarList className="mt-4" data={top.map(p => ({ name: p.name, value: +p.v || 0 }))} valueFormatter={n => money(n)} /> : <Empty />}</Box>
    </div>);
}
