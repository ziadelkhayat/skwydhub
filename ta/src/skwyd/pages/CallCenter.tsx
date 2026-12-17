import { RiCustomerService2Fill, RiFilter3Line, RiMoneyDollarCircleLine, RiStore2Fill, RiTimeLine, RiUserLine } from "@remixicon/react";
import { FxModal } from "../ui/FxModal";
import { F } from "../ui/kit";
import { Input } from "@/components/tremor/Input";
import { Card } from "@/components/tremor/Card";
import { Callout } from "@/components/tremor/Callout";
import { BrandStoreFilters } from "../ui/BrandStore";
import { FilterPanel } from "./Orders";
import { bizDayAt, matchF, countF, useOrderOpts } from "./orders-lib";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
import { Ln, Tile as PosTile } from "@/pos/ui/Boards";
// Call Center board: the business day's call center and web orders in columns (Drafts, Pending, Active, Done,
// Declined), live, with the same filter (brand, store, business date, user) and order tiles as the current portal. Pressing a tile opens the order.
// New, draft, waiting and pending orders open in the order screen (CallCenterOrder); the rest open in the order panel.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageActions } from "@/components/shared/page-title";
import { cx } from "@/components/tremor/utils";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { useAuth } from "@/lib/auth-context";
import { useCol } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet, money } from "@/lib/util";
import { toast } from "../ui/toast-lib";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { live } from "../crud/crud-lib";
import { DateInput } from "../ui/DateInput";
import { useNow } from "@/lib/now";
import { addDay, cutOf, dayStart, tzOf } from "../ui/date-lib";
import { dLoc, nm, t as tr } from "@/lib/i18n";

const COLS: [string, string, string][] = [["draft", "Drafts", "Orders saved as a draft and not sent to the store yet"], ["pending", "Pending", "Orders that are not yet accepted by the store"], ["active", "Active", "Orders the store accepted: being prepared, or on the way with a driver"],
  ["closed", "Done", "Orders that are completed"], ["declined", "Declined", "Orders that have been declined from the store or the call center"]];
