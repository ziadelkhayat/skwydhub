"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Full screens on the register, from Tremor:
// - Pickup & Delivery: columns of order cards as on the call center board (Pending, Active, Declined, Done)
// - Orders: every order as a Tremor table with tabs, a search and a date range picker; a row opens the order in the cart
import { RiArrowLeftLine, RiCloseLine, RiComputerLine, RiCustomerService2Line, RiEBike2Line, RiRefreshLine, RiSearchLine, RiShoppingBagLine, RiSteering2Line, RiTableLine, RiTimeLine, RiUserLine, type RemixiconComponentType } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { DateRangePicker } from "@/components/tremor/DatePicker";
import { Input } from "@/components/tremor/Input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { cx } from "@/components/tremor/utils";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fetchOrders, type Row } from "../lib/db";
import { bizDate, money, type Ctx } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { chName, srcName } from "@/lib/channel";
import { Chip, Keyboard, Panel, TitleIcon } from "./Touch";
import { titleIcon, type TIcon } from "./touch-lib";
import { StatusDot } from "./StatusDot";
import { extraSt, stCol } from "./status-lib";
import { ordRef } from "./boards-lib";
import { note } from "./notify";
import { rowKeys, rowRing } from "@/lib/row-keys";

const TYPE: Record<string, string> = { dinein: "In Store", pickup: "Pickup", takeaway: "Pickup", delivery: "Delivery" };
const tm = (t: any) => t ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "—";
type Tone = "default" | "neutral" | "success" | "error" | "warning";
const stOf = (o: Row): { label: string; tone: Tone } => o.editRequest?.status === "pending" ? { label: "Edit request", tone: "warning" } : extraSt(o) ? { label: extraSt(o), tone: "neutral" } : o.status === "pending" ? { label: "Pending", tone: "warning" }
  : o.status === "active" ? (o.dispatchedAt ? { label: "Dispatched" + (o.driverName ? " · " + o.driverName : ""), tone: "default" } : { label: "Preparing", tone: "default" }) : o.status === "closed" ? { label: "Done", tone: "success" }
  : o.status === "void" ? { label: "Void", tone: "error" } : o.status === "returned" || o.status === "refund" ? { label: "Returned", tone: "error" } : o.status === "declined" ? { label: "Declined", tone: "error" } : o.status === "merged" ? { label: "Merged", tone: "neutral" } : { label: o.status, tone: "neutral" };
// the order's own status (no delivery progress), for the Orders list
const ordSt = (o: Row): { label: string; tone: Tone } => o.status === "active" && o.editRequest?.status !== "pending" ? { label: "Active", tone: "default" } : o.status === "draft" ? { label: "Draft", tone: "neutral" } : stOf(o);
const today = (x: Ctx) => { const d = bizDate(x); return x.S.orders.filter(o => o.branchId === x.device.branchId && !o.deleted && (["pending", "active"].includes(o.status) || bizDate(x, o.createdAt) === d)); };

// the header of a full screen: back, title, and the screen's own buttons
// the header of a full screen (touch size): a big back button, the title, and the screen's own buttons
export function Head({ title, onClose, children, back = "", icon }: { title: string; onClose: () => void; children?: ReactNode; back?: string; icon?: TIcon }) {
  return <header className="flex h-[84px] shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 dark:border-gray-900 dark:bg-[#090E1A] [&>button]:h-14 [&>button]:rounded-md [&>button]:px-5 [&>button]:text-base">
    {back ? <Button variant="secondary" className="gap-1.5" onClick={onClose}><RiArrowLeftLine className="size-5" aria-hidden="true" />{back}</Button>
      : <Button variant="secondary" aria-label="Close" className="w-14 !px-0" onClick={onClose}><RiCloseLine className="size-8" aria-hidden="true" /></Button>}
    <span className="ps-1"><TitleIcon name={titleIcon(title, icon)} /></span><h1 className="flex-1 truncate text-2xl font-semibold text-gray-900 dark:text-gray-50">{title}</h1>{children}</header>;
}
export const Full = ({ children }: { children: ReactNode }) => <div className="fixed inset-0 z-20 flex flex-col bg-gray-50 dark:bg-gray-950">{children}</div>;

