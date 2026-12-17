// Reports: the Tremor Insights template's Reports page (sticky header with filters, bar-chart blocks), on the business's
// sales for the picked business days (rpc skwyd_dashboard), then the sales tables by item, payment, order type, channel and store.
import { useState } from "react";
import { subDays } from "date-fns";
import type { DateRange } from "react-day-picker";
import { Button } from "@/portal/insights/src/components/Button";
import { BarChartVariant } from "@/portal/insights/src/components/BarChartVariant";
import { DateRangePicker } from "@/portal/insights/src/components/DatePicker";
import { Label } from "@/portal/insights/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/insights/src/components/Select";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRow } from "@/portal/insights/src/components/Table";
import { cx } from "@/portal/insights/src/lib/utils";
import { CHL, TYPE_LBL } from "@/skwyd/pages/orders-lib";
import { bizToday } from "@/skwyd/ui/date-lib";
import { count, cutFor, daysBetween, iso, money, useBiz, useSummary } from "../lib";

const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" });
const cap = (s: string) => String(s || "").replace(/^./, c => c.toUpperCase());

function Block({ title, value, children }: { title: string; value: string; children: React.ReactNode }) {
  return (
    <div className="w-full">
      <h2 className="text-sm text-gray-600 dark:text-gray-400">{title}</h2>
      <p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50" aria-live="polite">{value}</p>
      {children}
    </div>
  );
}

function SalesTable({ title, head, rows, foot }: { title: string; head: string[]; rows: (string | number)[][]; foot?: (string | number)[] }) {
  return (
    <section aria-label={title}>
      <h2 className="text-sm font-medium text-gray-900 dark:text-gray-50">{title}</h2>
      <div className="relative mt-3 overflow-x-auto">
        <Table>
          <TableHead><TableRow className="border-y border-gray-200 dark:border-gray-800">{head.map((h, i) => <TableHeaderCell key={h} className={cx("whitespace-nowrap py-1", i && "text-right")}>{h}</TableHeaderCell>)}</TableRow></TableHead>
          <TableBody>
            {rows.length ? rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={cx("whitespace-nowrap py-2", j ? "text-right tabular-nums" : "font-medium text-gray-900 dark:text-gray-50")}>{c}</TableCell>)}</TableRow>)
              : <TableRow><TableCell colSpan={head.length} className="h-16 text-center">No sales in these days.</TableCell></TableRow>}
          </TableBody>
          {foot && rows.length > 1 && <TableFoot><TableRow>{foot.map((c, j) => <TableHeaderCell key={j} className={cx("whitespace-nowrap py-2", j && "text-right tabular-nums")}>{c}</TableHeaderCell>)}</TableRow></TableFoot>}
        </Table>
      </div>
    </section>
  );
}

