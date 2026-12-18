// Inventory reports on the Dashboard frame: Inventory history (every stock movement, rpc skwyd_inv_history) and Purchases received
// (closed purchasing by item and supplier). Same data, filters and exports as the previous back office (skwyd/pages/InvReports.tsx).
import { xl } from "../ui/io-lib";
import { Info } from "../ui/Info";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { RiArrowLeftLine, RiDownload2Line } from "@remixicon/react";
import type { Row } from "@/lib/db";
import { coSet, money } from "@/lib/util";
import { addDay, bizDateOf, dayStart, tzOf } from "@/skwyd/ui/date-lib";
import { addDays, dmy, hm, today } from "@/skwyd/pages/em";
import { moveType, rpcAll } from "@/skwyd/pages/inv-lib";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { DateRangePicker } from "@/portal/insights/src/components/DatePicker";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { dateOf, isoOf } from "../marketing-lib";
import { n2, useDocData, type S } from "../invdocs-lib";
import { None } from "../ui/Sections";

const live = (r: Row) => !r.deleted;
const TYPES = ["Sale", "Return", "Waste", "Purchase", "Transfer", "Transfer Loss", "Production", "Adjustment", "Count"];
/** the stores and warehouses of a brand (or all), and a place's name */
function locsOf(s: S, brand: string) {
  const locBrand = (id: string) => s.branches.find(b => b.id === id)?.brandId || s.warehouses.find(w => w.id === id)?.brandId || "";
  const has = (id: string) => !brand || !locBrand(id) || locBrand(id) === brand;
  const locs: [string, string][] = [...s.branches.filter(b => live(b) && b.active !== false && (!brand || b.brandId === brand)).map(b => [b.id, String(b.name)] as [string, string]),
    ...s.warehouses.filter(w => live(w) && has(w.id)).map(w => [w.id, w.name + (w.reference ? ` (${w.reference})` : "")] as [string, string])];
  const name = (id?: string) => String(s.branches.find(b => b.id === id)?.name || s.warehouses.find(w => w.id === id)?.name || "—");
  return { locs, name, has };
}
const range0 = (days: number) => { const tz = tzOf(coSet()), t = today(tz); return { from: addDays(t, -days), to: t }; };