// Functions: a page of big tiles in groups
type FnItem = { icon: RemixiconComponentType; label: string; onClick: () => void; bad?: boolean };
export function FnPage({ title, who, groups, onClose, area }: { title: string; who: [string, string][]; groups: { title: string; items: FnItem[] }[]; onClose: () => void; area: { cartW: string } }) {
  // opens in the menu's place like Discount: the cart stays on the left
  return <Panel area={area} title={title} action={<div className="flex shrink-0 gap-6 text-right">{who.map(([a, b], i) => <div key={i}><p className="text-sm font-semibold text-gray-900 dark:text-gray-50">{a}</p><p className="text-xs text-gray-500">{b}</p></div>)}</div>} onClose={onClose} className="space-y-4">{groups.map((g, i) => <section key={i}>
      {g.title ? <h2 className="mb-2 ps-1 text-sm font-semibold uppercase tracking-wide text-gray-500">{g.title}</h2> : null}
      <div className="grid grid-cols-3 gap-3">{g.items.map(it => <Button key={it.label} type="button" variant="secondary" onClick={it.onClick}
        className={cx("h-[84px] justify-start gap-4 rounded-lg px-4 text-left text-base", it.bad && "border-red-100 bg-red-50 hover:bg-red-100 dark:border-red-500/20 dark:bg-red-500/10 hover:dark:bg-red-500/20")}>   {/* Sign Out in light red */}
        <span className={it.bad ? "flex size-14 shrink-0 items-center justify-center rounded-lg bg-white text-red-600 dark:bg-red-500/15" : "flex size-12 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-500 dark:bg-blue-500/10"}><it.icon aria-hidden="true" className="size-7" /></span>
        <span className={it.bad ? "text-red-600 dark:text-red-500" : ""}>{it.label}</span></Button>)}</div></section>)}</Panel>;
}

const TYPE_IC: Record<string, RemixiconComponentType> = { dinein: RiTableLine, pickup: RiShoppingBagLine, takeaway: RiShoppingBagLine, delivery: RiEBike2Line };
export const Ln = ({ ic: Ic, l, v, sub }: { ic: RemixiconComponentType; l: string; v: string; sub?: string }) => <div className="flex gap-2.5" aria-label={l}>
  <Ic className="mt-0.5 size-5 shrink-0 text-gray-400" aria-hidden="true" /><div className="min-w-0"><p className="truncate text-sm text-gray-900 dark:text-gray-50">{v}</p>{sub ? <p className="truncate text-sm text-gray-500">{sub}</p> : null}</div></div>;
