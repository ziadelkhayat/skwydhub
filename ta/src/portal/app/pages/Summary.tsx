// Summary: the Tremor Dashboard template's Overview, fed by the business's sales (rpc skwyd_dashboard).
// Each card shows a figure for the picked business day, its change against the comparison day and its hours as a line.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { sb } from "@/lib/supabase";
import { useCol } from "@/lib/db";
import { TabNavigation, TabNavigationLink } from "@/portal/dashboard/src/components/TabNavigation";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/dashboard/src/components/Table";
import { camel } from "@/skwyd/pages/orders-lib";
import { addDay, dayStart } from "@/skwyd/ui/date-lib";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { PeriodPick } from "../ui/PeriodPick";
import { periodOf, shift, type Unit } from "../ui/period-lib";
import { useBrandStore } from "../ui/BrandStore";
import { getBadgeType } from "@/portal/dashboard/src/components/ui/overview/DashboardChartCard";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Card } from "@/portal/dashboard/src/components/Card";
import { LineChart } from "@/portal/dashboard/src/components/LineChart";
import { Link } from "react-router";
import { Insights } from "./summary-insights";
import { FilterPanel } from "../ui/FilterPanel";
import { BarList } from "@/portal/insights/src/components/BarList";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { bizToday } from "@/skwyd/ui/date-lib";
import { count, cutFor, daysBetween, iso, money, useBiz, useSummary, type Summary as S } from "../lib";

type Metric = { title: string; type: "currency" | "unit"; of: (s: S) => number; at?: (p: Record<string, number>) => number; to: string; /** a line under the figure */ sub?: (s: any) => string };
const METRICS: Metric[] = [
  { title: "Orders", type: "unit", of: s => +s.orders || 0, at: p => +p.n || 0, to: "/orders" },
  { title: "Net Sales", type: "currency", of: s => +s.net || 0, at: p => +p.net || 0, to: "/reports/sales-reports/sales" },
  { title: "Taxes", type: "currency", of: s => +s.tax || 0, at: p => +p.tax || 0, to: "/reports/business-reports/taxes" },
  { title: "Net Payments", type: "currency", of: s => +s.payments || 0, at: p => +p.pay || 0, to: "/reports/sales-reports/payments" },
  { title: "Average Check", type: "currency", of: s => (+s.orders ? (+s.net || 0) / +s.orders : 0), at: p => (+p.n ? (+p.net || 0) / +p.n : 0), to: "/reports/sales-reports/sales" },
  { title: "Active Orders", type: "unit", of: s => +s.open || 0, at: p => +p.act || 0, to: "/orders", sub: s => s.activeTotal == null ? "" : "Total " + money(s.activeTotal) },
  { title: "Charges", type: "currency", of: s => +(s as any).charges || 0, at: p => +p.chg || 0, to: "/reports/sales-reports/sales" },
  { title: "Discounts", type: "currency", of: s => +s.discount || 0, at: p => +p.disc || 0, to: "/reports/sales-reports/discounts" },
  { title: "Return Amount", type: "currency", of: s => +s.refunds?.v || 0, at: p => +p.ret || 0, to: "/reports/business-reports/voids" },
  { title: "Voids", type: "currency", of: s => (+s.voids?.v || 0) + (+(s as any).voidItems || 0), at: p => +p.vd || 0, to: "/reports/business-reports/voids" },
];
const VIEWS: [string, string][] = [["general", "General"], ["stores", "Stores"], ["inventory", "Inventory"], ["callcenter", "Call center"], ["kitchen", "Kitchen"]];
const fmt = (m: Metric, v: number) => m.type === "currency" ? money(v) : count(v);
const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
const label = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });

