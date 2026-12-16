import { RiArrowLeftSLine, RiDownload2Line } from "@remixicon/react";
import { InfoList, PageHead } from "../ui/Record";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
// Order Transactions: what each completed sale took out of stock (Consumption From Order) and what voided sales put back (Return From Order).
// Read from the order_transactions table, 50 per page, newest first, for the chosen store; a transaction opens as its own page with its items.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { sb } from "@/lib/supabase";
import { fmtDate, fmtDateTime, money } from "@/lib/util";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { live, useS } from "../crud/crud-lib";
import { EmptyState } from "../ui/EmptyState";
import { Pager } from "../ui/Pager";
import { toast } from "../ui/toast-lib";
import { csv } from "./em";
import { StoreFilter } from "./Team";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { cutOf, tzOf } from "../ui/date-lib";
import { bizDayAt } from "./orders-lib";
import { t as tr, nm, ltr, dLoc } from "@/lib/i18n";

const PER = 50, EXPORT_MAX = 20000;
const n2 = (v: any) => (+v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const dmy = (d: string) => d ? d.slice(0, 10).split("-").reverse().join("-") : "—";
const kindName = (k: string) => k === "return" ? "Return From Order" : "Consumption From Order";   // English: the CSV file; shown with tr()
// a date and time as shown: dd-mm-yyyy and the 12-hour time in the page's language
const dtL = (v?: string | null) => { if (!v) return "—"; const d = new Date(v); return isNaN(+d) ? "—" : ltr(fmtDate(v)) + " " + d.toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }); };