// the delivery status: Pending, Preparing, Dispatched, Delivered (Done for pickup)
const delSt = (o: Row) => o.status === "pending" || o.editRequest?.status === "pending" ? "Pending" : o.status === "active" ? (o.dispatchedAt ? "Dispatched" : "Preparing") : o.status === "closed" ? (o.type === "delivery" ? "Delivered" : "Done") : "";
// badge: another status label (the call center's); foot: more lines at the end (the call center adds the brand and store)
export function Tile({ o, onOpen, onDriver, onDispatch, badge, foot }: { o: Row; onOpen: () => void; onDriver?: () => void; onDispatch?: () => void; badge?: { label: string; tone: Tone }; foot?: ReactNode }) {
  const st = badge || stOf(o), src = srcName(o), ch = chName(o), mod = o.updatedAt && o.updatedAt !== o.createdAt && tm(o.updatedAt) !== tm(o.createdAt) ? "Modified " + tm(o.updatedAt) : undefined;
  const who = ["pos", "callcenter"].includes(o.channel || "pos") && o.agent ? String(o.agent).replace(/\s*\(auto\)\s*$/i, "") : "";
  return <Card data-flip={o.id} data-created={o.createdAt || undefined} data-live={["pending", "active"].includes(o.status) ? "1" : "0"} className="min-w-0 space-y-2.5 overflow-hidden break-words rounded-lg p-4">
    <Button type="button" variant="ghost" onClick={onOpen} className="block w-full space-y-2 h-auto whitespace-normal rounded-none border-0 p-0 text-left text-[length:inherit] font-normal text-inherit shadow-none transition-none hover:bg-transparent dark:text-inherit dark:hover:bg-transparent" aria-label={"Order " + (o.ref || ordRef(o))}>
      <div className="flex flex-col items-start gap-1"><span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{o.ref || ordRef(o)}<span className="ms-1 text-[1.1em] font-bold text-gray-700 dark:text-gray-300">({o.status === "declined" || !o.no ? "-" : o.no})</span></span><StatusDot label={o.editRequest?.status !== "pending" && extraSt(o) || (!badge && delSt(o) ? delSt(o) : st.label)} /></div>
      <Ln ic={TYPE_IC[o.type] || RiShoppingBagLine} l="Order type" v={TYPE[o.type] || o.type} />
      <Ln ic={RiUserLine} l="Customer" v={o.customerName || "Guest"} sub={o.phone || undefined} />
      <Ln ic={RiTimeLine} l="Created" v={tm(o.createdAt)} sub={mod} />
      <Ln ic={RiComputerLine} l="Sales channel" v={ch} sub={src && src.toLowerCase() !== ch.toLowerCase() ? src : undefined} />
      {who ? <Ln ic={RiCustomerService2Line} l="Created by" v={who} /> : null}
      {o.driverName ? <Ln ic={RiSteering2Line} l="Driver" v={o.driverName} /> : null}
      {foot}
    </Button>
    {/* a delivery being prepared: pick its driver, then dispatch it */}
    {onDriver ? <div className="space-y-2 pt-1"><Button variant="secondary" className="h-14 w-full truncate rounded-md text-base" onClick={onDriver}>{o.driverName ? "Driver: " + o.driverName : "Assign Driver"}</Button><Button className="h-14 w-full rounded-md text-base" onClick={onDispatch}>Dispatch</Button></div> : null}
  </Card>;
}

// as on the Android POS: a delivery being prepared has Assign Driver and Dispatch on its tile; Drivers and + New Order at the top
export function PDBoard({ x: x0, onOpen, onClose, area, onDriver, onNew, onDrivers }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; area?: { cartW: string }; onDriver?: (o: Row) => void; onNew?: () => void; onDrivers?: () => void }) {   // area: in the menu's place (the cart stays on the left), like Orders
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
            : <p className="py-6 text-center text-xs text-gray-500">You don't have {t.toLowerCase()} orders</p>}
        </div></section>; })}
    </div>;
  // on the register: a window in the menu's place, framed like Tables and the other windows
  const top = <>{onDrivers ? <Button variant="secondary" className="h-14 rounded-md px-5 text-base" onClick={onDrivers}>Drivers</Button> : null}
    {onNew ? <Button className="h-14 rounded-md px-5 text-base" onClick={onNew}>+ New Order</Button> : null}</>;
  return area ? <Panel area={area} onClose={onClose} title="Pickup & Delivery" action={<div className="flex shrink-0 items-center gap-2">{top}</div>} className="flex flex-col overflow-hidden p-0">{cols}</Panel>
    : <Full><Head title="Pickup & Delivery" onClose={onClose}>{top}</Head>{cols}</Full>;
}

