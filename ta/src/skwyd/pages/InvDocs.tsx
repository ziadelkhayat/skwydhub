import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiArrowDownSLine, RiArrowLeftSLine, RiCloseLine, RiDownload2Line, RiUpload2Line } from "@remixicon/react";
import { Callout } from "@/components/tremor/Callout";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
import { Searchbar } from "@/components/tremor/Searchbar";
import { Card } from "@/components/tremor/Card";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Inventory transactions: Purchase Orders, Purchasing, Transfer Orders, Transfers, Production, Inventory Count, Spot Check, Quantity Adjustment,
// Cost Adjustment and Count Sheets. Same documents (inventory_docs), steps, rules and database calls (skwyd_close_inv_doc, skwyd_doc_action,
// stock_counts) as the current portal, in the Tremor layout. Route: /<kind route>, a document: /<kind route>?id=… (?id=new for a new draft).
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { useAuth } from "@/lib/auth-context";
import { newId, put, refresh, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { costing, packOf, stockAll, supLinks, type SupLink } from "./inv-lib";
import { fmtDate, fmtDateTime, money, sym, openWin, isoNow, textCmp } from "@/lib/util";
import { t as tr, tc, nm, ltr, dLoc } from "@/lib/i18n";
import { cx } from "@/components/tremor/utils";
import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput, RangeInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F, L } from "../ui/kit";
import { PickDialog } from "../ui/PickDialog";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { addDays, csv, dmy, today, who } from "./em";
import { tzOf } from "../ui/date-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";

// title, plural, intro and nw (the New button) are English keys, translated where shown
type K = { kind: string; title: string; plural: string; intro: string; nw: string; loc?: 1; flow?: 1; po?: 1; count?: 1 };
const DOC_KINDS: Record<string, K> = {
  "quantity-adjustments": { kind: "quantity", nw: "New Quantity Adjustment", title: "Quantity Adjustment", plural: "Quantity Adjustment", loc: 1, intro: "Deduct waste, expired or damaged stock, or add stock found. Submitting updates the stock level of each item at the chosen store or warehouse." },
  "cost-adjustments": { kind: "cost", nw: "New Cost Adjustment", title: "Cost Adjustment", plural: "Cost Adjustment", loc: 1, intro: "Adjust your inventory value here by creating a cost adjustment transaction with the new cost of your inventory items." },
  "inventory-count": { kind: "spot", nw: "New Inventory Count", count: 1, title: "Inventory Count", plural: "Inventory Count", loc: 1, intro: "Count the stock of a store or warehouse. Submitting sets the stock level of each counted item there to the counted quantity." },
  "spot-check": { kind: "spot", nw: "New Inventory Spot Check", title: "Inventory Spot Check", plural: "Inventory Spot Check", loc: 1, intro: "The spot check captures the count of items made by the audit team. It does not change the stock levels and is only used as a reference." },
  "po": { kind: "purchase", nw: "New Purchase Order", po: 1, title: "Purchase Order", plural: "Purchase Orders", loc: 1, flow: 1, intro: "Order stock from a supplier. Submit it for approval; once approved, create the purchasing from it to receive the goods when they arrive." },
  "purchase-orders": { kind: "purchase", nw: "New Purchase", title: "Purchasing", plural: "Purchasing", loc: 1, flow: 1, intro: "Order stock from a supplier. Submit it when it's sent, then receive it when the goods arrive: receiving adds the quantities that actually arrived to the store or warehouse and updates item costs." },
  "transfer-orders": { kind: "torder", nw: "New Transfer Order", title: "Transfer Order", plural: "Transfer Orders", loc: 1, flow: 1, intro: "A store asks a warehouse (or another store) for stock. The sender fulfils it by creating a transfer with the same items, which they can adjust before sending." },
  "transfers": { kind: "transfer", nw: "New Transfer", title: "Transfer", plural: "Transfers", loc: 1, flow: 1, intro: "Move stock between stores and warehouses. Sending takes it out of the source; receiving adds what actually arrived at the destination." },
  "production": { kind: "production", nw: "New Production", title: "Production", plural: "Production", loc: 1, intro: "Make produced items (sauces, prepped proteins, noodles…) from their ingredients. Submitting adds the produced quantity to the chosen store or warehouse and takes out the ingredients used, based on each item's ingredient list." },
  "count-sheets": { kind: "sheet", nw: "New Inventory Count Sheet", title: "Inventory Count Sheet", plural: "Count Sheet", intro: "A count sheet is a saved list of items. Pick it in Inventory Count, adjustments or spot checks to load just those items." },
};
const QA_DEF = ["Waste", "Expired", "Other"], GONE = new Set(["Customer changed mind", "Wrong item entered", "Item not available", "Kitchen mistake", "Quality complaint", "Wrong order delivered", "Late delivery", "Damaged", "Theft", "Staff meal", "Sample", "Found stock"]);
// the Quantity Adjustment reasons to pick from (Manage → Lists), without the removed ones
// a reason as shown: "Expired" here means expired stock, not an expired promotion
const rsn = (r: string) => r === "Expired" ? tc("Expired", "stock") : tr(r);
const qaReasons = (s: S): string[] => { const a: any = s.settings.find(x => x.id === "app") || {}; return a.qtyReasons == null ? QA_DEF : String(a.qtyReasons).split("\n").map((x: string) => x.trim()).filter((x: string) => x && !GONE.has(x)); };
const docOf = (K: K) => (d: Row) => d.kind === K.kind && (K.kind !== "purchase" || (d.reason === "po") === !!K.po) && (K.kind !== "spot" || (d.reason === "count") === !!K.count);
const n2 = (v: any) => (+v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const fmtCost = (n: number) => money(n).replace(/(\.\d{2})$/, "$1");
const refOf = (d?: Row) => !d || !d.ref ? d?.ref || "" : d.kind === "purchase" ? String(d.ref).replace(/^P[OR]-/, d.reason === "po" ? "PO-" : "PR-") : String(d.ref);
const stTxt = (d: Row) => d.status === "closed" ? "Closed" : d.status === "pending" ? "Pending" : d.status === "rejected" ? (d.kind === "transfer" ? "Cancelled" : "Declined") : "Draft";
const St = ({ d }: { d: Row }) => <Badge variant={d.status === "closed" ? "success" : d.status === "pending" ? "warning" : d.status === "rejected" ? "error" : "neutral"}>{tr(stTxt(d))}</Badge>;
// a date and time as shown (the CSV keeps fmtDateTime): dd-mm-yyyy kept left to right, the time in the page's language
const dtx = (v?: string | null) => { if (!v) return "—"; const x = new Date(v); return isNaN(+x) ? "—" : ltr(fmtDate(v)) + " " + x.toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }); };
const dmyx = (v?: string | null) => v ? ltr(dmy(v)) : "—";
const nameUnit = (it: any) => { const m = /\(([^()]*)\)\s*$/.exec(it?.name || ""), u = m && /^\s*[\d.,]*\s*([a-zA-Z]+)\s*$/.exec(m[1]); return u ? u[1] : ""; };
const storUnit = (it: any) => it?.storageUnit || nameUnit(it) || tr("unit");
const ingUnit = (it: any) => it?.ingredientUnit || it?.storageUnit || nameUnit(it) || tr("unit");


// a new document keeps its page when its first save moves the address to ?id=…: BORN maps the new id to the key the page had
// (NEW counts new documents, so the next "New" still opens a fresh page)
const BORN: Record<string, string> = {}; let NEW = 0;
const born = (route: string, id: string) => { BORN[id] = route + "new" + NEW++; };

export default function InvDocsPage() {
  const { pathname } = useLocation(), route = pathname.replace(/^\//, ""), K = DOC_KINDS[route];
  const [sp] = useSearchParams(), id = sp.get("id");
  const s = useS(["inv_docs", "inv_items", "inv_categories", "suppliers", "warehouses", "branches", "brands", "settings"]);
  if (!K) return null;
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  if (id) return <DocPage key={id === "new" ? route + "new" + NEW : BORN[id] || route + id} route={route} K={K} s={s} id={id} view={sp.get("view") || ""} />;
  return <DocList key={route} route={route} K={K} s={s} />;
}

function useLoc(s: S) {
  const locs: [string, string][] = [...s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, nm(b)] as [string, string]), ...s.warehouses.filter(live).map(w => [w.id, nm(w) + (w.reference ? ` (${w.reference})` : "")] as [string, string])];
  // locName: the saved name (CSV export, search); locNm: as shown (the Arabic name on an Arabic page)
  const locName = (id?: string) => s.branches.find(b => b.id === id)?.name || s.warehouses.find(w => w.id === id)?.name || "—";
  const locNm = (id?: string) => { const x = s.branches.find(b => b.id === id) || s.warehouses.find(w => w.id === id); return x ? nm(x) || "—" : "—"; };
  const locBrand = (id: string) => s.branches.find(b => b.id === id)?.brandId || s.warehouses.find(w => w.id === id)?.brandId || "";
  return { locs, locName, locNm, locBrand };
}

/* ---------------- lists ---------------- */
/* Filter on the inventory transaction lists, the fields each page has as in the portal: reference, business date, status, brand,
   places, supplier, reason, creator, submitter */
const docFltFields = (K: K): [string, string, string][] => { const f: [string, string, string][] = [["ref", "Reference", "text"], ["date", "Business Date", "range"]];
  if (K.kind === "spot" && !K.count) return [["brand", "Brand", "brand"], ["loc", "Store", "loc"], ["date", "Business Date", "range"]];
  if (K.kind === "sheet") return [];
  f.push(["status", "Status", "status"], ["brand", "Brand", "brand"]);
  if (K.kind === "purchase") f.push(["loc", "Destination", "loc"], ["sup", "Supplier", "sup"]);
  else if (K.kind === "torder") f.push(["dest", "Warehouse", "loc"], ["loc", "Destination", "loc"]);
  else f.push(["loc", "Store", "loc"]);
  if (K.kind === "quantity") f.push(["reason", "Reason", "reason"]);
  f.push(["by", "Creator", "by"]); if (!(K.kind === "spot" && K.count) && K.kind !== "cost") f.push(["sub", "Submitter", "sub"]);
  return f; };
const docDay = (d: Row) => String(d.businessDate || d.createdAt || "").slice(0, 10);
function docFltOk(s: S, K: K, f: Record<string, string>) {
  const { locBrand } = locBOf(s), has = (b: string, id?: string) => !b || !id || !locBrand(id) || inSel(b, locBrand(id));
  return (d: Row) => (!f.ref || String(d.ref || "").toLowerCase().includes(f.ref.toLowerCase())) && (!f.from || docDay(d) >= f.from) && (!f.to || docDay(d) <= f.to)
    && (!f.status || inSel(f.status, d.status)) && (!f.brand || (d.brandId ? inSel(f.brand, d.brandId) : has(f.brand, d.locationId) && has(f.brand, d.destId)))
    && (!f.loc || (K.kind === "torder" ? inSel(f.loc, d.locationId) : (inSel(f.loc, d.locationId) || (K.kind === "transfer" && inSel(f.loc, d.destId)))))
    && (!f.dest || inSel(f.dest, d.destId)) && (!f.sup || inSel(f.sup, d.supplierId)) && (!f.reason || inSel(f.reason, d.reason)) && (!f.by || inSel(f.by, d.createdBy)) && (!f.sub || inSel(f.sub, d.submittedBy)); }
