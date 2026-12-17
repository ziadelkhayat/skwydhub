import { RiCustomerService2Fill, RiDownload2Line } from "@remixicon/react";
import { TabRow } from "../ui/Section";
import { Label } from "@/components/tremor/Label";
import { chName } from "@/lib/channel";
import { FilterSelect, MultiField, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
// Orders: the same tabs, search, columns and order panel as the current portal (index.html viewOrders / ordQuery), in the Tremor layout.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageActions } from "@/components/shared/page-title";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/tremor/Drawer";
import { Input } from "@/components/tremor/Input";
import { RangeInput } from "../ui/DateInput";
import { useCol } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { fmtDateTime, money, openWin } from "@/lib/util";
import { useEffect, useState } from "react";
import { EmptyState } from "../ui/EmptyState";
import { toast } from "../ui/toast-lib";
import { DataTable, type DTColumn } from "@/components/tremor/data-table/DataTable";
import { downloadCsv } from "@/components/tremor/data-table/textOf";
import { TabNavigationLink } from "@/components/tremor/TabNavigation";
import { StatusDot } from "@/pos/ui/StatusDot";
import { extraSt } from "@/pos/ui/status-lib";
import { addDay, bizDateOf, cutOf, dayStart, tzOf } from "../ui/date-lib";
import { ORD_ST, SGRP, TYPE_LBL, bizDateTxt, camel, chkNo, ordRef, srcOf, tel, useBizDate, useOrderOpts } from "./orders-lib";
import { FilterBtn } from "../ui/ListFilters";
import { ltr, dLoc, nm, t as tr } from "@/lib/i18n";

const ORD_TABS: [string, string][] = [["all", "All"], ["today", "Today"], ["draft", "Draft"], ["pending", "Pending"], ["active", "Active"], ["dispatched", "Dispatched"], ["ahead", "Ahead"], ["online", "API"]];
const chlOf = (o: any) => chName(o);   // no channel saved = a POS order; a marketplace order shows the aggregator's name
const PER = 50;
// delivery status of a delivery order (driver app / POS dispatch); other order types show —
const DLV: Record<string, [string, any]> = { delivered: ["Delivered", "success"], picked: ["On the Way", "primary"], accepted: ["Driver Accepted", "primary"], assigned: ["Driver Assigned", "warning"], declined: ["Driver Declined", "error"], dispatched: ["Dispatched", "primary"], preparing: ["Preparing", "gray"] };
const dlvOf = (o: any) => o.type !== "delivery" || ["void", "declined", "draft"].includes(o.status) ? "" : o.deliveredAt || o.driverStatus === "delivered" || o.status === "closed" ? "delivered" : o.driverStatus && DLV[o.driverStatus] ? o.driverStatus : o.dispatchedAt ? "dispatched" : "preparing";
// today's business day: it starts at the day start (e.g. 05:00), so at 1 AM it is still yesterday's
/** today's business day as [start, end), in the business's time zone */
const today = (cut: number, tz: string) => { const d = bizDateOf(Date.now(), tz, cut); return [dayStart(d, tz, cut), dayStart(addDay(d, 1), tz, cut)]; };

// orders whose business date is in [a, b): a closed order by when it was closed, any other by when it was opened
const bizIn = (q: any, a: Date, b: Date) => { const A = a.toISOString(), B = b.toISOString(); return q.or(`and(status.eq.closed,closed_at.gte.${A},closed_at.lt.${B}),and(status.neq.closed,created_at.gte.${A},created_at.lt.${B})`); };
function applyF(q: any, F: Record<string, string>, cut: number, tz: string) {
  const cl = (v?: string) => String(v || "").trim().replace(/[,()*%\\]/g, " ").trim();
  if (F.from) q = bizIn(q, dayStart(F.from, tz, cut), dayStart(addDay(F.to || F.from, 1), tz, cut));
  if (F.branch) q = q.in("branch_id", F.branch.split(",")); if (F.brand) q = q.in("brand_id", F.brand.split(","));
  const L = (k: string) => (F[k] ? F[k].split(",") : []);
  if (F.source) q = q.in("source", L("source")); if (F.channel) q = q.in("channel", L("channel"));
  if (F.type) q = q.in("type", L("type").flatMap(t => t === "pickup" ? ["pickup", "takeaway"] : [t]));
  if (F.pay) q = q.or(L("pay").map(p => `payment->>method.ilike.${cl(p)}`).join(","));
  if (cl(F.ref)) q = q.ilike("ref", `%${cl(F.ref)}%`); if (/^\d+$/.test(cl(F.num))) q = q.eq("no", +cl(F.num));
  if (cl(F.cust)) q = q.or(`customer_name.ilike.*${cl(F.cust)}*,phone.ilike.*${cl(F.cust)}*`);
  if (L("ahead").length === 1) q = F.ahead === "yes" ? q.not("scheduled_at", "is", null) : q.is("scheduled_at", null);
  if (cl(F.rnotes)) q = q.ilike("receipt_notes", `%${cl(F.rnotes)}%`); if (cl(F.knotes)) q = q.ilike("notes", `%${cl(F.knotes)}%`);
  if (F.device) q = q.in("device_id", L("device")); if (F.status) q = q.in("status", L("status").flatMap(x => SGRP[x] || []));
  return q;
}
function tabQ(q: any, tab: string, cut: number, tz: string) {
  if (tab === "today") { const [a, b] = today(cut, tz); return bizIn(q, a, b); }
  if (tab === "draft") return q.eq("status", "draft"); if (tab === "pending") return q.eq("status", "pending"); if (tab === "active") return q.eq("status", "active");
  if (tab === "dispatched") return q.eq("status", "active").not("dispatched_at", "is", null);
  if (tab === "ahead") return q.not("scheduled_at", "is", null).in("status", ["draft", "pending", "active"]);
  if (tab === "callcenter") return q.eq("channel", "callcenter"); if (tab === "online") return q.in("channel", ["online", "web", "marketplace", "api"]);   // API: web ordering and marketplace orders
  return q;
}

const LIST_COLS = "id,ref,no,invoice_no,return_no,refund_of,channel,source,type,status,branch_id,brand_id,customer_name,phone,table_no,total,payment,agent,handled_by,created_at,done_at,closed_at,dispatched_at,driver_status,driver_name,delivered_at";
const EXPORT_MAX = 20000;

export default function OrdersPage() {
  const branches = useCol("branches") || [], brands = useCol("brands") || [], bizDate = useBizDate(), sets = useCol("settings") || [];
  const co: any = sets.find(x => x.id === "company"), cut = cutOf(co?.dayEnd), tz = tzOf(co);   // the company's day start and time zone, for the date filter and the Today tab
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[]>([]), [count, setCount] = useState(0), [loading, setLoading] = useState(true), [err, setErr] = useState("");
  const [tick, setTick] = useState(0), [exporting, setExporting] = useState(false);
  const [F, setF] = useState<Record<string, string>>({}), [fOpen, setFOpen] = useState(false);
  const opts = useOrderOpts();
  const chips: { k: string; l: string; v: string; keys: string[] }[] = [
    ...Object.entries(opts).filter(([k]) => F[k]).map(([k, [l, o]]) => ({ k, l, v: F[k].split(",").map(v => tr(o.find(x => x[0] === v)?.[1] || v)).join(", "), keys: [k] })),
    ...([["ref", "Reference"], ["num", "Number"], ["cust", "Customer"], ["rnotes", "Receipt notes"], ["knotes", "Kitchen notes"]] as const).filter(([k]) => String(F[k] || "").trim()).map(([k, l]) => ({ k, l, v: F[k], keys: [k] })),
  ];
  const nF = chips.length;

  // the orders in the open tab with the search and filters applied, newest first (the list shows one page of it, Export all of it)
  const listQ = (count = false) => {
    let qq: any = sb.from("orders").select(LIST_COLS, count ? { count: "exact" } : undefined);
    const s = q.trim().replace(/[,()*%\\]/g, " ").trim();
    if (s) qq = /^\d+$/.test(s) ? qq.or(`no.eq.${s},invoice_no.eq.${s},phone.ilike.*${s}*,ref.ilike.*${s}`) : qq.or(`ref.ilike.*${s}*,customer_name.ilike.*${s}*,phone.ilike.*${s}*,agent.ilike.*${s}*,source.ilike.*${s}*`);
    return tabQ(applyF(qq, F, cut, tz), tab, cut, tz).order("created_at", { ascending: false }).order("id");
  };
  async function exportAll() {
    setExporting(true);
    try {
      const all: any[] = [];
      for (let from = 0; from < EXPORT_MAX; from += 1000) {
        const r = await listQ().range(from, from + 999); if (r.error) throw r.error;
        all.push(...r.data.map(camel)); if (r.data.length < 1000) break;
      }
      downloadCsv("Orders", cols.map(c => c.title), all.slice(0, EXPORT_MAX).map(o => cols.map(c => String(c.value?.(o) ?? ""))));
      if (all.length >= EXPORT_MAX) toast(tr("Export stops at {n} orders. Pick a shorter date range to get the rest.", { n: EXPORT_MAX.toLocaleString("en-US") }), "error");
    } catch (e: any) { toast(tr("Couldn't export: ") + (e?.message || e), "error"); }
    setExporting(false);
  }

  // a new search, tab, page, filter or live change shows the loading state again (set while rendering, not in the effect)
  const qKey = JSON.stringify([tab, q, page, tick, F, cut]), [seenKey, setSeenKey] = useState(qKey);
  if (qKey !== seenKey) { setSeenKey(qKey); setLoading(true); setErr(""); }
  useEffect(() => {
    let off = false;
    const t = setTimeout(async () => {
      const res = await listQ(true).range((page - 1) * PER, page * PER - 1); if (off) return;
      if (res.error) setErr(res.error.message); else { setRows(res.data.map(camel)); setCount(res.count || 0); }
      setLoading(false);
    }, q ? 250 : 0);
    return () => { off = true; clearTimeout(t); };
  }, [tab, q, page, tick, F, cut, tz]); // eslint-disable-line react-hooks/exhaustive-deps -- listQ is rebuilt from these each render

  useEffect(() => {   // live: new and changed orders show up by themselves
    const ch = sb.channel("v2-orders-list-" + Math.random().toString(36).slice(2, 7)).on("postgres_changes" as any, { event: "*", schema: "public", table: "orders" }, () => setTick(t => t + 1)).subscribe();
    return () => { void sb.removeChannel(ch); };
  }, []);

  const sub = "block text-xs text-gray-500 dark:text-gray-400";
  const store = (o: any) => nm(branches.find(b => b.id === o.branchId)) || "—";
  const bo = document.documentElement.classList.contains("bo");
  const cols0: DTColumn<any>[] = [
    { id: "ref", title: "Reference", value: o => ordRef(o), cell: o => <span className="font-medium text-gray-900 dark:text-gray-50">{tr(ordRef(o))}</span>, hideable: false },
    { id: "chk", title: "Check Number", value: o => chkNo(o) },
    { id: "no", title: "Order", value: o => +o.no || 0, cell: o => o.no || "—" },
    { id: "store", title: "Store", value: store, cell: o => brands.length > 1 ? <>{nm(brands.find(b => b.id === o.brandId)) || "—"}<span className={sub}>{store(o)}</span></> : <>{store(o)}</> },   // the brand large, the store under it
    { id: "cust", title: "Customer", value: o => o.customerName || "", cell: o => <><span className="block font-medium text-gray-900 dark:text-gray-50">{o.customerName || "—"}</span>{o.phone && <span className={sub}>{ltr(tel(o.phone))}</span>}</> },
    { id: "status", title: "Status", value: o => extraSt(o) || ORD_ST[o.status] || o.status, cell: o => <StatusDot label={extraSt(o) || ORD_ST[o.status] || o.status} /> },
    { id: "type", title: "Order Type", value: o => TYPE_LBL[o.type] || o.type || "", cell: o => <>{tr(TYPE_LBL[o.type] || o.type || "—")}{o.type === "dinein" && o.table && <span className={sub}>{/^\d+$/.test(String(o.table).trim()) ? tr("Table {n}", { n: String(o.table).trim() }) : o.table}</span>}</> },
    { id: "dlv", title: "Delivery Status", value: o => DLV[dlvOf(o)]?.[0] || "", cell: o => { const k = dlvOf(o); return k ? <><StatusDot label={DLV[k][0]} />{o.driverName && <span className={sub}>{o.driverName}</span>}</> : "—"; } },
    { id: "channel", title: "Sales Channel", value: o => chlOf(o), cell: o => tr(chlOf(o)) || "—" },
    { id: "source", title: "Order Source", value: o => srcOf(o) || "", cell: o => srcOf(o) || "—" },
    { id: "bdate", title: "Business Date", value: o => bizDate(o), cell: o => bizDateTxt(bizDate(o)) },
    { id: "opened", title: "Opened At", value: o => o.createdAt, cell: o => <>{bizDateTxt(bizDateOf(o.createdAt, tz))}<span className={sub}>{new Date(o.createdAt).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit", timeZone: tz })}</span></> },
    { id: "pay", title: "Payment Type", value: o => o.payment?.method || "", cell: o => o.payment?.method || "—" },
    { id: "total", title: "Total", num: true, value: o => +o.total || 0, cell: o => <span className="font-medium text-gray-900 dark:text-gray-50">{money(o.total)}</span> },
  ];
  // back office: Foodics Orders columns and order (Reference, Number, Check Number, Store, Customer, Status, Source, Total, Order Type,
  // Delivery Status, Business Date, Opened At); status and total as plain text, delivery status an orange pill, "December 15, 01:32am";
  // Sales Channel and Payment Type stay in the column picker
  const FX: Record<string, Partial<DTColumn<any>>> = {
    no: { title: "Number" }, source: { title: "Source" }, status: { cell: o => extraSt(o) || ORD_ST[o.status] || o.status },
    total: { num: false, cell: o => money(o.total) },
    dlv: { cell: o => { const k = dlvOf(o); return k ? <Badge variant="warning">{DLV[k][0]}</Badge> : "—"; } },
    opened: { cell: o => fmtDateTime(o.createdAt) }, channel: { hiddenByDefault: true }, pay: { hiddenByDefault: true },
  };
  const ORDER = ["ref", "no", "chk", "store", "cust", "status", "source", "total", "type", "dlv", "bdate", "opened", "channel", "pay"];
  const cols: DTColumn<any>[] = bo ? ORDER.map(k => cols0.find(c => c.id === k)).filter(Boolean).map(c => ({ ...c!, ...(FX[c!.id] || {}) })) : cols0;

  // Tremor dashboard template "Details" page: filter bar + data table + pagination (rows are paged on the server)
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Orders")} />
      {/* Foodics: store and date pickers and Export beside the title; tabs and Filter on top of the table card */}
      <PageActions><FilterSelect multiple title={tr("Brand")} value={F.brand || ""} onChange={v => { setF({ ...F, brand: v, branch: selList(F.branch || "").filter(id => inSel(v, branches.find(b => b.id === id)?.brandId)).join(",") }); setPage(1); }} all="All Brands" options={brands.filter(b => !b.deleted).map(b => ({ value: String(b.id), label: String(b.name) }))} /><FilterSelect multiple title={tr("Store")} value={F.branch || ""} onChange={v => { setF({ ...F, branch: v }); setPage(1); }} all="All Stores" options={branches.filter(b => !b.deleted && inSel(F.brand || "", b.brandId)).map(b => ({ value: String(b.id), label: String(b.name) }))} /><div className="w-60"><RangeInput from={F.from || ""} to={F.to || ""} onChange={(a, b) => { setF(x => { const n = { ...x }; if (a) { n.from = a; n.to = b || a; } else { delete n.from; delete n.to; } return n; }); setPage(1); }} /></div><Button type="button" variant="secondary" className="gap-2" disabled={exporting || !count} onClick={() => void exportAll()}><RiDownload2Line className="size-4 shrink-0" aria-hidden="true" />{exporting ? "Exporting…" : "Export"}</Button><Button type="button" variant="secondary" className="gap-2" onClick={() => openWin("/call-center-order")}><RiCustomerService2Fill className="size-5" />New Call Center Order</Button></PageActions>
      {/* the filters in use, each removable; all of them are set in the Filters side panel */}
      {chips.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-1.5 in-[.bo]:hidden">
        {chips.map(c => <span key={c.k} className="flex items-center gap-1 rounded-md bg-gray-100 py-1 ps-2.5 pe-1 text-xs text-gray-700 dark:bg-gray-900 dark:text-gray-300">{tr(c.l)}: <b className="font-semibold">{c.v}</b>
          <Button type="button" variant="ghost" aria-label={tr("Remove {x} filter", { x: tr(c.l) })} className="rounded border-0 px-1 py-0 text-xs font-normal text-gray-500 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800" onClick={() => { setF(f => { const n = { ...f }; c.keys.forEach(k => delete n[k]); return n; }); setPage(1); }}>×</Button></span>)}
        <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setF(f => keepOut(f)); setPage(1); }}>{tr("Clear all")}</Button>
      </div>}
      {err ? <p className="py-6 text-sm text-red-600 dark:text-red-500">{tr("Couldn't load orders:")} {err}</p> : (
        <DataTable<any>
          data={rows}
          columns={cols}
          getRowId={o => o.id}
          server={{ page, total: Math.max(count, (page - 1) * PER + rows.length), onPage: setPage, search: q, onSearch: v => { setQ(v); setPage(1); } }}
          searchPlaceholder={false}
          toolbar={<TabRow className="self-start">{ORD_TABS.map(([k, l]) => <TabNavigationLink key={k} asChild active={tab === k}><button type="button" onClick={() => { setTab(k); setPage(1); }}>{l}</button></TabNavigationLink>)}</TabRow>}
          tools={<FilterBtn count={nF} onClick={() => setFOpen(true)} onClear={() => { setF(f => keepOut(f)); setPage(1); }} />}
          onRowClick={o => openWin("/order?id=" + o.id)}
          rowActions={[{ label: "Open", onSelect: o => openWin("/order?id=" + o.id) }]}
          searchEnd
          empty={<EmptyState text={tr(loading ? "Loading orders…" : document.documentElement.classList.contains("bo") ? "Orders appear here once your cashier devices, call center or web ordering take them." : q ? "No orders match these filters." : tab === "today" ? "You don't have orders today" : "You don't have orders here")} />}
          pageSize={PER}
        />
      )}
      <FilterPanel noDate open={fOpen} F={F} opts={opts} onApply={f => { setF(f); setPage(1); setFOpen(false); }} onClose={() => setFOpen(false)} />
    </>
  );
}