export default function Summary() {
  const { ready, co, tz, stores } = useBiz();
  const BS = useBrandStore(), ids = BS.storeIds;
  const cut = cutFor(stores, co, ids);
  const today = bizToday(cut, tz);
  const [sp, setSp] = useSearchParams(), view = VIEWS.some(v => v[0] === sp.get("tab")) ? String(sp.get("tab")) : "general";
  const [unit, setUnit] = useState<Unit>("day"), [day, setDay] = useState<Date>(() => today);
  const [compare, setCompare] = useState(false), [cday, setCday] = useState<Date | null>(null);   // null: the period before
  const [a, b] = periodOf(unit, day), cAt = cday || shift(unit, day, -1), [ca, cb] = periodOf(unit, cAt);
  const from = iso(a), to = iso(b);
  const cmp: [string, string] | null = compare ? [iso(ca), iso(cb)] : null;
  const cur = useSummary(from, to, ids, tz, cut, ready);
  const old = useSummary(cmp?.[0] || null, cmp?.[1] || null, ids, tz, cut, ready);
  const oneDay = from === to;
  const chA = useCharges(from, to, ids, tz, cut, ready), chB = useCharges(cmp?.[0] || "", cmp?.[1] || "", ids, tz, cut, ready && !!cmp);
  const chg = { cur: chA, old: chB };
  const actA = useOpenTotal(from, to, ids, tz, cut, ready), actB = useOpenTotal(cmp?.[0] || "", cmp?.[1] || "", ids, tz, cut, ready && !!cmp);

  // tax, charges, voids and active orders per hour / day (the summary has no points for them), from the orders
  const xA = useOrderPts(from, to, ids, tz, cut, ready), xB = useOrderPts(cmp?.[0] || "", cmp?.[1] || "", ids, tz, cut, ready && !!cmp);

  // one point per day (per hour when one day is picked), the comparison lined up by position
  const series = useMemo(() => {
    if (!cur.data || !from || !to) return null;
    const pts = (s: S | null, x: Map<string, Record<string, number>> | null, keys: (string | number)[], hours: boolean) => keys.map(k => ({
      ...((hours ? s?.hours?.find(y => +y.h === k) : s?.days?.find(y => String(y.d).slice(0, 10) === k)) as Record<string, number> | undefined || {}), ...(x?.get(String(k)) || {}) }));
    if (oneDay) { const H = Array.from({ length: 24 }, (_, h) => h); return { labels: H.map(h => `${String(h).padStart(2, "0")}:00`), a: pts(cur.data, xA, H, true), b: pts(old.data, xB, H, true) }; }
    const A = daysBetween(from, to), B = cmp ? daysBetween(cmp[0], cmp[1]) : [];
    return { labels: A.map(label), a: pts(cur.data, xA, A, false), b: pts(old.data, xB, B, false) };
  }, [cur.data, old.data, xA, xB, from, to, oneDay, cmp?.[0], cmp?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const S0 = cur.data;
  const storeName = (id: string) => String(stores.find(s => String(s.id) === String(id))?.name || "Store");

  return (
    <>
      <section aria-labelledby="summary-title">
        <h1 id="summary-title" className="scroll-mt-10 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Summary</h1>
        <TabNavigation className="mt-4">{VIEWS.map(([k, l]) => <TabNavigationLink key={k} asChild active={view === k}><button type="button" onClick={() => setSp(p => { const n = new URLSearchParams(p); n.set("tab", k); return n; }, { replace: true })}>{l}</button></TabNavigationLink>)}</TabNavigation>
        <div className="sticky top-0 z-20 flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white py-4 dark:border-gray-800 dark:bg-gray-950">
          <Tabs value={unit} onValueChange={v => { setUnit(v as Unit); setCday(null); }}>
            <TabsList variant="solid">{([["day", "Day"], ["week", "Week"], ["month", "Month"]] as [Unit, string][]).map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList>
          </Tabs>
          <div className="w-full sm:w-60"><PeriodPick unit={unit} value={day} max={today} label={unit === "day" ? "Business day" : unit === "week" ? "Week" : "Month"} onChange={d => { setDay(d); setCday(null); }} /></div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Switch checked={compare} onCheckedChange={setCompare} />Compare</label>
          {compare && <div className="w-full sm:w-60"><PeriodPick unit={unit} value={cAt} max={today} label="Compare with" onChange={setCday} /></div>}
          <FilterPanel bs={BS} always values={{}} onApply={() => {}} fields={[]} />
        </div>
        {cur.error && <p className="mt-6 text-sm text-red-600 dark:text-red-500">{cur.error}</p>}
        {view === "general" && <dl className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {METRICS.map(m => {
            const C0 = S0 ? { ...S0, charges: chg.cur, activeTotal: actA } : null, C1 = old.data ? { ...old.data, charges: chg.old, activeTotal: actB } : null;
            const v = C0 ? m.of(C0 as S) : 0, pv = C1 ? m.of(C1 as S) : 0, ev = pv ? ((v - pv) / Math.abs(pv)) * 100 : 0;
            const data = series && m.at ? series.labels.map((l, i) => ({ date: l, [m.title]: m.at!(series.a[i]), ...(cmp ? { Previous: m.at!(series.b[i] || {}) } : {}) })) : [];
            return (
              <Card key={m.title} className={cx("p-4 transition", !S0 && "animate-pulse")}>
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex min-w-0 items-center gap-2 whitespace-nowrap text-sm font-semibold text-gray-900 dark:text-gray-50"><span className="truncate">{m.title}</span>{cmp && S0 && <Badge variant={getBadgeType(ev)}>{pct(ev)}</Badge>}</dt>
                  <Link to={m.to} className="shrink-0 text-xs text-blue-600 sm:text-sm hover:underline dark:text-blue-500">View report</Link>
                </div>
                <dd className="mt-2 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{S0 && (m.title !== "Charges" || chg.cur != null) ? fmt(m, v) : "—"}</dd>
                {/* every card keeps the line under the figure, so they all line up */}
                <p className="min-h-5 text-sm text-gray-500">{m.sub && C0 ? m.sub(C0) : ""}</p>
                {cmp && C1 && <p className="text-sm text-gray-500">from {fmt(m, pv)}</p>}
                {data.length > 0 && <LineChart className="mt-4 h-24" data={data} index="date" colors={["blue", "gray"]} startEndOnly valueFormatter={x => fmt(m, x as number)}
                  showYAxis={false} showLegend={false} categories={cmp ? [m.title, "Previous"] : [m.title]} autoMinValue />}
              </Card>
            );
          })}
        </dl>}
        {view === "stores" && <StoresView cur={S0} old={cmp ? old.data : null} name={storeName} />}
        {view === "inventory" && <InventoryView from={from} to={to} ids={ids} />}
        {(view === "callcenter" || view === "kitchen") && <OrdersView kind={view} from={from} to={to} ids={ids} tz={tz} cut={cut} ready={ready} name={storeName} />}
      </section>

      {view === "general" && S0 && <section aria-labelledby="insights" className="mt-12 space-y-6">
        <h2 id="insights" className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Insights</h2>
        <Insights S={S0} labels={series?.labels || []} pts={series?.a || []} oneDay={oneDay} name={storeName} />
      </section>}
    </>
  );
}

const Kpis = ({ items }: { items: [string, string][] }) => (
  <dl className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">{items.map(([l, v]) => (
    <Card key={l} className="p-4"><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</dd></Card>))}</dl>);
