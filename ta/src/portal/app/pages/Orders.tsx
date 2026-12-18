// Orders: the Tremor Insights template's Transactions page (table, filters on top, a drawer with the details),
// on the business's orders — newest first, 50 a page, the same queries as before, updated live.
import { FilterPanel } from "../ui/FilterPanel";
import type { PanelValues } from "../ui/filter-lib";
import { useBrandStore } from "../ui/BrandStore";
import { useEffect, useState } from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import type { DateRange } from "react-day-picker";
import { sb } from "@/lib/supabase";
import { Badge, type BadgeProps } from "@/portal/insights/src/components/Badge";
import { Button } from "@/portal/insights/src/components/Button";
import { DateRangePicker } from "@/portal/insights/src/components/DatePicker";
import { Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle } from "@/portal/insights/src/components/Drawer";
import { Input } from "@/portal/insights/src/components/Input";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/insights/src/components/Table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/insights/src/lib/utils";
import { CHL, ORD_ST, SGRP, TYPE_LBL, camel, chkNo, ordRef, srcOf, tel } from "@/skwyd/pages/orders-lib";
import { addDay, bizDateOf, dayStart, todayOf } from "@/skwyd/ui/date-lib";
import { TabNavigation, TabNavigationLink } from "@/portal/dashboard/src/components/TabNavigation";
import { useCol } from "@/lib/db";
import { cutFor, iso, money, useBiz } from "../lib";

const PER = 50;
const COLS = "id,ref,no,invoice_no,return_no,refund_of,channel,source,type,status,branch_id,brand_id,customer_name,phone,table_no,total,payment,agent,created_at,closed_at";
const STATUS: [string, string][] = [["all", "All statuses"], ["closed", "Closed"], ["open", "Active"], ["pending", "Pending"], ["draft", "Draft"], ["voids", "Void"], ["returns", "Returned"], ["declined", "Declined"]];
const TYPES: [string, string][] = [["all", "All types"], ["dinein", "In Store"], ["pickup", "Pickup"], ["delivery", "Delivery"]];
const tone = (s: string): BadgeProps["variant"] => s === "closed" ? "success" : ["void", "declined"].includes(s) ? "error" : s === "refund" ? "warning" : ["active", "pending"].includes(s) ? "default" : "neutral";
const dmyOf = (d: string) => d ? d.slice(8, 10) + "-" + d.slice(5, 7) + "-" + d.slice(0, 4) : "—";
const timeOf = (t?: string) => t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : "";
const when = (t?: string) => t ? new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const clean = (v: string) => v.trim().replace(/[,()*%\\]/g, " ").trim();

