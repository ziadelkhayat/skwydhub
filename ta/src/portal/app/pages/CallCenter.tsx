// Call center board on the Tremor Dashboard frame: the business day's call center and web orders (and the stores'
// pickup and delivery orders) in columns: Drafts, Pending, Active, Done, Declined. Live, filtered by store, business date
// and user, as the old board. New order asks for the customer's phone; an order opens in the call center order screen,
// which is kept as it was (cc-root, its own window like the POS).
import { useEffect, useState } from "react";
import { RiCustomerService2Line, RiStore2Line, RiTimeLine, RiUser3Line } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { useCol, type Row } from "@/lib/db";
import { useNow } from "@/lib/now";
import { sb } from "@/lib/supabase";
import { money } from "@/lib/util";
import { addDay, cutOf, dayStart, tzOf } from "@/skwyd/ui/date-lib";
import { bizDayAt } from "@/skwyd/pages/orders-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { DateField, Fld } from "../ui/Form";
import { Err } from "../ui/Sections";

const live = (r: Row) => !r.deleted;
const COLS: [string, string, string][] = [["draft", "Drafts", "Saved as a draft, not sent to the store yet"], ["pending", "Pending", "Not accepted by the store yet"], ["active", "Active", "Accepted: being prepared, or on the way"],
  ["closed", "Done", "Completed"], ["declined", "Declined", "Declined by the store or the call center"]];
const SUB: Record<string, string> = { review: "Waiting for call center", draft: "Draft", pending: "Sent to store", active: "Preparing", declined: "Declined", closed: "Done", void: "Void", returned: "Returned", refund: "Refund", merged: "Merged" };
const TYPE: Record<string, string> = { delivery: "Delivery", pickup: "Pickup", dinein: "In store", takeaway: "Pickup" };
const camel = (r: any) => { const o: any = {}; for (const [k, v] of Object.entries(r)) o[k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())] = v; return o; };
/** the order screen runs in its own entry, so it opens with a page load */
const openCc = (path: string) => { location.hash = "#" + path; location.reload(); };