export default function Reports() {
  const { ready, co, tz, stores } = useBiz();
  const [store, setStore] = useState("all");
  const ids = store === "all" ? null : [store], cut = cutFor(stores, co, ids), today = bizToday(cut, tz);
  const [dates, setDates] = useState<DateRange | undefined>(() => ({ from: subDays(today, 29), to: today }));
  const from = dates?.from ? iso(dates.from) : null, to = dates?.to ? iso(dates.to) : from;
  const { data: S, error } = useSummary(from, to, ids, tz, cut, ready);
  const storeName = (id: string) => String(stores.find(s => String(s.id) === String(id))?.name || "Store");

  const days = S && from && to ? daysBetween(from, to).map(d => { const x = S.days.find(y => String(y.d).slice(0, 10) === d); return { key: day(d), net: +(x?.net || 0), orders: +(x?.n || 0) }; }) : [];
  const hours = S ? Array.from({ length: 24 }, (_, h) => { const x = S.hours.find(y => +y.h === h); return { key: `${String(h).padStart(2, "0")}:00`, value: +(x?.net || 0) }; }) : [];
  const items = (S?.products || []).filter(p => +p.qty || +p.v);
  const top = items.slice(0, 8).map(p => ({ key: p.name, value: +p.v || 0 }));
  const pays = (S?.payMethods || []).slice().sort((a, b) => +b.v - +a.v);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

  return (
    <>
      <section aria-labelledby="reports-title" className="sticky top-16 z-30 -my-6 flex flex-col gap-6 bg-white py-6 md:flex-row md:flex-wrap md:items-end md:justify-between lg:top-0 dark:bg-gray-950">
        <div className="space-y-1">
          <h1 id="reports-title" className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Reports</h1>
          <p className="whitespace-nowrap text-sm text-gray-600 dark:text-gray-400">Business days, live from your stores</p>
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <div className="flex flex-col gap-2"><Label className="font-medium">Business dates</Label>
            <DateRangePicker value={dates} onChange={setDates} enableYearNavigation align="end" className="w-full md:w-fit" /></div>
          {stores.length > 1 && <div className="flex flex-col gap-2"><Label className="font-medium">Store</Label>
            <Select value={store} onValueChange={setStore}><SelectTrigger className="w-full md:w-44"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All stores</SelectItem>{stores.map(s => <SelectItem key={s.id} value={String(s.id)}>{String(s.name)}</SelectItem>)}</SelectContent></Select></div>}
          <Button variant="light" className="h-fit dark:border-gray-800" onClick={() => { setStore("all"); setDates({ from: subDays(today, 29), to: today }); }}>Reset</Button>
        </div>
      </section>
      {error && <p className="mt-10 text-sm text-red-600 dark:text-red-500">{error}</p>}
      <section className="my-8">
        <div className={cx("space-y-12", !S && "animate-pulse")}>
          <Block title="Net sales by business day" value={S ? money(S.net) : "—"}>
            <BarChartVariant data={days} index="key" categories={["net"]} showLegend={false} colors={["blue"]} yAxisWidth={80} valueFormatter={money} className="mt-6 h-48" barCategoryGap="6%" />
          </Block>
          <Block title="Orders by business day" value={S ? count(S.orders) : "—"}>
            <BarChartVariant data={days} index="key" categories={["orders"]} showLegend={false} colors={["emerald"]} yAxisWidth={80} valueFormatter={count} className="mt-6 h-48" barCategoryGap="6%" />
          </Block>
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-20">
            <Block title="Net sales by hour of day" value={S ? money(S.net) : "—"}>
              <BarChartVariant data={hours} index="key" categories={["value"]} showLegend={false} colors={["violet"]} yAxisWidth={80} valueFormatter={money} className="mt-6 h-48" barCategoryGap="6%" />
            </Block>
            <Block title="Top items by sales" value={S ? money(sum(top.map(t => t.value))) : "—"}>
              <BarChartVariant data={top} index="key" categories={["value"]} showLegend={false} colors={["amber"]} yAxisWidth={120} valueFormatter={money} layout="vertical" className="mt-6 h-48" barCategoryGap="6%" />
            </Block>
          </div>
        </div>
      </section>
      <div className="mt-16 space-y-12">
        <SalesTable title="Sales by item" head={["Item", "Quantity", "Net sales"]} rows={items.map(p => [p.name, count(p.qty), money(p.v)])} foot={["Total", count(sum(items.map(p => +p.qty || 0))), money(sum(items.map(p => +p.v || 0)))]} />
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
          <SalesTable title="Payment methods" head={["Method", "Orders", "Amount"]} rows={pays.map(p => [cap(p.k), count(p.n), money(p.v)])} foot={["Total", count(sum(pays.map(p => +p.n || 0))), money(sum(pays.map(p => +p.v || 0)))]} />
          <SalesTable title="Order types" head={["Type", "Orders", "Net sales"]} rows={(S?.types || []).map(t => [TYPE_LBL[t.k] || cap(t.k), count(t.n), money(t.net)])} />
          <SalesTable title="Sales channels" head={["Channel", "Orders", "Net sales"]} rows={(S?.channels || []).map(c => [CHL[c.k] || cap(c.k), count(c.n), money(c.net)])} />
          <SalesTable title="Stores" head={["Store", "Orders", "Net sales"]} rows={(S?.branches || []).map(b => [storeName(b.id), count(b.n), money(b.net)])} />
        </div>
        {S && <SalesTable title="Totals" head={["", "Orders", "Amount"]} rows={[
          ["Net sales", count(S.orders), money(S.net)], ["Discounts", "", money(S.discount)], ["Tax", "", money(S.tax)], ["Delivery fees", "", money(S.deliveryFees)],
          ["Returns", count(S.refunds?.n), money(S.refunds?.v)], ["Voided orders", count(S.voids?.n), money(S.voids?.v)], ["Declined orders", count(S.declined?.n), money(S.declined?.v)], ["Net payments", "", money(S.payments)],
        ]} />}
      </div>
    </>
  );
}
