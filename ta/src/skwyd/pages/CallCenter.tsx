import { BrandStoreFilters } from "../ui/BrandStore";
import { FilterPanel, matchF, countF, useOrderOpts } from "./Orders";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
import { Ln, Tile as PosTile } from "@/pos/ui/Boards";
// Call Center board: the business day's call center and web orders in columns (Drafts, Pending, Active, Done,
// Declined), live, with the same filter (brand, store, business date, user) and order tiles as the current portal. Pressing a tile opens the order.
// New, draft, waiting and pending orders open in the order screen (CallCenterOrder); the rest open in the order panel.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CallIcon, FilterIcon } from "@/icons";
import { useAuth } from "@/lib/auth";
import { useCol } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet } from "@/lib/util";
import { cn } from "@/utils";
import { toast } from "../ui/toast";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { live } from "../crud/CrudPage";
import { DateInput } from "../ui/DateInput";

const COLS: [string, string, string][] = [["draft", "Drafts", "Orders saved as a draft and not sent to the store yet"], ["pending", "Pending", "Orders that are not yet accepted by the store"], ["active", "Active", "Orders the store accepted: being prepared, or on the way with a driver"],
  ["closed", "Done", "Orders that are completed"], ["declined", "Declined", "Orders that have been declined from the store or the call center"]];
