// A preview (Summary → card looks): Tremor report cards fed by the same sales summary, to choose which ones the
// Summary page shows. Each look is labelled A, B, C… and uses the last 7 business days (or today for hourly ones).
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Card } from "@/portal/dashboard/src/components/Card";
import { ProgressBar } from "@/portal/dashboard/src/components/ProgressBar";
import { ProgressCircle } from "@/portal/dashboard/src/components/ProgressCircle";
import { AreaChart } from "@/portal/insights/src/components/AreaChart";
import { BarChart } from "@/portal/insights/src/components/BarChart";
import { BarList } from "@/portal/insights/src/components/BarList";
import { CategoryBar } from "@/portal/insights/src/components/CategoryBar";
import { ComboChart } from "@/portal/planner/src/components/ComboChart";
import { getBadgeType } from "@/portal/dashboard/src/components/ui/overview/DashboardChartCard";
import { TYPE_LBL } from "@/skwyd/pages/orders-lib";
import { addDay, bizToday } from "@/skwyd/ui/date-lib";
import { count, cutFor, daysBetween, money, useBiz, useSummary } from "../lib";

const Look = ({ k, name, note, children }: { k: string; name: string; note: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <div className="flex items-baseline gap-2"><span className="flex size-6 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white dark:bg-blue-500">{k}</span>
      <h2 className="font-semibold text-gray-900 dark:text-gray-50">{name}</h2></div>
    <p className="text-sm text-gray-500">{note}</p>
    {children}
  </section>);
const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
const lbl = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

export default function SummaryCards() {
  const { ready, co, tz, stores } = useBiz(), cut = cutFor(stores, co), today = bizToday(cut, tz);
  const t = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  const from = addDay(t, -6), pFrom = addDay(t, -13), pTo = addDay(t, -7);
  const W = useSummary(from, t, null, tz, cut, ready).data, P = useSummary(pFrom, pTo, null, tz, cut, ready).data, D = useSummary(t, t, null, tz, cut, ready).data;
  if (!W) return <p className="text-sm text-gray-500">Loading the sample figures…</p>;
  const days = daysBetween(from, t).map(d => { const x: any = W.days.find(y => String(y.d).slice(0, 10) === d) || {}; return { date: lbl(d), "Net sales": +x.net || 0, Orders: +x.n || 0, Discounts: +x.disc || 0 }; });
  const hours = Array.from({ length: 24 }, (_, h) => { const x: any = D?.hours.find(y => +y.h === h) || {}; return { hour: `${String(h).padStart(2, "0")}:00`, "Net sales": +x.net || 0, Orders: +x.n || 0 }; });
  const ch = (a: number, b: number) => (b ? ((a - b) / Math.abs(b)) * 100 : 0);
  const kpis: [string, number, number, (n: number) => string][] = [["Net sales", +W.net || 0, +(P?.net || 0), money], ["Orders", +W.orders || 0, +(P?.orders || 0), count],
    ["Average order", +W.orders ? +W.net / +W.orders : 0, P && +P.orders ? +P.net / +P.orders : 0, money], ["Discounts", +W.discount || 0, +(P?.discount || 0), money]];
  const types = W.types.filter(x => +x.net > 0).sort((a, b) => +b.net - +a.net), tTot = types.reduce((a, x) => a + +x.net, 0);
  const sName = (id: string) => String(stores.find(s => s.id === id)?.name || "Store"), br = [...W.branches].sort((a, b) => +b.net - +a.net), bTot = br.reduce((a, x) => a + +x.net, 0);
  const pays = W.payMethods.filter(x => +x.v > 0), payTot = pays.reduce((a, x) => a + +x.v, 0);
  const colors = ["blue", "emerald", "violet", "amber", "cyan", "pink"] as const, dot = ["bg-blue-500", "bg-emerald-500", "bg-violet-500", "bg-amber-500", "bg-cyan-500", "bg-pink-500"];
  return (
    <div className="space-y-12">
      <div><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Summary card looks</h1>
        <p className="mt-1 text-sm text-gray-500">Tremor report cards with your last 7 business days ({lbl(from)} – {lbl(t)}), compared with the 7 days before. Pick the letters you want on the Summary page.</p></div>

      <Look k="A" name="KPI cards with change" note="The figure, the change against the period before, and the earlier figure.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{kpis.map(([l, v, p, f]) => (
          <Card key={l} className="p-4"><div className="flex items-center justify-between"><dt className="text-sm text-gray-500">{l}</dt>{p ? <Badge variant={getBadgeType(ch(v, p))}>{pct(ch(v, p))}</Badge> : null}</div>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{f(v)}</dd><p className="mt-1 text-xs text-gray-500">from {f(p)}</p></Card>))}</div>
      </Look>

      <Look k="B" name="KPI with area chart" note="One figure with its trend filled underneath.">
        <Card><p className="text-sm text-gray-500">Net sales</p><p className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(W.net)}</p>
          <AreaChart className="mt-4 h-40" data={days} index="date" categories={["Net sales"]} colors={["blue"]} showLegend={false} showYAxis={false} fill="gradient" valueFormatter={n => money(n)} /></Card>
      </Look>

      <Look k="C" name="Bar chart by hour" note="Today's net sales hour by hour: shows the rush hours.">
        <Card><p className="text-sm text-gray-500">Net sales by hour, today</p>
          <BarChart className="mt-4 h-48" data={hours} index="hour" categories={["Net sales"]} colors={["blue"]} showLegend={false} yAxisWidth={80} valueFormatter={n => money(n)} /></Card>
      </Look>

      <Look k="D" name="Sales and orders together" note="Net sales as bars and orders as a line, day by day.">
        <Card><p className="text-sm text-gray-500">Net sales and orders</p>
          <ComboChart className="mt-4 h-52" data={days} index="date" enableBiaxial barSeries={{ categories: ["Net sales"], colors: ["blue"], yAxisWidth: 80, valueFormatter: (n: number) => money(n) }} lineSeries={{ categories: ["Orders"], colors: ["amber"], valueFormatter: (n: number) => count(n) }} /></Card>
      </Look>

      <Look k="E" name="Category bar: sales by order type" note="One bar split by order type, with each part's share.">
        <Card><p className="text-sm text-gray-500">Net sales by order type</p><p className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(tTot)}</p>
          {types.length ? <><CategoryBar className="mt-4" values={types.map(x => Math.round((+x.net / tTot) * 100))} colors={types.map((_, i) => colors[i % colors.length])} showLabels={false} />
            <ul className="mt-4 space-y-2 text-sm">{types.map((x, i) => <li key={x.k} className="flex items-center justify-between"><span className="flex items-center gap-2"><span className={"size-2.5 rounded-sm " + dot[i % dot.length]} />{TYPE_LBL[x.k] || x.k}</span>
              <span className="tabular-nums text-gray-900 dark:text-gray-50">{money(x.net)} <span className="text-gray-500">({((+x.net / tTot) * 100).toFixed(0)}%)</span></span></li>)}</ul></> : <p className="mt-4 text-sm text-gray-500">No sales.</p>}</Card>
      </Look>

      <Look k="F" name="Progress bars: stores" note="Each store's share of net sales.">
        <Card><p className="text-sm text-gray-500">Stores by net sales</p>
          <ul className="mt-4 space-y-4">{br.map(x => <li key={x.id}><div className="flex justify-between text-sm"><span className="font-medium text-gray-900 dark:text-gray-50">{sName(x.id)}</span><span className="tabular-nums text-gray-700 dark:text-gray-300">{money(x.net)}</span></div>
            <ProgressBar className="mt-2" value={bTot ? (+x.net / bTot) * 100 : 0} label={bTot ? `${((+x.net / bTot) * 100).toFixed(0)}%` : ""} /></li>)}</ul></Card>
      </Look>

      <Look k="G" name="Progress circles: payment methods" note="How customers paid, as circles.">
        <Card><p className="text-sm text-gray-500">Payment methods</p>
          <div className="mt-4 flex flex-wrap gap-6">{pays.map((x, i) => (
            <div key={x.k} className="flex items-center gap-3"><ProgressCircle value={payTot ? (+x.v / payTot) * 100 : 0} radius={28} strokeWidth={6} variant={i % 2 ? "success" : "default"}><span className="text-xs font-medium text-gray-900 dark:text-gray-50">{payTot ? Math.round((+x.v / payTot) * 100) : 0}%</span></ProgressCircle>
              <div><p className="text-sm font-medium capitalize text-gray-900 dark:text-gray-50">{x.k}</p><p className="text-sm tabular-nums text-gray-500">{money(x.v)}</p></div></div>))}</div></Card>
      </Look>

      <Look k="H" name="Bar list: top items" note="The best sellers with their sales (what Breakdown uses today).">
        <Card><p className="text-sm text-gray-500">Top items by sales</p>
          <BarList className="mt-4" data={[...W.products].sort((a, b) => +b.v - +a.v).slice(0, 6).map(p => ({ name: p.name, value: +p.v || 0 }))} valueFormatter={n => money(n)} /></Card>
      </Look>
    </div>);
}