const Bars = ({ title, rows, f }: { title: string; rows: { name: string; value: number }[]; f: (n: number) => string }) => (
  <Card><h3 className="text-sm font-medium text-gray-900 dark:text-gray-50">{title}</h3>
    {rows.length ? <BarList className="mt-4" data={rows.filter(r => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 8)} valueFormatter={n => f(n)} /> : <p className="mt-4 text-sm text-gray-500">Nothing in this period.</p>}</Card>);

/** Stores: each store's orders and net sales, with its share and the change against the comparison period */
function StoresView({ cur, old, name }: { cur: S | null; old: S | null; name: (id: string) => string }) {
  if (!cur) return <p className="mt-8 text-sm text-gray-500">Loading…</p>;
  const total = cur.branches.reduce((a, b) => a + (+b.net || 0), 0), rows = [...cur.branches].sort((a, b) => (+b.net || 0) - (+a.net || 0));
  return (
    <div className="mt-8 space-y-6">
      {!rows.length ? <p className="text-sm text-gray-500">No sales in this period.</p> : <div className="overflow-x-auto"><Table><TableHead><TableRow>
        <TableHeaderCell>Store</TableHeaderCell><TableHeaderCell className="text-right">Orders</TableHeaderCell><TableHeaderCell className="text-right">Net sales</TableHeaderCell><TableHeaderCell className="text-right">Average order</TableHeaderCell><TableHeaderCell className="text-right">Share</TableHeaderCell>{old && <TableHeaderCell className="text-right">Change</TableHeaderCell>}</TableRow></TableHead>
        <TableBody>{rows.map(b => { const o = old?.branches.find(x => x.id === b.id), ch = o && +o.net ? ((+b.net - +o.net) / Math.abs(+o.net)) * 100 : null; return (
          <TableRow key={b.id}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{name(b.id)}</TableCell><TableCell className="text-right tabular-nums">{count(b.n)}</TableCell><TableCell className="text-right tabular-nums">{money(b.net)}</TableCell>
            <TableCell className="text-right tabular-nums">{money(+b.n ? +b.net / +b.n : 0)}</TableCell><TableCell className="text-right tabular-nums">{total ? ((+b.net / total) * 100).toFixed(1) + "%" : "—"}</TableCell>
            {old && <TableCell className="text-right">{ch == null ? "—" : <Badge variant={getBadgeType(ch)}>{pct(ch)}</Badge>}</TableCell>}</TableRow>); })}</TableBody></Table></div>}
      <Bars title="Net sales by store" rows={rows.map(b => ({ name: name(b.id), value: +b.net || 0 }))} f={money} />
    </div>);
}