const SUB: Record<string, string> = { review: "Waiting for call center", draft: "Draft", pending: "Sent to store", active: "Preparing", declined: "Declined", closed: "Done", void: "Void", returned: "Returned", refund: "Refund", merged: "Merged" };
const camel = (r: any) => { const o: any = {}; for (const [k, v] of Object.entries(r)) o[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v; return o; };
const cutOf = (v?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? Math.min(719, (+m[1]) * 60 + (+m[2])) : 0; };
const isoDay = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function CallCenterPage() {
  useEffect(() => { document.documentElement.classList.add("cc"); return () => document.documentElement.classList.remove("cc"); }, []);   // Call Center look: typing fields in the POS size (index.css)
  const nav = useNavigate();   // New Order opens in this window
  const branches = useCol("branches") || [], brands = useCol("brands") || [], sets = useCol("settings") || [], users = useCol("users") || [], roles = useCol("roles") || [], closes = useCol("day_closes") || [];
  const { staff } = useAuth();
  const [F0, setF] = useState<{ brand: string; branch: string; date: string; user: string }>({ brand: "", branch: "", date: "", user: "" });
  const [rows, setRows] = useState<any[]>([]), [tick, setTick] = useState(0);
  const [PF, setPF] = useState<Record<string, string>>({}), [fOpen, setFOpen] = useState(false), opts = useOrderOpts(), nF = countF(PF, true);
  // the business day: a store's day starts at its day start (or the company's day end); a store that ended its day early starts the next one then
  const cut = (bid?: string) => cutOf(branches.find(b => b.id === bid)?.settings?.dayStart || (sets.find(x => x.id === "company") as any)?.dayEnd);
  const bizDate = (t: any, bid?: string) => { const ms = +new Date(t); let d = isoDay(new Date(ms - cut(bid) * 60000));
    for (let i = 0; i < 3 && bid; i++) { const c = closes.find(x => x.branchId === bid && String(x.businessDate).slice(0, 10) === d); if (c && +new Date(c.closedAt) <= ms) { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + 1); d = isoDay(x); } else break; } return d; };
  const day = F0.date || bizDate(new Date(), F0.branch || undefined);
  useEffect(() => { let off = false;
    (async () => { const a = new Date(day + "T00:00:00"); a.setDate(a.getDate() - 1); const b = new Date(day + "T00:00:00"); b.setDate(b.getDate() + 2);
      // call center, web and API orders, plus the pickup and delivery orders the stores take on the POS
      const { data } = await sb.from("orders").select("id,ref,no,invoice_no,status,channel,source,type,branch_id,brand_id,customer_name,phone,total,agent,payment,scheduled_at,device_id,receipt_notes,notes,driver_name,dispatched_at,void_reason,created_at,updated_at,edit_request,return_no")
        .or("channel.neq.pos,type.in.(pickup,delivery)").gte("created_at", a.toISOString()).lt("created_at", b.toISOString()).order("created_at", { ascending: false }).limit(2000);
      if (!off) setRows((data || []).map(camel)); })();
    return () => { off = true; }; }, [day, tick]);
  useEffect(() => { const ch = sb.channel("cc-orders-" + Math.random().toString(36).slice(2, 7)).on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => setTick(t => t + 1)).subscribe(); return () => { sb.removeChannel(ch); }; }, []);
  // web & API orders show here only for brands whose call center accepts them; otherwise they go straight to the store
  const route = (bid: string) => (sets.find(x => x.id === "brand_" + bid) as any)?.webOrderRoute || coSet().webOrderRoute || "branch";
  const ccWeb = (o: any) => o.channel === "callcenter" || (o.channel === "pos" && ["pickup", "delivery"].includes(o.type)) || o.status === "review" || route(o.brandId) === "callcenter";
  const byUser = (o: any, n: string) => o.agent === n || o.agent === String(n).split(/\s+/)[0];
  const list = rows.filter(o => ccWeb(o) && (!F0.brand || inSel(F0.brand, o.brandId)) && bizDate(o.createdAt, o.branchId) === (F0.date || bizDate(new Date(), o.branchId)) && (!F0.branch || inSel(F0.branch, o.branchId)) && (!F0.user || selList(F0.user).some(u => byUser(o, u))) && matchF(o, PF));
  const colOf = (k: string) => list.filter(o => k === "void" ? ["void", "returned", "refund"].includes(o.status) : k === "active" ? o.status === "active" : k === "pending" ? ["pending", "review"].includes(o.status) : o.status === k);
  // the store answered a change sent from the call center (edit or void of an accepted order): a message here until it is closed;
  // nothing changes on the order when the store rejects it
  const [seen, setSeen] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("skwyd_er_seen") || "[]"); } catch { return []; } });
  const answers = rows.filter(o => { const er = o.editRequest; return er && ["approved", "rejected"].includes(er.status) && !seen.includes(er.id) && (!er.decidedAt || Date.now() - +new Date(er.decidedAt) < 12 * 3600000); });
  const dismiss = (id: string) => { const v = [...seen, id].slice(-300); setSeen(v); try { localStorage.setItem("skwyd_er_seen", JSON.stringify(v)); } catch { /* */ } };
  const bName = (id: string) => branches.find(b => b.id === id)?.name, brName = (id: string) => brands.find(b => b.id === id)?.name;
  const toasted = useRef<Set<string>>(new Set());
  useEffect(() => { answers.forEach(o => { const er = o.editRequest; if (toasted.current.has(er.id)) return; toasted.current.add(er.id);
    const w = er.summary?.cancel ? "cancellation of" : er.summary?.voidAll ? "void of" : "change to";
    toast(er.status === "approved" ? `${bName(o.branchId) || "The store"} approved the ${w} order ${o.ref || o.no}` : `${bName(o.branchId) || "The store"} declined the ${w} order ${o.ref || o.no}${er.reason ? ": " + er.reason : ""}`, er.status === "approved" ? "success" : "error"); }); }, [answers.map(o => o.editRequest.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // users who can use the call center (their role allows it, or they manage everything); the person signed in too
  const agents = [...new Set([...users.filter(u => live(u) && u.active !== false && u.role !== "owner" && u.role !== "admin" && roles.filter(r => ((u.roleIds || []).length ? u.roleIds : u.roleId ? [u.roleId] : []).includes(r.id) && live(r)).flatMap(r => r.permissions || []).some((p: string) => p === "bo_callcenter" || p === "bo_manage")).map(u => u.name), ...(staff?.name ? [staff.name] : [])])].sort((a, b) => a.localeCompare(b));
  const tm = (t: string) => { if (!t) return "—"; const d = new Date(t); const h = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); return bizDate(d) === bizDate(new Date()) ? h : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + h; };
  return (
    <>
      <PageBreadcrumb pageTitle="Call Center" />
      {answers.length > 0 && <div className="mb-4 space-y-2">{answers.map(o => { const er = o.editRequest, no = er.status === "rejected", what = er.summary?.cancel ? "cancellation" : er.summary?.voidAll ? "void" : "change";
        return <div key={er.id} className={cn("flex items-start gap-3 rounded-md border px-4 py-3 text-sm", no ? "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400" : "border-green-200 bg-green-50 text-green-700 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-400")}>
          <div className="flex-1"><b className="font-semibold">Order {o.ref || o.no}: {what} {no ? "declined" : "approved"}</b> by {bName(o.branchId) || "the store"}{er.decidedBy ? " (" + er.decidedBy + ")" : ""}{no && er.reason ? <span className="block">Reason: {er.reason}</span> : null}</div>
          <Button type="button" aria-label="Close" onClick={() => dismiss(er.id)} variant="ghost" size="icon-xs" className="text-inherit opacity-70 hover:bg-transparent hover:opacity-100">×</Button></div>; })}</div>}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span />
        <div className="flex flex-wrap items-center gap-2">
          <BrandStoreFilters brands={brands} stores={branches} brand={F0.brand} setBrand={v => setF(f => ({ ...f, brand: v }))} store={F0.branch} setStore={v => setF(f => ({ ...f, branch: v }))} />
          <div className="w-44"><DateInput value={F0.date || bizDate(new Date())} onChange={x => setF(f => ({ ...f, date: x && x !== bizDate(new Date()) ? x : "" }))} /></div>
          <FilterSelect multiple title="User" value={F0.user} onChange={v => setF(f => ({ ...f, user: v }))} options={agents.map(n => ({ value: n, label: n }))} />
          <Button variant={nF ? "secondary" : "outline"} className="h-[30px] py-1" onClick={() => setFOpen(true)}><FilterIcon className="size-4" />Filters{nF ? <Badge variant="solid" color="primary" className="ms-1">{nF}</Badge> : null}</Button>
          <Button onClick={() => nav("/call-center-order")}><CallIcon className="size-5" />New Order</Button></div>
      </div>
      <FilterPanel noDate open={fOpen} F={PF} opts={opts} onApply={f => { setPF(f); setFOpen(false); }} onClose={() => setFOpen(false)} />
      <div className="grid grid-cols-1 gap-3 pb-4 sm:grid-cols-2 lg:grid-cols-5">
        {COLS.map(([k, t, desc]) => { const col = colOf(k); return (
          <div key={k} className="min-w-0 overflow-x-hidden rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2" title={desc}>
            <div className="mb-3 flex items-center justify-between px-1"><b className="text-sm font-semibold text-gray-900 dark:text-gray-50">{t}</b>
              <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", col.length && k === "active" ? "bg-blue-500 text-white" : "bg-gray-200 text-gray-600 dark:bg-white/10 dark:text-gray-300")}>{col.length}</span></div>
            <div className="space-y-3">{!col.length ? <p className="px-1 py-6 text-center text-xs text-gray-400">You don't have {k === "draft" ? "drafts" : t.toLowerCase() + " orders"}</p> : col.map(o => <Tile key={o.id} o={o} tm={tm} bName={bName} brName={brName} onOpen={() => nav("/call-center-order?id=" + o.id)} />)}</div>
          </div>); })}
      </div>
    </>
  );
}

// the same icon drawings as the POS cards (apps/pos/src/ui/Icon.tsx)
// a board tile: the POS Pickup & Delivery tile, with the brand and the store under it at the end
function Tile({ o, bName, brName, onOpen }: { o: any; tm?: (t: string) => string; bName: (id: string) => string | undefined; brName: (id: string) => string | undefined; onOpen: () => void }) {
  const disp = o.status === "active" && o.dispatchedAt, br = brName(o.brandId), st = bName(o.branchId);
  const tone = disp || o.status === "active" ? "default" : o.status === "closed" ? "success" : ["pending", "review"].includes(o.status) ? "warning" : o.status === "draft" ? "neutral" : "error";
  return <PosTile o={o} onOpen={onOpen} badge={{ label: disp ? "Dispatched" + (o.driverName ? " · " + o.driverName : "") : SUB[o.status] || o.status, tone }} foot={<>
    {o.status === "declined" && o.voidReason ? <p className="text-sm text-red-500">Reason: {o.voidReason}</p> : null}
    {br || st ? <Ln ic="store" l="Brand and store" v={br || st || ""} sub={br && st ? st : undefined} /> : null}
    {o.editRequest && o.status === "active" ? <p className="text-sm text-gray-500">{o.editRequest.status === "pending" ? "Order edit: waiting for the store" : o.editRequest.status === "approved" ? "Order edit approved" : "Order edit rejected" + (o.editRequest.reason ? ": " + o.editRequest.reason : "")}</p> : null}</>} />;
}