const isoD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toD = (s: string) => new Date(s + "T12:00:00");
// area: opens in the menu's place on the register (the cart stays on the left), with a Back button
// the table, and "(Merged)" when another table's order was merged into it
const tblOf = (y: Row, l: Row[] = []) => { const p = [...new Set([...String(y.table || "").split("+"), ...l.filter(z => z.mergedInto === y.id).flatMap(z => String(z.table || "").split("+"))].map(s => s.trim()).filter(Boolean))]; return "Table " + (p.join("+") || y.table) + (p.length > 1 ? " (Merged)" : ""); };   // Table 1+2 (Merged)
export function OrdersList({ x: x0, onOpen, onClose, area }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; area?: { cartW: string } }) {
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
  // the same tabs as the back office Orders page
  const sched = (o: any) => !!o.scheduledAt && ["draft", "pending", "active"].includes(o.status);
  // as on the Android POS: All, Today, Draft, Pending, Active, Dispatched, Ahead, API
  const API = ["online", "web", "marketplace", "api"];
  const TABS: [string, string, (o: Row) => boolean][] = [["all", "ALL", () => true], ["today", "TODAY", o => bizDate(x, o.createdAt) === todayD], ["draft", "DRAFT", o => o.status === "draft"],
    ["pending", "PENDING", o => o.status === "pending" || o.editRequest?.status === "pending"], ["active", "ACTIVE", o => o.status === "active"], ["dispatched", "DISPATCHED", o => o.status === "active" && !!o.dispatchedAt],
    ["ahead", "AHEAD", sched], ["api", "API", o => API.includes(o.channel)]];
  const [tab, setTab] = useState(() => mineAll.some(o => o.status === "pending" || o.editRequest?.status === "pending") ? "pending" : "all"), [q, setQ] = useState(""), s = q.trim().toLowerCase();
  // Filters: order type and channel (any ticked one matches; none ticked = all)
  const TYP: [string, string, (o: Row) => boolean][] = [["dinein", "In Store", o => o.type === "dinein"], ["pickup", "Pickup", o => o.type === "pickup" || o.type === "takeaway"], ["delivery", "Delivery", o => o.type === "delivery"]];
  const CHN: [string, string, (o: Row) => boolean][] = [["pos", "POS", o => !o.channel || o.channel === "pos"], ["callcenter", "Call Center", o => o.channel === "callcenter"], ["api", "API", o => API.includes(o.channel)]];
  const [types, setTypes] = useState<string[]>([]), [chans, setChans] = useState<string[]>([]), [fOpen, setFOpen] = useState(false), nOn = types.length + chans.length;
  const fPass = (o: Row) => (!types.length || TYP.some(t => types.includes(t[0]) && t[2](o))) && (!chans.length || CHN.some(c => chans.includes(c[0]) && c[2](o)));
  const list = all.filter(TABS.find(t => t[0] === tab)![2]).filter(fPass).filter(o => !s || [ordRef(o), o.ref, o.customerName, o.phone, o.table, o.invoiceNo].some(v => String(v || "").toLowerCase().includes(s)));
  const [srch, setSrch] = useState(false);
  const n = (k: string) => all.filter(fPass).filter(TABS.find(z => z[0] === k)![2]).length;
  // one day picked: ‹ › step to the day before / after (not past today)
  const one = !!rng && rng.from === rng.to, step = (d: number) => { if (!rng) return; const v = toD(rng.from); v.setDate(v.getDate() + d); const z = isoD(v); if (z <= todayD) setRng({ from: z, to: z }); };
  const tick = (set: (f: (v: string[]) => string[]) => void, k: string) => set(v => (v.includes(k) ? v.filter(y => y !== k) : [...v, k]));
  const dates = <>
      <Popover open={fOpen} onOpenChange={setFOpen}><PopoverTrigger asChild><Button variant={nOn ? "primary" : "secondary"} className="h-14 rounded-md px-5 text-base">Filters{nOn ? " · " + nOn : ""}</Button></PopoverTrigger>
        <PopoverContent align="end" sideOffset={6} className="w-80 space-y-4 p-4">
          {([["Order type", TYP, types, setTypes], ["Channel", CHN, chans, setChans]] as const).map(([h, opts, l, set]) => <div key={h} className="space-y-2"><p className="text-sm font-semibold text-gray-900 dark:text-gray-50">{h}</p>
            <div className="flex flex-wrap gap-2">{opts.map(([k, t]) => <Chip key={k} on={l.includes(k)} onClick={() => tick(set, k)}>{t}</Chip>)}</div></div>)}
          {nOn ? <Button variant="ghost" className="w-full" onClick={() => { setTypes([]); setChans([]); }}>Clear filters</Button> : null}
        </PopoverContent></Popover>
      {one ? <Button variant="secondary" aria-label="Day before" className="h-14 w-14 rounded-md p-0 text-xl" onClick={() => step(-1)}>‹</Button> : null}
      <DateRangePicker className="w-64 [&>button]:h-14 [&>button]:rounded-md [&>button]:text-base" placeholder="All dates" toDate={new Date()} value={rng ? { from: toD(rng.from), to: toD(rng.to) } : undefined}
        onChange={r => setRng(r?.from ? { from: isoD(r.from), to: isoD(r.to || r.from) } : null)} />
      {one ? <Button variant="secondary" aria-label="Day after" disabled={rng!.to >= todayD} className="h-14 w-14 rounded-md p-0 text-xl" onClick={() => step(1)}>›</Button> : null}
      {rng ? <Button variant="ghost" onClick={() => setRng(null)}>All dates</Button> : null}</>;
  const body = <>
    {/* the status buttons, or the search in their place */}
    <div className="flex shrink-0 gap-2.5 px-4 pt-4">
      {srch ? <><Input type="search" autoFocus inputMode="none" value={q} onChange={e => setQ(e.target.value)} placeholder="Search reference, number, check, customer, table" aria-label="Search orders" className="flex-1 [&>input]:h-[52px] [&>input]:text-base" />
        <Chip onClick={() => { setQ(""); setSrch(false); }}><RiCloseLine className="size-5" aria-hidden="true" />Close</Chip></>
      : <><Chip onClick={() => setSrch(true)} className="w-[52px] justify-center px-0"><span className="sr-only">Search orders</span><RiSearchLine className="size-6" aria-hidden="true" /></Chip>
        <div className="relative flex min-w-0 flex-1 gap-1.5">{/* the white highlight slides to the picked tab */}
          <div aria-hidden className="pointer-events-none absolute inset-0 flex gap-1.5">{TABS.map(([k]) => <span key={k} className="flex-1 rounded-md bg-gray-100 dark:bg-gray-900" />)}</div>
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 rounded-md border border-gray-300 bg-white shadow-xs dark:border-gray-700 dark:bg-gray-950 transition-transform duration-[250ms] ease-[cubic-bezier(.3,.9,.3,1)]"
            style={{ width: `calc((100% - ${(TABS.length - 1) * 6}px) / ${TABS.length})`, transform: `translateX(calc(${Math.max(0, TABS.findIndex(z => z[0] === tab))} * (100% + 6px)))` }} />
          {TABS.map(([k, t]) => <Chip key={k} on={tab === k} n={n(k) || undefined} onClick={() => setTab(k)} className={cx("relative h-[52px] min-w-0 flex-1 justify-center gap-1 !border-transparent !bg-transparent px-1 text-sm !shadow-none [&>span]:!text-gray-500", tab === k ? "!text-gray-900 dark:!text-gray-50" : "!text-gray-600 dark:!text-gray-400")}>{t}</Chip>)}</div></>}
    </div>
    {srch ? <Keyboard onKey={k => setQ(v => k === "\b" ? v.slice(0, -1) : k === "\n" ? v : v + k)} /> : null}
    <div className="flex min-h-0 flex-1 gap-4 p-4">
      {/* the orders as a table; a tap on a row opens the order in the cart */}
      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-xs dark:border-gray-900 dark:bg-[#090E1A]"
        {...(() => { const start = (y: number, el: HTMLElement) => { pullY.current = el.scrollTop <= 0 ? y : null; }, move = (y: number) => { if (pullY.current == null) return; const d = y - pullY.current; setPull(d > 0 ? Math.min(70, d * 0.5) : 0); },
          end = () => { const go = pull >= 45; pullY.current = null; setPull(0); if (go) { setBusyPull(true); reload(); if (needFar) void load(0); setTimeout(() => setBusyPull(false), 900); } };
          // touch events keep coming while the list scrolls (pointer events stop), the mouse for the web test
          return { onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => start(e.touches[0].clientY, e.currentTarget), onTouchMove: (e: React.TouchEvent) => move(e.touches[0].clientY), onTouchEnd: end, onTouchCancel: end,
            onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => start(e.clientY, e.currentTarget), onMouseMove: (e: React.MouseEvent) => { if (e.buttons) move(e.clientY); }, onMouseUp: end, onMouseLeave: () => { if (pullY.current != null) end(); } }; })()}>
        {pull || busyPull ? <div className="flex items-center justify-center gap-2 overflow-hidden text-sm text-gray-500 transition-[height] duration-150" style={{ height: busyPull ? 40 : pull }}>
          <span className="inline-flex" style={{ transform: busyPull ? undefined : `rotate(${pull * 4}deg)` }}><RiRefreshLine aria-hidden="true" className={cx("size-5", busyPull && "animate-spin")} /></span>{busyPull ? "Refreshing…" : pull >= 45 ? "Release to refresh" : "Pull to refresh"}</div> : null}
        {list.length ? <table className="w-full table-fixed border-separate border-spacing-0 text-sm">{/* fixed column widths: nothing shifts while the orders load */}
          <colgroup><col className="w-[18%]" /><col className="w-[21%]" /><col className="w-[18%]" /><col className="w-[25%]" /><col className="w-[18%]" /></colgroup>
          <tbody>{list.map(y => { const st = ordSt(y), td = "border-b border-gray-100 px-4 py-3 align-top dark:border-gray-800", top = "block truncate font-semibold text-gray-900 dark:text-gray-50", sub = "block truncate text-xs text-gray-500";
            return <tr key={y.id} onClick={() => onOpen(y)} {...rowKeys(() => onOpen(y))} aria-label={"Open order " + ordRef(y)} className={"cursor-pointer active:bg-blue-50 dark:active:bg-blue-500/10 " + rowRing}>
              <td className={td}><span className={top}>{y.ref || "—"}</span><span className={sub}>{"Check " + (y.invoiceNo ? String(y.invoiceNo).padStart(6, "0") : "-")}</span></td>
              <td className={td}><span className={top}>{TYPE[y.type] || y.type}<span className="text-[1.1em] font-bold text-gray-700 dark:text-gray-300"> ({y.status === "declined" || !y.no ? "-" : y.no})</span></span><span className={sub}>{tm(y.createdAt)}</span></td>
              <td className={td}><span className={top}>{chName(y)}</span><span className={sub}>{srcName(y) || "—"}</span></td>
              <td className={td}><span className={top}>{y.customerName || (y.table ? tblOf(y, pool) : "—")}</span><span className={sub}>{y.phone || "—"}</span></td>
              <td className={cx(td, "text-right")}><span className="inline-flex items-center gap-2 font-semibold text-gray-900 dark:text-gray-50"><span key={st.label} className={cx("pos-dot size-2.5 rounded-full ring-[3px]", stCol(st.label))} />{st.label}</span><span className="block text-sm font-medium tabular-nums text-gray-700 dark:text-gray-300">{money(x.S, y.total)}</span></td>
            </tr>; })}</tbody></table>
          : loading ? <div className="space-y-3 p-4" aria-label="Loading orders">{[0, 1, 2, 3, 4].map(i => <div key={i} className="flex gap-4"><span className="pos-shimmer h-5 w-1/5 rounded-md" /><span className="pos-shimmer h-5 flex-1 rounded-md" /><span className="pos-shimmer h-5 w-1/6 rounded-md" /></div>)}</div>
          : <p className="py-10 text-center text-gray-500">{!all.length ? "No orders for these dates." : "No orders here."}</p>}
        {more ? <div className="col-span-full flex justify-center p-2"><Button variant="secondary" className="h-14 rounded-md px-6 text-base" isLoading={loading} loadingText="Loading…" onClick={() => load(far.length)}>Load older orders</Button></div> : null}
      </div>
    </div></>;
  // on the register: a window in the menu's place, framed like Tables and the other windows
  return area ? <Panel area={area} onClose={onClose} title="Orders" action={<div className="flex shrink-0 items-center gap-2 [&>button]:h-14 [&>button]:rounded-md">{dates}</div>} className="flex flex-col overflow-hidden p-0">{body}</Panel>
    : <Full><Head title="Orders" back="" onClose={onClose}>{dates}</Head>{body}</Full>;
}