const locBOf = (s: S) => ({ locBrand: (id: string) => s.branches.find(b => b.id === id)?.brandId || s.warehouses.find(w => w.id === id)?.brandId || "" });
// the list's filters as Tremor filter buttons (Business Date, Status, Brand, places, Supplier, Reason, Creator, Submitter); the search box covers the reference
function DocFilters({ K, s, f, setF }: { K: K; s: S; f: Record<string, string>; setF: (f: Record<string, string>) => void }) {
  const { locBrand } = locBOf(s), set = (k: string, v: string) => { const n = { ...f, [k]: v };
    if (k === "brand") ["loc", "dest"].forEach(x => { if (n[x]) n[x] = selList(n[x]).filter(id => !v || !locBrand(id) || inSel(v, locBrand(id))).join(","); });
    setF(Object.fromEntries(Object.entries(n).filter(([, x]) => x))); };
  const docs = s.inv_docs.filter(d => docOf(K)(d) && live(d)), people = (k: string) => [...new Set(docs.map(d => d[k]).filter(Boolean))].sort(textCmp).map(x => [x, x] as [string, string]);
  const st: [string, string][] = K.flow ? [["draft", tr("Draft")], ["pending", tr("Pending")], ["closed", tr("Closed")], ["rejected", tr("Declined")]] : [["draft", tr("Draft")], ["closed", tr("Closed")]];
  const has = (id: string) => !f.brand || !locBrand(id) || inSel(f.brand, locBrand(id));
  const locs: [string, string][] = [...s.branches.filter(b => live(b) && b.active !== false && (!f.brand || inSel(f.brand, b.brandId))).map(b => [b.id, nm(b)] as [string, string]), ...s.warehouses.filter(w => live(w) && has(w.id)).map(w => [w.id, nm(w)] as [string, string])];
  const qa = qaReasons(s);
  const opts = (t: string): [string, string][] => t === "status" ? st : t === "brand" ? s.brands.filter(live).map(b => [b.id, nm(b)]) : t === "loc" ? locs : t === "sup" ? s.suppliers.filter(live).map(x => [x.id, nm(x)]) : t === "reason" ? qa.map((r: string) => [r, rsn(r)]) : people(t === "by" ? "createdBy" : "submittedBy");
  return <>{docFltFields(K).filter(([, , t]) => t !== "text").map(([k, l, t]) => t === "range"
    ? <div key={k} className="w-full sm:w-auto"><RangeInput from={f.from || ""} to={f.to || ""} onChange={(a, b) => { const n: Record<string, string> = { ...f, from: a, to: b }; setF(Object.fromEntries(Object.entries(n).filter(([, x]) => x))); }} /></div>
    : <FilterSelect key={k} multiple title={tr(l)} value={f[k] || ""} onChange={v => set(k, v)} options={opts(t).map(([id, n]) => ({ value: String(id), label: String(n) }))} />)}</>;
}
// Export: a business date range of up to 31 days, then the documents (one row each) or their items (one row per line)
function DocExportDialog({ route, K, s, lvl, onClose }: { route: string; K: K; s: S; lvl: "docs" | "items"; onClose: () => void }) {
  const tdy = today(tzOf(s.settings.find(x => x.id === "company")));
  const [from, setFrom] = useState(addDays(tdy, -6)), [to, setTo] = useState(tdy), [err, setErr] = useState(""), { locName } = useLoc(s);
  const go = () => { if (!from || !to) return setErr(tr("Pick both dates.")); if (to < from) return setErr(tr("The end date is before the start date."));
    if ((+new Date(to) - +new Date(from)) / 86400000 > 30) return setErr(tr("The date range must be within 31 days."));
    const docs = s.inv_docs.filter(d => docOf(K)(d) && live(d) && docDay(d) >= from && docDay(d) <= to), sup = (id: string) => s.suppliers.find(x => x.id === id)?.name || "";
    if (lvl === "docs") csv(route + ".csv", [["Reference", "Name", "Store", "Destination", "Supplier", "Reason", "Status", "Business Date", "Number of Items", "Creator", "Submitter", "Created"],
      ...docs.map(d => [d.status === "draft" ? "" : refOf(d), d.name, locName(d.locationId), d.destId ? locName(d.destId) : "", d.supplierId ? sup(d.supplierId) : "", d.reason, stTxt(d), d.status === "draft" ? "" : dmy(d.businessDate || ""), (d.items || []).length, d.createdBy, d.submittedBy, fmtDateTime(d.createdAt)])]);
    else { const out: any[][] = [["Reference", "Name", "Store", "Reason", "Type", "Status", "Business Date", "Item", "SKU", "Quantity", "Cost", "Created"]];
      docs.forEach(d => (d.items || []).forEach((l: any) => { const it: any = s.inv_items.find(i => i.id === l.itemId) || {}; out.push([refOf(d), d.name, locName(d.locationId), d.reason, d.direction, stTxt(d), d.businessDate ? dmy(d.businessDate) : "", it.name, it.sku, l.qty, l.cost, fmtDateTime(d.createdAt)]); }));
      csv(route + "-items.csv", out); }
    onClose(); };
  return <Dialog open onOpenChange={v => !v && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-md" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{lvl === "items" ? tr("Export {x} Items", { x: tr(K.plural) }) : tr("Export {x}", { x: tr(K.plural) })}</DialogTitle></DialogHeader>
    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{tr("Please ensure that the selected date range is within 31 days for exporting.")}</p>
    <div className="mt-4"><F l={tr("Business Date")} req><RangeInput from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} /></F></div>
    {err && <p className="mt-3 text-sm text-red-600 dark:text-red-500">{err}</p>}
    <div className="mt-6 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={onClose}>{tr("Close")}</Button><Button type="button" onClick={go}>{tr("Export")}</Button></div><DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}
function DocList({ route, K, s }: { route: string; K: K; s: S }) {
  const nav = useNavigate(), { locName, locNm } = useLoc(s);
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [nw, setNw] = useState(false), [f, setF] = useState<Record<string, string>>({}), [ex, setEx] = useState<"" | "docs" | "items">("");
  const all0 = s.inv_docs.filter(d => docOf(K)(d) && live(d)), fOk = docFltOk(s, K, f), all = all0.filter(fOk), qq = q.trim().toLowerCase();
  const match = (d: Row) => { const sp = s.suppliers.find(x => x.id === d.supplierId); return !qq || (refOf(d) + " " + (d.name || "") + " " + locName(d.locationId) + " " + locName(d.destId) + " " + locNm(d.locationId) + " " + locNm(d.destId) + " " + (sp ? sp.name + " " + nm(sp) : "")).toLowerCase().includes(qq); };
  const supName = (id: string) => { const x = s.suppliers.find(y => y.id === id); return x ? nm(x) : "—"; };
  const fmtD = dmyx, code = (v: string) => v === "—" ? v : ltr(v);
  type R = { d: Row; v?: string; cells: React.ReactNode[] };
  let tabs: [string, string][], head: string[] = [], rows: R[];
  if (K.kind === "production") {
    tabs = [["all", "All"], ["production", "Production"], ["consumption", "Consumption"], ["waste", "Waste"]]; head = ["Reference", "Destination", "Type", "Status", "Business Date", "Created"];
    const rf = (d: Row, p: string) => d.status === "draft" || !d.ref ? "—" : ltr(String(d.ref).replace(/^[A-Z]+-/, p + "-")), out: (R & { at: string; o: number })[] = [];
    all.filter(match).forEach(d => { const c = d.status === "closed", bd = c ? fmtD(d.businessDate) : "—";
      if (tab === "all" || tab === "production") out.push({ d, at: d.createdAt, o: 1, cells: [rf(d, "PRD"), locNm(d.locationId), tr("Production"), c ? tr("Closed") : tr("Draft"), bd, dtx(d.createdAt)] });
      if (c && (tab === "all" || tab === "consumption")) out.push({ d, v: "pc", at: d.submittedAt || d.createdAt, o: 0, cells: [rf(d, "PC"), locNm(d.locationId), tr("Consumption From Production"), tr("Closed"), bd, dtx(d.submittedAt || d.createdAt)] });
      if (c && (+d.waste > 0 || (d.items || []).some((l: any) => +l.waste > 0)) && (tab === "all" || tab === "waste")) out.push({ d, v: "pw", at: d.submittedAt || d.createdAt, o: -1, cells: [rf(d, "PW"), locNm(d.locationId), tr("Waste From Production"), tr("Closed"), bd, dtx(d.submittedAt || d.createdAt)] }); });
    rows = out.sort((a, b) => String(b.at).localeCompare(String(a.at)) || a.o - b.o);
  } else if (K.kind === "transfer") {
    tabs = [["all", "All"], ["sending", "Sending"], ["receiving", "Receiving"], ["return", "Transfer Return"]]; head = ["Reference", "Source", "Destination", "TO Reference", "Type", "Status", "Business Date", "Receiving Due Date", "Created"];
    const rf = (d: Row, p: string) => d.status === "draft" || !d.ref ? "—" : ltr(String(d.ref).replace(/^TRS?R?-/, p + "-")), out: (R & { at: string; r: number })[] = [];
    const toRef = (d: Row) => { const t = d.linkedId && s.inv_docs.find(x => x.id === d.linkedId && x.kind === "torder"); return t && t.ref ? ltr(t.ref) : "—"; };
    all.filter(match).forEach(d => { const ret = d.reason === "return", due = d.deliveryAt ? fmtD(String(d.deliveryAt).slice(0, 10)) : "—";
      if (tab === "all" || (tab === "sending" && !ret) || (tab === "return" && ret)) out.push({ d, at: d.submittedAt || d.createdAt, r: 1, cells: [rf(d, ret ? "TRT" : "TRS"), locNm(d.locationId), locNm(d.destId), toRef(d), ret ? tr("Transfer Return") : tr("Transfer Sending"),
        tr(d.status === "draft" ? "Draft" : !ret || d.status === "closed" ? "Closed" : d.status === "rejected" ? "Declined" : "Pending"), d.status === "draft" ? "—" : fmtD(d.submittedAt || d.businessDate), due, dtx(d.createdAt)] });
      if (d.status !== "draft" && !ret && (tab === "all" || tab === "receiving")) out.push({ d, at: d.submittedAt || d.createdAt, r: 0, cells: [rf(d, "TRR"), locNm(d.locationId), locNm(d.destId), toRef(d), tr("Transfer Receiving"),
        tr(d.status === "closed" ? "Closed" : d.status === "rejected" ? "Declined" : "Pending"), d.status === "closed" ? fmtD(d.receivedAt || d.businessDate) : "—", due, dtx(d.createdAt)] }); });
    rows = out.sort((a, b) => String(b.at).localeCompare(String(a.at)) || a.r - b.r);
  } else {
    tabs = K.kind === "sheet" ? [] : K.flow ? [["all", "All"], ["draft", "Draft"], ["pending", "Pending"], ["closed", "Closed"], ["rejected", "Declined"]] : [["all", "All"], ["draft", "Draft"], ["closed", "Closed"]];
    const poRef = (d: Row) => { const p = d.linkedId && s.inv_docs.find(x => x.id === d.linkedId && x.reason === "po"); return p && refOf(p) ? ltr(refOf(p)) : "—"; };
    const cols: [string, (d: Row) => React.ReactNode][] = K.kind === "sheet" ? [["Reference", d => d.ref ? ltr(d.ref) : "…"], ["Name", d => <b className="font-medium text-gray-900 dark:text-gray-50">{d.name || "—"}</b>], ["Created At", d => dtx(d.createdAt)]]
      : K.flow ? [["Reference", d => d.status === "draft" || !d.ref ? "—" : code(refOf(d))],
        ...(K.kind === "purchase" ? [["Supplier", (d: Row) => supName(d.supplierId)], ["Destination", (d: Row) => locNm(d.locationId)], ...(K.po ? [] : [["PO Reference", poRef]])] as any : K.kind === "torder" ? [["Source", (d: Row) => locNm(d.destId)], ["Destination", (d: Row) => locNm(d.locationId)]] : [["Source", (d: Row) => locNm(d.locationId)], ["Destination", (d: Row) => locNm(d.destId)]]),
        ["Status", d => <St d={d} />], ...(K.kind === "purchase" ? [["Total", (d: Row) => money((d.items || []).reduce((t: number, l: any) => t + (+l.qty || 0) * (+l.cost || 0), 0))]] as any : []),
        ["Business Date", d => d.status === "draft" ? "—" : fmtD(d.businessDate)], ["Created", d => dtx(d.createdAt)]]
      : [["Reference", d => d.status === "draft" || !d.ref ? "—" : ltr(d.ref)], ...(K.loc ? [["Destination", (d: Row) => locNm(d.locationId)]] as any : []), ...(K.kind === "quantity" ? [["Reason", (d: Row) => !d.reason ? "—" : d.direction === "add" ? tr("{reason} (added)", { reason: rsn(d.reason) }) : rsn(d.reason)]] as any : []),
        ...(K.kind === "cost" ? [["Items", (d: Row) => { const n = (d.items || []).map((l: any) => { const it = s.inv_items.find(i => i.id === l.itemId); return it ? nm(it) : ""; }).filter(Boolean); return n.length ? n.slice(0, 2).join(", ") + (n.length > 2 ? " " + tr("+{n} more", { n: n.length - 2 }) : "") : "—"; }]] as any : []),
        ["Status", d => <St d={d} />], ["Business Date", d => d.status === "draft" ? "—" : fmtD(d.businessDate)], ["Created", d => dtx(d.createdAt)]];
    head = cols.map(c => c[0]);
    rows = all.filter(d => (tab === "all" || d.status === tab) && match(d)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(d => ({ d, cells: cols.map(c => c[1](d)) }));
  }
  const title = K.kind === "production" ? "Inventory Production" : K.kind === "transfer" ? "Inventory Transfers" : K.plural;
  return (
    <>
      <PageBreadcrumb pageTitle={tr(title)} />
      <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{tr(K.intro)}</p>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          {tabs.length ? <SegTabs value={tab} onChange={setTab} items={tabs.map(([k, l]) => [k, tr(l)] as [string, string])} /> : <span />}
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center"><Searchbar type="search" className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px]" placeholder={tr("Search...")} value={q} onChange={e => setQ(e.target.value)} />
            <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="secondary" className="gap-2"><RiDownload2Line className="size-5" />{tr("Export")}<RiArrowDownSLine className="size-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 p-2"><DropdownMenuItem onClick={() => setEx("docs")}>{tr("Export {x}", { x: tr(K.plural) })}</DropdownMenuItem>{K.kind !== "sheet" && <DropdownMenuItem onClick={() => setEx("items")}>{tr("Export {x} Items", { x: tr(K.plural) })}</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>
            <Button type="button" onClick={() => K.kind === "cost" ? nav(`/${route}?id=new`) : setNw(true)} className="gap-2"><RiAddLine className="size-5" />{tr(K.nw)}</Button></div>
        </div>
        {docFltFields(K).some(x => x[2] !== "text") && <div className="flex flex-wrap items-center gap-2"><DocFilters K={K} s={s} f={f} setF={setF} />
          {Object.keys(f).length > 0 && <Button type="button" variant="ghost" onClick={() => setF({})} className="h-[30px] py-1 text-gray-500 dark:text-gray-400">{tr("Clear filters")}</Button>}</div>}
        <div className="relative overflow-x-auto">
          {!rows.length ? <EmptyState text={all0.length ? tr("Nothing matches.") : tr("No {x} yet.", { x: tr(K.plural).toLowerCase() })} />
            : <Table className="min-w-full"><TableHead><TableRow>{head.map(h => <TableHeaderCell key={h} className={(h === "Total" ? " text-end" : "")}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead>
              <TableBody>{rows.map((r, i) => <TableRow key={r.d.id + (r.v || "") + i} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => openWin(`/${route}?id=${r.d.id}${r.v ? "&view=" + r.v : ""}`)} {...rowKeys(() => openWin(`/${route}?id=${r.d.id}${r.v ? "&view=" + r.v : ""}`))}>
                {r.cells.map((c, j) => <TableCell key={j} className={"whitespace-nowrap" + (head[j] === "Total" ? " text-end" : "")}>{c}</TableCell>)}</TableRow>)}</TableBody></Table>}
        </div>
      </div>
      {nw && <NewDialog route={route} K={K} s={s} onClose={() => setNw(false)} />}
      {ex && <DocExportDialog route={route} K={K} s={s} lvl={ex} onClose={() => setEx("")} />}
    </>
  );
}

/** New transaction: a small dialog asks the essentials, then the draft opens (it is saved with Save Draft) */
function NewDialog({ route, K, s, onClose }: { route: string; K: K; s: S; onClose: () => void }) {
  const nav = useNavigate(), { locs, locBrand } = useLoc(s);
  const bl = s.brands.filter(b => live(b) && b.active !== false), PUR = K.kind === "purchase" && !K.po;
  const [v, setV] = useState<Record<string, string>>({ brand: bl.length === 1 ? bl[0].id : "", sup: "", loc: "", dest: "", ttype: "", due: "", name: "", notes: "", reason: "", del: today(tzOf(s.settings.find(x => x.id === "company"))) }), [err, setErr] = useState("");
  const set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const qa = qaReasons(s);
  // a store passes the brand; warehouses with no brand serve every brand; a warehouse only serves the stores of its brand
  const okLoc = (id: string, other: string) => (!v.brand || !locBrand(id) || locBrand(id) === v.brand) && id !== other && (!other || !locBrand(other) || !locBrand(id) || locBrand(other) === locBrand(id));
  const sel = (k: string, l: string, opts: [string, string][], other = "") => <F l={tr(l)} req><SelectNative value={v[k]} onChange={e => set(k, e.target.value)}><option value="">{tr("Choose…")}</option>{opts.filter(([id]) => k === "sup" || okLoc(id, other)).map(([id, t]) => <option key={id} value={id}>{t}</option>)}</SelectNative></F>;
  const sups: [string, string][] = s.suppliers.filter(live).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, nm(x)]);
  const fields: React.ReactNode[] = [];
  if (K.loc && !PUR) fields.push(<F key="b" l={tr("Brand")}><SelectNative value={v.brand} onChange={e => setV(p => ({ ...p, brand: e.target.value, loc: "", dest: "" }))}><option value="">{tr("All Brands")}</option>{bl.map(b => <option key={b.id} value={b.id}>{nm(b)}</option>)}</SelectNative></F>);
  if (K.kind === "purchase") fields.push(...(K.po ? [<div key="l">{sel("loc", "Destination", locs)}</div>, <div key="s">{sel("sup", "Supplier", sups)}</div>] : [<div key="s">{sel("sup", "Supplier", sups)}</div>, <div key="l">{sel("loc", "Destination", locs)}</div>]));
  else if (K.kind === "transfer") fields.push(<F key="t" l={tr("Type")} req><SelectNative value={v.ttype} onChange={e => set("ttype", e.target.value)}><option value="">{tr("Transfer")}</option><option value="return">{tr("Transfer Return")}</option></SelectNative></F>,
    <div key="l">{sel("loc", "Source", locs, v.dest)}</div>, <div key="d">{sel("dest", "Destination", locs, v.loc)}</div>, <F key="due" l={tr("Receiving Due Date")}><DateInput value={v.due} onChange={x => set("due", x)} /></F>);
  else if (K.kind === "torder") fields.push(<div key="d">{sel("dest", "Source", locs, v.loc)}</div>, <div key="l">{sel("loc", "Destination", locs, v.dest)}</div>);
  else if (K.kind === "sheet") fields.push(<F key="n" l={tr("Name")} req><Input value={v.name} onChange={e => set("name", e.target.value)} /></F>);
  else if (K.loc) fields.push(<div key="l">{sel("loc", "Destination", locs)}</div>);
  if (K.po) fields.push(<F key="dd" l={tr("Delivery Date")}><DateInput value={v.del} onChange={x => set("del", x)} /></F>);
  if (K.po || (K.kind === "spot" && !K.count)) fields.push(<F key="no" l={tr("Notes")}><Textarea rows={3} value={v.notes} onChange={e => set("notes", e.target.value)} /></F>);
  if (K.kind === "quantity") fields.push(<F key="r" l={tr("Reason")} req><SelectNative value={v.reason} onChange={e => set("reason", e.target.value)}><option value="">{tr("Choose…")}</option>{qa.map(r => <option key={r} value={r}>{rsn(r)}</option>)}</SelectNative></F>);
  function go() {
    const need = [K.kind === "purchase" && "sup", K.loc && "loc", (K.kind === "transfer" || K.kind === "torder") && "dest", K.kind === "sheet" && "name", K.kind === "quantity" && "reason"].filter(Boolean) as string[];
    if (need.some(k => !v[k].trim())) return setErr(tr("Fill in every field marked *."));
    if (v.dest && v.dest === v.loc) return setErr(tr("Source and destination must be different."));
    sessionStorage.setItem("skwyd-newdoc", JSON.stringify({ route, supplierId: v.sup || undefined, locationId: v.loc || undefined, destId: v.dest || undefined, name: v.name.trim() || undefined, reason: K.kind === "transfer" ? v.ttype : v.reason || undefined,
      notes: v.notes.trim() || undefined, deliveryAt: K.po && v.del ? new Date(v.del + "T00:00:00").toISOString() : K.kind === "transfer" && v.due ? v.due + "T12:00:00" : undefined }));
    onClose(); void nav(`/${route}?id=new`);
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-md" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr(K.nw)}</DialogTitle></DialogHeader>
        <div className="mt-6 space-y-5">{fields}{err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>{tr("Close")}</Button><Button type="button" onClick={go}>{tr("Save")}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/* ---------------- a document ---------------- */
function DocPage({ route, K, s, id, view }: { route: string; K: K; s: S; id: string; view: string }) {
  const nav = useNavigate(), { staff } = useAuth(), { locs, locNm } = useLoc(s), C = costing(s.inv_items);
  const by = who(staff), itemOf = (i: string) => s.inv_items.find(x => x.id === i);
  const [d, setD] = useState<any>(() => {
    if (id !== "new") { const x = s.inv_docs.find(y => y.id === id); return x ? JSON.parse(JSON.stringify({ ...x, items: Array.isArray(x.items) ? x.items : [] })) : null; }
    const pre = (() => { try { const p = JSON.parse(sessionStorage.getItem("skwyd-newdoc") || "{}"); return p.route === route ? p : {}; } catch { return {}; } })(); sessionStorage.removeItem("skwyd-newdoc");
    const { route: _r, ...rest } = pre; const clean = Object.fromEntries(Object.entries(rest).filter(([, x]) => x !== undefined));
    return { id: null, kind: K.kind, status: "draft", items: [], businessDate: today(tzOf(s.settings.find(x => x.id === "company"))), direction: "deduct", reason: K.kind === "quantity" ? "Waste" : K.po ? "po" : K.count ? "count" : "", locationId: "", name: "", notes: "", createdBy: by, createdAt: isoNow(),
      destId: K.kind === "torder" ? s.warehouses.filter(live)[0]?.id || "" : undefined, ...clean, ...(K.kind === "transfer" && pre.reason === "" ? { reason: "" } : {}) };
  });
  const [stock, setStock] = useState<Record<string, Record<string, number>> | null>(null), [recv, setRecv] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [dlg, setDlg] = useState<any>(null);
  const loadStock = () => stockAll().then(({ data, error }) => { if (error) { toast(tr("Couldn't load stock levels"), "error"); setStock({}); return; } const m: any = {}; (data || []).forEach((r: any) => (m[r.location_id] ||= {})[r.item_id] = +r.qty); setStock(m); });
  useEffect(() => { if (K.loc || K.kind === "cost") void loadStock(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the saved row brings the server's reference and the consumption once submitted
  const saved = d?.id && s.inv_docs.find(x => x.id === d.id);
  // (checked when the saved reference or consumption changes, as the effect did)
  const savedKey = saved ? saved.ref + "|" + (saved.consumed?.length ?? "") : "", [seenSaved, setSeenSaved] = useState<string | null>(null);
  if (savedKey !== seenSaved) { setSeenSaved(savedKey); if (saved && d && !busy && ((saved.ref && !d.ref) || (Array.isArray(saved.consumed) && saved.consumed.length && !(d.consumed || []).length))) setD((o: any) => ({ ...o, ref: o.ref || saved.ref, consumed: saved.consumed?.length ? saved.consumed : o.consumed })); }
  if (!d) return <><PageBreadcrumb pageTitle={tr(K.title)} /><EmptyState text={tr("This document isn't there anymore.")}><Button type="button" variant="secondary" onClick={() => nav("/" + route)}>{tr("Back")}</Button></EmptyState></>;
  const ro = d.status !== "draft", loc = d.locationId, stockOf = (l: string, item: string) => stock?.[l]?.[item];
  const isRecv = !!K.flow && d.status === "pending" && K.kind !== "torder";
  const rv = recv || (isRecv ? d.items.map((l: any) => ({ qty: l.qty ?? "", cost: l.cost ?? itemOf(l.itemId)?.cost ?? "" })) : null);
  const up = (p: any) => setD((o: any) => ({ ...o, ...p })), setLine = (ix: number, p: any) => setD((o: any) => ({ ...o, items: o.items.map((l: any, j: number) => j === ix ? { ...l, ...p } : l) }));
  const supName = (sid: string) => { const x = s.suppliers.find(y => y.id === sid); return x ? nm(x) : "—"; };
  const pv = K.kind === "production" && ro ? view : "";

  async function saveDoc(silent = false) {
    if (K.kind === "sheet" && !d.name) { setErr(tr("Give the count sheet a name.")); return null; }
    const items = d.items.map((l: any) => { const it = itemOf(l.itemId) || {} as any, o: any = { itemId: l.itemId };
      if (K.kind === "quantity") { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; o.cost = +it.cost || 0; }
      if (K.kind === "cost") { o.cost = l.cost === "" || l.cost == null ? null : +l.cost; o.old = it.cost ?? null; }
      if (K.kind === "production") { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; o.cost = +C.recipe(it.ingredients).toFixed(5); }
      if (K.kind === "spot") { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; const st = stockOf(d.locationId, l.itemId); o.sys = st === undefined ? null : st; if (K.count) o.cost = +it.cost || 0; }
      if (K.flow) { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; if (K.kind === "purchase") o.cost = l.cost === "" || l.cost == null ? (+it.cost || 0) : +l.cost; }
      return o; });
    const data: any = { kind: d.kind, name: d.name || null, ...(K.kind === "purchase" ? { additionalCost: +d.additionalCost || 0 } : {}), ...(K.po || K.kind === "transfer" ? { deliveryAt: d.deliveryAt || null } : {}),
      locationId: d.locationId || null, reason: d.reason || null, direction: d.direction || "deduct", businessDate: d.businessDate || null, items, notes: d.notes || null };
    if (K.flow) { data.supplierId = d.supplierId || null; data.destId = d.destId || null; }
    const did = d.id || newId("idoc"); if (!d.id) { data.status = "draft"; data.createdBy = by; }
    try { await put("inv_docs", did, data); setD((o: any) => ({ ...o, ...data, id: did, items }));
      if (!d.id) { born(route, did); void nav(`/${route}?id=${did}`, { replace: true }); } if (!silent) toast(K.kind === "sheet" ? tr("Count sheet saved") : tr("Draft saved")); return did; }
    catch (e: any) { setErr(tr("Couldn't save: ") + (e.message || e)); return null; }
  }
  async function submit() {
    if (K.loc && !d.locationId) return setErr(tr("Choose a store or warehouse."));
    const bad = d.items.filter((l: any) => K.kind === "cost" ? (l.cost === "" || l.cost == null) : (l.qty === "" || l.qty == null || (K.kind !== "spot" && !(+l.qty > 0))));
    if (bad.length) return setErr(K.kind === "cost" ? tr("Enter a new cost for every item ({n} missing), or remove those rows.", { n: bad.length }) : bad.length === 1 ? tr("Every quantity must be more than 0 (1 item). Enter it or remove the row.") : tr("Every quantity must be more than 0 ({n} items). Enter it or remove the row.", { n: bad.length }));
    if (K.kind === "production") { const none = d.items.filter((l: any) => !(itemOf(l.itemId)?.ingredients || []).length).map((l: any) => nm(itemOf(l.itemId))); if (none.length) return setErr(tr("Add ingredients first for: {items} (Inventory → Items → open the item).", { items: none.join(", ") })); }
    if (!(await askYes(tr("Are you sure you want to submit this?"), tr("Submit")))) return;
    const did = await saveDoc(true); if (!did) return;
    setBusy(true); setErr("");
    const { data, error } = await sb.rpc("skwyd_close_inv_doc", { p_id: did, p_by: by }); setBusy(false);
    // an inventory count closes on the server too: the counted quantities become the stock levels there, at the server's time
    if (error) return setErr(tr("Couldn't submit: ") + error.message);
    const sref = (data as any)?.ref; up({ status: "closed", submittedAt: isoNow(), submittedBy: by, ref: sref || d.ref }); toast(sref ? tr("{ref} submitted", { ref: ltr(sref) }) : K.count ? tr("Inventory count submitted") : tr("Document submitted")); refresh("inv_docs"); refresh("inv_items"); void loadStock();
  }
  async function flow(action: string) {
    setErr(""); let docId = d.id;
    if (action === "recvnow") { // Purchasing: a draft is received in one step at the quantities and costs entered
      if (!d.locationId || !d.supplierId) return setErr(tr("Choose the supplier and the store (Edit)."));
      if (d.items.some((l: any) => !(+l.qty > 0))) return setErr(tr("Every quantity must be more than 0. Enter it or remove the row."));
      if (!(await askYes(tr("Are you sure you want to receive these items?"), tr("Receive")))) return;
      const did = await saveDoc(true); if (!did) return; setBusy(true);
      const lines = landed(d.items.map((l: any) => ({ itemId: l.itemId, qty: +l.qty || 0, cost: +(l.cost ?? itemOf(l.itemId)?.cost ?? 0) || 0, ordered: +l.qty || 0 })), +d.additionalCost || 0);
      let r = await sb.rpc("skwyd_doc_action", { p_id: did, p_action: "submit", p_by: by, p_lines: null });
      if (!r.error) r = await sb.rpc("skwyd_doc_action", { p_id: did, p_action: "receive", p_by: by, p_lines: lines });
      setBusy(false); if (r.error) return setErr(tr("Couldn't receive: ") + r.error.message);
      up({ status: "closed", items: lines, submittedAt: isoNow(), submittedBy: by, receivedAt: isoNow(), receivedBy: by }); setRecv(null); toast(tr("Items received")); refresh("inv_docs"); refresh("inv_items"); return loadStock();
    }
    if (action === "submit") {
      if (!d.locationId || (K.kind === "purchase" && !d.supplierId) || (K.kind !== "purchase" && !d.destId)) return setErr(K.kind === "purchase" ? tr("Choose the supplier and where it's delivered.") : tr("Choose where it comes from and where it goes."));
      if (d.items.some((l: any) => !(+l.qty > 0))) return setErr(tr("Every quantity must be more than 0. Enter it or remove the row."));
      if (!(await askYes(K.kind === "transfer" ? tr("Are you sure you want to send this?") : tr("Are you sure you want to submit this?"), K.kind === "transfer" ? tr("Send") : tr("Submit")))) return;
      docId = await saveDoc(true); if (!docId) return;   // a new document gets its id here
    }
    if (action === "reject" && !(await askYes(tr("Are you sure you want to decline this?"), tr("Decline"), true))) return;
    if (action === "cancel" && !(await askYes(tr("Cancel this transfer? Nothing was received yet, so the items go back to {place}.", { place: locNm(d.locationId) }), tr("Cancel Transfer"), true))) return;
    if (action === "fulfil" && !(await askYes(tr("Are you sure you want to accept this?"), tr("Accept")))) return;
    if (action === "approve" && !(await askYes(tr("Are you sure you want to approve this?"), tr("Approve")))) return;   // a purchasing draft with the same supplier, place and items
    let lines: any = null;
    if (action === "receive") { lines = d.items.map((l: any, ix: number) => ({ itemId: l.itemId, qty: +rv![ix].qty || 0, ...(K.kind === "purchase" ? { cost: +rv![ix].cost || 0 } : {}), ordered: +l.qty || 0 }));
      if (K.kind === "purchase") lines = landed(lines, +d.additionalCost || 0);
      // a transfer receives at most what was sent; anything short is kept as a transfer loss
      if (K.kind === "transfer") { const over = lines.find((l: any) => l.qty > l.ordered || l.qty < 0); if (over) return setErr(tr("{item}: received can't be more than sent ({n}) or below 0.", { item: nm(itemOf(over.itemId)) || tr("An item"), n: n2(over.ordered) }));
        const short = lines.filter((l: any) => l.qty < l.ordered);
        const names = short.map((l: any) => nm(itemOf(l.itemId)) || "?").join(", ");
        if (!(await askYes(short.length ? tr("Are you sure you want to receive these items?") + "\n\n" + (short.length > 1 ? tr("{n} items are short of what was sent ({items}). The difference is recorded as a transfer loss.", { n: short.length, items: names }) : tr("1 item is short of what was sent ({items}). The difference is recorded as a transfer loss.", { items: names })) : tr("Are you sure you want to receive these items?"), tr("Receive")))) return; }
      else if (!(await askYes(tr("Are you sure you want to receive these items?"), tr("Receive")))) return; }
    setBusy(true);
    const { data, error } = await sb.rpc("skwyd_doc_action", { p_id: docId, p_action: action, p_by: by, p_lines: lines }); setBusy(false);
    if (error) return setErr(tr("Couldn't do that: ") + error.message);
    const now = isoNow();
    if (action === "submit") { up({ status: "pending", submittedAt: now, submittedBy: by }); toast(K.kind === "transfer" ? tr("Transfer sent") : tr("Submitted")); }
    if (action === "receive") { up({ status: "closed", items: (data as any)?.items || lines, receivedAt: now, receivedBy: by }); setRecv(null); toast(tr("Received")); }
    if (action === "reject") { up({ status: "rejected" }); toast(tr("Declined")); }
    if (action === "cancel") { up({ status: "rejected", receivedAt: now, receivedBy: by }); toast(tr("Transfer cancelled. The items are back at {place}.", { place: locNm(d.locationId) })); }
    if (action === "approve") { up({ status: "closed", linkedId: (data as any)?.purchase, receivedBy: by, receivedAt: now }); toast(tr("Approved. The purchasing is created as a draft.")); }
    if (action === "fulfil") { up({ status: "closed", linkedId: (data as any)?.transfer, receivedBy: by, receivedAt: now }); toast(tr("Transfer created as a draft. Check it and press Send.")); }
    refresh("inv_docs"); refresh("inv_items"); void loadStock();
  }
  async function del() { if (!d.id || !(await askYes(d.ref ? tr("Delete {x}?", { x: ltr(d.ref) }) : tr("Delete this draft?"), tr("Delete"), true))) return; try { await put("inv_docs", d.id, { deleted: true }); toast(tr("Deleted")); void nav("/" + route); } catch { toast(tr("Couldn't delete"), "error"); } }
  function addItems(ids: string[]) { const have = new Set(d.items.map((l: any) => l.itemId)), add: any[] = [];
    ids.forEach(i => { const it = itemOf(i); if (!have.has(i) && it && (K.kind !== "production" || (it.ingredients || []).length)) { const pk = K.kind === "purchase" ? packOf(supLinks(s.settings), d.supplierId, i) : undefined;   // a supplier's pack price sets the unit cost
        add.push({ itemId: i, qty: K.kind === "sheet" ? 0 : "", cost: K.kind === "cost" ? (it.cost ?? "") : pk?.packCost != null ? +(+pk.packCost / +pk.packSize!).toFixed(5) : undefined }); have.add(i); } });
    up({ items: [...d.items, ...add] }); return add.length; }
  function importCsv() {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,text/csv";
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; const text = await f.text(), lines = text.split(/\r?\n/).filter(Boolean); if (!lines.length) return;
      const split = (l: string) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map(x => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim()).slice(0, -1);
      const hd = split(lines[0]).map(h => h.toLowerCase().replace(/[^a-z]/g, "")), col = (...ks: string[]) => hd.findIndex(h => ks.includes(h));
      const cSku = col("inventoryitemsku", "sku"), cName = col("inventoryitemname", "name", "item"), cQty = col("storagequantity", "quantity", "qty", "countedquantity", "counted"), cCost = col("cost", "unitcost", "newcost", "totalcost");
      const items = [...d.items], miss: string[] = []; let n = 0; const lv = s.inv_items.filter(live);
      for (const l of lines.slice(1)) { const r = split(l), sku = cSku >= 0 ? r[cSku] : "", iname = cName >= 0 ? r[cName] : "";
        const it = (sku && lv.find(i => String(i.sku || "").toLowerCase() === sku.toLowerCase())) || (iname && lv.find(i => String(i.name || "").toLowerCase() === iname.toLowerCase()));
        if (!it || (K.kind === "production" && !(it.ingredients || []).length)) { miss.push(sku || iname || "?"); continue; }
        let x = items.find(y => y.itemId === it.id); if (!x) { x = { itemId: it.id, qty: K.kind === "sheet" ? 0 : "" }; if (K.kind === "cost") x.cost = it.cost ?? ""; items.push(x); }
        const q = cQty >= 0 ? r[cQty] : "", c = cCost >= 0 ? r[cCost] : ""; if (q !== "" && !isNaN(+q)) x.qty = +q; if (c !== "" && !isNaN(+c) && (K.kind === "cost" || K.kind === "purchase")) x.cost = +c; n++; }
      up({ items }); if (n) toast(n === 1 ? tr("1 item imported") : tr("{n} items imported", { n })); if (miss.length) toast(miss.length > 5 ? tr("Not found or not allowed here: {list} and {n} more", { list: miss.slice(0, 5).join(", "), n: miss.length - 5 }) : tr("Not found or not allowed here: {list}", { list: miss.join(", ") }), "error"); else if (!n) toast(tr("No items found in the file. Use the columns SKU (or Name) and Quantity."), "error"); };
    inp.click();
  }
  function print() {
    const w = window.open("", "_blank", "width=820,height=900"); if (!w) return toast(tr("Allow pop-ups to print"), "error");
    const e = (x: any) => String(x ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    const rows = d.items.map((l: any) => { const it = itemOf(l.itemId) || {} as any; return `<tr><td>${e(nm(it))}</td><td>${e(it.sku)}</td><td>${e(storUnit(it))}</td>${K.kind === "sheet" ? `<td>____ ${e(ingUnit(it))}</td>` : K.kind === "cost" ? `<td>${e(l.cost)}</td>` : `<td>${e(l.qty)}</td>`}</tr>`; }).join("");
    // the print page follows the page's language and direction
    const html = document.documentElement, rf = refOf(d);
    w.document.write(`<!doctype html><html lang="${html.lang || "en"}" dir="${html.dir || "ltr"}"><title>${e(d.ref || d.name || tr(K.title))}</title><style>body{font:13px/1.4 Inter,Arial,sans-serif;padding:24px;color:#1d2939}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d0d5dd;padding:8px;text-align:start}th{background:#f2f4f7}</style>
      <h2>${e(tr(K.title))} ${e(ltr(rf))}${d.name ? " — " + e(d.name) : ""}</h2><p>${K.loc ? e(tr("Location")) + ": " + e(locNm(d.locationId)) + " · " : ""}${d.reason && d.reason !== "po" && d.reason !== "count" ? e(tr("Reason")) + ": " + e(rsn(d.reason)) + " · " : ""}${d.businessDate ? e(tr("Date")) + ": " + e(ltr(dmy(d.businessDate))) : ""}</p>
      <table><thead><tr><th>${e(tr("Name"))}</th><th>${e(tr("SKU"))}</th><th>${e(tr("Unit"))}</th><th>${e(tr(K.kind === "sheet" || K.kind === "spot" ? "Counted" : K.kind === "cost" ? "New Cost" : "Quantity"))}</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=()=>window.print()</script>`);
    w.document.close();
  }

  // header
  const title = (() => { const r = refOf(d), px = ({ pc: "PC", pw: "PW" } as any)[pv] || (K.kind === "production" ? "PRD" : ""); return r ? ltr(px ? r.replace(/^[A-Z]+-/, px + "-") : r) : pv === "pc" ? tr("Consumption From Production") : pv === "pw" ? tr("Waste From Production") : tr(K.nw); })();
  const prodCost = () => ro && (d.consumed || []).length ? d.consumed.reduce((t: number, c: any) => t + (+c.qty || 0) * (+c.cost || 0), 0) : d.items.reduce((t: number, l: any) => t + (+l.qty || 0) * (ro && l.cost != null ? +l.cost : C.recipe(itemOf(l.itemId)?.ingredients)), 0);
  const B = busy;
  const flowBtns = !K.flow ? null : d.status === "draft" ? (K.kind === "purchase" && !K.po ? <Button type="button" disabled={B || !d.items.length} onClick={() => flow("recvnow")}>{B ? tr("Working…") : tr("Receive Items")}</Button> : <Button type="button" disabled={B || !d.items.length} onClick={() => flow("submit")}>{B ? tr("Working…") : K.kind === "transfer" ? tr("Send Items") : tr("Submit For Review")}</Button>)
    : d.status !== "pending" ? null : K.po ? <><Button type="button" variant="destructive" disabled={B} onClick={() => flow("reject")}>{tr("Decline")}</Button><Button type="button" disabled={B} onClick={() => flow("approve")}>{B ? tr("Working…") : tr("Approve")}</Button></>
    : K.kind === "torder" ? <><Button type="button" variant="destructive" disabled={B} onClick={() => flow("reject")}>{tr("Decline")}</Button><Button type="button" disabled={B} onClick={() => flow("fulfil")}>{tr("Accept")}</Button></>
    : <>{K.kind === "purchase" && <Button type="button" variant="destructive" disabled={B} onClick={() => flow("reject")}>{tr("Decline")}</Button>}{K.kind === "transfer" && <Button type="button" variant="destructive" disabled={B} onClick={() => flow("cancel")}>{tr("Cancel Transfer")}</Button>}<Button type="button" disabled={B} onClick={() => flow("receive")}>{B ? tr("Working…") : tr("Receive Items")}</Button></>;
  // the document's summary
  const lnk = (r: string, lid: string) => <Button variant="ghost" type="button" className="border-0 p-0 font-normal text-blue-600 shadow-none hover:bg-transparent hover:underline dark:text-blue-500" onClick={() => openWin(`/${r}?id=${lid}`)}>{ltr(refOf(s.inv_docs.find(x => x.id === lid))) || tr("Open")}</Button>;
  const info: [string, React.ReactNode][] = K.flow ? [
    ...(K.kind === "purchase" ? [["Supplier", supName(d.supplierId)]] as any : []),
    ...(K.kind === "torder" ? [["Source", locNm(d.destId)], ["Destination", locNm(d.locationId)]] : [[K.kind === "purchase" ? "Destination" : "Source", locNm(d.locationId)], ...(K.kind !== "purchase" ? [["Destination", locNm(d.destId)]] : [])]),
    ["Business Date", d.status === "draft" ? "—" : dmyx(d.businessDate)], ["Creator", d.createdBy || "—"], ["Created At", dtx(d.createdAt)],
    ...(K.po ? [["Delivery Date", d.deliveryAt ? dtx(d.deliveryAt) : "—"]] as any : []),
    ...(K.kind === "transfer" ? [["Type", d.reason === "return" ? tr("Transfer Return") : tr("Transfer")], ["Receiving Due Date", d.deliveryAt ? dmyx(String(d.deliveryAt).slice(0, 10)) : "—"]] as any : []),
    ...(K.kind === "purchase" && +d.additionalCost ? [["Additional Cost", money(+d.additionalCost)]] as any : []),
    ...(K.kind === "purchase" ? [[K.po ? "Purchase Order Total Cost" : "Total Cost", money(d.items.reduce((a: number, l: any) => a + (+l.qty || 0) * (+(l.cost ?? itemOf(l.itemId)?.cost) || 0), 0) + (d.items.some((l: any) => l.extra != null) ? 0 : +d.additionalCost || 0))]] as any : []),
    [K.kind === "transfer" ? "Sent by" : "Submitted by", d.submittedBy || "—"], [K.kind === "transfer" ? "Sent At" : "Submitted At", dtx(d.submittedAt)],
    [K.kind === "torder" ? "Fulfilled by" : "Received by", d.receivedBy || "—"], [K.kind === "torder" ? "Fulfilled At" : "Received At", dtx(d.receivedAt)], ["Number of Items", d.items.length],
    ...(d.linkedId ? [[K.kind === "purchase" ? (K.po ? "Purchasing" : "Purchase Order") : K.kind === "torder" ? "Transfer" : "Transfer Order", lnk(K.kind === "purchase" ? (K.po ? "purchase-orders" : "po") : K.kind === "torder" ? "transfers" : "transfer-orders", d.linkedId)]] as any : []),
    ...(d.notes ? [["Notes", d.notes]] as any : [])]
    : [...(K.kind === "sheet" ? [["Name", d.name || "—"], ["Reference", d.ref ? ltr(d.ref) : "—"]] as any : []), ...(K.loc ? [["Destination", locNm(loc)]] as any : []),
      ...(K.kind === "quantity" ? [["Reason", tr(d.direction === "add" ? "{reason} (added)" : "{reason} (deducted)", { reason: d.reason ? rsn(d.reason) : "—" })]] as any : []),
      ...(K.kind !== "sheet" ? [["Business Date", ro ? dmyx(d.businessDate) : "—"], ["Creator", d.createdBy || "—"], ...(ro ? [["Submitter", d.submittedBy || "—"], ["Submitted At", dtx(d.submittedAt)]] : [])] as any : []),
      ["Created At", dtx(d.createdAt)], ...(K.kind === "production" && pv !== "pw" ? [["Total Cost", fmtCost(prodCost())]] as any : []),
      ["Number of Items", pv === "pc" ? (d.consumed || []).length : pv === "pw" ? d.items.filter((l: any) => +l.waste > 0).length : d.items.length], ...(d.notes ? [["Notes", d.notes]] as any : [])];
  // where a flow document is: draft → submitted → done
  const steps = K.flow ? (() => { const st = d.status || "draft", bad = ["declined", "rejected", "void"].includes(st), at = bad ? 1 : st === "draft" ? 0 : st === "pending" ? 1 : 2;
    return [["Draft", "Being prepared"], [K.kind === "purchase" ? "Submitted" : "Sent", bad ? "Declined" : "Waiting for approval"], [K.kind === "purchase" ? "Received" : "Done", "In stock"]].map(([t, sub], i) => ({ t, sub: i === at ? sub : i < at ? "Done" : "", st: i < at || (i === at && st === "closed") ? "done" : i === at ? (bad ? "bad" : "now") : "" })); })() : null;

  // the items table
  const sCell = (lid: string, item: string) => stock === null ? "…" : stockOf(lid, item) === undefined ? <span className="text-gray-500 dark:text-gray-400">{tr("Not counted")}</span> : n2(stockOf(lid, item));
  const qv = (v: any, it?: any) => v === "" || v == null ? <span className="text-gray-500 dark:text-gray-400">—</span> : n2(v) + (it ? " " + storUnit(it) : "");
  const head: string[] = K.flow ? (K.kind === "purchase" && d.status === "draft" ? ["Name", "SKU", "Available Quantity", "Cost Per Unit", "Quantity", "Total Cost"]
      : ["Name", "SKU", ...(d.status === "draft" ? ["Available Quantity"] : []), d.status === "draft" ? "Quantity" : K.kind === "purchase" ? "Ordered" : K.kind === "torder" ? "Requested" : "Sent", ...(isRecv || (d.status === "closed" && K.kind !== "torder") ? ["Received"] : []), ...(K.kind === "transfer" && d.status === "closed" ? ["Transfer Loss"] : []), ...(K.kind === "purchase" ? ["Unit Cost", "Total Cost"] : [])])
    : K.kind === "production" ? ["Name", "SKU", "Quantity", "Unit Cost", "Total Cost"] : K.kind === "quantity" ? ["Name", "SKU", ...(ro ? [] : ["Current Qty"]), d.direction === "add" ? "Added Qty" : "Deducted Qty", ...(ro ? [] : ["New Qty"]), "Unit Cost", "Total Cost"]
    : K.kind === "cost" ? ["Name", "SKU", ro ? "Original Cost" : "Current Cost", "New Cost"] : K.count && ro ? ["Name", "SKU", "Entered Qty", "Original Qty", "Variance Qty", "Variance %", "Variance Cost"]
    : K.kind === "spot" && !K.count ? ["Name", "SKU", "Quantity"] : K.kind === "spot" ? ["Name", "SKU", "System Qty", "Counted Qty", "Variance"] : ["Name", "SKU", "Storage UOM", "Ingredients UOM"];
  const cells = (l: any, ix: number): React.ReactNode[] => { const it = itemOf(l.itemId) || { name: tr("(deleted item)"), sku: "" } as any, cur = K.loc ? stockOf(loc, l.itemId) : undefined;
    if (K.flow) { const draft = d.status === "draft", c = isRecv ? rv![ix].cost : (l.cost ?? it.cost), q = isRecv ? rv![ix].qty : l.qty;
      const src = draft ? [sCell(K.kind === "torder" ? d.destId : d.locationId, l.itemId)] : [];
      const pkh = (() => { const p = K.kind === "purchase" ? packOf(supLinks(s.settings), d.supplierId, l.itemId) : undefined, z = +(p?.packSize || 0); return z > 0 && +l.qty > 0 ? <span className="ms-1 text-xs text-gray-500 dark:text-gray-400">({n2(+l.qty / z)} {p!.packName ? p!.packName.toLowerCase() : tr("pack")})</span> : null; })();
      if (K.kind === "purchase" && draft) return [...src, money(+(l.cost ?? it.cost ?? 0)), <>{qv(l.qty, it)}{pkh}</>, money((+l.qty || 0) * (+(l.cost ?? it.cost ?? 0)))];
      const lost = K.kind === "transfer" && d.status === "closed" && l.ordered != null ? +l.ordered - (+l.qty || 0) : 0;
      return [...src, qv(K.kind === "transfer" && d.status === "closed" && l.ordered != null ? l.ordered : l.qty, it), ...(isRecv ? [qv(rv![ix].qty, it)] : d.status === "closed" && K.kind !== "torder" ? [n2(l.qty)] : []),
        ...(K.kind === "transfer" && d.status === "closed" ? [lost > 0 ? <span key="loss" className="font-semibold text-red-600 dark:text-red-500">−{n2(lost)} {storUnit(it)}</span> : "—"] : []), ...(K.kind === "purchase" ? [<>{money(+c || 0)}{!isRecv && l.extra != null && <span className="block text-xs text-gray-500 dark:text-gray-400" title={tr("Its share of the additional cost, spread over the items by value")}>{tr("{base} + {extra} landed", { base: money(+l.baseCost || 0), extra: money(+l.extra) })}</span>}</>, money((+q || 0) * (+c || 0))] : [])]; }
    if (K.kind === "quantity") { const cost = ro && l.cost != null ? +l.cost : +it.cost || 0, q = +l.qty || 0; return [...(ro ? [] : [sCell(loc, l.itemId)]), qv(l.qty, it), ...(ro ? [] : [stock === null ? "…" : n2(Math.max(0, (cur || 0) + (d.direction === "add" ? q : -q)))]), cost ? money(cost) : "—", cost ? money(cost * q) : "—"]; }
    if (K.kind === "production") { const uc = ro && l.cost != null ? +l.cost : C.recipe(it.ingredients); return [<>{!ro && !(it.ingredients || []).length && <Badge variant="error" className="me-2">{tr("No ingredients")}</Badge>}{qv(l.qty, it)}</>, fmtCost(uc), fmtCost(uc * (+l.qty || 0))]; }
    if (K.kind === "cost") return [ro ? (l.old != null ? money(l.old) : "—") : (+it.cost ? money(it.cost) : "—"), l.cost === "" || l.cost == null ? <span key="c" className="text-gray-500 dark:text-gray-400">—</span> : money(l.cost)];
    if (K.count && ro) { const sys = l.sys, c = +l.qty || 0, v = sys == null ? null : c - +sys, uc = l.cost != null ? +l.cost : +it.cost || 0;
      return [n2(c), sys == null ? "—" : n2(sys), <span key="v" className={v != null && v < 0 ? "font-semibold text-red-600 dark:text-red-500" : ""}>{v == null ? "—" : (v > 0 ? "+" : "") + n2(v)}</span>, v == null || !+sys ? "—" : (v > 0 ? "+" : "") + (v / +sys * 100).toFixed(1) + "%", v == null || !uc ? "—" : money(v * uc)]; }
    if (K.kind === "spot" && !K.count) return [qv(l.qty, it)];
    if (K.kind === "spot") { const sys = ro ? l.sys : cur, c = l.qty, v = c === "" || c == null || sys == null ? null : +c - +sys;
      return [!ro && stock === null ? "…" : sys == null ? <span key="s" className="text-gray-500 dark:text-gray-400">{tr("Not counted")}</span> : n2(sys), qv(l.qty, it), <span key="v" className={v != null && v < 0 ? "font-semibold text-red-600 dark:text-red-500" : ""}>{v == null ? "—" : (v > 0 ? "+" : "") + n2(v)}</span>]; }
    return [storUnit(it), ingUnit(it)]; };
  const editable = !ro || isRecv;
  const openRow = (ix: number) => { if (!editable || K.kind === "sheet") return; setDlg({ kind: "qty", ix }); };
  // what a production batch takes out of stock (preview while drafting, actual once submitted)
  const usage = (() => { if (K.kind !== "production") return [];
    if (ro) return (d.consumed || []).map((c: any) => ({ itemId: c.itemId, qty: +c.qty, cost: +c.cost }));
    const m: Record<string, number> = {}; d.items.forEach((l: any) => (itemOf(l.itemId)?.ingredients || []).forEach((g: any) => { const sub = itemOf(g.itemId); if (sub) m[sub.id] = (m[sub.id] || 0) + (+g.qty || 0) * (+l.qty || 0) / (+sub.factor || 1); }));
    return Object.entries(m).map(([i, q]) => ({ itemId: i, qty: q, cost: +(itemOf(i)?.cost || 0) })); })();
  const Usage = ({ page }: { page?: boolean }) => (
    <Card className={cx("overflow-hidden p-0", !page && "mt-6")}>
      <div className="flex items-center gap-2 px-5 py-4 sm:px-6"><h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{page ? tr("Items") : ro ? tr("Consumption From Production") : tr("Ingredients That Will Be Used")}</h3><span className="text-sm text-gray-500 dark:text-gray-400">{page ? usage.length : ro ? tr("Taken out of stock when this was submitted.") : tr("Updates as you type quantities.")}</span></div>
      {!usage.length ? <p className="border-t border-gray-100 px-6 py-5 text-sm text-gray-500 dark:text-gray-400 dark:border-gray-800">{ro ? tr("Nothing was consumed.") : tr("Enter quantities, and make sure each produced item has ingredients (open it under Inventory → Items).")}</p>
        : <div className="max-w-full overflow-x-auto border-t border-gray-200 dark:border-gray-800"><Table className="min-w-full"><TableHead><TableRow><TableHeaderCell>{tr("Name")}</TableHeaderCell><TableHeaderCell>{tr("SKU")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Quantity")}</TableHeaderCell>{!ro && <TableHeaderCell className="text-end">{tr("In Stock")}</TableHeaderCell>}<TableHeaderCell className="text-end">{tr("Unit Cost")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Total Cost")}</TableHeaderCell></TableRow></TableHead>
          <TableBody>{usage.sort((a: any, b: any) => (itemOf(a.itemId)?.name || "").localeCompare(itemOf(b.itemId)?.name || "")).map((x: any) => { const it = itemOf(x.itemId) || {} as any, cur = stockOf(loc, x.itemId), short = !ro && cur !== undefined && cur < x.qty;
            return <TableRow key={x.itemId}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{nm(it) || tr("(deleted item)")}</TableCell><TableCell>{it.sku || ""}</TableCell><TableCell className="text-end">{n2(x.qty)} {it.storageUnit || ""}</TableCell>
              {!ro && <TableCell className={"text-end" + (short ? " font-semibold text-red-600 dark:text-red-500" : "")}>{cur === undefined ? <span className="text-gray-500 dark:text-gray-400">{tr("Not counted")}</span> : n2(cur)}</TableCell>}<TableCell className="text-end">{fmtCost(x.cost)}</TableCell><TableCell className="text-end">{fmtCost(x.qty * x.cost)}</TableCell></TableRow>; })}</TableBody>
          <TableFoot><TableRow><TableCell className="font-semibold text-gray-900 dark:text-gray-50" colSpan={ro ? 4 : 5}>{tr("Total")}</TableCell><TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{fmtCost(usage.reduce((t: number, x: any) => t + x.qty * x.cost, 0))}</TableCell></TableRow></TableFoot></Table></div>}
    </Card>);
  const avail = s.inv_items.filter(i => live(i) && !d.items.some((l: any) => l.itemId === i.id) && (K.kind !== "production" || (i.ingredients || []).length)).sort((a, b) => a.name.localeCompare(b.name));
  const sheets = s.inv_docs.filter(x => x.kind === "sheet" && live(x) && x.id !== d.id);
  const total = K.kind === "quantity" ? d.items.reduce((t: number, l: any) => t + (+l.qty || 0) * (ro && l.cost != null ? +l.cost : +(itemOf(l.itemId)?.cost || 0)), 0) : null;
  return (
    <>
      <PageBreadcrumb pageTitle={title} />
      <Card className="mb-6 flex flex-col gap-4 p-5 lg:flex-row lg:items-center">
        <div className="flex flex-1 items-center gap-3"><Button type="button" variant="secondary" aria-label={tr("Back")} onClick={() => nav("/" + route)} className="aspect-square p-2"><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" /></Button>
          <div><span className="block text-xs text-gray-500 dark:text-gray-400">{tr("Inventory")} · {tr(K.title)}</span><h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{title}</h3></div>{K.kind !== "sheet" && <St d={d} />}</div>
        {(d.items.length > 0 || d.id) && <div className="flex flex-wrap gap-3">
          {d.id && <Button type="button" variant="secondary" onClick={print}>{tr("Print")}</Button>}
          {d.id && !ro && <Button type="button" variant="secondary" className="text-red-600 dark:text-red-500" onClick={del}>{tr("Delete Permanently")}</Button>}
          {!ro && K.kind !== "cost" && <Button type="button" variant="secondary" onClick={() => setDlg({ kind: "head" })}>{tr("Edit")}</Button>}
          {!ro && <Button type="button" variant={K.kind === "sheet" ? "primary" : "secondary"} disabled={B} onClick={() => saveDoc()}>{K.kind === "sheet" ? tr("Save") : tr("Save Draft")}</Button>}
          {!ro && K.kind !== "sheet" && !K.flow && <Button type="button" disabled={B || !d.items.length} onClick={submit}>{B ? tr("Working…") : K.count || K.kind === "spot" ? tr("Submit Count") : K.kind === "production" ? tr("Produce Items") : tr("Submit")}</Button>}
          {flowBtns}</div>}
      </Card>
      {err && <Callout className="mb-6" variant="error" title={err} />}
      {steps && <Card className="mb-6 grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">{steps.map((x, i) => (
        <div key={i} className="flex items-center gap-3"><span className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold", x.st === "done" ? "bg-emerald-700 text-white" : x.st === "now" ? "bg-blue-600 text-white" : x.st === "bad" ? "bg-red-600 text-white" : "bg-gray-100 text-gray-600 dark:text-gray-400 dark:bg-gray-900")}>{x.st === "done" ? "✓" : i + 1}</span>
          <span><b className="block text-sm font-medium text-gray-900 dark:text-gray-50">{tr(x.t)}</b><small className="text-xs text-gray-500 dark:text-gray-400">{x.sub && tr(x.sub)}</small></span></div>))}</Card>}
      <Card className="mb-6 grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-4 lg:p-6">{info.map(([l, v]) => <L key={l} l={tr(l)}>{v}</L>)}</Card>
      {pv === "pc" ? Usage({ page: true }) : pv === "pw" ? <div className="space-y-3"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Items")}</h3>
        {(() => { const w = d.items.filter((l: any) => +l.waste > 0); return !w.length ? <p className="border-t border-gray-100 px-6 py-5 text-sm text-gray-500 dark:text-gray-400 dark:border-gray-800">{tr("Nothing was wasted.")}</p>
          : <Table className="min-w-full border-t border-gray-200 dark:border-gray-800"><TableHead><TableRow><TableHeaderCell>{tr("Name")}</TableHeaderCell><TableHeaderCell>{tr("SKU")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Deducted Quantity")}</TableHeaderCell></TableRow></TableHead>
            <TableBody>{w.map((l: any) => { const it = itemOf(l.itemId) || {} as any; return <TableRow key={l.itemId}><TableCell>{nm(it) || tr("(deleted item)")}</TableCell><TableCell>{it.sku || ""}</TableCell><TableCell className="text-end">{n2(+l.waste)} {storUnit(it)}</TableCell></TableRow>; })}</TableBody></Table>; })()}</div>
      : <>
        <div className="space-y-3">
          <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-2"><h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{tr("Items")}</h3><span className="text-sm text-gray-500 dark:text-gray-400">{d.items.length}</span></div>
            {!ro && <div className="flex flex-wrap gap-3">
              {K.kind !== "sheet" && d.items.length > 0 && <Button type="button" variant="secondary" onClick={() => setDlg({ kind: "all" })} className="gap-1.5 px-2.5 py-1.5">{K.kind === "purchase" ? tr("Edit Quantities & Cost") : K.kind === "cost" ? tr("Edit Costs") : tr("Edit Quantities")}</Button>}
              {K.kind === "spot" && sheets.length > 0 && <SelectNative aria-label={tr("Load a count sheet")} className="w-48" value="" onChange={e => { const sh = sheets.find(x => x.id === e.target.value); if (sh) { const n = addItems((sh.items || []).map((l: any) => l.itemId)), sheet = sh.name || tr("the count sheet"); toast(n === 1 ? tr("1 item added from {sheet}", { sheet }) : tr("{n} items added from {sheet}", { n, sheet })); } }}>
                <option value="">{tr("Load Count Sheet…")}</option>{sheets.map(x => <option key={x.id} value={x.id}>{x.name || x.ref}</option>)}</SelectNative>}
              {K.kind !== "sheet" && <Button type="button" variant="secondary" onClick={importCsv} className="gap-1.5 px-2.5 py-1.5"><RiUpload2Line className="size-4" />{tr("Import Items")}</Button>}
              <Button type="button" onClick={() => setDlg({ kind: "add" })} className="gap-1.5 px-2.5 py-1.5"><RiAddLine className="size-4" />{tr("Add Items")}</Button></div>}
          </div>
          <div className="relative overflow-x-auto">
            {!d.items.length ? <EmptyState text={tr("No items yet. Add items above.")} />
              : <Table className="min-w-full"><TableHead><TableRow>{head.map((h, i) => <TableHeaderCell key={h} className={(i > 1 && !/UOM/.test(h) ? " text-end" : "")}>{tr(h)}</TableHeaderCell>)}{!ro && <TableHeaderCell />}</TableRow></TableHead>
                <TableBody>{d.items.map((l: any, ix: number) => { const it = itemOf(l.itemId) || { name: tr("(deleted item)"), sku: "" } as any; return (
                  <TableRow key={l.itemId + ix} onClick={() => openRow(ix)} {...rowKeys(editable && K.kind !== "sheet" && (() => openRow(ix)))} className={editable && K.kind !== "sheet" ? "group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing : ""}>
                    <TableCell className="font-medium text-gray-900 dark:text-gray-50">{nm(it)}</TableCell><TableCell>{it.sku || ""}</TableCell>
                    {cells(l, ix).map((c, j) => <TableCell key={j} className={(K.kind === "sheet" ? "" : " text-end")}>{c}</TableCell>)}
                    {!ro && <TableCell className="text-end"><Button variant="ghost" type="button" aria-label={tr("Remove {name}", { name: nm(it) })} onClick={e => { e.stopPropagation(); up({ items: d.items.filter((_: any, j: number) => j !== ix) }); }} className="aspect-square p-1 text-gray-500 dark:text-gray-400 hover:text-red-600">×</Button></TableCell>}</TableRow>); })}</TableBody>
                {total != null && <TableFoot><TableRow><TableCell className="font-semibold text-gray-900 dark:text-gray-50" colSpan={head.length - 1}>{tr("Total")}</TableCell><TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{money(total)}</TableCell>{!ro && <TableCell />}</TableRow></TableFoot>}</Table>}
          </div>
        </div>
        {K.kind === "production" && d.items.length > 0 && !ro && Usage({})}
      </>}
      {dlg?.kind === "add" && <PickDialog title={tr("Add Items")} opts={avail.map(i => [i.id, nm(i), i.sku || ""])} value={[]} onClose={() => setDlg(null)} onSave={ids => { const n = addItems(ids); if (n) toast(n === 1 ? tr("1 item added") : tr("{n} items added", { n })); }} />}
      {dlg?.kind === "head" && <HeadDialog d={d} K={K} s={s} locs={locs} onClose={() => setDlg(null)} onSave={p => { up(p); setDlg(null); }} />}
      {(dlg?.kind === "qty" || dlg?.kind === "all") && <QtyDialog K={K} rows={dlg.kind === "all" ? d.items.map((_: any, i: number) => i) : [dlg.ix]} d={d} rv={isRecv ? rv : null} itemOf={itemOf} links={supLinks(s.settings)} onClose={() => setDlg(null)}
        onDelete={dlg.kind === "qty" && !ro ? () => { up({ items: d.items.filter((_: any, j: number) => j !== dlg.ix) }); setDlg(null); } : undefined}
        onSave={vals => { if (isRecv) setRecv(rv!.map((r: any, i: number) => vals[i] ? { ...r, ...vals[i] } : r)); else Object.entries(vals).forEach(([i, p]) => setLine(+i, p)); setDlg(null); }} />}
    </>
  );
}

/** the header fields of a draft (Edit) */
function HeadDialog({ d, K, s, locs, onClose, onSave }: { d: any; K: K; s: S; locs: [string, string][]; onClose: () => void; onSave: (p: any) => void }) {
  const [v, setV] = useState<any>({ name: d.name || "", supplierId: d.supplierId || "", locationId: d.locationId || "", destId: d.destId || "", reason: d.reason || "", direction: d.direction || "deduct", businessDate: d.businessDate || "", additionalCost: +d.additionalCost ? String(d.additionalCost) : "", notes: d.notes || "", del: d.deliveryAt ? String(d.deliveryAt).slice(0, 10) : "" });
  const set = (k: string, x: any) => setV((p: any) => ({ ...p, [k]: x })), [err, setErr] = useState("");
  const qa = qaReasons(s);   // a draft that used a since-removed reason still shows it in the box
  const selL = (k: string, l: string, opts: [string, string][]) => <F l={tr(l)} req><SelectNative value={v[k]} onChange={e => set(k, e.target.value)}><option value="">{tr("Choose…")}</option>{opts.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</SelectNative></F>;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr("Edit {name}", { name: tr(K.title) })}</DialogTitle></DialogHeader>
        <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
          {K.kind === "sheet" && <F l={tr("Name")} req><Input placeholder={tr("e.g. Store Count Sheet")} value={v.name} onChange={e => set("name", e.target.value)} /></F>}
          {K.kind === "purchase" && selL("supplierId", "Supplier", s.suppliers.filter(live).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, nm(x)]))}
          {K.loc && selL("locationId", K.kind === "transfer" ? "Source" : "Destination", locs)}
          {(K.kind === "transfer" || K.kind === "torder") && selL("destId", K.kind === "torder" ? "Source" : "Destination", locs.filter(([x]) => x !== v.locationId))}
          {K.kind === "quantity" && <><F l={tr("Reason")}><Input list="qaR" value={v.reason} onChange={e => set("reason", e.target.value)} /><datalist id="qaR">{qa.map(r => <option key={r} value={r} />)}</datalist></F>
            <F l={tr("Type")}><SelectNative value={v.direction} onChange={e => set("direction", e.target.value)}><option value="deduct">{tr("Deduct from stock")}</option><option value="add">{tr("Add to stock")}</option></SelectNative></F></>}
          {K.kind !== "sheet" && <F l={tr("Business Date")}><DateInput value={v.businessDate} onChange={x => set("businessDate", x)} /></F>}
          {K.kind === "purchase" && <F l={tr("Additional Cost ({sym})", { sym: sym() })}><Input type="number" min="0" step="any" value={v.additionalCost} onChange={e => set("additionalCost", e.target.value)} /></F>}
          {K.po && <F l={tr("Delivery Date")}><DateInput value={v.del} onChange={x => set("del", x)} /></F>}
          <F l={tr("Notes")} full><Textarea rows={3} value={v.notes} onChange={e => set("notes", e.target.value)} /></F>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>{tr("Close")}</Button>
          <Button type="button" onClick={() => { if (K.kind === "sheet" && !v.name.trim()) return setErr(tr("Give the count sheet a name.")); if (v.destId && v.destId === v.locationId) return setErr(tr("Source and destination must be different."));
            const { del, ...p } = v; onSave({ ...p, name: p.name.trim(), reason: K.kind === "quantity" ? p.reason.trim() : d.reason, notes: p.notes.trim(), additionalCost: +p.additionalCost || 0, ...(K.po ? { deliveryAt: del ? new Date(del + "T00:00:00").toISOString() : null } : {}) }); }}>{tr("Save")}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/** quantities (in the storage unit plus the ingredient unit when the item has one) and costs of one or all lines */
/** landed cost: a purchase's additional cost (delivery, customs…) is spread over what was received by value, so each item's
 *  average cost includes its share. The line keeps its price as baseCost and its share per unit as extra. */
function landed(lines: any[], extra: number) {
  const val = lines.reduce((a, l) => a + (+l.qty || 0) * (+l.cost || 0), 0), qty = lines.reduce((a, l) => a + (+l.qty || 0), 0);
  if (!(extra > 0) || !(qty > 0)) return lines;
  return lines.map(l => { const q = +l.qty || 0; if (!(q > 0)) return l;
    const share = val > 0 ? extra * (q * (+l.cost || 0)) / val : extra * q / qty, per = +(share / q).toFixed(5);   // nothing priced: by quantity
    return { ...l, baseCost: +l.cost || 0, extra: per, cost: +((+l.cost || 0) + per).toFixed(5) }; });
}

function QtyDialog({ K, rows, d, rv, itemOf, links, onClose, onSave, onDelete }: { K: K; rows: number[]; d: any; rv: any[] | null; itemOf: (i: string) => Row | undefined; links: SupLink[]; onClose: () => void; onSave: (v: Record<number, any>) => void; onDelete?: () => void }) {
  // a purchase from a supplier who sells it in packs: the packs can be typed instead, and set the quantity and the unit cost
  const pk = (ix: number) => K.kind === "purchase" ? packOf(links, d.supplierId, d.items[ix].itemId) : undefined;
  const q = K.kind !== "cost", c = K.kind === "cost" || K.kind === "purchase", src = (ix: number) => rv ? rv[ix] : d.items[ix];
  const two = (it: any) => K.kind !== "purchase" && !((+it?.factor || 1) === 1 && storUnit(it) === ingUnit(it));
  const [v, setV] = useState<Record<number, { s: string; i: string; c: string }>>(() => Object.fromEntries(rows.map(ix => { const l = src(ix), it = itemOf(d.items[ix].itemId), n = +l.qty || 0, fac = +(it as any)?.factor || 1, t = two(it);
    return [ix, { s: l.qty === "" || l.qty == null ? "" : String(t ? Math.floor(n + 1e-9) : n), i: t && n ? String(+((n - Math.floor(n + 1e-9)) * fac).toFixed(4) || "") : "", c: String(l.cost ?? (it as any)?.cost ?? "") }]; })));
  const [err, setErr] = useState(""), zeroOk = !!rv || K.kind === "spot";
  function save() {
    const out: Record<number, any> = {};
    for (const ix of rows) { const it = itemOf(d.items[ix].itemId), x = v[ix], fac = two(it) ? +(it as any)?.factor || 1 : 1;
      if (q) { if (x.s.trim() === "" && x.i.trim() === "") return setErr(tr("Enter the quantity.")); if ([x.s, x.i].some(y => y.trim() !== "" && (isNaN(+y) || +y < 0))) return setErr(tr("Quantities can't be negative."));
        const qty = +((+x.s || 0) + (+x.i || 0) / fac).toFixed(6); if (!(qty > 0) && !zeroOk) return setErr(tr("The quantity must be more than 0.")); out[ix] = { qty: String(qty) }; }
      if (c) { if (x.c.trim() === "" || isNaN(+x.c) || +x.c < 0) return setErr(tr("Fill in every field marked *.")); out[ix] = { ...(out[ix] || {}), cost: x.c }; } }
    onSave(out);
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{K.kind === "cost" ? tr("Update Items Costs") : tr("Update Items Quantities")}</DialogTitle></DialogHeader>
        <form className="mt-5 space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
          {rows.map((ix, k) => { const it: any = itemOf(d.items[ix].itemId) || {}, t = two(it), x = v[ix], setX = (p: any) => setV(o => ({ ...o, [ix]: { ...o[ix], ...p } }));
            return <div key={ix} className="rounded-md border border-gray-200 p-4 dark:border-gray-800"><b className="mb-3 block text-sm font-medium text-gray-900 dark:text-gray-50">{nm(it) || tr("Item")}{it.sku && <span className="ms-1 text-gray-500 dark:text-gray-400">({it.sku})</span>}</b>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {q && <F l={tr("Quantity ({unit})", { unit: storUnit(it) })} req><Input autoFocus={k === 0} type="number" min="0" step="any" inputMode="decimal" value={x.s} onChange={e => setX({ s: e.target.value })} /></F>}
                {q && pk(ix) && (() => { const p = pk(ix)!, z = +p.packSize!; return <F l={tr("{pack} ({n} {unit} each)", { pack: p.packName || tr("Packs"), n: n2(z), unit: storUnit(it) })} help={p.packCost != null ? tr("{price} a {pack}", { price: money(+p.packCost), pack: p.packName ? p.packName.toLowerCase() : tr("pack") }) : undefined}>
                  <Input type="number" min="0" step="1" inputMode="numeric" value={x.s === "" ? "" : String(+((+x.s || 0) / z).toFixed(4))} onChange={e => setX({ s: e.target.value === "" ? "" : String(+((+e.target.value || 0) * z).toFixed(4)), ...(p.packCost != null ? { c: String(+(+p.packCost / z).toFixed(5)) } : {}) })} /></F>; })()}
                {q && t && <F l={tr("Quantity ({unit})", { unit: ingUnit(it) })} help={`1 ${storUnit(it)} = ${n2(+it.factor || 1)} ${ingUnit(it)}`}><Input type="number" min="0" step="any" inputMode="decimal" value={x.i} onChange={e => setX({ i: e.target.value })} /></F>}
                {c && <F l={K.kind === "cost" ? tr("New Cost") : tr("Cost")} req><Input type="number" min="0" step="any" inputMode="decimal" value={x.c} onChange={e => setX({ c: e.target.value })} /></F>}</div></div>; })}
          {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">{onDelete && <Button variant="destructive" type="button" className="sm:me-auto" onClick={onDelete}>{tr("Delete")}</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Close")}</Button><Button type="submit">{tr("Save")}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
