// Order transactions (Inventory → Order transactions): what each completed sale took out of stock (Consumption from order) and
// what voided sales put back (Return from order), from order_transactions, 50 per page, newest first; one opens with its items.
// Same data and export as the previous back office (skwyd/pages/OrderTx.tsx).
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine, RiArrowLeftSLine, RiArrowRightSLine, RiDownload2Line, RiPrinterLine } from "@remixicon/react";
import { useCol, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { fmtDateTime, money } from "@/lib/util";
import { cutOf, tzOf } from "@/skwyd/ui/date-lib";
import { bizDayAt } from "@/skwyd/pages/orders-lib";
import { csv } from "@/skwyd/pages/em";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { n2 } from "../invdocs-lib";
import { Err, None } from "../ui/Sections";

const PER = 50, EXPORT_MAX = 20000;
const live = (r: Row) => !r.deleted;
const dmy = (d: string) => !d ? "—" : d.slice(0, 10).split("-").reverse().join("-");
const kindName = (k: string) => k === "return" ? "Return from order" : "Consumption from order";

/** the business day of a sale: a store's day starts at its day start (or the company's day end) */
function useBizDay() {
  const stores = useCol("branches") || [], sets = useCol("settings") || [], closes = useCol("day_closes") || [];
  const co: any = sets.find(x => x.id === "company") || {};
  return (r: any) => { const t = r.created_at; if (!t) return "—"; const d = bizDayAt(+new Date(t), r.branch_id, tzOf(co), cutOf(stores.find(b => b.id === r.branch_id)?.settings?.dayStart || co.dayEnd), closes); return dmy(d || String(t).slice(0, 10)); };
}

export function OrderTxList() {
  const stores = useCol("branches"), brands = useCol("brands") || [], nav = useNavigate(), bd = useBizDay();
  const [brand, setBrand] = useState(""), [store, setStore] = useState(""), [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[] | null>(null), [count, setCount] = useState(0), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const ids = (stores || []).filter(b => live(b) && (!brand || b.brandId === brand)).map(b => b.id);
  const q = (withCount = false) => { let x = sb.from("order_transactions").select("*", withCount ? { count: "exact" } : undefined).order("created_at", { ascending: false }).order("id");
    if (store) x = x.eq("branch_id", store); else if (brand) x = x.in("branch_id", ids.length ? ids : ["-"]); return x; };
  const key = JSON.stringify([!!stores, brand, store, page]), [seen, setSeen] = useState("");
  if (key !== seen) { setSeen(key); setRows(null); }
  useEffect(() => { if (!stores) return; let off = false;
    void q(true).range((page - 1) * PER, page * PER - 1).then(({ data, error, count: c }) => { if (off) return; if (error) { setErr(error.message); setRows([]); } else { setErr(""); setRows(data || []); setCount(c ?? (page - 1) * PER + (data || []).length); } });
    return () => { off = true; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!stores) return <p className="text-sm text-gray-500">Loading…</p>;
  const sName = (id: string) => String(stores.find(b => b.id === id)?.name || "—"), pages = Math.max(1, Math.ceil(count / PER));
  async function exportAll() {
    setBusy(true); setErr("");
    try { const all: any[] = [];
      for (let from = 0; from < EXPORT_MAX; from += 1000) { const r = await q().range(from, from + 999); if (r.error) throw r.error; all.push(...r.data); if (r.data.length < 1000) break; }
      csv("order-transactions.csv", [["Reference", "Store", "Order reference", "Type", "Business date", "Created"], ...all.slice(0, EXPORT_MAX).map(r => [r.ref, sName(r.branch_id), r.order_no || "", kindName(r.kind), bd(r), fmtDateTime(r.created_at)])]);
      if (all.length >= EXPORT_MAX) setErr(`Export stops at ${EXPORT_MAX.toLocaleString("en-US")} transactions. Pick one store to get the rest.`); }
    catch (e: any) { setErr("Couldn't export: " + (e?.message || e)); }
    setBusy(false);
  }
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl"><h2 className="font-semibold text-gray-900 dark:text-gray-50">Order transactions</h2>
          <p className="mt-1 text-sm text-gray-500">Every completed sale takes its recipe ingredients (item and options, for its order type) out of the store's stock. Voided sales put them back.</p></div>
        <Button variant="secondary" className="gap-2" disabled={!rows?.length} isLoading={busy} onClick={() => { void exportAll(); }}><RiDownload2Line className="-ml-1 size-4" aria-hidden="true" />Export</Button>
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        {brands.filter(live).length > 1 && <Select value={brand || "all"} onValueChange={v => { setBrand(v === "all" ? "" : v); setStore(""); setPage(1); }}><SelectTrigger className="w-full sm:w-44" aria-label="Brand"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All brands</SelectItem>{brands.filter(live).map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>}
        <Select value={store || "all"} onValueChange={v => { setStore(v === "all" ? "" : v); setPage(1); }}><SelectTrigger className="w-full sm:w-52" aria-label="Store"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All stores</SelectItem>{stores.filter(b => live(b) && (!brand || b.brandId === brand)).map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>
      </div>
      <Err t={err} />
      <div className="mt-4">{rows === null ? <p className="py-10 text-center text-sm text-gray-500">Loading…</p> : !rows.length ? <None t="No transactions yet." /> :
        <TableRoot><Table>
          <TableHead><TableRow>{["Reference", "Store", "Order reference", "Type", "Business date", "Created"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
          <TableBody>{rows.map(r => (
            <TableRow key={r.id} tabIndex={0} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => { void nav("/inventory/order-transactions/" + r.id); }} onKeyDown={e => { if (e.key === "Enter") void nav("/inventory/order-transactions/" + r.id); }}>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{r.ref}</TableCell><TableCell>{sName(r.branch_id)}</TableCell><TableCell>{r.order_no || "—"}</TableCell>
              <TableCell><Badge variant={r.kind === "return" ? "warning" : "default"}>{kindName(r.kind)}</Badge></TableCell><TableCell>{bd(r)}</TableCell><TableCell className="whitespace-nowrap">{fmtDateTime(r.created_at)}</TableCell>
            </TableRow>))}</TableBody>
        </Table></TableRoot>}</div>
      <div className="mt-3 flex items-center justify-between">
        <p className="text-sm tabular-nums text-gray-500">{count.toLocaleString()} transaction{count === 1 ? "" : "s"}</p>
        {pages > 1 && <div className="flex items-center gap-1.5"><span className="mr-2 text-sm text-gray-500">Page {page} of {pages}</span>
          <Button variant="secondary" className="p-1.5" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><RiArrowLeftSLine className="size-4" aria-hidden="true" /></Button>
          <Button variant="secondary" className="p-1.5" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(p => p + 1)}><RiArrowRightSLine className="size-4" aria-hidden="true" /></Button></div>}
      </div>
    </>);
}

export function OrderTxOne() {
  const { id = "" } = useParams(), stores = useCol("branches") || [], items = useCol("inv_items") || [], bd = useBizDay();
  const [r, setR] = useState<any>(undefined), [seen, setSeen] = useState(id);
  if (id !== seen) { setSeen(id); setR(undefined); }
  useEffect(() => { let off = false; void sb.from("order_transactions").select("*").eq("id", id).maybeSingle().then(({ data }) => { if (!off) setR(data || null); }); return () => { off = true; }; }, [id]);
  const back = <Link to="/inventory/order-transactions" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Order transactions</Link>;
  if (r === undefined) return <>{back}<p className="mt-6 text-sm text-gray-500">Loading…</p></>;
  if (!r) return <>{back}<div className="mt-6"><None t="This transaction wasn't found." /></div></>;
  const ret = r.kind === "return", item = (iid: string) => items.find(i => i.id === iid), sName = String(stores.find(b => b.id === r.branch_id)?.name || "—");
  const info: [string, string][] = [["Store", sName], ["Business date", bd(r)], ["Submitted at", fmtDateTime(r.created_at)], ["Order reference", r.order_no ? String(r.order_no) : "—"], ["Type", kindName(r.kind)], ["Total cost", money(+r.total_cost || 0)]];
  return (
    <>
      {back}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div className="flex items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{ret ? "Return" : "Consumption"} from order {r.ref}</h1><Badge variant="success">Closed</Badge></div>
        <Button variant="secondary" className="gap-2" onClick={() => window.print()}><RiPrinterLine className="-ml-1 size-4" aria-hidden="true" />Print</Button>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">{info.map(([l, v]) => <Card key={l} className="p-4"><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 font-medium text-gray-900 dark:text-gray-50">{v}</dd></Card>)}</dl>
      <h2 className="mt-8 font-semibold text-gray-900 dark:text-gray-50">Items</h2>
      <TableRoot className="mt-3"><Table>
        <TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell className="text-right">Quantity</TableHeaderCell></TableRow></TableHead>
        <TableBody>{(r.items || []).map((x: any, i: number) => { const it = item(x.itemId); return <TableRow key={i}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{it?.name || "(deleted item)"}</TableCell><TableCell className="text-right tabular-nums">{n2(x.qty)} {it?.storageUnit || ""}</TableCell></TableRow>; })}
          {!(r.items || []).length && <TableRow><TableCell colSpan={2} className="text-center">No items.</TableCell></TableRow>}</TableBody>
      </Table></TableRoot>
    </>);
}