function Top({ title, desc, onExport, can }: { title: string; desc: string; onExport: () => void; can: boolean }) {
  return (
    <>
      <Link to="/reports/inventory-reports" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Inventory reports</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="flex items-center gap-1.5 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}<Info text={desc} /></h1></div>
        <Button variant="secondary" className="gap-2" disabled={!can} onClick={onExport}><RiDownload2Line className="-ml-1 size-4" aria-hidden="true" />Export</Button>
      </div>
    </>);
}
function Filters({ s, brand, setBrand, loc, setLoc, from, to, setRange, children }: { s: S; brand: string; setBrand: (v: string) => void; loc: string; setLoc: (v: string) => void;
  from: string; to: string; setRange: (a: string, b: string) => void; children?: React.ReactNode }) {
  const { locs } = locsOf(s, brand), brands = s.brands.filter(live);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2">
      <DateRangePicker value={{ from: dateOf(from), to: dateOf(to) }} onChange={r => { if (r?.from) setRange(isoOf(r.from), isoOf(r.to || r.from)); }} enableYearNavigation className="w-full sm:w-fit" />
      {brands.length > 1 && <Select value={brand || "all"} onValueChange={v => { setBrand(v === "all" ? "" : v); setLoc(""); }}><SelectTrigger className="w-full sm:w-44" aria-label="Brand"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All brands</SelectItem>{brands.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
      <Select value={loc || "all"} onValueChange={v => setLoc(v === "all" ? "" : v)}><SelectTrigger className="w-full sm:w-52" aria-label="Location"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All locations</SelectItem>{locs.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent></Select>
      {children}
    </div>);
}

/* ---------------- Inventory history ---------------- */
export function InvHistory() {
  const s = useDocData();
  const [r0] = useState(() => range0(6)), [from, setFrom] = useState(r0.from), [to, setTo] = useState(r0.to), [brand, setBrand] = useState(""), [loc, setLoc] = useState(""), [item, setItem] = useState(""), [type, setType] = useState(""), [q, setQ] = useState("");
  const [rows, setRows] = useState<any[] | null>(null), [err, setErr] = useState("");
  const tz = tzOf(s?.settings.find(x => x.id === "company")), key = JSON.stringify([from, to, loc, item, tz]), [seen, setSeen] = useState("");
  if (key !== seen) { setSeen(key); setRows(null); setErr(""); }
  useEffect(() => { let off = false;
    void rpcAll("skwyd_inv_history", { p_from: dayStart(from, tz).toISOString(), p_to: new Date(+dayStart(addDay(to, 1), tz) - 1).toISOString(), p_loc: loc || null, p_item: item || null }).then(({ data, error }) => { if (off) return;
      if (error) { setErr("Couldn't load the history: " + error.message); setRows([]); } else setRows(data || []); });
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const { name, has } = locsOf(s, brand), itemOf = (id: string) => s.inv_items.find(i => i.id === id), dtz = (t?: string) => t ? dmy(bizDateOf(t, tz)) + " " + hm(t, tz) : "—", qq = q.trim().toLowerCase();
  const list = (rows || []).filter(r => (!type || moveType(r) === type) && has(r.branch_id) && (!qq || (String(itemOf(r.item_id)?.name || "") + " " + (r.batch || "") + " " + (r.note || "")).toLowerCase().includes(qq)));
  const exp = () => xl("inventory-history.csv", [["Date", "Location", "Item", "Type", "Change", "Quantity after", "Unit", "Reference", "Note", "By"], ...list.map(r => { const it: any = itemOf(r.item_id) || {}; return [dtz(r.counted_at), name(r.branch_id), it.name, moveType(r), r.delta, r.qty, it.storageUnit, r.batch, r.note, r.counted_by]; })]);
  return (
    <>
      <Top title="Inventory history" desc="Every stock movement: sales, returns, purchases, transfers, production, adjustments and counts." onExport={exp} can={list.length > 0} />
      <Filters s={s} brand={brand} setBrand={setBrand} loc={loc} setLoc={setLoc} from={from} to={to} setRange={(a, b) => { setFrom(a); setTo(b); }}>
        <Select value={item || "all"} onValueChange={v => setItem(v === "all" ? "" : v)}><SelectTrigger className="w-full sm:w-52" aria-label="Item"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All items</SelectItem>{s.inv_items.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(i => <SelectItem key={i.id} value={i.id}>{String(i.name)}</SelectItem>)}</SelectContent></Select>
        <Select value={type || "all"} onValueChange={v => setType(v === "all" ? "" : v)}><SelectTrigger className="w-full sm:w-40" aria-label="Type"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All types</SelectItem>{TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
        <Searchbar type="search" placeholder="Search item, reference..." className="w-full sm:w-60" value={q} onChange={e => setQ(e.target.value)} />
      </Filters>
      <div className="mt-4">{err ? <None t={err} /> : !rows ? <p className="py-10 text-center text-sm text-gray-500">Loading…</p> : !list.length ? <None t="No stock movements in these dates." /> :
        <TableRoot><Table>
          <TableHead><TableRow>{["Date", "Location", "Item", "Type"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell className="text-right">Change</TableHeaderCell><TableHeaderCell className="text-right">Quantity after</TableHeaderCell>{["Reference", "Note", "By"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
          <TableBody>{list.map((r, i) => { const it: any = itemOf(r.item_id) || {}, d = +r.delta || 0; return (
            <TableRow key={i}>
              <TableCell className="whitespace-nowrap">{dtz(r.counted_at)}</TableCell><TableCell>{name(r.branch_id)}</TableCell>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{it.name || "(deleted item)"}</TableCell><TableCell>{moveType(r)}</TableCell>
              <TableCell className={cx("whitespace-nowrap text-right font-semibold tabular-nums", d < 0 ? "text-red-600 dark:text-red-500" : d > 0 ? "text-emerald-600 dark:text-emerald-500" : "")}>{d > 0 ? "+" : ""}{n2(d)} {it.storageUnit || ""}</TableCell>
              <TableCell className="text-right tabular-nums">{n2(r.qty)}</TableCell><TableCell className="font-mono text-xs">{r.batch || ""}</TableCell><TableCell>{r.note || ""}</TableCell><TableCell>{r.counted_by || ""}</TableCell>
            </TableRow>); })}</TableBody>
        </Table></TableRoot>}</div>
    </>);
}

/* ---------------- Purchases received ---------------- */
export function Purchases() {
  const s = useDocData(), nav = useNavigate();
  const [r0] = useState(() => range0(29)), [from, setFrom] = useState(r0.from), [to, setTo] = useState(r0.to), [brand, setBrand] = useState(""), [loc, setLoc] = useState("");
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const tz = tzOf(s.settings.find(x => x.id === "company")), { has } = locsOf(s, brand), itemOf = (id: string) => s.inv_items.find(i => i.id === id);
  const docs = s.inv_docs.filter(d => live(d) && d.kind === "purchase" && d.status === "closed" && (!loc || d.locationId === loc) && (!brand || (d.brandId ? d.brandId === brand : has(d.locationId))))
    .filter(d => { const t = d.receivedAt || d.submittedAt || d.createdAt, day = t ? bizDateOf(t, tz) : ""; return day >= from && day <= to; });
  const m: Record<string, any> = {}; docs.forEach(d => (d.items || []).forEach((l: any) => { const k = l.itemId + "|" + (d.supplierId || ""); const r = m[k] ||= { itemId: l.itemId, sup: d.supplierId, qty: 0, total: 0 }; r.qty += +l.qty || 0; r.total += (+l.qty || 0) * (+l.cost || +(itemOf(l.itemId)?.cost) || 0); }));
  const rows = (Object.values(m) as any[]).sort((a, b) => b.total - a.total), total = rows.reduce((a, r) => a + r.total, 0), sup = (id: string) => String(s.suppliers.find(x => x.id === id)?.name || "—");
  const exp = () => xl("purchases-received.csv", [["Item", "Supplier", "Quantity", "Unit", "Average cost", "Total cost"], ...rows.map(r => { const it: any = itemOf(r.itemId) || {}; return [it.name, sup(r.sup), r.qty, it.storageUnit, r.qty ? +(r.total / r.qty).toFixed(5) : 0, +r.total.toFixed(5)]; })]);
  return (
    <>
      <Top title="Purchases received" desc="What was received from suppliers (closed purchasing), by item and supplier, with quantities and cost." onExport={exp} can={rows.length > 0} />
      <Filters s={s} brand={brand} setBrand={setBrand} loc={loc} setLoc={setLoc} from={from} to={to} setRange={(a, b) => { setFrom(a); setTo(b); }} />
      <dl className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">{([["Purchases received", String(docs.length)], ["Total cost", money(total)], ["Items", String(new Set(rows.map(r => r.itemId)).size)], ["Suppliers", String(new Set(docs.map(d => d.supplierId)).size)]] as const).map(([l, v]) =>
        <Card key={l}><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</dd></Card>)}</dl>
      <div className="mt-6">{!rows.length ? <None t="No purchases received in these dates." /> :
        <TableRoot><Table>
          <TableHead><TableRow><TableHeaderCell>Item</TableHeaderCell><TableHeaderCell>Supplier</TableHeaderCell>{["Quantity", "Average cost", "Total cost"].map(h => <TableHeaderCell key={h} className="text-right">{h}</TableHeaderCell>)}</TableRow></TableHead>
          <TableBody>{rows.map(r => { const it: any = itemOf(r.itemId) || {}; return (
            <TableRow key={r.itemId + "|" + r.sup} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => { void nav("/inventory/items/" + r.itemId); }}>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{it.name || "(deleted item)"}</TableCell><TableCell>{sup(r.sup)}</TableCell>
              <TableCell className="text-right tabular-nums">{n2(r.qty)} {it.storageUnit || ""}</TableCell><TableCell className="text-right tabular-nums">{money(r.qty ? r.total / r.qty : 0)}</TableCell><TableCell className="text-right tabular-nums">{money(r.total)}</TableCell>
            </TableRow>); })}</TableBody>
          <TableFoot><TableRow><TableHeaderCell colSpan={4}>Total</TableHeaderCell><TableHeaderCell className="text-right tabular-nums">{money(total)}</TableHeaderCell></TableRow></TableFoot>
        </Table></TableRoot>}</div>
    </>);
}