export default function OrderTxPage() {
  const s = useS(["branches", "brands", "inv_items", "settings", "day_closes"]);
  const [sp, setSp] = useSearchParams(), openId = sp.get("id");
  const [brand, setBrand] = useState(""), [branch, setBranch] = useState(""), [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[] | null>(null), [count, setCount] = useState(0), [err, setErr] = useState(""), [one, setOne] = useState<any>(null);
  const brIds = s ? s.branches.filter(b => live(b) && (!brand || brand.split(",").includes(b.brandId))).map(b => b.id) : [];
  const listKey = JSON.stringify([!!s, brand, branch, page]), [listSeen, setListSeen] = useState<string | null>(null);
  if (listKey !== listSeen) { setListSeen(listKey); if (s) setRows(null); }
  // the transactions for the chosen stores, newest first (the list shows one page, Export all of them)
  const txQ = (count = false) => { let q = sb.from("order_transactions").select("*", count ? { count: "exact" } : undefined).order("created_at", { ascending: false }).order("id");
    if (branch) q = q.in("branch_id", branch.split(",")); else if (brand) q = q.in("branch_id", brIds.length ? brIds : ["-"]); return q; };
  const [exporting, setExporting] = useState(false);
  useEffect(() => { if (!s) return; let off = false;
    txQ(true).range((page - 1) * PER, page * PER - 1).then(({ data, error, count }) => { if (off) return; if (error) { setErr(error.message); setRows([]); } else { setErr(""); setRows(data || []); setCount(count ?? (page - 1) * PER + (data || []).length); } });
    return () => { off = true; }; }, [!!s, brand, branch, page]); // eslint-disable-line react-hooks/exhaustive-deps
  // an opened transaction that isn't on this page (a shared link) is loaded on its own
  const [oneSeen, setOneSeen] = useState<[string | null, any[] | null] | null>(null);
  if (!oneSeen || oneSeen[0] !== openId || oneSeen[1] !== rows) { setOneSeen([openId, rows]); if (!openId) setOne(null); else { setOne(rows?.find(x => x.id === openId) || null); } }   // another transaction: not the last one while it loads
  useEffect(() => { if (!openId || rows?.find(x => x.id === openId)) return; let off = false;
    void sb.from("order_transactions").select("*").eq("id", openId).maybeSingle().then(({ data }) => { if (!off) setOne(data || false); }); return () => { off = true; }; }, [openId, rows]);
  if (!s) return null;
  const bName = (id: string) => s.branches.find(b => b.id === id)?.name || "—", bLbl = (id: string) => nm(s.branches.find(b => b.id === id)) || "—";
  const co: any = s.settings.find(x => x.id === "company") || {};
  // the business day of the sale: a store's day starts at its day start (or the company's day end); a day ended early starts the next one
  const bizDate = (t: any, bid?: string) => { if (!t) return ""; const ms = +new Date(t); return bizDayAt(ms, bid, tzOf(co), cutOf(s.branches.find(b => b.id === bid)?.settings?.dayStart || co.dayEnd), s.day_closes); };   // in the business's time zone
  const bd = (r: any) => dmy(bizDate(r.created_at, r.branch_id) || String(r.created_at || "").slice(0, 10));
  const open = (id: string | null) => { const n = new URLSearchParams(sp); if (id) n.set("id", id); else n.delete("id"); setSp(n); scrollTo(0, 0); };

  if (openId) {
    if (one === null) return null;
    if (one === false) return <><PageBreadcrumb pageTitle={tr("Order Transactions")} /><EmptyState text={tr("This transaction wasn't found.")}><Button type="button" variant="secondary" onClick={() => open(null)}>{tr("Back")}</Button></EmptyState></>;
    const r = one, ret = r.kind === "return", item = (id: string) => s.inv_items.find(i => i.id === id);
    const print = () => { const w = window.open("", "_blank", "width=820,height=900"); if (!w) return toast(tr("Allow pop-ups to print"), "error");
      const rtl = document.documentElement.dir === "rtl", title = tr(ret ? "Return from order ({ref})" : "Consumption from order ({ref})", { ref: r.ref });
      const e = (v: any) => String(v ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[c]);
      w.document.write(`<html lang="${rtl ? "ar" : "en"}" dir="${rtl ? "rtl" : "ltr"}"><title>${e(r.ref)}</title><style>body{font:14px system-ui;padding:24px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:start}td:last-child,th:last-child{text-align:end}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.g span{display:block;color:#666;font-size:12px}</style>
        <h1>${e(title)}</h1><div class="g">${[["Store", bLbl(r.branch_id)], ["Business Date", ltr(bd(r))], ["Submitted At", dtL(r.created_at)], ["Order Reference", ltr(r.order_no) || "—"], ["Total Cost", money(r.total_cost)]].map(([l, v]) => `<div><span>${e(tr(l))}</span>${e(v)}</div>`).join("")}</div>
        <table><thead><tr><th>${e(tr("Name"))}</th><th>${e(tr("Quantity"))}</th></tr></thead><tbody>${(r.items || []).map((x: any) => { const it = item(x.itemId); return `<tr><td>${e(nm(it) || tr("(deleted item)"))}</td><td>${n2(x.qty)} ${e(it?.storageUnit || "")}</td></tr>`; }).join("")}</tbody></table><script>window.onload=()=>window.print()</script></html>`); w.document.close(); };
    return <>
      <PageBreadcrumb pageTitle={tr("Order Transactions")} current={r.ref} />
      <PageHead back={<><Button type="button" variant="secondary" onClick={() => open(null)} className="gap-1.5 px-2.5 py-1.5"><RiArrowLeftSLine className="size-4 rtl:-scale-x-100" />{tr("Order Transactions")}</Button></>} title={tr(ret ? "Return from order ({ref})" : "Consumption from order ({ref})", { ref: ltr(r.ref) })} badges={<><Badge variant="success">{tr("Closed")}</Badge>
        <Button type="button" variant="secondary" className="ms-auto" onClick={print}>{tr("Print")}</Button></>} />
      <InfoList rows={[[tr("Store"), bLbl(r.branch_id)], [tr("Business Date"), ltr(bd(r))], [tr("Submitted At"), dtL(r.created_at)], [tr("Order Reference"), r.order_no ? ltr(String(r.order_no)) : "—"], [tr("Type"), tr(kindName(r.kind))], [tr("Total Cost"), money(r.total_cost)]] as [string, React.ReactNode][]} />
      <div className="space-y-3"><h3 className="border-b border-gray-200 px-5 py-4 text-base font-medium text-gray-800 dark:border-gray-800 dark:text-gray-50">{tr("Items")}</h3>
        <div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>{tr("Name")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Quantity")}</TableHeaderCell></TableRow></TableHead><TableBody>
          {(r.items || []).map((x: any, i: number) => { const it = item(x.itemId); return <TableRow key={i} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{nm(it) || tr("(deleted item)")}</TableCell><TableCell className="text-end">{n2(x.qty)} {it?.storageUnit || ""}</TableCell></TableRow>; })}
          {!(r.items || []).length && <TableRow><TableCell colSpan={2} className="text-center text-gray-500 dark:text-gray-400">{tr("No items.")}</TableCell></TableRow>}</TableBody></Table></div></div>
    </>;
  }

  async function exportAll() {
    setExporting(true);
    try {
      const all: any[] = [];
      for (let from = 0; from < EXPORT_MAX; from += 1000) { const r = await txQ().range(from, from + 999); if (r.error) throw r.error; all.push(...r.data); if (r.data.length < 1000) break; }
      csv("order-transactions.csv", [["Reference", "Store", "Order Reference", "Type", "Business Date", "Created"], ...all.slice(0, EXPORT_MAX).map(r => [r.ref, bName(r.branch_id), r.order_no || "", kindName(r.kind), bd(r), fmtDateTime(r.created_at)])]);
      if (all.length >= EXPORT_MAX) toast(tr("Export stops at {n} transactions. Pick one store to get the rest.", { n: EXPORT_MAX.toLocaleString("en-US") }), "error");
    } catch (e: any) { toast(tr("Couldn't export: {x}", { x: String(e?.message || e) }), "error"); }
    setExporting(false);
  }
  const pages = Math.max(1, Math.ceil(count / PER));
  return <>
    <PageBreadcrumb pageTitle={tr("Order Transactions")} />
    <p className="mb-5 text-sm text-gray-500 dark:text-gray-400">{tr("Every completed sale takes its recipe ingredients (item and options, for its order type) out of the store's stock. Voided sales put them back.")}</p>
    <div className="space-y-3">
      <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center dark:border-gray-800">
        <StoreFilter s={s as any} brand={brand} setBrand={v => { setBrand(v); setPage(1); }} branch={branch} setBranch={v => { setBranch(v); setPage(1); }} />
        <Button type="button" variant="secondary" className="gap-2 sm:ms-auto" disabled={!rows?.length || exporting} onClick={() => void exportAll()}><RiDownload2Line className="size-5" />{exporting ? tr("Exporting…") : tr("Export")}</Button>
      </div>
      {err ? <EmptyState text={tr("Couldn't load the transactions: {x}", { x: err })} /> : rows === null ? <p className="p-10 text-center text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p> : !rows.length ? <EmptyState text={tr("No transactions yet")} /> :
        <div className="overflow-x-auto"><Table className="w-full min-w-[760px]"><TableHead><TableRow>{["Reference", "Store", "Order Reference", "Type", "Business Date", "Created"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
          {rows.map(r => <TableRow key={r.id} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => open(r.id)} {...rowKeys(() => open(r.id))}>
            <TableCell className="font-medium text-gray-900 dark:text-gray-50">{ltr(r.ref)}</TableCell><TableCell>{bLbl(r.branch_id)}</TableCell><TableCell>{ltr(r.order_no) || "—"}</TableCell>
            <TableCell><Badge variant={r.kind === "return" ? "warning" : "default"}>{tr(kindName(r.kind))}</Badge></TableCell><TableCell>{ltr(bd(r))}</TableCell><TableCell>{dtL(r.created_at)}</TableCell></TableRow>)}</TableBody></Table></div>}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-200 px-4 py-3 sm:flex-row dark:border-gray-800">
        <span className="text-sm text-gray-500 dark:text-gray-400">{count === 1 ? tr("1 transaction") : tr("{n} transactions", { n: count })}</span>{pages > 1 && <Pager currentPage={page} totalPages={pages} onPageChange={setPage} />}</div>
    </div>
  </>;
}