export default function Orders() {
  const { ready, co, tz, stores } = useBiz(), cut = cutFor(stores, co);
  const [q, setQ] = useState(""), [pv, setPv] = useState<PanelValues>({}), [tab, setTab] = useState("all"), BS = useBrandStore(), store = BS.store || "all";
  const [dates, setDates] = useState<DateRange | undefined>(), [page, setPage] = useState(1), [tick, setTick] = useState(0);
  const [rows, setRows] = useState<any[] | null>(null), [total, setTotal] = useState(0), [err, setErr] = useState("");
  const [open, setOpen] = useState<any>(null);
  const brands = useCol("brands") || [], devices = useCol("devices") || [], sources = useCol("order_sources") || [], sets = useCol("settings") || [];
  const tagDoc: any = sets.find(x => x.id === "tags") || {}, orderTags: any[] = (tagDoc.list || []).filter((t: any) => t.type === "order" && !t.deleted), tagOn: Record<string, string[]> = (tagDoc.on || {}).order || {};
  const brandName = (o: any) => String(brands.find(b => b.id === (o.brandId || stores.find(s => String(s.id) === String(o.branchId))?.brandId))?.name || "—");
  const storeName = (id: string) => String(stores.find(s => String(s.id) === String(id))?.name || "—");

  // a new search, filter, page or live change loads again
  const st: string[] = (pv.status as string[]) || [], ty: string[] = (pv.type as string[]) || [];
  const key = JSON.stringify([tab, q, pv, store, BS.brand, dates?.from && iso(dates.from), dates?.to && iso(dates.to), page, tick, ready, cut, tz]);
  const [seen, setSeen] = useState("");
  if (key !== seen) { setSeen(key); setRows(null); setErr(""); }
  useEffect(() => {
    if (!ready) return;
    let off = false;
    const t = setTimeout(async () => {
      let qq: any = sb.from("orders").select(COLS, { count: "exact" });
      const s = clean(q);
      if (s) qq = /^\d+$/.test(s) ? qq.or(`no.eq.${s},invoice_no.eq.${s},phone.ilike.*${s}*,ref.ilike.*${s}`) : qq.or(`ref.ilike.*${s}*,customer_name.ilike.*${s}*,phone.ilike.*${s}*`);
      if (st.length) qq = qq.in("status", st.flatMap(x => SGRP[x] || [x]));
      // the tabs, as Foodics: today's business day, drafts, pending, active, out with a driver, scheduled ahead, from the API (web, apps, aggregators)
      if (tab === "today") { const d = todayOf(tz, cut), A = dayStart(d, tz, cut).toISOString(), B = dayStart(addDay(d, 1), tz, cut).toISOString();
        qq = qq.or(`and(status.eq.closed,closed_at.gte.${A},closed_at.lt.${B}),and(status.neq.closed,created_at.gte.${A},created_at.lt.${B})`); }
      else if (tab === "draft") qq = qq.eq("status", "draft");
      else if (tab === "pending") qq = qq.in("status", ["pending", "review"]);
      else if (tab === "active") qq = qq.eq("status", "active");
      else if (tab === "dispatched") qq = qq.eq("status", "active").not("dispatched_at", "is", null).is("delivered_at", null);
      else if (tab === "ahead") qq = qq.gt("scheduled_at", new Date().toISOString()).not("status", "in", "(closed,void,declined,refund,merged)");
      else if (tab === "api") qq = qq.in("channel", ["online", "web", "marketplace", "api"]);
      if (ty.length) qq = qq.in("type", ty.flatMap(x => x === "pickup" ? ["pickup", "takeaway"] : [x]));
      if (store !== "all") qq = qq.eq("branch_id", store); else if (BS.storeIds) qq = qq.in("branch_id", BS.storeIds.length ? BS.storeIds : ["-"]);
      if (dates?.from) {   // business days: a closed order by when it closed, any other by when it opened
        const A = dayStart(iso(dates.from), tz, cut).toISOString(), B = dayStart(addDay(iso(dates.to || dates.from), 1), tz, cut).toISOString();
        qq = qq.or(`and(status.eq.closed,closed_at.gte.${A},closed_at.lt.${B}),and(status.neq.closed,created_at.gte.${A},created_at.lt.${B})`);
      }
      // the Filter panel (Foodics' order filters)
      const T = (k: string) => String(pv[k] || "").trim(), L = (k: string) => (pv[k] as string[]) || [], like = (x: string) => `*${x.replace(/[*,()]/g, " ")}*`;
      if (T("ref")) qq = qq.ilike("ref", like(T("ref")));
      if (T("after")) qq = qq.gt("ref", T("after"));
      if (/^\d+$/.test(T("no"))) qq = qq.eq("no", +T("no"));
      if (/^\d+$/.test(T("check"))) qq = qq.eq("invoice_no", +T("check"));
      if (T("bday")) { const A = dayStart(T("bday"), tz, cut).toISOString(), B = dayStart(addDay(T("bday"), 1), tz, cut).toISOString();
        qq = qq.or(`and(status.eq.closed,closed_at.gte.${A},closed_at.lt.${B}),and(status.neq.closed,created_at.gte.${A},created_at.lt.${B})`); }
      if (T("due")) { const A = dayStart(T("due"), tz, 0).toISOString(), B = dayStart(addDay(T("due"), 1), tz, 0).toISOString(); qq = qq.gte("scheduled_at", A).lt("scheduled_at", B); }
      if (L("ahead").length === 1) qq = L("ahead")[0] === "yes" ? qq.not("scheduled_at", "is", null) : qq.is("scheduled_at", null);
      if (L("source").length) { const src = L("source"), ors = [...src.filter(x => !x.startsWith("_")).map(x => `source.eq.${x.replace(/[,()]/g, " ")}`), ...(src.includes("_pos") ? ["channel.eq.pos"] : []), ...(src.includes("_api") ? ["channel.in.(online,web,marketplace,api)"] : [])];
        if (ors.length) qq = qq.or(ors.join(",")); }
      if (L("device").length) qq = qq.in("device_id", L("device"));
      if (T("rnotes")) qq = qq.ilike("receipt_notes", like(T("rnotes")));
      if (T("knotes")) qq = qq.ilike("notes", like(T("knotes")));
      if (T("customer")) qq = qq.or(`customer_name.ilike.${like(T("customer"))},phone.ilike.${like(T("customer"))}`);
      if (T("disc")) qq = qq.ilike("discount_name", like(T("disc")));
      const tagIds = L("tag"), withTags = Object.keys(tagOn).filter(id => (tagOn[id] || []).length);
      if (tagIds.length) { const ids = Object.keys(tagOn).filter(id => (tagOn[id] || []).some(t => tagIds.includes(t))); qq = qq.in("id", ids.length ? ids.slice(0, 300) : ["-"]); }
      if (L("hastags").length === 1) qq = L("hastags")[0] === "yes" ? qq.in("id", withTags.length ? withTags.slice(0, 300) : ["-"]) : (withTags.length ? qq.not("id", "in", `(${withTags.slice(0, 300).join(",")})`) : qq);
      const r = await qq.order("created_at", { ascending: false }).order("id").range((page - 1) * PER, page * PER - 1);
      if (off) return;
      if (r.error) { setErr(r.error.message); setRows([]); } else { setRows((r.data || []).map(camel)); setTotal(r.count || 0); }
    }, q ? 250 : 0);
    return () => { off = true; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {   // new and changed orders show up by themselves
    const ch = sb.channel("portal-orders-" + Math.random().toString(36).slice(2, 7)).on("postgres_changes" as any, { event: "*", schema: "public", table: "orders" }, () => setTick(t => t + 1)).subscribe();
    return () => { void sb.removeChannel(ch); };
  }, []);

  const pages = Math.max(1, Math.ceil(total / PER));
  const reset = (f: () => void) => { f(); setPage(1); };
  return (
    <>
      <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Orders</h1>
      <TabNavigation className="mt-4">{([["all", "All"], ["today", "Today"], ["draft", "Draft"], ["pending", "Pending"], ["active", "Active"], ["dispatched", "Dispatched"], ["ahead", "Ahead"], ["api", "API"]] as [string, string][]).map(([k, l]) => (
        <TabNavigationLink key={k} asChild active={tab === k}><button type="button" onClick={() => reset(() => setTab(k))}>{l}</button></TabNavigationLink>))}</TabNavigation>
      <div className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input type="search" placeholder="Search reference, number, customer…" className="w-full sm:max-w-[250px] [&>input]:py-1.5" value={q} onChange={e => reset(() => setQ(e.target.value))} />
          <FilterPanel bs={BS} values={pv} onApply={v => reset(() => setPv(v))} fields={[
            { id: "ref", label: "Reference", type: "text", get: () => "" },
            { id: "after", label: "Reference after", type: "text", ph: "e.g. MM-2000", get: () => "" },
            { id: "no", label: "Number", type: "text", get: () => "" },
            { id: "bday", label: "Business date", type: "date", get: () => "" },
            { id: "hastags", label: "Has tags", type: "choice", options: [["yes", "Yes"], ["no", "No"]], get: () => "" },
            ...(orderTags.length ? [{ id: "tag", label: "Tag", type: "choice" as const, options: orderTags.map((t: any) => [t.id, String(t.name)] as [string, string]), get: () => "" }] : []),
            { id: "status", label: "Status", type: "choice", options: STATUS.filter(([k]) => k !== "all") as [string, string][], get: () => "" },
            { id: "type", label: "Type", type: "choice", options: TYPES.filter(([k]) => k !== "all") as [string, string][], get: () => "" },
            { id: "source", label: "Source", type: "choice", options: [["_pos", "Cashier"], ["_api", "API"], ...sources.filter(x => !x.deleted).map(x => [String(x.name), String(x.name)] as [string, string])], get: () => "" },
            { id: "ahead", label: "Ahead", type: "choice", options: [["yes", "Yes"], ["no", "No"]], get: () => "" },
            { id: "check", label: "Check number", type: "text", get: () => "" },
            { id: "rnotes", label: "Receipt notes", type: "text", get: () => "" },
            { id: "knotes", label: "Kitchen notes", type: "text", get: () => "" },
            { id: "customer", label: "Customer", type: "text", ph: "Name or phone", get: () => "" },
            { id: "disc", label: "Discount name", type: "text", get: () => "" },
            { id: "due", label: "Due date", type: "date", get: () => "" },
            { id: "device", label: "Device", type: "choice", options: devices.filter(x => !x.deleted).map(x => [x.id, String(x.name)] as [string, string]), get: () => "" }]} />
          <DateRangePicker className="w-full sm:w-fit" placeholder="Business dates" value={dates} onChange={v => reset(() => setDates(v))} enableYearNavigation align="end" />
          {(q || Object.values(pv).some(v => Array.isArray(v) ? v.length : !!v) || store !== "all" || BS.brand || dates) && <Button variant="ghost" className="py-1.5" onClick={() => reset(() => { setQ(""); setPv({}); BS.setBoth("", ""); setDates(undefined); })}>Clear filters</Button>}
        </div>
        {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}
        <div className="relative mt-4 overflow-hidden overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow className="border-y border-gray-200 dark:border-gray-800">
                {["Reference", "Check", "Number", "Brand / store", "Customer", "Status", "Type", "Channel", "Source", "Business date", "Opened at", "Payment", "Total"].map(h => <TableHeaderCell key={h} className={cx("whitespace-nowrap py-1", h === "Total" && "text-right")}>{h}</TableHeaderCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows === null ? <TableRow><TableCell colSpan={13} className="h-24 text-center text-gray-500">Loading…</TableCell></TableRow>
                : !rows.length ? <TableRow><TableCell colSpan={13} className="h-24 text-center">No orders.</TableCell></TableRow>
                : rows.map(o => (
                  <TableRow key={o.id} onClick={() => setOpen(o)} className="group cursor-pointer select-none hover:bg-gray-50 dark:hover:bg-gray-900">
                    <TableCell className="whitespace-nowrap py-2 font-medium text-gray-900 dark:text-gray-50">{o.ref || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{chkNo(o)}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{o.no || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300"><span className="block">{brandName(o)}</span><span className="block text-xs text-gray-500">{storeName(o.branchId)}</span></TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300"><span className="block">{o.customerName || "—"}</span>{o.phone && <span className="block text-xs text-gray-500">{tel(o.phone)}</span>}</TableCell>
                    <TableCell className="whitespace-nowrap py-2"><Badge variant={tone(o.status)}>{ORD_ST[o.status] || o.status}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{TYPE_LBL[o.type] || o.type || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{CHL[o.channel] || o.channel || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{srcOf(o) || (o.channel === "pos" || !o.channel ? "Cashier" : o.channel === "callcenter" ? "Call Center" : "—")}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{dmyOf(bizDateOf(o.status === "closed" && o.closedAt ? o.closedAt : o.createdAt, tz, cut))}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300"><span className="block">{o.createdAt ? dmyOf(bizDateOf(o.createdAt, tz, 0)) : "—"}</span><span className="block text-xs text-gray-500">{timeOf(o.createdAt)}</span></TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{o.payment?.method ? String(o.payment.method).replace(/^./, (c: string) => c.toUpperCase()) : "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-right font-medium text-gray-900 tabular-nums dark:text-gray-50">{money(o.total)}</TableCell>
                  </TableRow>))}
            </TableBody>
          </Table>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <p className="text-sm tabular-nums text-gray-500">{total ? `${((page - 1) * PER + 1).toLocaleString()}-${Math.min(page * PER, total).toLocaleString()} of ${total.toLocaleString()}` : ""}</p>
          <div className="flex gap-x-1.5">
            <Button variant="secondary" className="p-1.5" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><RiArrowLeftSLine className="size-4 shrink-0" aria-hidden="true" /></Button>
            <Button variant="secondary" className="p-1.5" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(p => p + 1)}><RiArrowRightSLine className="size-4 shrink-0" aria-hidden="true" /></Button>
          </div>
        </div>
      </div>
      <OrderDrawer order={open} storeName={storeName} onClose={() => setOpen(null)} />
    </>
  );
}

/** the order's details in the Insights drawer: items, totals, payment, and where and when it happened */
function OrderDrawer({ order, storeName, onClose }: { order: any; storeName: (id: string) => string; onClose: () => void }) {
  const [full, setFull] = useState<any>(null);
  const id = order?.id;
  const [seen, setSeen] = useState<string | undefined>();
  if (id !== seen) { setSeen(id); setFull(null); }
  useEffect(() => {
    if (!id) return;
    let off = false;
    void sb.from("orders").select("*").eq("id", id).maybeSingle().then(({ data }) => { if (!off && data) setFull(camel(data)); });
    return () => { off = true; };
  }, [id]);
  const o = full || order;
  const items: any[] = Array.isArray(o?.items) ? o.items : [];
  const row = (l: string, v: React.ReactNode) => <div key={l} className="flex items-center justify-between gap-4 py-2 text-sm"><dt className="text-gray-500 dark:text-gray-500">{l}</dt><dd className="text-right font-medium text-gray-900 dark:text-gray-50">{v}</dd></div>;
  return (
    <Drawer open={!!order} onOpenChange={v => !v && onClose()}>
      {o ? (
        <DrawerContent className="overflow-x-hidden sm:max-w-lg dark:bg-gray-925">
          <DrawerHeader className="-px-6 w-full">
            <DrawerTitle className="flex w-full items-center justify-between"><span>{ordRef(o)}</span><span>{money(o.total)}</span></DrawerTitle>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-left text-sm text-gray-500 dark:text-gray-500">{when(o.createdAt)}</span>
              <Badge variant={tone(o.status)}>{ORD_ST[o.status] || o.status}</Badge>
            </div>
          </DrawerHeader>
          <DrawerBody className="-mx-6 overflow-y-scroll">
            <Tabs defaultValue="items">
              <TabsList className="px-6"><TabsTrigger value="items" className="px-4">Items</TabsTrigger><TabsTrigger value="details" className="px-4">Details</TabsTrigger></TabsList>
              <TabsContent value="items" className="px-6">
                {!full ? <p className="mt-6 text-sm text-gray-500">Loading…</p> : <>
                  <ul role="list" className="mt-4 divide-y divide-gray-200 dark:divide-gray-800">
                    {items.map((it, i) => (
                      <li key={i} className="flex items-start justify-between gap-4 py-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 dark:text-gray-50">{(+it.qty || 1) > 1 && <span className="tabular-nums">{it.qty} × </span>}{it.name}</p>
                          {Array.isArray(it.options) && it.options.length > 0 && <p className="mt-0.5 text-gray-500 dark:text-gray-500">{it.options.map((x: any) => x.name || x).join(", ")}</p>}
                          {it.note && <p className="mt-0.5 text-gray-500 italic dark:text-gray-500">{it.note}</p>}
                        </div>
                        <span className="shrink-0 tabular-nums text-gray-900 dark:text-gray-50">{money((+it.qty || 1) * (+it.price || 0) - (+it.disc || 0))}</span>
                      </li>))}
                  </ul>
                  <dl className="mt-2 divide-y divide-gray-200 border-t border-gray-200 dark:divide-gray-800 dark:border-gray-800">
                    {+o.discount ? row("Discount", "−" + money(o.discount)) : null}
                    {+o.chargesTotal ? row("Charges", money(o.chargesTotal)) : null}
                    {+o.deliveryFee ? row("Delivery fee", money(o.deliveryFee)) : null}
                    {+o.tax ? row("Tax", money(o.tax)) : null}
                    {row("Total", money(o.total))}
                  </dl>
                </>}
              </TabsContent>
              <TabsContent value="details" className="px-6">
                <dl className="mt-4 divide-y divide-gray-200 dark:divide-gray-800">
                  {row("Number", o.no || "—")}
                  {row("Check number", chkNo(o))}
                  {row("Type", (TYPE_LBL[o.type] || o.type || "—") + (o.type === "dinein" && o.tableNo ? " · Table " + o.tableNo : ""))}
                  {row("Store", storeName(o.branchId))}
                  {row("Sales channel", CHL[o.channel] || o.channel || "POS")}
                  {row("Source", srcOf(o) || "—")}
                  {row("Customer", o.customerName || "—")}
                  {row("Phone", o.phone ? tel(o.phone) : "—")}
                  {row("Payment", o.payment?.method ? String(o.payment.method).replace(/^./, (c: string) => c.toUpperCase()) : "—")}
                  {row("Opened", when(o.createdAt))}
                  {row("Closed", when(o.closedAt))}
                  {o.agent ? row("Created by", o.agent) : null}
                </dl>
                {o.notes && <p className="mt-4 rounded-md bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">{o.notes}</p>}
              </TabsContent>
            </Tabs>
          </DrawerBody>
        </DrawerContent>
      ) : null}
    </Drawer>
  );
}
