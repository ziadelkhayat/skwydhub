// Summary tabs besides General: Brands, Stores, Inventory and Call Center (like the Foodics dashboard tabs).
// They follow the Summary's Brand / Store filters, and the period (Day / Week / Month) where a period makes sense.
import { Badge } from "@/components/tremor/Badge";
import { BarChart } from "@/components/tremor/BarChart";
import { BarList } from "@/components/tremor/BarList";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { DonutChart } from "@/components/tremor/DonutChart";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/components/tremor/Table";
import { Tracker } from "@/components/tremor/Tracker";
import { getColorClassName, type AvailableChartColorsKeys } from "@/components/tremor/lib/chartUtils";
import { useCol, type Row } from "@/lib/db";
import { fmtDate, money, openWin } from "@/lib/util";
import { dLoc, ltr, nm, t as tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { live } from "../crud/crud-lib";
import { EmptyState } from "../ui/EmptyState";
import { levelOf, levelState, levelsDoc, moveType, rpcAll, stockAll, unitCost } from "./inv-lib";
import { addDay, bizDateOf, dayStart, tzOf } from "../ui/date-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { toast } from "../ui/toast-lib";

const n0 = (v: number) => Math.round(+v || 0).toLocaleString();
const dt = (v: any) => (v && !isNaN(+new Date(v)) ? ltr(fmtDate(v)) + " " + new Date(v).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }) : "—");