export default function CallCenter() {
  const stores = useCol("branches") || [], brands = useCol("brands") || [], sets = useCol("settings") || [], users = useCol("users") || [], roles = useCol("roles") || [], closes = useCol("day_closes") || [];
  const { staff } = useAuth(), nowT = useNow();
  const [store, setStore] = useState("all"), [date, setDate] = useState(""), [user, setUser] = useState("all"), [rows, setRows] = useState<any[]>([]), [tick, setTick] = useState(0), [err, setErr] = useState("");
  const [newPh, setNewPh] = useState<string | null>(null), [newErr, setNewErr] = useState("");
  // the business day: a store's day starts at its day start (or the company's day end); a store that ended its day early starts the next one then
  const tz = tzOf(sets.find(x => x.id === "company"));
  const cut = (bid?: string) => cutOf(stores.find(b => b.id === bid)?.settings?.dayStart || (sets.find(x => x.id === "company") as any)?.dayEnd);
  const bizDate = (t: any, bid?: string) => bizDayAt(+new Date(t), bid, tz, cut(bid), closes);
  const day = date || bizDate(new Date(nowT), store === "all" ? undefined : store);
  useEffect(() => {
    let off = false;
    void (async () => {
      const a = dayStart(addDay(day, -1), tz), b = dayStart(addDay(day, 2), tz);
      // call center, web and API orders, plus the pickup and delivery orders the stores take on the POS
      const { data, error } = await sb.from("orders").select("id,ref,no,invoice_no,status,channel,source,type,branch_id,brand_id,customer_name,phone,total,agent,payment,scheduled_at,device_id,receipt_notes,notes,driver_name,dispatched_at,void_reason,created_at,updated_at,edit_request,return_no")
        .or("channel.neq.pos,type.in.(pickup,delivery)").gte("created_at", a.toISOString()).lt("created_at", b.toISOString()).order("created_at", { ascending: false }).limit(2000);
      if (off) return; if (error) { setErr("Couldn't load the orders: " + error.message); return; } setErr(""); setRows((data || []).map(camel));   // a failed refresh keeps the list it had
    })();
    return () => { off = true; };
  }, [day, tick, tz]);
  useEffect(() => { const ch = sb.channel("cc-board-" + Math.random().toString(36).slice(2, 7)).on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => setTick(t => t + 1)).subscribe(); return () => { void sb.removeChannel(ch); }; }, []);
  // web and API orders show here only for brands whose call center accepts them; otherwise they go straight to the store
  const route = (bid: string) => (sets.find(x => x.id === "brand_" + bid) as any)?.webOrderRoute || (sets.find(x => x.id === "company") as any)?.webOrderRoute || "branch";
  const ccWeb = (o: any) => o.channel === "callcenter" || (o.channel === "pos" && ["pickup", "delivery"].includes(o.type)) || o.status === "review" || route(o.brandId) === "callcenter";
  const byUser = (o: any, n: string) => o.agent === n || o.agent === String(n).split(/\s+/)[0];
  const list = rows.filter(o => ccWeb(o) && bizDate(o.createdAt, o.branchId) === (date || bizDate(new Date(nowT), o.branchId)) && (store === "all" || o.branchId === store) && (user === "all" || byUser(o, user)));
  const colOf = (k: string) => list.filter(o => k === "active" ? o.status === "active" : k === "pending" ? ["pending", "review"].includes(o.status) : o.status === k);
  // the store answered a change sent from the call center (an edit or void of an accepted order): shown until closed
  const [seen, setSeen] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("skwyd_er_seen") || "[]"); } catch { return []; } });
  const answers = rows.filter(o => { const er = o.editRequest; return er && ["approved", "rejected"].includes(er.status) && !seen.includes(er.id) && (!er.decidedAt || nowT - +new Date(er.decidedAt) < 12 * 3600000); });
  const dismiss = (id: string) => { const v = [...seen, id].slice(-300); setSeen(v); try { localStorage.setItem("skwyd_er_seen", JSON.stringify(v)); } catch { /* private mode */ } };
  const sName = (id: string) => String(stores.find(b => b.id === id)?.name || ""), bName = (id: string) => String(brands.find(b => b.id === id)?.name || "");
  // users who can use the call center (their role allows it, or they manage settings), and the person signed in
  const agents = [...new Set([...users.filter(u => live(u) && u.active !== false && u.role !== "owner" && u.role !== "admin"
    && roles.filter(r => ((u.roleIds || []).length ? u.roleIds : u.roleId ? [u.roleId] : []).includes(r.id) && live(r)).flatMap(r => r.permissions || []).some((p: string) => p === "bo_callcenter" || p === "bo_manage")).map(u => String(u.name)),
    ...(staff?.name ? [String(staff.name)] : [])])].sort((a, b) => a.localeCompare(b));
  const today = bizDate(new Date(nowT));
  const tm = (t: string) => t ? new Date(t).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }) : "—";
  function goNew() {
    const p = (newPh || "").trim(); if (p.replace(/\D/g, "").length < 6) return setNewErr("Enter the customer's phone number.");
    try { sessionStorage.setItem("skwydCcInit", JSON.stringify({ phone: p.startsWith("+") ? p.replace(/[^0-9+]/g, "") : p.replace(/\D/g, ""), openCust: true })); } catch { /* the order screen asks again */ }
    openCc("/call-center-order?held=new");
  }
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Call center</h1><p className="mt-1 text-sm text-gray-500">Today's call center and web orders, live. Open an order to follow it up or change it.</p></div>
        <Button className="gap-2" onClick={() => setNewPh("")}><RiCustomerService2Line className="-ml-1 size-4" aria-hidden="true" />New order</Button>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Select value={store} onValueChange={setStore}><SelectTrigger className="w-full sm:w-52" aria-label="Store"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All stores</SelectItem>{stores.filter(b => live(b) && b.active !== false).map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select>
        <div className="w-full sm:w-48"><DateField value={date || today} onChange={x => setDate(x && x !== today ? x : "")} /></div>
        <Select value={user} onValueChange={setUser}><SelectTrigger className="w-full sm:w-52" aria-label="User"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All users</SelectItem>{agents.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent></Select>
        {date && <Button variant="ghost" onClick={() => setDate("")}>Back to today</Button>}
      </div>
      <Err t={err} />
      {answers.length > 0 && <div className="mt-4 space-y-2">{answers.map(o => { const er = o.editRequest, no = er.status === "rejected", what = er.summary?.cancel ? "cancellation" : er.summary?.voidAll ? "void" : "change"; return (
        <div key={er.id} role="status" className={cx("flex items-start justify-between gap-3 rounded-md p-3 text-sm", no ? "bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-400" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400")}>
          <span><span className="font-semibold">Order {o.ref || o.no}: {what} {no ? "declined" : "approved"}</span> by {sName(o.branchId) || "the store"}{er.decidedBy ? ` (${er.decidedBy})` : ""}.{no && er.reason ? ` Reason: ${er.reason}` : ""}</span>
          <Button variant="ghost" className="p-1" aria-label="Close" onClick={() => dismiss(er.id)}>×</Button></div>); })}</div>}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {COLS.map(([k, t, desc]) => { const col = colOf(k); return (
          <Card key={k} className="min-w-0 p-3" title={desc}>
            <div className="mb-3 flex items-center justify-between px-1"><h2 className="text-sm font-medium text-gray-900 dark:text-gray-50">{t}</h2><Badge variant={col.length && k === "active" ? "default" : "neutral"}>{col.length}</Badge></div>
            <div className="space-y-3">{!col.length ? <p className="px-1 py-6 text-center text-sm text-gray-500">No {k === "draft" ? "drafts" : t.toLowerCase() + " orders"}</p>
              : col.map(o => <Tile key={o.id} o={o} tm={tm} brand={bName(o.brandId)} store={sName(o.branchId)} onOpen={() => openCc("/call-center-order?id=" + o.id)} />)}</div>
          </Card>); })}
      </div>
      {newPh !== null && (
        <Dialog open onOpenChange={o => { if (!o) { setNewPh(null); setNewErr(""); } }}>
          <DialogContent className="sm:max-w-md">
            <form noValidate onSubmit={e => { e.preventDefault(); goNew(); }}>
              <DialogHeader><DialogTitle>New call center order</DialogTitle><DialogDescription className="mt-1 text-sm">Their saved details and addresses come up on the next screen.</DialogDescription></DialogHeader>
              <div className="mt-6"><Fld id="cc-ph" l="Customer phone" req><Input id="cc-ph" type="tel" inputMode="tel" autoFocus value={newPh} onChange={e => { setNewPh(e.target.value); setNewErr(""); }} /></Fld></div>
              <Err t={newErr} />
              <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Continue</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>)}
    </>
  );
}

const Ln = ({ ic: Ic, children }: { ic: React.ComponentType<{ className?: string }>; children: React.ReactNode }) => <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400"><Ic className="mt-0.5 size-4 shrink-0 text-gray-400" aria-hidden="true" /><span className="min-w-0">{children}</span></p>;
function Tile({ o, tm, brand, store, onOpen }: { o: any; tm: (t: string) => string; brand: string; store: string; onOpen: () => void }) {
  const disp = o.status === "active" && o.dispatchedAt;
  const tone = (disp || o.status === "active" ? "default" : o.status === "closed" ? "success" : ["pending", "review"].includes(o.status) ? "warning" : o.status === "draft" ? "neutral" : "error") as "default" | "success" | "warning" | "neutral" | "error";
  return (
    <button type="button" onClick={onOpen} className="block w-full rounded-md border border-gray-200 bg-white p-3 text-left transition hover:border-blue-500 focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-gray-800 dark:bg-gray-950 dark:hover:border-blue-500">
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold text-gray-900 dark:text-gray-50">{o.ref || (o.no ? "#" + o.no : "New")}</span>
        <span className="text-sm font-medium text-gray-900 tabular-nums dark:text-gray-50">{money(+o.total || 0)}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5"><Badge variant={tone}>{disp ? "Dispatched" + (o.driverName ? " · " + o.driverName : "") : SUB[o.status] || o.status}</Badge><span className="text-xs text-gray-500">{TYPE[o.type] || o.type}</span></div>
      <div className="mt-2 space-y-1">
        {(o.customerName || o.phone) && <Ln ic={RiUser3Line}>{o.customerName || "Customer"}{o.phone ? <span className="block text-xs text-gray-500">{o.phone}</span> : null}</Ln>}
        <Ln ic={RiTimeLine}>{o.scheduledAt ? "For " + tm(o.scheduledAt) : tm(o.createdAt)}{o.agent ? ` · ${o.agent}` : ""}</Ln>
        {(brand || store) && <Ln ic={RiStore2Line}>{brand || store}{brand && store ? <span className="block text-xs text-gray-500">{store}</span> : null}</Ln>}
        {o.status === "declined" && o.voidReason ? <p className="text-sm text-red-600 dark:text-red-500">Reason: {o.voidReason}</p> : null}
        {o.editRequest && o.status === "active" ? <p className="text-xs text-gray-500">{o.editRequest.status === "pending" ? "Edit waiting for the store" : o.editRequest.status === "approved" ? "Edit approved" : "Edit declined" + (o.editRequest.reason ? ": " + o.editRequest.reason : "")}</p> : null}
      </div>
    </button>
  );
}