const SUB: Record<string, string> = { review: "Waiting for call center", draft: "Draft", pending: "Sent to store", active: "Preparing", declined: "Declined", closed: "Done", void: "Void", returned: "Returned", refund: "Refund", merged: "Merged" };
const camel = (r: any) => { const o: any = {}; for (const [k, v] of Object.entries(r)) o[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v; return o; };

export default function CallCenterPage() {
  const nav = useNavigate();   // New Order opens in this window
  const branches = useCol("branches") || [], brands = useCol("brands") || [], sets = useCol("settings") || [], users = useCol("users") || [], roles = useCol("roles") || [], closes = useCol("day_closes") || [];
  const { staff } = useAuth(), nowT = useNow();
  const [newPh, setNewPh] = useState<string | null>(null), [newErr, setNewErr] = useState("");
  const [F0, setF] = useState<{ brand: string; branch: string; date: string; user: string }>({ brand: "", branch: "", date: "", user: "" });
  const [rows, setRows] = useState<any[]>([]), [tick, setTick] = useState(0);
  const [PF, setPF] = useState<Record<string, string>>({}), [fOpen, setFOpen] = useState(false), opts = useOrderOpts(), nF = countF(PF, true);
  // the business day: a store's day starts at its day start (or the company's day end); a store that ended its day early starts the next one then
  const tz = tzOf(sets.find(x => x.id === "company"));   // the business's time zone, whatever the device's clock says
  const cut = (bid?: string) => cutOf(branches.find(b => b.id === bid)?.settings?.dayStart || (sets.find(x => x.id === "company") as any)?.dayEnd);
  const bizDate = (t: any, bid?: string) => { const ms = +new Date(t); return bizDayAt(ms, bid, tz, cut(bid), closes); };
  const day = F0.date || bizDate(new Date(nowT), F0.branch || undefined);
  useEffect(() => { let off = false;
    void (async () => { const a = dayStart(addDay(day, -1), tz), b = dayStart(addDay(day, 2), tz);
      // call center, web and API orders, plus the pickup and delivery orders the stores take on the POS
      const { data, error } = await sb.from("orders").select("id,ref,no,invoice_no,status,channel,source,type,branch_id,brand_id,customer_name,phone,total,agent,payment,scheduled_at,device_id,receipt_notes,notes,driver_name,dispatched_at,void_reason,created_at,updated_at,edit_request,return_no")
        .or("channel.neq.pos,type.in.(pickup,delivery)").gte("created_at", a.toISOString()).lt("created_at", b.toISOString()).order("created_at", { ascending: false }).limit(2000);
      if (off) return; if (error) { toast(tr("Couldn't load the orders: ") + error.message, "error"); return; } setRows((data || []).map(camel)); })();   // a failed refresh keeps the list it had
    return () => { off = true; }; }, [day, tick, tz]);
  useEffect(() => { const ch = sb.channel("cc-orders-" + Math.random().toString(36).slice(2, 7)).on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => setTick(t => t + 1)).subscribe(); return () => { void sb.removeChannel(ch); }; }, []);
  // web & API orders show here only for brands whose call center accepts them; otherwise they go straight to the store
  const route = (bid: string) => (sets.find(x => x.id === "brand_" + bid) as any)?.webOrderRoute || coSet().webOrderRoute || "branch";
  const ccWeb = (o: any) => o.channel === "callcenter" || (o.channel === "pos" && ["pickup", "delivery"].includes(o.type)) || o.status === "review" || route(o.brandId) === "callcenter";
  const byUser = (o: any, n: string) => o.agent === n || o.agent === String(n).split(/\s+/)[0];
  const list = rows.filter(o => ccWeb(o) && (!F0.brand || inSel(F0.brand, o.brandId)) && bizDate(o.createdAt, o.branchId) === (F0.date || bizDate(new Date(nowT), o.branchId)) && (!F0.branch || inSel(F0.branch, o.branchId)) && (!F0.user || selList(F0.user).some(u => byUser(o, u))) && matchF(o, PF));
  const colOf = (k: string) => list.filter(o => k === "void" ? ["void", "returned", "refund"].includes(o.status) : k === "active" ? o.status === "active" : k === "pending" ? ["pending", "review"].includes(o.status) : o.status === k);
  // the store answered a change sent from the call center (edit or void of an accepted order): a message here until it is closed;
  // nothing changes on the order when the store rejects it
  const [seen, setSeen] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("skwyd_er_seen") || "[]"); } catch { return []; } });
  const answers = rows.filter(o => { const er = o.editRequest; return er && ["approved", "rejected"].includes(er.status) && !seen.includes(er.id) && (!er.decidedAt || nowT - +new Date(er.decidedAt) < 12 * 3600000); });
  const dismiss = (id: string) => { const v = [...seen, id].slice(-300); setSeen(v); try { localStorage.setItem("skwyd_er_seen", JSON.stringify(v)); } catch { /* */ } };
  const bName = (id: string) => nm(branches.find(b => b.id === id)) || undefined, brName = (id: string) => nm(brands.find(b => b.id === id)) || undefined;
  const toasted = useRef<Set<string>>(new Set());
  useEffect(() => { answers.forEach(o => { const er = o.editRequest; if (toasted.current.has(er.id)) return; toasted.current.add(er.id);
    const w = er.summary?.cancel ? "cancellation of" : er.summary?.voidAll ? "void of" : "change to";
    toast(tr(er.status === "approved" ? "{s} approved the {w} order {n}" : "{s} declined the {w} order {n}", { s: bName(o.branchId) || tr("The store"), w: tr(w), n: o.ref || o.no }) + (er.status !== "approved" && er.reason ? ": " + er.reason : ""), er.status === "approved" ? "success" : "error"); }); }, [answers.map(o => o.editRequest.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // users who can use the call center (their role allows it, or they manage everything); the person signed in too
  const agents = [...new Set([...users.filter(u => live(u) && u.active !== false && u.role !== "owner" && u.role !== "admin" && roles.filter(r => ((u.roleIds || []).length ? u.roleIds : u.roleId ? [u.roleId] : []).includes(r.id) && live(r)).flatMap(r => r.permissions || []).some((p: string) => p === "bo_callcenter" || p === "bo_manage")).map(u => u.name), ...(staff?.name ? [staff.name] : [])])].sort((a, b) => a.localeCompare(b));
  const tm = (t: string) => { if (!t) return "—"; const d = new Date(t); const h = d.toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit", timeZone: tz }); return bizDate(d) === bizDate(new Date(nowT)) ? h : d.toLocaleDateString(dLoc() === "en-US" ? "en-GB" : dLoc(), { day: "numeric", month: "short", timeZone: tz }) + ", " + h; };
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Call Center")} />
      {answers.length > 0 && <div className="mb-4 space-y-2">{answers.map(o => { const er = o.editRequest, no = er.status === "rejected", what = er.summary?.cancel ? "cancellation" : er.summary?.voidAll ? "void" : "change";
        return <Callout key={er.id} variant={no ? "error" : "success"} className="relative pe-12" title={tr(no ? "Order {n}: {w} declined" : "Order {n}: {w} approved", { n: o.ref || o.no, w: tr(what) })}>
          <p>{tr("By {s}", { s: bName(o.branchId) || tr("the store") })}{er.decidedBy ? " (" + er.decidedBy + ")" : ""}{no && er.reason ? <span className="block">{tr("Reason:")} <bdi>{er.reason}</bdi></span> : null}</p>
          <Button variant="ghost" type="button" aria-label={tr("Close")} onClick={() => dismiss(er.id)} className="aspect-square p-1 absolute end-2 top-2">×</Button></Callout>; })}</div>}
      {/* Foodics: the board's filters and New Order beside the page title */}
      <PageActions>
        <div className="flex flex-wrap items-center gap-2">
          <BrandStoreFilters brands={brands} stores={branches} brand={F0.brand} setBrand={v => setF(f => ({ ...f, brand: v }))} store={F0.branch} setStore={v => setF(f => ({ ...f, branch: v }))} />
          <div className="w-44"><DateInput value={F0.date || bizDate(new Date(nowT))} onChange={x => setF(f => ({ ...f, date: x && x !== bizDate(new Date(nowT)) ? x : "" }))} /></div>
          <FilterSelect multiple title={tr("User")} value={F0.user} onChange={v => setF(f => ({ ...f, user: v }))} options={agents.map(n => ({ value: n, label: n }))} />
          <Button type="button" variant="secondary" className="gap-2" onClick={() => setFOpen(true)}><RiFilter3Line className="size-5" />{tr("Filter")}{nF ? <Badge className="ms-1">{nF}</Badge> : null}</Button>
          <Button type="button" onClick={() => document.documentElement.classList.contains("bo") ? setNewPh("") : void nav("/call-center-order")} className="gap-2"><RiCustomerService2Fill className="size-5" />{tr("New Call Center Order")}</Button></div>
      </PageActions>
      {/* Foodics: New Call Center Order first asks for the customer's phone, then opens the order with it */}
      {newPh !== null && <FxModal title={tr("New Call Center Order")} onClose={() => { setNewPh(null); setNewErr(""); }} err={newErr} saveLabel={tr("Save")} onSave={() => {
        const p = newPh.trim(); if (p.replace(/\D/g, "").length < 6) return setNewErr(tr("Enter the customer's phone number."));
        try { sessionStorage.setItem("skwydCcInit", JSON.stringify({ phone: p.startsWith("+") ? p.replace(/[^0-9+]/g, "") : p.replace(/\D/g, ""), openCust: true })); } catch { /* the order screen asks again */ }
        void nav("/call-center-order?held=new"); }}>
        <F l={tr("Customer Phone")} req help={tr("The customer's phone number. Their saved details and addresses come up on the next screen.")}><Input autoFocus type="tel" inputMode="tel" value={newPh} onChange={e => { setNewPh(e.target.value); setNewErr(""); }} /></F>
      </FxModal>}
      <FilterPanel noDate open={fOpen} F={PF} opts={opts} onApply={f => { setPF(f); setFOpen(false); }} onClose={() => setFOpen(false)} />
      {/* Foodics board: 306px columns side by side (the board scrolls sideways), a 210px grey box when a column is empty */}
      <div className="grid grid-cols-1 gap-3 pb-4 sm:grid-cols-2 lg:grid-cols-5 in-[.bo]:flex in-[.bo]:gap-2.5 in-[.bo]:overflow-x-auto">
        {COLS.map(([k, t, desc]) => { const col = colOf(k); return (
          // Foodics Kanban column: a white header strip with a round count, the cards under it, a grey box when empty
          <div key={k} className="min-w-0 in-[.bo]:w-[306px] in-[.bo]:shrink-0" title={tr(desc)}>
            <Card className="mb-4 flex items-center gap-2 px-4 py-2"><h3 className="text-base font-semibold text-gray-900 dark:text-gray-50">{tr(t)}</h3>
              <span className={cx("inline-flex size-7 items-center justify-center rounded-full text-xs", col.length ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300")}>{col.length}</span></Card>
            <div className="space-y-4">{!col.length ? <p className="rounded-lg bg-gray-100 px-5 py-10 text-center text-sm text-gray-700 in-[.bo]:flex in-[.bo]:h-[210px] in-[.bo]:items-center in-[.bo]:justify-center in-[.bo]:p-5 in-[.bo]:text-base in-[.bo]:text-gray-900 dark:bg-gray-900 dark:text-gray-300">{tr(k === "draft" ? "You don't have drafts" : "You don't have " + t.toLowerCase() + " orders")}</p> : col.map(o => <Tile key={o.id} o={o} now={nowT} tm={tm} bName={bName} brName={brName} onOpen={() => nav("/call-center-order?id=" + o.id)} />)}</div>
          </div>); })}
      </div>
    </>
  );
}

// the same icon drawings as the POS cards (apps/pos/src/ui/Icon.tsx)
// a board tile: the POS Pickup & Delivery tile, with the brand and the store under it at the end
function Tile({ o, bName, brName, onOpen, now = 0 }: { o: any; now?: number; tm?: (t: string) => string; bName: (id: string) => string | undefined; brName: (id: string) => string | undefined; onOpen: () => void }) {
  const disp = o.status === "active" && o.dispatchedAt, br = brName(o.brandId), st = bName(o.branchId);
  const tone = disp || o.status === "active" ? "default" : o.status === "closed" ? "success" : ["pending", "review"].includes(o.status) ? "warning" : o.status === "draft" ? "neutral" : "error";
  // back office: the Foodics call center card — "#ref" with its status pill, customer, times, agent, total, store
  if (document.documentElement.classList.contains("bo")) {
    const pill = ({ default: "bg-[#fff2e5] text-[#ff800a]", success: "bg-[#e5f8ec] text-[#248a3d]", warning: "bg-[#fff8e1] text-[#b25000]", neutral: "bg-gray-100 text-gray-700", error: "bg-[#ffe5e5] text-[#d70015]" } as Record<string, string>)[tone];
    const ago = (t?: string) => { if (!t) return ""; const m = Math.max(0, Math.round((now - +new Date(t)) / 60000)); return m < 1 ? tr("just now") : m < 60 ? tr("{n} minutes ago", { n: m }) : m < 1440 ? tr("{n} hours ago", { n: Math.round(m / 60) }) : tr("{n} days ago", { n: Math.round(m / 1440) }); };
    const row = (Ic: React.ComponentType<{ className?: string }>, a: React.ReactNode, b?: React.ReactNode) => <div className="flex items-start gap-3"><Ic className="mt-0.5 size-5 shrink-0 text-gray-900 dark:text-gray-50" /><div className="min-w-0 text-sm text-gray-900 dark:text-gray-50"><div className="truncate">{a}</div>{b ? <div className="truncate">{b}</div> : null}</div></div>;
    return <button type="button" onClick={onOpen} className="w-full space-y-3 rounded-lg bg-white p-4 text-start shadow-(--shadow-fx) hover:bg-gray-50 dark:border dark:border-gray-800 dark:bg-gray-950 dark:hover:bg-gray-900">
      <div className="flex items-center justify-between gap-2"><b className="text-xl text-gray-900 dark:text-gray-50">#{o.ref || o.no || ""}</b><span className={cx("truncate rounded-full px-2 py-1 text-sm", pill)}>{tr(disp ? "Dispatched" : SUB[o.status] || o.status)}</span></div>
      {(o.customerName || o.phone) && row(RiUserLine, o.customerName || "—", o.phone ? <bdi>{o.phone}</bdi> : undefined)}
      {row(RiTimeLine, tr("Created {x}", { x: ago(o.createdAt) }), o.updatedAt && o.updatedAt !== o.createdAt ? tr("Modified {x}", { x: ago(o.updatedAt) }) : undefined)}
      {o.agent ? row(RiCustomerService2Fill, o.agent) : null}
      {o.total != null && row(RiMoneyDollarCircleLine, <b className="text-xl">{money(o.total)}</b>)}
      {br || st ? row(RiStore2Fill, st || br || "", br && st ? br : undefined) : null}
      {o.status === "declined" && o.voidReason ? <p className="text-sm text-red-600 dark:text-red-500">{tr("Reason:")} <bdi>{o.voidReason}</bdi></p> : null}
    </button>;
  }
  return <PosTile o={o} onOpen={onOpen} badge={{ label: disp ? "Dispatched" + (o.driverName ? " · " + o.driverName : "") : SUB[o.status] || o.status, tone }} foot={<>
    {o.status === "declined" && o.voidReason ? <p className="text-sm text-red-600 dark:text-red-500">{tr("Reason:")} <bdi>{o.voidReason}</bdi></p> : null}
    {br || st ? <Ln ic={RiStore2Fill} l="Brand and store" v={br || st || ""} sub={br && st ? st : undefined} /> : null}
    {o.editRequest && o.status === "active" ? <p className="text-sm text-gray-500 dark:text-gray-400">{o.editRequest.status === "pending" ? tr("Order edit: waiting for the store") : o.editRequest.status === "approved" ? tr("Order edit approved") : tr("Order edit rejected") + (o.editRequest.reason ? ": " + o.editRequest.reason : "")}</p> : null}</>} />;
}
