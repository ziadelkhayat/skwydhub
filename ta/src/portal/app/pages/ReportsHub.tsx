// Reports → Sales, Business, Employees, Analysis, Inventory: each hub lists its reports; a report opens with its filters
// (dates, brand, store, and for sales "Sales by …" and Group By), key figures compared with the days before, a chart, the
// table with its totals, Export (CSV) and Print. The data and formulas are the old page's (reports-lib: useReport).
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine, RiArrowRightSLine, RiDownload2Line, RiPrinterLine } from "@remixicon/react";
import { useState } from "react";
import { money } from "@/lib/util";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { LineChart } from "@/portal/dashboard/src/components/LineChart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { DateRangePicker } from "@/portal/insights/src/components/DatePicker";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { dateOf, isoOf } from "../marketing-lib";
import { axisW, DIMS, GROUPS, RPT_HUB, useReport } from "../reports-lib";
import { None } from "../ui/Sections";
import { Section } from "./Catalog";

// the old hub's links to inventory pages, at their new addresses
const LINKS: Record<string, string> = { "#/inv-levels": "/inventory/stock", "#/inv-history": "/inventory/history", "#/purchase-orders": "/inventory/purchase-orders", "#/transfers": "/inventory/transfers", "#/purchasing": "/inventory/purchases" };
const HUBS: [string, string][] = [["sales-reports", "Sales"], ["business-reports", "Business"], ["employee-reports", "Employees"], ["analysis-reports", "Analysis"], ["inventory-reports", "Inventory"]];
export const ReportsLayout = () => <Section title="Reports" tabs={[["/reports", "Overview"], ...HUBS.map(([k, l]) => ["/reports/" + k, l] as [string, string])]} />;

/** one hub: its reports as cards */
export function Hub() {
  const { hub = "" } = useParams(), H = RPT_HUB[hub];
  if (!H) return null;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{H[1].map(([k, t, d]) => (
      <Link key={k} to={k.startsWith("#") ? LINKS[k] || "/" : `/reports/${hub}/${k}`} className="group block rounded-md focus-visible:outline-2 focus-visible:outline-blue-500">
        <Card className="h-full transition group-hover:border-blue-500 dark:group-hover:border-blue-500">
          <div className="flex items-start justify-between gap-3"><p className="font-medium text-gray-900 dark:text-gray-50">{t}</p><RiArrowRightSLine className="size-5 shrink-0 text-gray-400 group-hover:text-blue-500" aria-hidden="true" /></div>
          <p className="mt-1 text-sm text-gray-500">{d}</p>
        </Card>
      </Link>))}</div>
  );
}

/** one report */
export function Report() {
  const { hub = "", rk = "" } = useParams(), nav = useNavigate();
  if (!RPT_HUB[hub]) return null;
  return <ReportView key={hub + rk} hub={hub} rk={rk} back={() => { void nav("/reports/" + hub); }} />;
}

