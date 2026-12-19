"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Windows on the register (Tremor Drawers in the menu's place), from Tremor:
// - Pickup & Delivery: columns of order cards as on the call center board (Pending, Active, Declined, Done)
// - Orders: every order as a Tremor table with tabs, a search and a date range picker; a row opens the order in the cart
import { RiCloseLine, RiComputerLine, RiCustomerService2Line, RiEBike2Line, RiLoader2Fill, RiRefreshLine, RiSearchLine, RiShoppingBagLine, RiSteering2Line, RiTableLine, RiTimeLine, RiUserLine, type RemixiconComponentType, RiFilter3Line } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { DateRangePicker } from "@/components/tremor/DatePicker";
import { Input } from "@/components/tremor/Input";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { Table, TableBody, TableCell, TableRow } from "@/components/tremor/Table";
import { cx } from "@/components/tremor/utils";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fetchOrders, type Row } from "../lib/db";
import { bizDate, money, type Ctx } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { chName, srcName } from "@/lib/channel";
import { DropMenu } from "./DropMenu";
import { dropEl } from "./touch-lib";
import { Keyboard, Panel } from "./Touch";
import { StatusDot } from "./StatusDot";
import { extraSt, stCol } from "./status-lib";
import { ordRef } from "./boards-lib";
import { note } from "./notify";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { ltr, dLoc, t as tr } from "@/lib/i18n";

const TYPE: Record<string, string> = { dinein: "In Store", pickup: "Pickup", takeaway: "Pickup", delivery: "Delivery" };
const tm = (t: any) => t ? new Date(t).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }) : "—";
type Tone = "default" | "neutral" | "success" | "error" | "warning";
const stOf = (o: Row): { label: string; tone: Tone } => o.editRequest?.status === "pending" ? { label: "Edit request", tone: "warning" } : extraSt(o) ? { label: extraSt(o), tone: "neutral" } : o.status === "pending" ? { label: "Pending", tone: "warning" }
  : o.status === "active" ? (o.dispatchedAt ? { label: "Dispatched" + (o.driverName ? " · " + o.driverName : ""), tone: "default" } : { label: "Preparing", tone: "default" }) : o.status === "closed" ? { label: "Done", tone: "success" }
  : o.status === "void" ? { label: "Void", tone: "error" } : o.status === "returned" || o.status === "refund" ? { label: "Returned", tone: "error" } : o.status === "declined" ? { label: "Declined", tone: "error" } : o.status === "merged" ? { label: "Merged", tone: "neutral" } : { label: o.status, tone: "neutral" };
// the order's own status (no delivery progress), for the Orders list
const ordSt = (o: Row): { label: string; tone: Tone } => o.status === "active" && o.editRequest?.status !== "pending" ? { label: "Active", tone: "default" } : o.status === "draft" ? { label: "Draft", tone: "neutral" } : stOf(o);
const today = (x: Ctx) => { const d = bizDate(x); return x.S.orders.filter(o => o.branchId === x.device.branchId && !o.deleted && (["pending", "active"].includes(o.status) || bizDate(x, o.createdAt) === d)); };

