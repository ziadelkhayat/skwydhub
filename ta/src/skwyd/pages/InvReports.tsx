import { RiArrowLeftSLine, RiDownload2Line, RiRefreshLine } from "@remixicon/react";
import { FilterPop } from "../ui/ListFilters";
import { TitleActions } from "@/components/shared/page-title";
import { Card } from "@/components/tremor/Card";
import { FilterSelect, inSel } from "@/components/tremor/data-table/FilterSelect";
import { Searchbar } from "@/components/tremor/Searchbar";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Inventory Reports: Inventory Levels (one store or warehouse, All / Low Level), Inventory History (rpc skwyd_inv_history) and Purchasing
// (purchases received by item and supplier). Same data, filters and exports as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageActions } from "@/components/shared/page-title";
import { Button } from "@/components/tremor/Button";
import { money, openWin } from "@/lib/util";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { RangeInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { SegTabs } from "../ui/SegTabs";
import { addDays, csv, dmy, hm, today, who } from "./em";
import { addDay, bizDateOf, dayStart, tzOf } from "../ui/date-lib";
import { levelOf, levelState, levelsDoc, LVL_TXT, moveType, packOf, rpcAll, stockAll, supLinks, toOrder, unitCost } from "./inv-lib";
import { Badge } from "@/components/tremor/Badge";
import { Callout } from "@/components/tremor/Callout";
import { useAuth } from "@/lib/auth-context";
import { newId, put, refresh } from "@/lib/db";
import { askYes } from "../ui/confirm-lib";
import { toast } from "../ui/toast-lib";

const n2 = (v: any) => (+v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const fx = (v: any) => (+v || 0).toLocaleString("en-US", { maximumFractionDigits: 5 });
function locsOf(s: S, brand: string) {
  const locBrand = (id: string) => s.branches.find(b => b.id === id)?.brandId || s.warehouses.find(w => w.id === id)?.brandId || "";
  const has = (id: string) => !brand || !locBrand(id) || inSel(brand, locBrand(id));
  const locs: [string, string][] = [...s.branches.filter(b => live(b) && b.active !== false && (!brand || inSel(brand, b.brandId))).map(b => [b.id, b.name] as [string, string]), ...s.warehouses.filter(w => live(w) && has(w.id)).map(w => [w.id, w.name + (w.reference ? ` (${w.reference})` : "")] as [string, string])];
  const name = (id?: string) => s.branches.find(b => b.id === id)?.name || s.warehouses.find(w => w.id === id)?.name || "—";
  return { locs, name, has };
}
const Head = ({ title, back, children }: { title: string; back: () => void; children?: React.ReactNode }) => <>
  {/* Foodics report header: Back above the title, the report's buttons beside it */}
  <Button type="button" variant="ghost" onClick={back} className="-ms-3 mb-1 gap-1 font-normal in-[.bo]:ms-0 in-[.bo]:min-h-0 in-[.bo]:gap-2 in-[.bo]:border-0 in-[.bo]:bg-transparent in-[.bo]:p-0 in-[.bo]:text-base in-[.bo]:underline in-[.bo]:underline-offset-2 in-[.bo]:shadow-none"><RiArrowLeftSLine className="size-5" />Back</Button>
  <PageBreadcrumb pageTitle={title} />
  {children && <PageActions>{children}</PageActions>}</>;
const BrandSel = ({ s, v, set }: { s: S; v: string; set: (x: string) => void }) => <FilterSelect multiple title="Brand" value={v} onChange={v => set(v)} all="All Brands" options={s.brands.filter(live).map(b => ({ value: String(b.id), label: String(b.name) }))} />;

export function InvLevelsPage() {
  const s = useS(["inv_items", "inv_categories", "branches", "warehouses", "brands", "settings", "suppliers"]), nav = useNavigate(), { staff } = useAuth(), [sp] = useSearchParams();
  const [brand, setBrand] = useState(""), [loc0, setLoc] = useState(sp.get("loc") || ""), [cat, setCat] = useState(""), [q, setQ] = useState(""), [low, setLow] = useState(sp.get("low") ? "low" : "all"), [stock, setStock] = useState<Record<string, Record<string, number>> | null>(null), [tick, setTick] = useState(0), [busy, setBusy] = useState(false);
  const stockKey = JSON.stringify(tick), [stockSeen, setStockSeen] = useState<string | null>(null);
  if (stockKey !== stockSeen) { setStockSeen(stockKey); setStock(null); }
  useEffect(() => { void stockAll().then(({ data, error }) => { if (error) toast("Couldn't load stock levels: " + error.message, "error"); const m: any = {}; (data || []).forEach((r: any) => (m[r.location_id] ||= {})[r.item_id] = +r.qty); setStock(m); }); }, [tick]);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const { locs } = locsOf(s, brand), loc = locs.some(([id]) => id === loc0) ? loc0 : locs[0]?.[0] || "", uc = unitCost(s.inv_items), qq = q.trim().toLowerCase();
  const levels = levelsDoc(s.settings), links = supLinks(s.settings);
  const catNames = (() => { const m = s.inv_categories.filter(live).map(c => c.name); s.inv_items.forEach(i => { if (i.category && !m.includes(i.category)) m.push(i.category); }); return m.sort((a, b) => a.localeCompare(b)); })();
  const TAB: Record<string, string[]> = { low: ["out", "low"], par: ["out", "low", "par"], over: ["over"] };
  const rows = s.inv_items.filter(live).filter(i => inSel(cat, i.category) && (!qq || (i.name + " " + (i.sku || "") + " " + (i.barcode || "")).toLowerCase().includes(qq)))
    .sort((a, b) => (a.sku || "").localeCompare(b.sku || "", undefined, { numeric: true }) || a.name.localeCompare(b.name))
    .map(it => { const qn = loc ? stock?.[loc]?.[it.id] : undefined, cost = +uc(it) || 0, lv = levelOf(levels, it.id, loc, it), st = levelState(qn, lv); return { it, qn, cost, value: (+(qn ?? 0) || 0) * cost, lv, st, need: ["out", "low", "par"].includes(st) ? toOrder(qn, lv) : 0 }; })
    .filter(r => low === "all" || TAB[low].includes(r.st));
  const cnt = (k: string) => stock ? s.inv_items.filter(live).filter(it => TAB[k].includes(levelState(stock[loc]?.[it.id], levelOf(levels, it.id, loc, it)))).length : 0;
  const lv = (v?: number) => v == null ? "—" : fx(v);
  // one purchase order draft per supplier for what's under par here, in whole packs when the supplier sells in packs
  async function makePo() {
    const need = rows.filter(r => r.need > 0); if (!need.length) return toast("Nothing here is below par.", "error");
    const by: Record<string, any[]> = {};
    need.forEach(r => { const l = links.find(x => x.itemId === r.it.id), pk = l && packOf(links, l.supplierId, r.it.id), size = +(pk?.packSize || 0);
      const qty = size > 0 ? Math.ceil(r.need / size - 1e-9) * size : r.need, cost = size > 0 && pk?.packCost != null ? +pk.packCost / size : +r.it.cost || 0;
      (by[l?.supplierId || ""] ||= []).push({ itemId: r.it.id, qty: +qty.toFixed(4), cost: +cost.toFixed(5) }); });
    const sups = Object.keys(by), name = (id: string) => s!.suppliers.find(x => x.id === id)?.name || "no supplier";
    if (!(await askYes(`Create ${sups.length} purchase order draft${sups.length > 1 ? "s" : ""} for ${locs.find(x => x[0] === loc)?.[1] || "this place"}?\n\n${sups.map(k => `${name(k)}: ${by[k].length} item${by[k].length > 1 ? "s" : ""}`).join("\n")}\n\nQuantities bring each item back to its par level${links.some(l => +(l.packSize || 0) > 0) ? ", rounded up to whole packs" : ""}. Check them before submitting.`, "Create"))) return;
    setBusy(true);
    try { for (const k of sups) await put("inv_docs", newId("idoc"), { kind: "purchase", reason: "po", status: "draft", createdBy: who(staff), locationId: loc, supplierId: k || null, items: by[k], additionalCost: 0, direction: "deduct", notes: "From Inventory Levels (below par)" });
      refresh("inv_docs"); toast(`${sups.length} purchase order draft${sups.length > 1 ? "s" : ""} created`); void nav("/po"); }
    catch (e: any) { toast("Couldn't create: " + (e?.message || e), "error"); } finally { setBusy(false); }
  }
  return (
    <>
      <Head title="Inventory Levels" back={() => nav("/inventory-reports")}>
        <Button type="button" variant="secondary" onClick={() => csv("inventory-levels.csv", [["Name", "SKU", "Barcode", "Storage Unit", "Quantity", "Minimum", "Par", "Maximum", "Status", "To Order", "Cost Per Unit", "Total Cost"], ...rows.map(r => [r.it.name, r.it.sku || "", r.it.barcode || "", r.it.storageUnit || "", r.qn ?? 0, r.lv.min ?? "", r.lv.par ?? "", r.lv.max ?? "", LVL_TXT[r.st][0], r.need || "", r.cost, +r.value.toFixed(5)])])} className="gap-2"><RiDownload2Line className="size-5" />Export</Button>
        <Button type="button" variant="secondary" onClick={() => setTick(t => t + 1)} className="gap-2 in-[.bo]:hidden"><RiRefreshLine className="size-5" />Refresh</Button>
        <Button type="button" disabled={busy || !stock || !rows.some(r => r.need > 0)} onClick={() => void makePo()}>{busy ? "Creating…" : "Create Purchase Order"}</Button></Head>
      {stock && cnt("low") > 0 && <Callout className="mb-4 in-[.bo]:hidden" variant="error" title={`${cnt("low")} item${cnt("low") > 1 ? "s are" : " is"} out of stock or below the minimum here`}>Open the Low Level tab, then Create Purchase Order to order them back up to par.</Callout>}
      <div className="space-y-3 in-[.bo]:space-y-0 in-[.bo]:overflow-hidden in-[.bo]:rounded-lg in-[.bo]:bg-white in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:border dark:in-[.bo]:border-gray-800 dark:in-[.bo]:bg-gray-950 in-[.bo]:[&>*:not(:last-child)]:px-5 in-[.bo]:[&>*:not(:last-child)]:py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <SegTabs value={low} onChange={setLow} items={[["all", "All"], ["low", `Low Level${stock ? ` (${cnt("low")})` : ""}`], ["par", `Below Par${stock ? ` (${cnt("par")})` : ""}`], ["over", "Above Maximum"]]} />
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center"><TitleActions><BrandSel s={s} v={brand} set={setBrand} />
            <FilterSelect title="Store" value={loc} onChange={v => setLoc(v)} required options={locs.map(([id, n]) => ({ value: String(id), label: String(n) }))} /></TitleActions>
            <FilterPop count={cat ? 1 : 0} onReset={() => setCat("")}><FilterSelect multiple title="Category" value={cat} onChange={v => setCat(v)} all="All categories" options={catNames.map(n => ({ value: String(n), label: String(n) }))} /></FilterPop>
            <Searchbar type="search" className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px] in-[.bo]:hidden" placeholder="Search..." value={q} onChange={e => setQ(e.target.value)} /></div>
        </div>
        <div className="relative overflow-x-auto">
          {!locs.length ? <EmptyState text="Add a store or a warehouse first." /> : !stock ? <EmptyState text="Loading stock…" /> : !rows.length ? <EmptyState text={low === "all" ? "No items." : low === "over" ? "Nothing is above its maximum." : "Nothing is below its level here. Set minimum and par levels on each inventory product (Levels)."} />
            : <Table className="min-w-full"><TableHead><TableRow>{["Name", "SKU", "Storage Unit"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}{["Quantity", "Minimum", "Par", "Maximum"].map(h => <TableHeaderCell key={h} className="text-end">{h}</TableHeaderCell>)}<TableHeaderCell>Status</TableHeaderCell>{["To Order", "Cost Per Unit", "Total Cost"].map(h => <TableHeaderCell key={h} className="text-end">{h}</TableHeaderCell>)}</TableRow></TableHead>
              <TableBody>{rows.map(r => <TableRow key={r.it.id} className="cursor-pointer hover:bg-gray-50 hover:dark:bg-gray-900" onClick={() => openWin("/inv-item?id=" + r.it.id)}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{r.it.name}</TableCell><TableCell>{r.it.sku || "—"}</TableCell><TableCell>{r.it.storageUnit || "—"}</TableCell>
                <TableCell className={"text-end" + (r.st === "low" || r.st === "out" ? " font-semibold text-red-600 dark:text-red-500" : "")}>{r.qn === undefined ? "0" : fx(r.qn)}</TableCell><TableCell className="text-end">{lv(r.lv.min)}</TableCell><TableCell className="text-end">{lv(r.lv.par)}</TableCell><TableCell className="text-end">{lv(r.lv.max)}</TableCell>
                <TableCell><Badge variant={LVL_TXT[r.st][1]}>{LVL_TXT[r.st][0]}</Badge></TableCell><TableCell className="text-end">{r.need ? fx(r.need) : "—"}</TableCell><TableCell className="text-end">{money(r.cost)}</TableCell><TableCell className="text-end">{money(r.value)}</TableCell></TableRow>)}</TableBody></Table>}
        </div>
      </div>
    </>);
}

export function InvHistoryPage() {
  const s = useS(["inv_items", "branches", "warehouses", "brands", "settings"]), nav = useNavigate();
  const tz = tzOf(s?.settings.find(x => x.id === "company")), dtz = (t?: string) => t ? dmy(bizDateOf(t, tz)) + " " + hm(t, tz) : "—";   // the business's time zone
  const [from, setFrom] = useState(addDays(today(tz), -6)), [to, setTo] = useState(today(tz)), [brand, setBrand] = useState(""), [loc, setLoc] = useState(""), [item, setItem] = useState(""), [type, setType] = useState("");
  const [rows, setRows] = useState<any[] | null>(null), [err, setErr] = useState("");
  const histKey = JSON.stringify([from, to, loc, item, tz]), [histSeen, setHistSeen] = useState<string | null>(null);
  if (histKey !== histSeen) { setHistSeen(histKey); setRows(null); setErr(""); }
  useEffect(() => { let off = false;
    void rpcAll("skwyd_inv_history", { p_from: dayStart(from, tz).toISOString(), p_to: new Date(+dayStart(addDay(to, 1), tz) - 1).toISOString(), p_loc: loc || null, p_item: item || null }).then(({ data, error }) => { if (off) return;
      if (error) { setErr(/skwyd_inv_history/.test(error.message || "") ? "Inventory history needs a database update first." : "Couldn't load the history: " + error.message); setRows([]); } else setRows(data || []); });
    return () => { off = true; }; }, [from, to, loc, item, tz]);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const { locs, name, has } = locsOf(s, brand), itemOf = (id: string) => s.inv_items.find(i => i.id === id);
  const list = (rows || []).filter(r => inSel(type, moveType(r)) && has(r.branch_id));
  return (
    <>
      <Head title="Inventory History" back={() => nav("/inventory-reports")}>
        <Button type="button" variant="secondary" onClick={() => csv("inventory-history.csv", [["Date", "Location", "Item", "Type", "Change", "Quantity after", "Unit", "Reference", "Note", "By"], ...list.map(r => { const it = itemOf(r.item_id) || {} as any; return [dtz(r.counted_at), name(r.branch_id), it.name, moveType(r), r.delta, r.qty, it.storageUnit, r.batch, r.note, r.counted_by]; })])} className="gap-2"><RiDownload2Line className="size-5" />Export</Button></Head>
      <p className="mb-6 text-sm text-gray-500 in-[.bo]:hidden dark:text-gray-400">Every stock movement: sales, returns, purchases, transfers, production, adjustments and counts.</p>
      {/* Foodics report: store and dates beside the title; the table in one card with its Filter on top */}
      <div className="space-y-3 in-[.bo]:space-y-0 in-[.bo]:overflow-hidden in-[.bo]:rounded-lg in-[.bo]:bg-white in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:border dark:in-[.bo]:border-gray-800 dark:in-[.bo]:bg-gray-950 in-[.bo]:[&>*:not(:last-child)]:px-5 in-[.bo]:[&>*:not(:last-child)]:py-3">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:flex-wrap sm:justify-end sm:px-6">
          <TitleActions><FilterSelect title="Location" value={loc} onChange={v => setLoc(v)} all="All locations" options={locs.map(([id, n]) => ({ value: String(id), label: String(n) }))} />
            <div className="sm:w-60"><RangeInput from={from} to={to} onChange={(a, b) => { if (a) { setFrom(a); setTo(b || a); } }} /></div></TitleActions>
          <FilterPop count={(brand ? 1 : 0) + (item ? 1 : 0) + (type ? 1 : 0)} onReset={() => { setBrand(""); setItem(""); setType(""); }}>
            <BrandSel s={s} v={brand} set={x => { setBrand(x); setLoc(""); }} />
            <SelectNative aria-label="Item" className="sm:w-48 in-[.bo]:w-full" value={item} onChange={e => setItem(e.target.value)}><option value="">All items</option>{s.inv_items.filter(live).sort((a, b) => a.name.localeCompare(b.name)).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}</SelectNative>
            <FilterSelect multiple title="Type" value={type} onChange={v => setType(v)} all="All types" options={["Sale", "Return", "Waste", "Purchase", "Transfer", "Transfer Loss", "Production", "Adjustment", "Count"].map(t => ({ value: String(t), label: String(t) }))} />
          </FilterPop>
        </div>
        <div className="relative overflow-x-auto">
          {err ? <EmptyState text={err} /> : !rows ? <EmptyState text="Loading…" /> : !list.length ? <EmptyState text="No stock movements in these dates." />
            : <Table className="min-w-full"><TableHead><TableRow>{["Date", "Location", "Item", "Type"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell className="text-end">Change</TableHeaderCell><TableHeaderCell className="text-end">Quantity After</TableHeaderCell>{["Reference", "Note", "By"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
              <TableBody>{list.map((r, i) => { const it = itemOf(r.item_id) || {} as any, d = +r.delta || 0; return <TableRow key={i}>
                <TableCell>{dtz(r.counted_at)}</TableCell><TableCell>{name(r.branch_id)}</TableCell><TableCell className="font-medium text-gray-900 dark:text-gray-50">{it.name || "(deleted item)"}</TableCell><TableCell>{moveType(r)}</TableCell>
                <TableCell className={"text-end font-semibold " + (d < 0 ? "text-red-600 dark:text-red-500" : d > 0 ? "text-emerald-600 dark:text-emerald-500" : "")}>{d > 0 ? "+" : ""}{n2(d)} {it.storageUnit || ""}</TableCell><TableCell className="text-end">{n2(r.qty)}</TableCell><TableCell className="font-mono text-xs">{r.batch || ""}</TableCell><TableCell>{r.note || ""}</TableCell><TableCell>{r.counted_by || ""}</TableCell></TableRow>; })}</TableBody></Table>}
        </div>
      </div>
    </>);
}

export function PurchasingReportPage() {
  const s = useS(["inv_docs", "inv_items", "suppliers", "branches", "warehouses", "brands", "settings"]), nav = useNavigate();
  const tz = tzOf(s?.settings.find(x => x.id === "company"));   // which day a delivery counts on: the business's time zone
  const [from, setFrom] = useState(addDays(today(tz), -29)), [to, setTo] = useState(today(tz)), [brand, setBrand] = useState(""), [loc, setLoc] = useState("");
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const { locs, has } = locsOf(s, brand), itemOf = (id: string) => s.inv_items.find(i => i.id === id);
  const docs = s.inv_docs.filter(d => live(d) && d.kind === "purchase" && d.status === "closed" && (!loc || d.locationId === loc) && (!brand || (d.brandId ? inSel(brand, d.brandId) : has(d.locationId))))
    .filter(d => { const t = d.receivedAt || d.submittedAt || d.createdAt, day = t ? bizDateOf(t, tz) : ""; return day >= from && day <= to; });
  const m: Record<string, any> = {}; docs.forEach(d => (d.items || []).forEach((l: any) => { const k = l.itemId + "|" + (d.supplierId || ""); const r = m[k] ||= { itemId: l.itemId, sup: d.supplierId, qty: 0, total: 0 }; r.qty += +l.qty || 0; r.total += (+l.qty || 0) * (+l.cost || +(itemOf(l.itemId)?.cost) || 0); }));
  const rows = Object.values(m).sort((a: any, b: any) => b.total - a.total) as any[], total = rows.reduce((a, r) => a + r.total, 0), sup = (id: string) => s.suppliers.find(x => x.id === id)?.name || "—";
  return (
    <>
      <Head title="Purchasing" back={() => nav("/inventory-reports")}>
        <Button type="button" variant="secondary" onClick={() => csv("purchasing.csv", [["Item", "Supplier", "Quantity", "Unit", "Average cost", "Total cost"], ...rows.map(r => { const it = itemOf(r.itemId) || {} as any; return [it.name, sup(r.sup), r.qty, it.storageUnit, r.qty ? +(r.total / r.qty).toFixed(5) : 0, +r.total.toFixed(5)]; })])} className="gap-2"><RiDownload2Line className="size-5" />Export</Button></Head>
      <p className="mb-6 text-sm text-gray-500 in-[.bo]:hidden dark:text-gray-400">What was received from suppliers (closed purchasing), with quantities and cost.</p>
      <dl className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">{[["Purchases received", String(docs.length)], ["Total cost", money(total)], ["Items", String(new Set(rows.map(r => r.itemId)).size)], ["Suppliers", String(new Set(docs.map(d => d.supplierId)).size)]].map(([l, v]) =>
        <Card key={l}><dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{l}</dt><dd className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{v}</dd></Card>)}</dl>
      <div className="space-y-3 in-[.bo]:space-y-0 in-[.bo]:overflow-hidden in-[.bo]:rounded-lg in-[.bo]:bg-white in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:border dark:in-[.bo]:border-gray-800 dark:in-[.bo]:bg-gray-950 in-[.bo]:[&>*:not(:last-child)]:px-5 in-[.bo]:[&>*:not(:last-child)]:py-3">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:flex-wrap sm:justify-end sm:px-6">
          <TitleActions><FilterSelect title="Location" value={loc} onChange={v => setLoc(v)} all="All locations" options={locs.map(([id, n]) => ({ value: String(id), label: String(n) }))} />
            <div className="sm:w-60"><RangeInput from={from} to={to} onChange={(a, b) => { if (a) { setFrom(a); setTo(b || a); } }} /></div></TitleActions>
          <FilterPop count={brand ? 1 : 0} onReset={() => { setBrand(""); setLoc(""); }}><BrandSel s={s} v={brand} set={x => { setBrand(x); setLoc(""); }} /></FilterPop></div>
        <div className="relative overflow-x-auto">
          {!rows.length ? <EmptyState text="No purchases received in these dates." /> : <Table className="min-w-full"><TableHead><TableRow><TableHeaderCell>Item</TableHeaderCell><TableHeaderCell>Supplier</TableHeaderCell>{["Quantity", "Average Cost", "Total Cost"].map(h => <TableHeaderCell key={h} className="text-end">{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{rows.map(r => { const it = itemOf(r.itemId) || {} as any; return <TableRow key={r.itemId + r.sup}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{it.name || "(deleted item)"}</TableCell><TableCell>{sup(r.sup)}</TableCell>
              <TableCell className="text-end">{n2(r.qty)} {it.storageUnit || ""}</TableCell><TableCell className="text-end">{money(r.qty ? r.total / r.qty : 0)}</TableCell><TableCell className="text-end">{money(r.total)}</TableCell></TableRow>; })}</TableBody>
            <TableFoot><TableRow><TableCell className="font-semibold text-gray-900 dark:text-gray-50" colSpan={4}>Total</TableCell><TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{money(total)}</TableCell></TableRow></TableFoot></Table>}
        </div>
      </div>
    </>);
}