function ReportView({ hub, rk, back }: { hub: string; rk: string; back: () => void }) {
  const R = useReport(hub, rk), B = R.B, [graph, setGraph] = useState(true);
  const stores = R.branches.filter(b => !b.deleted && b.active !== false && (!R.brand || b.brandId === R.brand));
  const toneOf = (t: string) => t as "neutral" | "success" | "error";
  return (
    <>
      <button type="button" onClick={back} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />{RPT_HUB[hub][0]}</button>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          {rk === "sales" ? (
            <Select value={R.dim} onValueChange={v => { R.setDim(v); if (R.group === v) R.setGroup(""); }}>
              <SelectTrigger className="w-auto border-0 px-0 text-lg font-semibold shadow-none sm:text-xl" aria-label="Report"><SelectValue /></SelectTrigger>
              <SelectContent>{DIMS.map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select>)
            : <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{R.name}</h1>}
          <p className="mt-1 text-sm text-gray-500">{R.loading ? "Loading…" : RPT_HUB[hub][1].find(x => x[0] === rk)?.[2]}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {B?.series && <Button variant="secondary" onClick={() => setGraph(g => !g)}>{graph ? "Hide chart" : "Show chart"}</Button>}
          <Button variant="secondary" className="gap-1.5" disabled={!B} onClick={R.exportCsv}><RiDownload2Line className="-ml-0.5 size-4" aria-hidden="true" />Export</Button>
          <Button variant="secondary" className="gap-1.5" disabled={!B} onClick={R.print}><RiPrinterLine className="-ml-0.5 size-4" aria-hidden="true" />Print</Button>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <DateRangePicker value={{ from: dateOf(R.from), to: dateOf(R.to) }} onChange={r => { if (r?.from) { R.setFrom(isoOf(r.from)); R.setTo(isoOf(r.to || r.from)); } }} enableYearNavigation className="w-full sm:w-fit" />
        {R.brands.filter(b => !b.deleted).length > 1 && <Select value={R.brand || "all"} onValueChange={v => { R.setBrand(v === "all" ? "" : v); R.setBranch(""); }}><SelectTrigger className="w-full sm:w-44" aria-label="Brand"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All brands</SelectItem>{R.brands.filter(b => !b.deleted).map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
        <Select value={R.branch || "all"} onValueChange={v => R.setBranch(v === "all" ? "" : v)}><SelectTrigger className="w-full sm:w-48" aria-label="Store"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All stores</SelectItem>{stores.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>
        {rk === "sales" && <Select value={R.group || "none"} onValueChange={v => R.setGroup(v === "none" ? "" : v)}><SelectTrigger className="w-full sm:w-52" aria-label="Group by"><SelectValue /></SelectTrigger>
          <SelectContent>{GROUPS.filter(g => g[0] !== R.dim).map(([v, t]) => <SelectItem key={v || "none"} value={v || "none"}>{v ? "Group by " + t.toLowerCase() : "No grouping"}</SelectItem>)}</SelectContent></Select>}
      </div>
      {R.err ? <p role="alert" className="mt-6 rounded-md bg-red-50 p-4 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-400">Couldn't load the report: {R.err}</p>
        : !B ? <p className="mt-10 text-center text-sm text-gray-500">Loading report…</p> : <>
          {B.kpis && B.rows.length > 0 && <dl className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{B.kpis.map(([l, v]) => { const d = R.delta(l); return (
            <Card key={l}><div className="flex items-center justify-between gap-2"><dt className="text-sm text-gray-500">{l}</dt>{d && <Badge variant={toneOf(d.tone)} title={d.title}>{d.text}</Badge>}</div>
              <dd className="mt-1 text-2xl font-semibold text-gray-900 tabular-nums dark:text-gray-50">{v}</dd></Card>); })}</dl>}
          {graph && B.series && B.rows.length > 0 && (
            <Card className="mt-6">
              <p className="font-medium text-gray-900 dark:text-gray-50">Sales by day</p>
              <p className="text-sm text-gray-500">{B.series.labels[0]} – {B.series.labels[B.series.labels.length - 1]}</p>
              <LineChart className="mt-4 h-64" data={B.series.labels.map((l, i) => ({ day: l, Sales: B.series!.values[i] }))} index="day" categories={["Sales"]} colors={["blue"]}
                valueFormatter={v => money(v)} showLegend={false} yAxisWidth={axisW(B.series.values) + 16} />
            </Card>)}
          <div className="mt-6">{!B.rows.length ? <None t="No data for these dates." /> : (
            <TableRoot><Table>
              <TableHead><TableRow>{B.head.map(([l, tip, num]) => <TableHeaderCell key={l} title={tip || undefined} className={cx(num && "text-right")}>{l}</TableHeaderCell>)}</TableRow></TableHead>
              <TableBody>{B.rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={cx(B.head[j]?.[2] ? "text-right tabular-nums" : j === 0 && "font-medium text-gray-900 dark:text-gray-50")}>{c}</TableCell>)}</TableRow>)}</TableBody>
              {B.foot && <TableFoot><TableRow>{B.foot.map((c, j) => <TableCell key={j} className={cx(B.head[j]?.[2] && "text-right tabular-nums")}>{c}</TableCell>)}</TableRow></TableFoot>}
            </Table></TableRoot>)}</div>
        </>}
    </>
  );
}