/** Inventory: the period's submitted inventory transactions (by business date) at the picked stores */
function InventoryView({ from, to, ids }: { from: string; to: string; ids: string[] | null }) {
  const docs = useCol("inv_docs"), sups = useCol("suppliers") || [], items = useCol("inv_items") || [];
  if (!docs) return <p className="mt-8 text-sm text-gray-500">Loading…</p>;
  const at = (d: any) => !ids || ids.includes(d.locationId) || ids.includes(d.destId);
  const L = docs.filter(d => !d.deleted && d.status === "closed" && String(d.businessDate || "").slice(0, 10) >= from && String(d.businessDate || "").slice(0, 10) <= to && at(d));
  const cost = (d: any) => (d.items || []).reduce((t: number, l: any) => t + (+l.qty || 0) * (+l.cost || 0), 0);
  const unitCost = (l: any) => +l.cost || +(items.find(i => i.id === l.itemId)?.cost) || 0;
  const pur = L.filter(d => d.kind === "purchase" && d.reason !== "po"), waste = L.filter(d => d.kind === "quantity" && d.direction !== "add");
  const wasteV = waste.reduce((t, d) => t + (d.items || []).reduce((a: number, l: any) => a + (+l.qty || 0) * unitCost(l), 0), 0);
  const pending = docs.filter(d => !d.deleted && d.status === "pending" && at(d)).length;
  const bySup = new Map<string, number>(); pur.forEach(d => { const n = String(sups.find(x => x.id === d.supplierId)?.name || "No supplier"); bySup.set(n, (bySup.get(n) || 0) + cost(d)); });
  const byReason = new Map<string, number>(); waste.forEach(d => { const n = String(d.reason || "Other"); byReason.set(n, (byReason.get(n) || 0) + 1); });
  return (
    <div className="space-y-6">
      <Kpis items={[["Purchases received", count(pur.length)], ["Purchase cost", money(pur.reduce((t, d) => t + cost(d), 0))], ["Transfers", count(L.filter(d => d.kind === "transfer").length)], ["Production", count(L.filter(d => d.kind === "production").length)],
        ["Waste adjustments", count(waste.length)], ["Waste cost", money(wasteV)], ["Counts", count(L.filter(d => d.kind === "spot" && d.reason === "count").length)], ["Waiting for approval", count(pending)]]} />
      <div className="grid grid-cols-1 gap-6">
        <Bars title="Purchases by supplier" rows={[...bySup].map(([name, value]) => ({ name, value }))} f={money} />
        <Bars title="Waste by reason" rows={[...byReason].map(([name, value]) => ({ name, value }))} f={count} />
      </div>
    </div>);
}