/** KPI tiles (title + big number), as in the Foodics dashboard tabs */
function Tiles({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className={"grid grid-cols-1 gap-5 sm:grid-cols-2 " + (items.length > 3 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
      {items.map(([l, v]) => <Card key={l} className="p-5"><dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{l}</dt><dd className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{v}</dd></Card>)}
    </dl>
  );
}

/** a titled table section; cells are already formatted */
function StatTable({ title, cols, rows, empty, onRow }: { title: string; cols: [string, boolean?][]; rows: React.ReactNode[][]; empty: string; onRow?: (i: number) => void }) {
  return (
    <section className="mt-12">
      <h3 className="font-semibold text-gray-900 dark:text-gray-50">{title}</h3>
      {!rows.length ? <div className="mt-4"><EmptyState text={empty} /></div> : (
        <Card className="mt-4 p-0"><TableRoot>
          <Table>
            <TableHead><TableRow>{cols.map(([c, num]) => <TableHeaderCell key={c} className={num ? "text-end" : ""}>{c}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>
              {rows.map((r, i) => <TableRow key={i} className={onRow ? "cursor-pointer hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing : ""} onClick={onRow ? () => onRow(i) : undefined} {...rowKeys(onRow && (() => onRow(i)))}>
                {r.map((c, j) => <TableCell key={j} className={(cols[j]?.[1] ? "text-end tabular-nums" : "") + (j === 0 ? " font-medium text-gray-900 dark:text-gray-50" : "")}>{c}</TableCell>)}</TableRow>)}
            </TableBody>
          </Table>
        </TableRoot></Card>)}
    </section>
  );
}


const sum = (l: any[], k: string) => l.reduce((x, y) => x + (+y[k] || 0), 0);

/** Brands: the period's sales of each brand, and its live active orders */
export function BrandsTab({ D, L, stores, brands, brand }: { D: any; L: any[] | null; stores: Row[]; brands: Row[]; brand: string }) {
  const brandOf = (id: string) => stores.find(s => s.id === id)?.brandId || "";
  const list = brands.filter(b => !b.deleted && (!brand || brand.split(",").includes(String(b.id)))).map(b => {
    const br = (D.branches || []).filter((x: any) => brandOf(x.id) === b.id), lv = (L || []).filter(x => brandOf(x.id) === b.id);
    const n = sum(br, "n"), net = sum(br, "net");
    return { b, stores: stores.filter(s => s.brandId === b.id).length, n, net, avg: n ? net / n : 0, disc: sum(br, "disc"), act: sum(lv, "active"), amt: sum(lv, "amount") };
  }).sort((a, b) => b.net - a.net);
  const N = sum(list, "n"), NET = sum(list, "net");
  return (<>
    <Tiles items={[[tr("Brands"), n0(list.length)], [tr("Orders"), n0(N)], [tr("Net Sales"), money(NET)], [tr("Average Ticket"), money(N ? NET / N : 0)]]} />
    {list.some(x => x.net) && <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Share of net sales")}</h3>
        <DonutChart className="mx-auto mt-6 h-44" data={list.filter(x => x.net).map(x => ({ name: nm(x.b), value: x.net }))} category="name" value="value" valueFormatter={money} showLabel label={money(NET)} /></Card>
      <Card className="lg:col-span-2"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Orders and active orders by brand")}</h3>
        <BarChart className="mt-6 h-52" data={list.map(x => ({ brand: nm(x.b), [tr("Orders")]: x.n, [tr("Active Orders")]: L ? x.act : 0 }))} index="brand" categories={[tr("Orders"), tr("Active Orders")]} colors={["blue", "amber"]} valueFormatter={n0} allowDecimals={false} /></Card>
    </div>}
    <StatTable title={tr("Brands Statistics")} empty={tr("No brands yet.")}
      cols={[[tr("Brand")], [tr("Stores"), true], [tr("Orders"), true], [tr("Net Sales"), true], [tr("Average Ticket"), true], [tr("Discounts"), true], [tr("Active Orders"), true], [tr("Active Orders Amount"), true]]}
      rows={list.map(x => [nm(x.b), n0(x.stores), n0(x.n), money(x.net), money(x.avg), money(x.disc), L ? n0(x.act) : "…", L ? money(x.amt) : "…"])}
      onRow={i => openWin("/brand?id=" + list[i].b.id)} />
  </>);
}

/** Stores: live active orders, tables, cashiers and tills of each store */
export function StoresTab({ L, stores }: { L: any[] | null; stores: Row[] }) {
  if (!L) return <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Loading live numbers…")}</p>;
  const rows = L.map(x => ({ x, s: stores.find(s => s.id === x.id) })).filter(r => r.s).sort((a, b) => b.x.active - a.x.active || nm(a.s).localeCompare(nm(b.s)));
  const ls = rows.map(r => r.x);
  return (<>
    <Tiles items={[[tr("Active Orders Count"), n0(sum(ls, "active"))], [tr("Active Orders Amount"), money(sum(ls, "amount"))], [tr("Occupied Tables"), n0(sum(ls, "tables"))], [tr("Offline Cashiers"), n0(sum(ls, "offline"))]]} />
    <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
      <Card><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Cashiers online")}</h3><p className="text-sm text-gray-500 dark:text-gray-400">{tr("One block per store")}</p>
        <Tracker className="mt-6" hoverEffect data={rows.map(({ x, s }) => ({ key: String(s!.id), color: !x.cashiers ? "bg-gray-300 dark:bg-gray-700" : x.offline ? (x.offline >= x.cashiers ? "bg-red-500" : "bg-amber-500") : "bg-emerald-500", tooltip: tr("{store}: {n}/{total} online", { store: nm(s), n: x.cashiers - x.offline, total: x.cashiers }) }))} />
        <div className="mt-3 flex flex-wrap gap-2"><Badge variant="success">{tr("All online")}</Badge><Badge variant="warning">{tr("Some offline")}</Badge><Badge variant="error">{tr("All offline")}</Badge></div></Card>
      <Card className="lg:col-span-2"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Active orders by store")}</h3>
        <BarChart className="mt-6 h-52" data={rows.map(({ x, s }) => ({ store: nm(s), [tr("Active Orders")]: +x.active, [tr("Tables")]: +x.tables }))} index="store" categories={[tr("Active Orders"), tr("Tables")]} colors={["blue", "violet"]} valueFormatter={n0} allowDecimals={false} /></Card>
    </div>
    <StatTable title={tr("Stores Statistics")} empty={tr("No stores yet.")}
      cols={[[tr("Store")], [tr("Active Orders"), true], [tr("Active Orders Amount"), true], [tr("Occupied Tables"), true], [tr("Offline Cashiers"), true], [tr("Open Tills"), true], [tr("Last Sync")], [tr("Last Order")]]}
      rows={rows.map(({ x, s }) => [<>{nm(s)}{s!.code ? <span className="ms-1 text-gray-500 dark:text-gray-400">({ltr(s!.code)})</span> : null}</>, n0(x.active), money(x.amount), n0(x.tables), ltr(`${n0(x.offline)}/${n0(x.cashiers)}`), n0(x.tills), dt(x.sync), dt(x.last)])}
      onRow={i => openWin("/store?id=" + rows[i].s!.id)} />
  </>);
}

const docRoute = (d: Row) => d.kind === "purchase" ? (d.reason === "po" ? "po" : "purchase-orders") : d.kind === "torder" ? "transfer-orders" : d.kind === "transfer" ? "transfers"
  : d.kind === "quantity" ? "quantity-adjustments" : d.kind === "cost" ? "cost-adjustments" : d.kind === "spot" ? (d.reason === "count" ? "inventory-count" : "spot-check") : d.kind === "production" ? "production" : "";
const KIND: Record<string, string> = { po: "Purchase Order", "purchase-orders": "Purchasing", "transfer-orders": "Transfer Order", transfers: "Transfer", "quantity-adjustments": "Quantity Adjustment", "cost-adjustments": "Cost Adjustment", "inventory-count": "Inventory Count", "spot-check": "Spot Check", production: "Production" };

/** Inventory: pending documents, stock below its minimum, and the period's most wasted and consumed items */
export function InventoryTab({ locIds, from, to }: { locIds: string[] | null; from: string; to: string }) {
  const docs = (useCol("inv_docs") || []).filter(live), items = useCol("inv_items") || [], stores = useCol("branches") || [], whs = useCol("warehouses") || [];
  const [stock, setStock] = useState<any[] | null>(null), [hist, setHist] = useState<any[] | null>(null);
  useEffect(() => { void stockAll().then(({ data, error }) => { if (error) toast(tr("Couldn't load stock levels: {error}", { error: error.message }), "error"); setStock(data || []); }); }, []);
  const sets = useCol("settings") || [], tz = tzOf(sets.find((x: Row) => x.id === "company")), histKey = JSON.stringify([from, to, tz]), [histSeen, setHistSeen] = useState<string | null>(null);
  if (histKey !== histSeen) { setHistSeen(histKey); setHist(null); }
  useEffect(() => { void rpcAll("skwyd_inv_history", { p_from: dayStart(from, tz).toISOString(), p_to: new Date(+dayStart(addDay(to, 1), tz) - 1).toISOString(), p_loc: null, p_item: null }).then(({ data }) => setHist(data)); }, [from, to, tz]);
  const has = (id?: string) => !locIds || (!!id && locIds.includes(id)), locName = (id?: string) => { const p = stores.find(s => s.id === id) || whs.find(w => w.id === id); return p ? nm(p) || "—" : "—"; };
  const inPer = (d: Row) => { const t = d.receivedAt || d.submittedAt || d.createdAt; if (!t) return false; const day = bizDateOf(t, tz); return day >= from && day <= to; };
  const mine = docs.filter(d => has(d.locationId) || has(d.destId)), uc = unitCost(items), itemOf = (id: string) => items.find(i => i.id === id);
  const pending = mine.filter(d => d.status === "pending" && docRoute(d)).sort((a, b) => String(b.submittedAt || b.createdAt).localeCompare(String(a.submittedAt || a.createdAt)));
  // every item with a minimum at a place in view, under it there (an item never counted there counts as 0)
  const levels = levelsDoc(sets), qtyAt = (loc: string, id: string) => { const r = (stock || []).find(x => x.location_id === loc && x.item_id === id); return r ? +r.qty : undefined; };
  // (places with a level of their own, and places holding stock of an item with its own older minimum for every place)
  const pairs = new Map<string, [string, string]>(); Object.entries(levels).forEach(([id, per]) => Object.keys(per).forEach(loc => pairs.set(id + "|" + loc, [id, loc])));
  (stock || []).forEach(r => { if (itemOf(r.item_id)?.minLevel != null && !levels[r.item_id]?.[r.location_id]) pairs.set(r.item_id + "|" + r.location_id, [r.item_id, r.location_id]); });
  const low = !stock ? [] : [...pairs.values()].filter(([, loc]) => has(loc)).map(([id, loc]) => ({ loc, it: itemOf(id), lv: levelOf(levels, id, loc, itemOf(id)), q: qtyAt(loc, id) }))
    .filter(x => x.it && live(x.it) && ["out", "low"].includes(levelState(x.q, x.lv)));
  const top = (type: string) => { const m = new Map<string, number>(); (hist || []).filter(r => has(r.branch_id) && moveType(r) === type).forEach(r => m.set(r.item_id, (m.get(r.item_id) || 0) + Math.abs(+r.delta || 0) * (+uc(itemOf(r.item_id)) || 0)));
    return [...m.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, v]) => ({ name: nm(itemOf(id)) || "—", value: v })); };
  const wasted = top("Waste"), used = top("Sale");
  return (<>
    <Tiles items={[[tr("Pending Purchase Orders"), n0(mine.filter(d => d.kind === "purchase" && d.reason === "po" && d.status === "pending").length)],
      [tr("Completed Transfers"), n0(mine.filter(d => d.kind === "transfer" && d.status === "closed" && inPer(d)).length)],
      [tr("Purchasing"), n0(mine.filter(d => d.kind === "purchase" && d.reason !== "po" && d.status === "closed" && inPer(d)).length)]]} />
    {pending.length > 0 && <Callout className="mt-8" title={pending.length === 1 ? tr("1 transaction is waiting") : tr("{n} transactions are waiting", { n: pending.length })} variant="warning">{tr("Open one below to review and submit or receive it.")}</Callout>}
    <StatTable title={tr("Pending Transactions")} empty={tr("No transactions are waiting.")} cols={[[tr("Location")], [tr("Reference")], [tr("Type")], [tr("Date")]]}
      rows={pending.slice(0, 50).map(d => [locName(d.locationId), d.ref ? ltr(d.ref) : "—", KIND[docRoute(d)] ? tr(KIND[docRoute(d)]) : "", dt(d.submittedAt || d.createdAt)])}
      onRow={i => openWin(`/${docRoute(pending[i])}?id=${pending[i].id}`)} />
    <StatTable title={tr("Items Reached Low Level")} empty={stock ? tr("Set a minimum level for your inventory items to know when they're low in stock.") : tr("Loading stock…")}
      cols={[[tr("Item")], [tr("Location")], [tr("Quantity"), true], [tr("Minimum"), true]]}
      rows={low.slice(0, 50).map(({ loc, it, lv, q }) => [nm(it), locName(loc), `${(q ?? 0).toLocaleString()} ${it!.storageUnit || ""}`, lv.min == null ? "—" : `${lv.min.toLocaleString()} ${it!.storageUnit || ""}`])}
      onRow={i => openWin("/inv-levels?low=1&loc=" + low[i].loc)} />
    <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
      {([[tr("Top Wasted Items by Cost"), wasted, tr("Your most wasted items will appear here.")], [tr("Top Consumed Items by Cost"), used, tr("Your most consumed items will appear here.")]] as const).map(([t, l, e]) => (
        <section key={t}><h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{t}</h2>
          <Card className="mt-4">{!hist ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p> : l.length ? <BarList data={[...l]} valueFormatter={(v: number) => money(v)} /> : <EmptyState text={e} />}</Card></section>))}
    </div>
  </>);
}

/** Call Center: the period's call center orders by agent and by store, and the live active ones */
export function CallCenterTab({ D, L, stores }: { D: any; L: any[] | null; stores: Row[] }) {
  const cc = D.callcenter || {}, agents = (cc.byAgent || []) as any[], byB = (cc.byBranch || []) as any[], st = cc.byStatus || {};
  const ids = [...new Set([...byB.map(b => b.id), ...(L || []).filter(x => +x.cc).map(x => x.id)])];
  const rows = ids.map(id => ({ s: stores.find(s => s.id === id), b: byB.find(x => x.id === id) || {}, a: +(L || []).find(x => x.id === id)?.cc || 0 })).filter(r => r.s).sort((a, b) => (+b.b.net || 0) - (+a.b.net || 0));
  const net = sum(agents, "net");
  return (<>
    <Tiles items={[[tr("Active Orders"), L ? n0(sum(L, "cc")) : "…"], [tr("Done Orders"), n0(sum(agents, "n"))], [tr("Net Sales"), money(net)], [tr("Declined Orders"), n0(+st.declined || 0)]]} />
    {Object.keys(st).length > 0 && <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Orders by status")}</h3>
        {/* each status keeps its colour (Done green, Declined red…), with a legend */}
        {(() => { const ST: [string, string, AvailableChartColorsKeys][] = [["closed", "Done", "emerald"], ["active", "Active", "blue"], ["pending", "Pending", "amber"], ["declined", "Declined", "pink"], ["void", "Void", "gray"], ["refund", "Returned", "violet"]];
          const l = ST.filter(([k]) => +st[k]).map(([k, name, c]) => ({ name: tr(name), value: +st[k], c }));
          return l.length ? <div className="mt-6 flex items-center gap-6">
            <DonutChart className="h-40 w-40 shrink-0" variant="pie" data={l} category="name" value="value" valueFormatter={n0} colors={l.map(x => x.c)} />
            <ul className="flex-1 divide-y divide-gray-200 text-sm dark:divide-gray-800">{l.map(x => <li key={x.name} className="flex items-center justify-between gap-2 py-1.5">
              <span className="flex items-center gap-2 text-gray-700 dark:text-gray-300"><span className={"size-2.5 rounded-xs " + getColorClassName(x.c, "bg")} aria-hidden="true" />{x.name}</span>
              <span className="font-medium tabular-nums text-gray-900 dark:text-gray-50">{n0(x.value)}</span></li>)}</ul>
          </div> : <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">{tr("No call center orders yet.")}</p>; })()}</Card>
      <Card><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("From call to done")}</h3><p className="text-sm text-gray-500 dark:text-gray-400">{tr("Taken, accepted and done")}</p>
        {(() => { const all = Object.values(st).reduce((a: number, b: any) => a + +b, 0) as number, dec = +st.declined || 0, pend = +st.pending || 0, done = +st.closed || 0;
          return <BarList className="mt-6" data={[{ name: tr("Taken"), value: all }, { name: tr("Accepted"), value: all - pend - dec }, { name: tr("Done"), value: done }]} valueFormatter={(v: number) => `${n0(v)} · ${all ? Math.round(v / all * 100) : 0}%`} sortOrder="none" />; })()}</Card>
      <Card className="lg:col-span-2"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Net sales by agent")}</h3>
        {agents.length ? <BarList className="mt-6" data={agents.map(a => ({ name: a.k === "-" ? "—" : String(a.k), value: +a.net || 0 }))} valueFormatter={money} /> : <EmptyState text={tr("No agents yet.")} />}</Card>
    </div>}
    <StatTable title={tr("Agents Performance")} empty={tr("No call center orders in this period.")} cols={[[tr("Agent")], [tr("Orders"), true], [tr("Net Sales"), true], [tr("Average Order Price"), true]]}
      rows={agents.map(a => [a.k === "-" ? "—" : a.k, n0(a.n), money(a.net), money(+a.n ? a.net / a.n : 0)])} />
    <StatTable title={tr("Stores Statistics")} empty={tr("No call center orders in this period.")} cols={[[tr("Store")], [tr("Active Orders"), true], [tr("Done Orders"), true], [tr("Net Sales"), true]]}
      rows={rows.map(r => [nm(r.s), n0(r.a), n0(r.b.n), money(+r.b.net || 0)])} />
  </>);
}