// Brand, Store and dates sit outside the panel: Clear all and Reset all keep them
const keepOut = (f: Record<string, string>) => Object.fromEntries(Object.entries(f).filter(([k]) => ["brand", "branch", "from", "to"].includes(k)));
const H = ({ t }: { t: string }) => <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{tr(t)}</h3>;
// Filters: a Tremor side panel with every filter, grouped (When, Where, Order, Source and payment, Find); "Show orders" applies them.
export function FilterPanel({ open, F, opts, onApply, onClose, noDate }: { open: boolean; noDate?: boolean; F: Record<string, string>; opts: Record<string, [string, [string, string][]]>;
  onApply: (f: Record<string, string>) => void; onClose: () => void }) {
  const [d, setD] = useState<Record<string, string>>({ ...F }), [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setD({ ...F }); }   // opening the panel starts from the filters in use
  const set = (k: string, v: string) => setD(x => { const n = { ...x }; if (v) n[k] = v; else delete n[k]; return n; });
  const bo = document.documentElement.classList.contains("bo");
  const chooser = (k: string, fl?: string) => { const [l, o] = opts[k]; if (!o.length) return null;
    return <MultiField key={k} label={tr(fl || l)} value={d[k] || ""} onChange={v => set(k, v)} options={o.map(([value, label]) => ({ value, label: tr(label) }))} />; };
  const txt = (k: string, l: string, ph?: string) => <div key={k} className="flex w-full flex-col gap-1.5"><Label htmlFor={"or-" + k} className="font-medium">{tr(l)}</Label><Input id={"or-" + k} placeholder={bo || !ph ? "" : tr(ph)} value={d[k] || ""} onChange={e => set(k, e.target.value)} /></div>;
  return (
    <Drawer open={open} onOpenChange={o => !o && onClose()}>
      <DrawerContent centered className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>{tr("Filter")}</DrawerTitle></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-7 overflow-y-auto px-6">
          {bo ? <div className="grid grid-cols-1 gap-6">
            {/* Foodics order of fields (console.foodics.com › Orders › Filter); Store and dates sit beside the page title */}
            {txt("ref", "Reference")}{txt("num", "Number")}{chooser("status", "Status")}{chooser("type", "Type")}{chooser("source", "Source")}{chooser("ahead", "Ahead")}
            {txt("rnotes", "Receipt Notes")}{txt("knotes", "Kitchen Notes")}{txt("cust", "Customer")}{chooser("device", "Device")}{chooser("channel", "Sales Channel")}{chooser("pay", "Payment Type")}
          </div> : <>
          {!noDate && <section className="space-y-3"><H t="When" /><div><p className="mb-2 text-sm font-medium text-gray-900 dark:text-gray-50">{tr("Business date")}</p><RangeInput from={d.from || ""} to={d.to || ""} onChange={(a, b) => setD(x => { const n = { ...x }; if (a) { n.from = a; n.to = b || a; } else { delete n.from; delete n.to; } return n; })} /></div></section>}
          <section className="space-y-3"><H t="Device" />{chooser("device")}</section>
          <section className="space-y-3"><H t="Order" /><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{chooser("status")}{chooser("type")}{chooser("ahead")}</div></section>
          <section className="space-y-3"><H t="Source and payment" /><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{chooser("source")}{chooser("channel")}{chooser("pay")}</div></section>
          <section className="space-y-3"><H t="Find" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{txt("ref", "Reference", "e.g. 100045")}{txt("num", "Number", "Order number")}{txt("cust", "Customer", "Name or phone")}{txt("rnotes", "Receipt notes")}{txt("knotes", "Kitchen notes")}</div></section></>}
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 border-t border-gray-200 px-6 pt-4 dark:border-gray-800">
          <Button type="button" variant="ghost" className="sm:me-auto in-[.bo]:hidden" onClick={() => setD(x => keepOut(x))}>{tr("Reset all")}</Button>
          <Button type="button" variant="secondary" onClick={onClose}>{tr("Close")}</Button><Button type="button" onClick={() => onApply(d)}>{tr("Apply")}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