// Functions: a page of big tiles in groups
type FnItem = { icon: RemixiconComponentType; label: string; onClick: () => void; bad?: boolean };
export function FnPage({ title, who, groups, onClose, area }: { title: string; who: [string, string][]; groups: { title: string; items: FnItem[] }[]; onClose: () => void; area: { cartW: string } }) {
  // opens in the menu's place like Discount: the cart stays on the left
  return <Panel area={area} title={title} action={<div className="flex shrink-0 gap-6 text-end">{who.map(([a, b], i) => <div key={i}><p className="text-sm font-semibold text-gray-900 dark:text-gray-50">{a}</p><p className="text-xs text-gray-500 dark:text-gray-400">{b}</p></div>)}</div>} onClose={onClose} className="space-y-4">{groups.map((g, i) => <section key={i}>
      {g.title ? <h2 className="mb-2 ps-1 text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{g.title}</h2> : null}
      <div className="grid grid-cols-3 gap-3">{g.items.map(it => <Button key={it.label} type="button" variant="secondary" onClick={it.onClick}
        className={cx("h-[84px] justify-start gap-4 rounded-lg px-4 text-start text-base font-medium active:bg-gray-50 dark:active:bg-gray-900", it.bad && "border-red-100 bg-red-50 hover:bg-red-100 active:bg-red-100 dark:border-red-500/20 dark:bg-red-500/10 hover:dark:bg-red-500/20 dark:active:bg-red-500/20")}>   {/* Sign Out in light red */}
        <span className={it.bad ? "flex size-12 shrink-0 items-center justify-center rounded-md bg-white text-red-600 dark:bg-red-500/15 dark:text-red-500" : "flex size-12 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:text-blue-500 dark:bg-blue-500/10"}><it.icon aria-hidden="true" className="size-7" /></span>
        <span className={it.bad ? "text-red-600 dark:text-red-500" : ""}>{it.label}</span></Button>)}</div></section>)}</Panel>;
}

const TYPE_IC: Record<string, RemixiconComponentType> = { dinein: RiTableLine, pickup: RiShoppingBagLine, takeaway: RiShoppingBagLine, delivery: RiEBike2Line };
// l and v are shown in the page's language (the call center in Arabic; the POS stays English)
export const Ln = ({ ic: Ic, l, v, sub }: { ic: RemixiconComponentType; l: string; v: string; sub?: string }) => <div className="flex gap-2.5" aria-label={tr(l)}>
  <Ic className="mt-0.5 size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><div className="min-w-0"><p className="truncate text-sm text-gray-900 dark:text-gray-50">{v}</p>{sub ? <p className="truncate text-sm text-gray-500 dark:text-gray-400">{sub}</p> : null}</div></div>;
// the delivery status: Pending, Preparing, Dispatched, Delivered (Done for pickup)
const delSt = (o: Row) => o.status === "pending" || o.editRequest?.status === "pending" ? "Pending" : o.status === "active" ? (o.dispatchedAt ? "Dispatched" : "Preparing") : o.status === "closed" ? (o.type === "delivery" ? "Delivered" : "Done") : "";
// badge: another status label (the call center's); foot: more lines at the end (the call center adds the brand and store)
export function Tile({ o, onOpen, onDriver, onDispatch, badge, foot }: { o: Row; onOpen: () => void; onDriver?: () => void; onDispatch?: () => void; badge?: { label: string; tone: Tone }; foot?: ReactNode }) {
  const st = badge || stOf(o), src = srcName(o), ch = chName(o), mod = o.updatedAt && o.updatedAt !== o.createdAt && tm(o.updatedAt) !== tm(o.createdAt) ? tr("Modified {x}", { x: tm(o.updatedAt) }) : undefined;
  const who = ["pos", "callcenter"].includes(o.channel || "pos") && o.agent ? String(o.agent).replace(/\s*\(auto\)\s*$/i, "") : "";
  return <Card className="min-w-0 space-y-2.5 overflow-hidden break-words rounded-lg p-4">
    <Button type="button" variant="ghost" onClick={onOpen} className="block w-full space-y-2 h-auto whitespace-normal rounded-none border-0 p-0 text-start text-[length:inherit] font-normal text-inherit shadow-none transition-none hover:bg-transparent dark:text-inherit dark:hover:bg-transparent" aria-label={tr("Order {n}", { n: o.ref || ordRef(o) })}>
      <div className="flex flex-col items-start gap-1"><span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{o.ref || ordRef(o)}<span className="ms-1 text-[1.1em] font-bold text-gray-700 dark:text-gray-300">({o.status === "declined" || !o.no ? "-" : o.no})</span></span><StatusDot label={o.editRequest?.status !== "pending" && extraSt(o) || (!badge && delSt(o) ? delSt(o) : st.label)} /></div>
      <Ln ic={TYPE_IC[o.type] || RiShoppingBagLine} l="Order type" v={tr(TYPE[o.type] || o.type)} />
      <Ln ic={RiUserLine} l="Customer" v={o.customerName || tr("Guest")} sub={o.phone ? ltr(o.phone) : undefined} />
      <Ln ic={RiTimeLine} l="Created" v={tm(o.createdAt)} sub={mod} />
      <Ln ic={RiComputerLine} l="Sales channel" v={tr(ch)} sub={src && src.toLowerCase() !== ch.toLowerCase() ? src : undefined} />
      {who ? <Ln ic={RiCustomerService2Line} l="Created by" v={who} /> : null}
      {o.driverName ? <Ln ic={RiSteering2Line} l="Driver" v={o.driverName} /> : null}
      {foot}
    </Button>
    {/* a delivery being prepared: pick its driver, then dispatch it */}
    {onDriver ? <div className="space-y-2 pt-1"><Button variant="secondary" className="h-14 w-full truncate rounded-md text-base" onClick={onDriver}>{o.driverName ? tr("Driver:") + " " + o.driverName : tr("Assign Driver")}</Button><Button className="h-14 w-full rounded-md text-base" onClick={onDispatch}>{tr("Dispatch")}</Button></div> : null}
  </Card>;
}

// as on the Android POS: a delivery being prepared has Assign Driver and Dispatch on its tile; Drivers and + New Order at the top
export function PDBoard({ x: x0, onOpen, onClose, area, onDriver, onNew, onDrivers }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; area: { cartW: string }; onDriver?: (o: Row) => void; onNew?: () => void; onDrivers?: () => void }) {   // area: in the menu's place (the cart stays on the left), like Orders
  const { S, write } = useStore(), x: Ctx = { ...x0, S };
  const dispatch = (o: Row) => { const now = new Date().toISOString(); write("orders", o.id, { dispatchedAt: now, updatedAt: now }); note("Order " + ordRef(o) + " dispatched" + (o.driverName ? " with " + o.driverName : "")); };
  const l = today(x).filter(o => ["pickup", "takeaway", "delivery"].includes(o.type)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  // the call center board's columns, without Drafts: Pending, Active (being prepared or on the way), Done, Declined
  const COLS: [string, string, (o: Row) => boolean][] = [["pending", "Pending", o => o.status === "pending" || o.editRequest?.status === "pending"],
    ["active", "Active", o => o.status === "active" && o.editRequest?.status !== "pending"], ["closed", "Done", o => o.status === "closed"], ["declined", "Declined", o => o.status === "declined"]];
  const cols = <div className="grid min-h-0 flex-1 grid-cols-4 gap-4 overflow-hidden p-4">
      {COLS.map(([k, t, f]) => { const col = l.filter(f); return <section key={k} className="flex min-h-0 flex-col">   {/* no grey column box: the order tiles sit straight under the heading */}
        <div className="mb-3 flex items-center justify-between px-1"><h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{t}</h2><Badge variant={col.length && k === "active" ? "default" : "neutral"}>{col.length}</Badge></div>
        <div className="flex-1 space-y-3 overflow-y-auto overflow-x-hidden">
          {col.length ? col.map(o => { const d = !!onDriver && o.type === "delivery" && o.status === "active" && !o.dispatchedAt;
            return <Tile key={o.id} o={o} onOpen={() => onOpen(o)} onDriver={d ? () => onDriver!(o) : undefined} onDispatch={d ? () => dispatch(o) : undefined} />; })
            : <p className="py-6 text-center text-xs text-gray-500 dark:text-gray-400">You don't have {t.toLowerCase()} orders</p>}
        </div></section>; })}
    </div>;
  // on the register: a window in the menu's place, framed like Tables and the other windows
  const top = <>{onDrivers ? <Button variant="secondary" className="h-14 rounded-md px-5 text-base" onClick={onDrivers}>Drivers</Button> : null}
    {onNew ? <Button className="h-14 rounded-md px-5 text-base" onClick={onNew}>+ New Order</Button> : null}</>;
  return <Panel area={area} onClose={onClose} title="Pickup & Delivery" action={onDrivers || onNew ? <div className="flex shrink-0 items-center gap-2">{top}</div> : undefined} className="flex flex-col overflow-hidden p-0">{cols}</Panel>;
}

const isoD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toD = (s: string) => new Date(s + "T12:00:00");
// area: opens in the menu's place on the register (the cart stays on the left), with a Back button
// the table, and "(Merged)" when another table's order was merged into it
const tblOf = (y: Row, l: Row[] = []) => { const p = [...new Set([...String(y.table || "").split("+"), ...l.filter(z => z.mergedInto === y.id).flatMap(z => String(z.table || "").split("+"))].map(s => s.trim()).filter(Boolean))]; return "Table " + (p.join("+") || y.table) + (p.length > 1 ? " (Merged)" : ""); };   // Table 1+2 (Merged)
export function OrdersList({ x: x0, onOpen, onClose, area }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; area: { cartW: string } }) {
  const { S: liveS, reload } = useStore(), x: Ctx = { ...x0, S: liveS };
  // pull the list down to refresh it
  const [pull, setPull] = useState(0), pullY = useRef<number | null>(null), [busyPull, setBusyPull] = useState(false);
  const mineAll = x.S.orders.filter(o => o.branchId === x.device.branchId && !o.deleted), todayD = bizDate(x);
  // every order by default; the date range picker picks one business day or a from–to range. The tablet keeps the last week, older orders come from the server 200 at a time
  const { sb } = useStore();
  const [rng, setRng] = useState<{ from: string; to: string } | null>(null);
  const [far, setFar] = useState<Row[]>([]), [more, setMore] = useState(false), [loading, setLoading] = useState(false);
  const keep = (() => { const d = toD(todayD); d.setDate(d.getDate() - 6); return isoD(d); })();
  const needFar = !rng || rng.from < keep;
  // only the newest request's answer is shown (a slower, older one that comes in later is dropped)
  const req = useRef(0);
  const load = async (off: number) => { const n = ++req.current; if (!sb || !needFar) { setLoading(false); return; } setLoading(true);
    try { const r = await fetchOrders(sb, x.device.branchId, rng?.from || null, rng?.to || null, off); if (n !== req.current) return; setFar(p => off ? [...p, ...r] : r); setMore(r.length === 200); }
    catch { if (n === req.current) setMore(false); } finally { if (n === req.current) setLoading(false); } };
  useEffect(() => { setFar([]); setMore(false); void load(0); }, [rng?.from, rng?.to, !!sb]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = new Set(mineAll.map(o => o.id)), pool = [...mineAll, ...far.filter(o => o.branchId === x.device.branchId && !o.deleted && !ids.has(o.id))];
  const inRng = (o: Row) => { if (!rng) return true; const d = bizDate(x, o.createdAt); return (d >= rng.from && d <= rng.to) || (rng.to >= todayD && ["pending", "active"].includes(o.status)); };
  const all = pool.filter(inRng).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  // the owner's tabs: All, Pending, Active and Done (paid)
  const TABS: [string, string, (o: Row) => boolean][] = [["all", "ALL", () => true], ["pending", "PENDING", o => o.status === "pending" || o.editRequest?.status === "pending"],
    ["active", "ACTIVE", o => o.status === "active"], ["done", "DONE", o => o.status === "closed"]];
  const [tab, setTab] = useState(() => mineAll.some(o => o.status === "pending" || o.editRequest?.status === "pending") ? "pending" : "all"), [q, setQ] = useState(""), s = q.trim().toLowerCase();
  // FILTER (as Foodics' Order Filters): status, type, source, creator and driver, one value each (All = no filter)
  const FKEYS: [string, string, (o: Row) => string][] = [["status", "Order status", o => stOf(o).label], ["type", "Order type", o => TYPE[o.type] || String(o.type || "")],
    ["source", "Order source", o => srcName(o) || chName(o)], ["creator", "Creator", o => String(o.agent || "")],
    ["driver", "Driver", o => (o.driverId ? (x.S.users || []).find((u: any) => u.id === o.driverId)?.name || "Driver" : "")]];
  const [filt, setFilt] = useState<Record<string, string>>({}), [fOpen, setFOpen] = useState<string | null>(null), dateRef = useRef<HTMLSpanElement>(null);
  const fOk = (o: Row) => FKEYS.every(([k, , f]) => !filt[k] || f(o) === filt[k]), fN = Object.values(filt).filter(Boolean).length;
  const list = all.filter(TABS.find(t => t[0] === tab)![2]).filter(fOk).filter(o => !s || [ordRef(o), o.ref, o.customerName, o.phone, o.table, o.invoiceNo].some(v => String(v || "").toLowerCase().includes(s)));
  const [srch, setSrch] = useState(false);
  const n = (k: string) => all.filter(TABS.find(z => z[0] === k)![2]).filter(fOk).length;   // the tab counts follow the filters
  // one day picked: ‹ › step to the day before / after (not past today)
  const one = !!rng && rng.from === rng.to, step = (d: number) => { if (!rng) return; const v = toD(rng.from); v.setDate(v.getDate() + d); const z = isoD(v); if (z <= todayD) setRng({ from: z, to: z }); };
  const dates = <>
      {one ? <Button variant="secondary" aria-label="Day before" className="h-14 w-14 rounded-md p-0 text-xl" onClick={() => step(-1)}>‹</Button> : null}
      <DateRangePicker className="w-64 [&>button]:h-14 [&>button]:rounded-md [&>button]:text-base" placeholder="All dates" toDate={new Date()} value={rng ? { from: toD(rng.from), to: toD(rng.to) } : undefined}
        onChange={r => setRng(r?.from ? { from: isoD(r.from), to: isoD(r.to || r.from) } : null)} />
      {one ? <Button variant="secondary" aria-label="Day after" disabled={rng!.to >= todayD} className="h-14 w-14 rounded-md p-0 text-xl" onClick={() => step(1)}>›</Button> : null}
      {rng ? <Button variant="ghost" onClick={() => setRng(null)}>All dates</Button> : null}</>;
  const body = <>
    {/* the search (after the Foodics Cashier app: a white bar, the icon on the right; a tap opens the keyboard under it), then the status tabs */}
    <div className="flex shrink-0 flex-col gap-2.5 px-4 pt-4">
      <div className="relative flex gap-2.5">
        <div className="relative min-w-0 flex-1">
          <Input inputMode="none" value={q} onFocus={() => setSrch(true)} onClick={() => setSrch(true)} onChange={e => setQ(e.target.value)} placeholder="Search orders" aria-label="Search orders"
            inputClassName="h-[52px] border-0 bg-white pe-12 text-base shadow-xs dark:bg-gray-900" />
          <RiSearchLine className="pointer-events-none absolute end-4 top-1/2 size-6 -translate-y-1/2 text-blue-600 dark:text-blue-500" aria-hidden="true" /></div>
        {srch ? <Button variant="secondary" onClick={() => { setQ(""); setSrch(false); }} className="h-[52px] shrink-0 gap-2 px-4 text-base"><RiCloseLine className="size-5" aria-hidden="true" />Close</Button> : null}
      </div>
      {srch ? null : <Tabs value={tab} onValueChange={setTab}><TabsList variant="solid" className="h-[52px] w-full bg-white shadow-xs dark:bg-gray-900">
        {TABS.map(([k, t]) => <TabsTrigger key={k} value={k} className="h-full min-w-0 flex-1 text-sm uppercase tracking-wide data-[state=active]:font-bold data-[state=active]:shadow-none">{t}{n(k) ? ` (${n(k)})` : ""}</TabsTrigger>)}</TabsList></Tabs>}
    </div>
    {srch ? <Keyboard onKey={k => setQ(v => k === "\b" ? v.slice(0, -1) : k === "\n" ? v : v + k)} /> : null}
    <div className="flex min-h-0 flex-1 gap-4 p-4">
      {/* the orders as a table; a tap on a row opens the order in the cart */}
      <Card className="min-h-0 flex-1 overflow-auto p-0"
        {...(() => { const start = (y: number, el: HTMLElement) => { pullY.current = el.scrollTop <= 0 ? y : null; }, move = (y: number) => { if (pullY.current == null) return; const d = y - pullY.current; setPull(d > 0 ? Math.min(70, d * 0.5) : 0); },
          end = () => { const go = pull >= 45; pullY.current = null; setPull(0); if (go) { setBusyPull(true); reload(); if (needFar) void load(0); setTimeout(() => setBusyPull(false), 900); } };
          // touch events keep coming while the list scrolls (pointer events stop), the mouse for the web test
          return { onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => start(e.touches[0].clientY, e.currentTarget), onTouchMove: (e: React.TouchEvent) => move(e.touches[0].clientY), onTouchEnd: end, onTouchCancel: end,
            onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => start(e.clientY, e.currentTarget), onMouseMove: (e: React.MouseEvent) => { if (e.buttons) move(e.clientY); }, onMouseUp: end, onMouseLeave: () => { if (pullY.current != null) end(); } }; })()}>
        {pull || busyPull ? <div className="flex items-center justify-center gap-2 overflow-hidden text-sm text-gray-500 dark:text-gray-400" style={{ height: busyPull ? 40 : pull }}>
          <RiRefreshLine aria-hidden="true" className={cx("size-5", busyPull && "animate-spin")} />{busyPull ? "Refreshing…" : pull >= 45 ? "Release to refresh" : "Pull to refresh"}</div> : null}
        {list.length ? <Table className="table-fixed">{/* fixed column widths: nothing shifts while the orders load */}
          <colgroup><col className="w-[18%]" /><col className="w-[21%]" /><col className="w-[18%]" /><col className="w-[25%]" /><col className="w-[18%]" /></colgroup>
          <TableBody>{list.map(y => { const st = ordSt(y), top = "block truncate font-semibold text-gray-900 dark:text-gray-50", sub = "block truncate text-xs text-gray-500 dark:text-gray-400";
            return <TableRow key={y.id} onClick={() => onOpen(y)} {...rowKeys(() => onOpen(y))} aria-label={"Open order " + ordRef(y)} className={"cursor-pointer active:bg-blue-50 dark:active:bg-blue-500/10 " + rowRing}>
              <TableCell className="py-4 align-top"><span className={top}>{y.ref || "—"}</span><span className={sub}>{"Check " + (y.invoiceNo ? String(y.invoiceNo).padStart(6, "0") : "-")}</span></TableCell>
              <TableCell className="align-top"><span className={cx(top, "text-sm uppercase tracking-wide")}>{TYPE[y.type] || y.type} ({y.status === "declined" || !y.no ? "-" : y.no})</span><span className={sub}>{tm(y.createdAt)}</span></TableCell>
              <TableCell className="align-top"><span className={top}>{chName(y)}</span><span className={sub}>{srcName(y) || "—"}</span></TableCell>
              <TableCell className="align-top"><span className={top}>{y.customerName || (y.table ? tblOf(y, pool) : "—")}</span><span className={sub}>{ltr(y.phone) || "—"}</span></TableCell>
              <TableCell className="align-top text-end"><span className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-gray-900 dark:text-gray-50"><span className={cx("size-2.5 rounded-full ring-[3px]", stCol(st.label))} />{st.label}</span><span className="block text-sm font-medium tabular-nums text-gray-700 dark:text-gray-300">{money(x.S, y.total)}</span></TableCell>
            </TableRow>; })}</TableBody></Table>
          : loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-gray-500 dark:text-gray-400" role="status"><RiLoader2Fill className="size-4 shrink-0 animate-spin" aria-hidden="true" />Loading…</div>
          : <p className="py-10 text-center text-gray-500 dark:text-gray-400">{!all.length ? "No orders for these dates." : "No orders here."}</p>}
        {more ? <div className="col-span-full flex justify-center p-2"><Button variant="secondary" className="h-14 rounded-md px-6 text-base" isLoading={loading} loadingText="Loading…" onClick={() => load(far.length)}>Load older orders</Button></div> : null}
      </Card>
    </div></>;
  // on the register: a window in the menu's place, framed like Tables and the other windows
  const syncB = <Button variant="ghost" onClick={() => { reload(); if (needFar) void load(0); }} className="h-11 shrink-0 gap-1.5 px-3 text-base font-bold text-blue-600 dark:text-blue-500"><RiRefreshLine className="size-5" aria-hidden="true" />Sync</Button>;
  const filterB = <Button variant="ghost" onClick={e => { dropEl.current = e.currentTarget; setFOpen("main"); }} className="h-11 shrink-0 gap-1.5 px-3 text-base font-bold text-blue-600 dark:text-blue-500">
    <RiFilter3Line className="size-5" aria-hidden="true" />Filter{fN ? <Badge className="min-w-6 justify-center tabular-nums">{fN}</Badge> : null}</Button>;
  const fMenu = fOpen === "main" ? <DropMenu title="Order Filters" width={340} onClose={() => setFOpen(null)} items={[
      ...FKEYS.map(([k, t]) => ({ label: t, value: filt[k] || "All", more: true, go: () => setFOpen(k) })),
      { label: "Business date", value: rng ? (rng.from === rng.to ? rng.from : rng.from + " – " + rng.to) : "All", more: true, go: () => { setFOpen(null); setTimeout(() => dateRef.current?.querySelector(".w-64 button, .w-64")?.dispatchEvent(new MouseEvent("click", { bubbles: true })), 50); } },
      ...(fN ? [{ label: "Clear filters", red: true, go: () => { setFilt({}); setFOpen(null); } }] : [])]} />
    : fOpen ? (() => { const fk = FKEYS.find(z => z[0] === fOpen)!, vals = [...new Set(all.map(fk[2]).filter(Boolean))].sort();
      return <DropMenu title={<span className="flex items-center justify-center gap-1">{fk[1]}</span>} width={340} onClose={() => setFOpen(null)} items={[
        { label: "‹ Back", go: () => setFOpen("main") },
        ...["", ...vals].map(v => ({ label: v || "All", value: (filt[fk[0]] || "") === v ? "✓" : undefined, go: () => { setFilt(f => ({ ...f, [fk[0]]: v })); setFOpen("main"); } }))]} />; })() : null;
  return <Panel area={area} onClose={onClose} back="Back" title="Orders" head={<><span ref={dateRef} className="contents">{dates}</span>{filterB}{syncB}</>} className="flex flex-col overflow-hidden p-0">{body}{fMenu}</Panel>;
}
