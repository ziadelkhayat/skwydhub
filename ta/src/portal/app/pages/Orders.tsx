// Orders: the Tremor Insights template's Transactions page (table, filters on top, a drawer with the details),
// on the business's orders — newest first, 50 a page, the same queries as before, updated live.
import { useEffect, useState } from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import type { DateRange } from "react-day-picker";
import { sb } from "@/lib/supabase";
import { Badge, type BadgeProps } from "@/portal/insights/src/components/Badge";
import { Button } from "@/portal/insights/src/components/Button";
import { DateRangePicker } from "@/portal/insights/src/components/DatePicker";
import { Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle } from "@/portal/insights/src/components/Drawer";
import { Input } from "@/portal/insights/src/components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/insights/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/insights/src/components/Table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/insights/src/lib/utils";
import { CHL, ORD_ST, SGRP, TYPE_LBL, camel, chkNo, ordRef, srcOf, tel } from "@/skwyd/pages/orders-lib";
import { addDay, dayStart } from "@/skwyd/ui/date-lib";
import { cutFor, iso, money, useBiz } from "../lib";

const PER = 50;
const COLS = "id,ref,no,invoice_no,return_no,refund_of,channel,source,type,status,branch_id,brand_id,customer_name,phone,table_no,total,payment,agent,created_at,closed_at";
const STATUS: [string, string][] = [["all", "All statuses"], ["closed", "Closed"], ["open", "Active"], ["pending", "Pending"], ["draft", "Draft"], ["voids", "Void"], ["returns", "Returned"], ["declined", "Declined"]];
const TYPES: [string, string][] = [["all", "All types"], ["dinein", "In Store"], ["pickup", "Pickup"], ["delivery", "Delivery"], ["drivethru", "Drive Thru"]];
const tone = (s: string): BadgeProps["variant"] => s === "closed" ? "success" : ["void", "declined"].includes(s) ? "error" : s === "refund" ? "warning" : ["active", "pending"].includes(s) ? "default" : "neutral";
const when = (t?: string) => t ? new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const clean = (v: string) => v.trim().replace(/[,()*%\\]/g, " ").trim();

export default function Orders() {
  const { ready, co, tz, stores } = useBiz(), cut = cutFor(stores, co);
  const [q, setQ] = useState(""), [status, setStatus] = useState("all"), [type, setType] = useState("all"), [store, setStore] = useState("all");
  const [dates, setDates] = useState<DateRange | undefined>(), [page, setPage] = useState(1), [tick, setTick] = useState(0);
  const [rows, setRows] = useState<any[] | null>(null), [total, setTotal] = useState(0), [err, setErr] = useState("");
  const [open, setOpen] = useState<any>(null);
  const storeName = (id: string) => String(stores.find(s => String(s.id) === String(id))?.name || "—");

  // a new search, filter, page or live change loads again
  const key = JSON.stringify([q, status, type, store, dates?.from && iso(dates.from), dates?.to && iso(dates.to), page, tick, ready, cut, tz]);
  const [seen, setSeen] = useState("");
  if (key !== seen) { setSeen(key); setRows(null); setErr(""); }
  useEffect(() => {
    if (!ready) return;
    let off = false;
    const t = setTimeout(async () => {
      let qq: any = sb.from("orders").select(COLS, { count: "exact" });
      const s = clean(q);
      if (s) qq = /^\d+$/.test(s) ? qq.or(`no.eq.${s},invoice_no.eq.${s},phone.ilike.*${s}*,ref.ilike.*${s}`) : qq.or(`ref.ilike.*${s}*,customer_name.ilike.*${s}*,phone.ilike.*${s}*`);
      if (status !== "all") qq = qq.in("status", SGRP[status] || [status]);
      if (type !== "all") qq = qq.in("type", type === "pickup" ? ["pickup", "takeaway"] : [type]);
      if (store !== "all") qq = qq.eq("branch_id", store);
      if (dates?.from) {   // business days: a closed order by when it closed, any other by when it opened
        const A = dayStart(iso(dates.from), tz, cut).toISOString(), B = dayStart(addDay(iso(dates.to || dates.from), 1), tz, cut).toISOString();
        qq = qq.or(`and(status.eq.closed,closed_at.gte.${A},closed_at.lt.${B}),and(status.neq.closed,created_at.gte.${A},created_at.lt.${B})`);
      }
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
      <div className="mt-4 sm:mt-6 lg:mt-10">
        <div className="flex flex-wrap items-center gap-2">
          <Input type="search" placeholder="Search reference, number, customer…" className="w-full sm:max-w-[250px] [&>input]:py-1.5" value={q} onChange={e => reset(() => setQ(e.target.value))} />
          <Select value={status} onValueChange={v => reset(() => setStatus(v))}><SelectTrigger className="w-full py-1.5 sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{STATUS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
          <Select value={type} onValueChange={v => reset(() => setType(v))}><SelectTrigger className="w-full py-1.5 sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{TYPES.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
          {stores.length > 1 && <Select value={store} onValueChange={v => reset(() => setStore(v))}><SelectTrigger className="w-full py-1.5 sm:w-44"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All stores</SelectItem>{stores.map(s => <SelectItem key={s.id} value={String(s.id)}>{String(s.name)}</SelectItem>)}</SelectContent></Select>}
          <DateRangePicker className="w-full sm:w-fit" placeholder="Business dates" value={dates} onChange={v => reset(() => setDates(v))} enableYearNavigation align="end" />
          {(q || status !== "all" || type !== "all" || store !== "all" || dates) && <Button variant="ghost" className="py-1.5" onClick={() => reset(() => { setQ(""); setStatus("all"); setType("all"); setStore("all"); setDates(undefined); })}>Clear filters</Button>}
        </div>
        {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}
        <div className="relative mt-4 overflow-hidden overflow-x-auto">
          <Table>
            <TableHead>
              <TableRow className="border-y border-gray-200 dark:border-gray-800">
                {["Reference", "Status", "Customer", "Type", "Store", "Opened", "Total"].map(h => <TableHeaderCell key={h} className={cx("whitespace-nowrap py-1", h === "Total" && "text-right")}>{h}</TableHeaderCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows === null ? <TableRow><TableCell colSpan={7} className="h-24 text-center text-gray-500">Loading…</TableCell></TableRow>
                : !rows.length ? <TableRow><TableCell colSpan={7} className="h-24 text-center">No orders.</TableCell></TableRow>
                : rows.map(o => (
                  <TableRow key={o.id} onClick={() => setOpen(o)} className="group cursor-pointer select-none hover:bg-gray-50 dark:hover:bg-gray-900">
                    <TableCell className="whitespace-nowrap py-2 font-medium text-gray-900 dark:text-gray-50">{ordRef(o)}</TableCell>
                    <TableCell className="whitespace-nowrap py-2"><Badge variant={tone(o.status)}>{ORD_ST[o.status] || o.status}</Badge></TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{o.customerName || (o.phone ? tel(o.phone) : "—")}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{TYPE_LBL[o.type] || o.type || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{storeName(o.branchId)}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-700 dark:text-gray-300">{when(o.createdAt)}</TableCell>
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