/** the period's orders (opened in its business days) for the call center and kitchen views */
function useOrdersIn(from: string, to: string, ids: string[] | null, tz: string, cut: number, ready: boolean) {
  const key = ready ? JSON.stringify([from, to, ids, tz, cut]) : "";
  const [res, setRes] = useState<{ key: string; rows: any[] | null; err: string }>({ key: "", rows: null, err: "" });
  useEffect(() => { if (!key) return; let off = false;
    void (async () => { try {
      const A = dayStart(from, tz, cut).toISOString(), B = dayStart(addDay(to, 1), tz, cut).toISOString(), out: any[] = [];
      for (let i = 0; i < 20; i++) { let q: any = sb.from("orders").select("id,status,channel,source,type,agent,branch_id,total,tax,created_at,accepted_at,done_at").gte("created_at", A).lt("created_at", B).order("created_at").range(i * 1000, i * 1000 + 999);
        if (ids) q = q.in("branch_id", ids.length ? ids : ["-"]);
        const { data, error } = await q; if (error) throw error; out.push(...(data || [])); if ((data || []).length < 1000) break; }
      if (!off) setRes({ key, rows: out.map(camel), err: "" });
    } catch (e: any) { if (!off) setRes({ key, rows: [], err: e?.message || "Couldn't load the orders." }); } })();
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return res.key === key ? res : { rows: null, err: "" };
}

const SALE = (o: any) => !["void", "declined", "draft", "refund", "cancelled"].includes(String(o.status));
function OrdersView({ kind, from, to, ids, tz, cut, ready, name }: { kind: string; from: string; to: string; ids: string[] | null; tz: string; cut: number; ready: boolean; name: (id: string) => string }) {
  const { rows, err } = useOrdersIn(from, to, ids, tz, cut, ready);
  if (err) return <p className="mt-8 text-sm text-red-600 dark:text-red-500">{err}</p>;
  if (!rows) return <p className="mt-8 text-sm text-gray-500">Loading…</p>;
  const mins = (a: string, b: string) => (+new Date(a) - +new Date(b)) / 60000, avg = (l: number[]) => l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1) + " min" : "—";
  const net = (o: any) => (+o.total || 0) - (+o.tax || 0);
  if (kind === "callcenter") {
    const cc = rows.filter(o => o.channel && o.channel !== "pos"), sold = cc.filter(SALE), dec = cc.filter(o => o.status === "declined");
    const by = (f: (o: any) => string) => { const m = new Map<string, number>(); sold.forEach(o => m.set(f(o), (m.get(f(o)) || 0) + net(o))); return [...m].map(([n, value]) => ({ name: n, value })); };
    const acc = cc.filter(o => o.acceptedAt).map(o => mins(o.acceptedAt, o.createdAt));
    return (
      <div className="space-y-6">
        <Kpis items={[["Orders", count(sold.length)], ["Net sales", money(sold.reduce((t, o) => t + net(o), 0))], ["Average order", money(sold.length ? sold.reduce((t, o) => t + net(o), 0) / sold.length : 0)], ["Declined", count(dec.length)],
          ["Average time to accept", avg(acc)], ["Delivery", count(sold.filter(o => o.type === "delivery").length)], ["Pickup", count(sold.filter(o => o.type === "pickup" || o.type === "takeaway").length)], ["Web and app", count(sold.filter(o => o.channel !== "callcenter").length)]]} />
        <div className="grid grid-cols-1 gap-6">
          <Bars title="Net sales by agent" rows={by(o => String(o.agent || (o.channel === "callcenter" ? "No agent" : "Web and app")))} f={money} />
          <Bars title="Net sales by source" rows={by(o => o.source ? String(o.source) : o.channel === "callcenter" ? "Call center" : o.channel === "web" ? "Web" : String(o.channel || "—").replace(/^./, c => c.toUpperCase()))} f={money} />
          <Bars title="Net sales by store" rows={by(o => name(o.branchId))} f={money} />
        </div>
      </div>);
  }
  const done = rows.filter(o => SALE(o) && o.doneAt), prep = done.map(o => mins(o.doneAt, o.acceptedAt || o.createdAt)), total = done.map(o => mins(o.doneAt, o.createdAt));
  const m = new Map<string, number[]>(); done.forEach(o => { const k = name(o.branchId); m.set(k, [...(m.get(k) || []), mins(o.doneAt, o.acceptedAt || o.createdAt)]); });
  return (
    <div className="space-y-6">
      <Kpis items={[["Orders made", count(done.length)], ["Average prep time", avg(prep)], ["Average time to done", avg(total)], ["Over 45 minutes", count(total.filter(x => x > 45).length)]]} />
      {!done.length ? <p className="text-sm text-gray-500">No orders were bumped on a kitchen screen in this period.</p>
        : <Bars title="Average prep minutes by store" rows={[...m].map(([n, l]) => ({ name: n, value: +(l.reduce((a, b) => a + b, 0) / l.length).toFixed(1) }))} f={n => n.toFixed(1) + " min"} />}
    </div>);
}

/** the period's charges (service, delivery…) on closed sales, from the orders: the summary doesn't add them up */
function useCharges(from: string, to: string, ids: string[] | null, tz: string, cut: number, on: boolean) {
  const key = on && from ? JSON.stringify([from, to, ids, tz, cut]) : "";
  const [res, setRes] = useState<{ key: string; v: number | null }>({ key: "", v: null });
  useEffect(() => { if (!key) return; let off = false;
    void (async () => { let t = 0;
      try { const A = dayStart(from, tz, cut).toISOString(), B = dayStart(addDay(to, 1), tz, cut).toISOString();
        for (let i = 0; i < 20; i++) { let q: any = sb.from("orders").select("charges_total").eq("status", "closed").gte("closed_at", A).lt("closed_at", B).range(i * 1000, i * 1000 + 999);
          if (ids) q = q.in("branch_id", ids.length ? ids : ["-"]);
          const { data, error } = await q; if (error) throw error; t += (data || []).reduce((a: number, o: any) => a + (+o.charges_total || 0), 0); if ((data || []).length < 1000) break; }
        if (!off) setRes({ key, v: t }); } catch { if (!off) setRes({ key, v: null }); } })();
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return res.key === key ? res.v : null;
}

/** points for the cards the summary has none for: tax and charges of closed sales (by when they closed), voided orders and orders
 *  still pending or active (by when they were opened). Keyed by the hour ("0"–"23") when one day is picked, otherwise by business day */
function useOrderPts(from: string, to: string, ids: string[] | null, tz: string, cut: number, on: boolean) {
  const key = on && from ? JSON.stringify(["pts", from, to, ids, tz, cut]) : "";
  const [res, setRes] = useState<{ key: string; v: Map<string, Record<string, number>> | null }>({ key: "", v: null });
  useEffect(() => { if (!key) return; let off = false;
    void (async () => { try {
      const days = daysBetween(from, to), starts = days.map(d => +dayStart(d, tz, cut)), A = new Date(starts[0]).toISOString(), B = dayStart(addDay(to, 1), tz, cut).toISOString(), end = +new Date(B);
      const hr = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz || undefined });
      const at = (t: string) => { const n = +new Date(t); if (!(n >= starts[0] && n < end)) return null; if (from === to) return String(+hr.format(n));
        let i = 0; while (i + 1 < starts.length && starts[i + 1] <= n) i++; return days[i]; };
      const m = new Map<string, Record<string, number>>(), add = (k: string | null, f: string, v: number) => { if (k == null || !v) return; const r = m.get(k) || {}; r[f] = (r[f] || 0) + v; m.set(k, r); };
      const sel = "status,tax,total,charges_total,created_at,closed_at";
      for (const [col, sts] of [["closed_at", ["closed"]], ["created_at", ["void", "pending", "active"]]] as [string, string[]][]) {
        for (let i = 0; i < 20; i++) { let q: any = sb.from("orders").select(sel).in("status", sts).gte(col, A).lt(col, B).range(i * 1000, i * 1000 + 999);
          if (ids) q = q.in("branch_id", ids.length ? ids : ["-"]);
          const { data, error } = await q; if (error) throw error;
          for (const o of data || []) { if (o.status === "closed") { const k = at(o.closed_at); add(k, "tax", +o.tax || 0); add(k, "chg", +o.charges_total || 0); }
            else if (o.status === "void") add(at(o.created_at), "vd", +o.total || 0); else add(at(o.created_at), "act", 1); }
          if ((data || []).length < 1000) break; } }
      if (!off) setRes({ key, v: m }); } catch { if (!off) setRes({ key, v: new Map() }); } })();
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return res.key === key ? res.v : null;
}

/** the period's orders not closed yet (pending or active): their total, for the Active Orders card */
function useOpenTotal(from: string, to: string, ids: string[] | null, tz: string, cut: number, on: boolean) {
  const key = on && from ? JSON.stringify(["open", from, to, ids, tz, cut]) : "";
  const [res, setRes] = useState<{ key: string; v: number | null }>({ key: "", v: null });
  useEffect(() => { if (!key) return; let off = false;
    void (async () => { try { const A = dayStart(from, tz, cut).toISOString(), B = dayStart(addDay(to, 1), tz, cut).toISOString();
        let q: any = sb.from("orders").select("total").in("status", ["pending", "active"]).gte("created_at", A).lt("created_at", B).limit(5000);
        if (ids) q = q.in("branch_id", ids.length ? ids : ["-"]);
        const { data, error } = await q; if (error) throw error;
        if (!off) setRes({ key, v: (data || []).reduce((a: number, o: any) => a + (+o.total || 0), 0) }); } catch { if (!off) setRes({ key, v: null }); } })();
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return res.key === key ? res.v : null;
}
