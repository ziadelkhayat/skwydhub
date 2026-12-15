import { RiArrowLeftSLine, RiBarChartBoxLine, RiDownload2Line } from "@remixicon/react";
import { Callout } from "@/components/tremor/Callout";
import { Badge as TBadge } from "@/components/tremor/Badge";
import { XLink } from "@/components/shared/xlink";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
import { Card } from "@/components/tremor/Card";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Reports: the five hubs (Sales, Inventory, Business, Employee, Analysis) and one report page with the same reports, columns, formulas,
// "Group By", brand / store / date filters, Export (CSV) and Print as the current portal. Route: /<hub>?r=<report>.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Button } from "@/components/tremor/Button";
import { useCol } from "@/lib/db";
import { t as tr, tc, nm, ltr, dLoc, arPage } from "@/lib/i18n";
import { sb } from "@/lib/supabase";
import { money } from "@/lib/util";
import { useEffect, useMemo, useState } from "react";
import { AreaChart } from "@/components/tremor/AreaChart";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { live } from "../crud/crud-lib";
import { RangeInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { addDay, bizDateOf, cutOf, dayStart, dowOf, hourOf, todayOf, tzOf } from "../ui/date-lib";
import { csv, dmy } from "./em";
import { costing } from "./inv-lib";
import { TYPE_LBL as TYPE, bizDayAt, camel, invNo, srcOf } from "./orders-lib";
import { isWalkin, waitedMins } from "@/pos/lib/waitlist";
import { tblParts } from "@/pos/ui/tables-lib";

const RPT_HUB: Record<string, [string, [string, string, string][]]> = {
  "sales-reports": ["Sales Reports", [["sales", "Sales Reports", "Sales by store, item, category, order type, order source, cashier and time"], ["payments", "Payment Reports", "Payments by method, with returns taken off"], ["mix", "Product Mix & Profit", "Quantity, sales, cost and profit of each item"], ["discounts", "Discounts", "Every discount and promotion given, how often and how much"]]],
  "inventory-reports": ["Inventory Reports", [["#/inv-levels", "Inventory Levels", "Stock on hand at each store"], ["#/inv-history", "Inventory History", "Every stock movement"], ["#/purchase-orders", "Purchase Orders", "Purchasing documents"], ["#/transfers", "Transfers", "Transfers between stores and warehouses"], ["#/purchasing", "Purchasing", "Purchases received by item and supplier"]]],
  "business-reports": ["Business Reports", [["zreport", "End Of Day (Z Report)", "One store's day: sales, discounts, returns, taxes, payments, order types and cash"], ["taxes", "Taxes", "Tax collected per store and day"], ["days", "Business Days", "Every ended business day"], ["shifts", "Shifts", "Opened and closed shifts with cash count"], ["voids", "Voids & Returns", "Voided orders and items, and returns"], ["reservations", "Reservations & Walk-ins", "Bookings, no-shows, walk-ins and their waits, guests and sales from seated tables"]]],
  "employee-reports": ["Employee Reports", [["employees", "Employee Sales", "Sales, orders and average order per employee"], ["drivers", "Driver Deliveries", "Deliveries, totals, cash collected, delivery time and ratings per driver"]]],
  "analysis-reports": ["Analysis Reports", [["menu", "Menu Engineering", "Items by quantity sold and net sales"], ["trend", "Stores Trend", "Net sales of each store, day by day"], ["speed", "Speed Of Service", "Minutes to accept, prepare and finish orders, late and declined orders"]]],
};
const DIMS: [string, string][] = [["branch", "Sales by Store"], ["product", "Sales by Item"], ["category", "Sales by Category"], ["type", "Sales by Order Type"], ["source", "Sales by Order Source"], ["channel", "Sales by Sales Channel"], ["cashier", "Sales by Cashier"], ["payment", "Sales by Payment Type"], ["customer", "Sales by Customer"]];
const GROUPS: [string, string][] = [["", "None"], ["day", "Day"], ["week", "Week"], ["month", "Month"], ["hour", "Hour of Day"], ["dow", "Day of Week"], ["branch", "Store"], ["type", "Order Type"], ["source", "Order Source"], ["category", "Category"], ["product", "Item"], ["cashier", "Cashier"]];
const COLS: [string, string, string, string][] = [
  ["gross", "Gross Sales", "Items before discount + Tax + Charges - Returns", "m"], ["grossPct", "(Gross Sales %)", "", "p"], ["netTax", "Net Sales With Tax", "Net Sales + Tax", "m"], ["tax", "Taxes", "Tax - Returned Tax", "m"],
  ["disc", "Discount Amount", "Order discounts + item discounts - returned discounts", "m"], ["grossNoTax", "Gross Sales Without Tax", "Gross Sales - Taxes", "m"], ["net", "Net Sales", "Gross Sales - Discount - Tax", "m"], ["netPct", "(Net Sales %)", "", "p"],
  ["orders", "Order Count", "Number of done orders", "n"], ["avg", "Average Order", "Net Sales / Order Count", "m"], ["guests", "Guest Count", "Total number of guests (at least one per order)", "n"], ["avgGuest", "Average per Guest", "Net Sales / Guest Count", "m"],
  ["qty", "Net Quantity", "Sold quantities - returned quantities", "n"], ["ret", "Return Amount", "Returned items + charges + taxes", "m"], ["retQty", "Return Quantity", "Quantities of returned items", "n"],
  ["void", "Void Amount", "Prices of voided items", "m"], ["voidQty", "Void Quantity", "Quantities of voided items", "n"], ["charges", "Charges", "Charges on orders in the period", "m"]];
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// where a reservation came from (Reservations → source)
const RSRC: Record<string, string> = { online: "Online", portal: "Back office", pos: "Register", walkin: "Walk-in", phone: "Phone" };
const RBY: [string, string][] = [["day", "Day"], ["branch", "Store"], ["source", "Source"], ["dow", "Day of Week"], ["hour", "Hour of Day"]];
const CH: Record<string, string> = { pos: "POS", callcenter: "Call Center", online: "Web Ordering" };
const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : "";
const lineNet = (i: any) => Math.max(0, (+i.price || 0) * (+i.qty || 1) - (+i.disc || 0));
const isSale = (o: any) => o.status === "closed" || o.status === "returned";
/** the order without its gift card lines (Functions → Sell Gift Card) and their amount; null when it sold only gift cards */
const noGift = (o: any) => {
  const items: any[] = Array.isArray(o.items) ? o.items : [], g = items.filter(i => i?.giftCard), gv = Array.isArray(o.voidedItems) ? o.voidedItems.filter((i: any) => i?.giftCard) : [];
  if (!g.length && !gv.length) return o;
  const rest = items.filter(i => !i?.giftCard), amt = g.reduce((a, i) => a + lineNet(i), 0), sign = o.status === "refund" ? -1 : 1;
  if (!rest.length && (isSale(o) || o.status === "refund" || o.status === "void")) return null;
  return { ...o, items: rest, total: (+o.total || 0) - sign * amt, ...(o.subtotal != null ? { subtotal: (+o.subtotal || 0) - sign * amt } : {}), ...(gv.length ? { voidedItems: o.voidedItems.filter((i: any) => !i?.giftCard) } : {}) };
};
// the Y axis is as wide as its widest label (the currency and its decimals included), so "$1,000.00" or "LBP 1,500,000" isn't cut off.
// The top tick can round up past the largest value, so one more character of room; about 7px a character at text-xs.
const axisW = (vals: number[]) => Math.min(140, Math.max(48, (money(Math.max(0, ...vals.map(v => +v || 0)) * 1.25).length + 1) * 8 + 8));
const fmt = (v: any, t: string) => t === "m" ? money(v) : t === "p" ? (+v || 0).toFixed(2) + " %" : (+v || 0).toLocaleString("en-US", { maximumFractionDigits: 3 });
/** a moment as dd-mm-yyyy and 12-hour time, in the business's time zone */
const dtmIn = (tz: string, loc = "en-US") => (d?: string) => d ? dmy(bizDateOf(d, tz)) + " " + new Date(d).toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit", timeZone: tz }) : "—";
/** English text with its {name} parts filled in: the CSV export's text, whatever the page's language */
const fill = (s: string, v?: Record<string, string | number>) => { let r = s; if (v) for (const k in v) r = r.split("{" + k + "}").join(String(v[k])); return r; };

type Built = { title: string; head: [string, string?, number?][]; rows: (string | number)[][]; foot?: (string | number)[]; kpis?: [string, string, string?][]; T?: any; series?: { labels: string[]; values: number[] } };

export default function ReportsPage() {
  const { pathname } = useLocation(), hubKey = pathname.replace(/^\//, ""), hub = RPT_HUB[hubKey], [sp] = useSearchParams(), r = sp.get("r") || "", nav = useNavigate();
  if (!hub) return null;
  if (!r) return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{hub[1].map(([k, t, d]) => (
        <Card key={k} asChild className="group flex gap-4 hover:bg-gray-50 dark:hover:bg-gray-900/60"><XLink to={k.startsWith("#") ? k.slice(1) : `/${hubKey}?r=${k}`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-700 dark:border-gray-800 dark:text-gray-300"><RiBarChartBoxLine className="size-5" aria-hidden="true" /></span>
          <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{tr(t)}</span><span className="mt-1 block text-sm text-gray-500 dark:text-gray-400">{tr(d)}</span></span></XLink></Card>))}</div>
    </>);
  return <Report key={hubKey + r} hubKey={hubKey} rk={r} back={() => nav("/" + hubKey)} />;
}

function Report({ hubKey, rk, back }: { hubKey: string; rk: string; back: () => void }) {
  const invItems = useCol("inv_items") || [], modOpts = useCol("modifier_options") || [];
  const branches = useCol("branches") || [], brands = useCol("brands") || [], sets = useCol("settings") || [], products = useCol("products") || [], cats = useCol("categories") || [], devices = useCol("devices") || [], closes = useCol("day_closes") || [];
  const [sp] = useSearchParams();
  // dates and hours are the business's (Account → Time Zone), whatever the device's clock says
  const co: any = sets.find(x => x.id === "company") || {}, tz = tzOf(co), todayB = todayOf(tz, cutOf(co.dayEnd));
  // a link can open a report already filtered: ?r=…&from=&to=&brand=&store=&group=
  const [from, setFrom] = useState(sp.get("from") || todayB.slice(0, 8) + "01"), [to, setTo] = useState(sp.get("to") || todayB), [brand, setBrand] = useState(sp.get("brand") || ""), [branch, setBranch] = useState(sp.get("store") || ""), [dim, setDim] = useState(sp.get("dim") || "branch"), [group, setGroup] = useState(sp.get("group") || "");
  const [rby, setRby] = useState(sp.get("by") || "day");
  const [rows, setRows] = useState<any[] | null>(null), [prev, setPrev] = useState<any[] | null>(null), [err, setErr] = useState(""), [loading, setLoading] = useState(false);
  // the business day of each store (its day start, or the company's day end), as in the portal
  const cut = (bid?: string) => { if (bid) return cutOf(branches.find(b => b.id === bid)?.settings?.dayStart || (sets.find(x => x.id === "company") as any)?.dayEnd);
    const c: Record<number, number> = {}; branches.filter(b => live(b) && b.active !== false).forEach(b => { const x = cut(b.id); c[x] = (c[x] || 0) + 1; }); const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top ? +top[0] : cutOf((sets.find(x => x.id === "company") as any)?.dayEnd); };
  const bizDate = (t: any, bid?: string) => { const ms = +new Date(t); return bizDayAt(ms, bid, tz, cut(bid), closes); };
  // a sale counts on the business day it was closed, so an order still open when the day was ended goes into the next day
  const saleAt = (o: any) => o.status === "closed" ? (o.closedAt || o.createdAt) : o.createdAt;
  const inDays = (l: any[], a: string, b: string) => l.filter(o => { const x = bizDate(saleAt(o), o.branchId); return x >= a && x <= b; });
  const daysBack = (a: string, n: number) => addDay(a, -n);
  const ready = branches.length > 0 || brands.length > 0;
  async function fetchAll(table: string, sel: string, col: string, f: string, t: string) {
    const c = cut(branch && !branch.includes(",") ? branch : undefined), t0 = dayStart(f, tz, c), t1 = dayStart(addDay(t, 1), tz, c);
    const out: any[] = [];
    for (let p = 0; p < 50; p++) { let q: any = sb.from(table).select(sel).gte(col, t0.toISOString()).lt(col, t1.toISOString()).order(col, { ascending: true }).range(p * 1000, p * 1000 + 999);
      if (branch) q = q.in("branch_id", selList(branch)); else if (brand) { const ids = branches.filter(b => inSel(brand, b.brandId)).map(b => b.id); q = q.in("branch_id", ids.length ? ids : ["-"]); }
      const { data, error } = await q; if (error) throw error; out.push(...data); if (data.length < 1000) break; }
    return out.map(camel);
  }
  const loadKey = JSON.stringify([rk, from, to, branch, brand, ready, tz]), [loadSeen, setLoadSeen] = useState<string | null>(null);
  if (loadKey !== loadSeen) { setLoadSeen(loadKey); if (ready) { setLoading(true); setErr(""); setRows(null); } }
  useEffect(() => { if (!ready) return; let off = false;
    void (async () => { try {
      const OSEL = "id,no,invoice_no,return_no,status,type,source,channel,branch_id,customer_name,phone,items,discount,tax,total,charges_total,payment,agent,handled_by,guests,voided_items,returned_items,refund_total,void_reason,voided_by,return_reason,returned_by,created_at,accepted_at,done_at,refund_of,driver_id,driver_name,driver_status,driver_assigned_at,picked_at,delivered_at,rating_driver,rating_order,closed_at";
      let r: any[] = [], p: any[] | null = null;
      if (["sales", "payments", "taxes", "voids", "menu", "trend", "speed", "employees", "drivers", "mix", "discounts", "zreport", "reservations"].includes(rk)) {
        // a closed order counts on the business date it was closed, however many days after it was opened: fetch by opened time and by closed time
        const sel = rk === "reservations" ? OSEL + ",table" : OSEL;   // the reservations report matches orders to seated tables
        const ordersIn = async (a: string, b: string) => { const m = new Map<string, any>(); for (const o of [...await fetchAll("orders", sel, "created_at", daysBack(a, 3), b), ...await fetchAll("orders", sel, "closed_at", daysBack(a, 1), b)]) m.set(o.id, o); return inDays([...m.values()], a, b); };
        r = await ordersIn(from, to);
        // the same length of time just before, so the totals can say how they compare
        if (rk === "sales") { try { const len = Math.round((+new Date(to + "T12:00:00") - +new Date(from + "T12:00:00")) / 864e5) + 1, d = addDay;
          p = await ordersIn(d(from, -len), d(from, -1)); } catch { p = null; } } }
      if (rk === "zreport") { const sh = (await fetchAll("shifts", "*", "opened_at", from, to)).map(camel); r = [...r, ...sh.map((x: any) => ({ ...x, __shift: true }))]; }
      else if (rk === "reservations") r = [...r, ...(await fetchAll("reservations", "*", "at", from, to)).filter((x: any) => !x.deleted).map((x: any) => ({ ...x, __res: true }))];
      else if (rk === "days") r = await fetchAll("day_closes", "*", "closed_at", from, to);
      else if (rk === "shifts") r = await fetchAll("shifts", "*", "opened_at", from, to);
      if (!off) { setRows(r); setPrev(p); }
    } catch (e: any) { if (!off) setErr(e.message || tr("Couldn't load the report")); } finally { if (!off) setLoading(false); } })();
    return () => { off = true; }; }, [rk, from, to, branch, brand, ready, tz]); // eslint-disable-line react-hooks/exhaustive-deps

  // the report in the page's language (screen and Print), or in English (en: the CSV export, read by other tools)
  const build = (all: any[], en = false): Built => {
    const L = en ? fill : tr, Lc = (s: string, ctx: string) => en ? s : tc(s, ctx), N = (x: any) => en ? String(x?.name || "") : nm(x), D = (v: string) => en ? v : ltr(v);
    const H = (l: [string, string?, number?][]) => l.map(([a, b, c]) => [L(a), b ? L(b) : b, c] as [string, string?, number?]);
    const bName = (id?: string) => { const b = branches.find(b => b.id === id); return (b && N(b)) || "—"; };
    const chName = (c: string) => { if (CH[c]) return L(CH[c]); const x = ((sets.find(x => x.id === "sales_channels") as any)?.list || []).find((x: any) => (x.code || x.kind) === c); return x ? N(x) : String(c || "").startsWith("int_") ? "API" : cap(c || ""); };
    const dtm = (d?: string) => d ? D(dtmIn(tz, en ? "en-US" : dLoc())(d)) : "—";
    const pName = (i: any) => (en ? i?.name : nm({ name: i?.name, nameAr: products.find(p => p.id === i?.productId)?.nameAr })) || "—";
    const typeOf = (o: any) => TYPE[o.type] ? L(TYPE[o.type]) : cap(o.type || "—");
    const ampm = (h: number) => ((h % 12) || 12) + " " + L(h < 12 ? "AM" : "PM");
    // a gift card sold isn't a sale (it is when it's spent): its lines are left out, except where the money taken has to add up (payments, Z report)
    const R0 = all.filter(o => !o.__shift && !o.__res), RS = all.filter(o => o.__res), SH = all.filter(o => o.__shift), R = ["payments", "zreport"].includes(rk) ? R0 : R0.map(noGift).filter(Boolean);   // the Z report also brings the shifts of those days
    const day = (o: any) => bizDate(saleAt(o), o.branchId);
    const catOf = (i: any) => { const p = products.find(x => x.id === i.productId); return (p && N(cats.find(c => c.id === p.categoryId))) || L("Uncategorized"); };
    const cashierOf = (o: any) => o.handledBy || o.agent || "—", payOf = (o: any) => o.payment?.method ? L(o.payment.method) : "—";
    const key = (o: any, k: string, line: any) => { const d = day(o);
      switch (k) { case "branch": return bName(o.branchId); case "type": return typeOf(o); case "source": return srcOf(o) || "—"; case "channel": return o.channel ? chName(o.channel) : "—";
        case "cashier": return cashierOf(o); case "payment": return payOf(o); case "customer": return o.customerName || (o.phone ? D(o.phone) : L("Walk-in")); case "product": return line ? pName(line) : "—"; case "category": return line ? catOf(line) : "—";
        case "day": return d; case "week": return addDay(d, -((dowOf(d) + 6) % 7)); case "month": return d.slice(0, 7);
        case "hour": return String(hourOf(saleAt(o), tz)).padStart(2, "0") + ":00"; case "dow": return DOW[new Date(d + "T12:00:00").getDay()]; default: return ""; } };
    // one order → one or more slices (one per item line for item / category reports)
    const slices = (o: any, byLine: boolean) => {
      const items = Array.isArray(o.items) ? o.items : [], refund = o.status === "refund", tot = +o.total || 0, tax = +o.tax || 0, chg = refund ? 0 : +o.chargesTotal || 0;
      const disc = (+o.discount || 0) + (refund ? 0 : items.reduce((a: number, i: any) => a + (+i.disc || 0), 0)), qty = items.reduce((a: number, i: any) => a + (+i.qty || 0), 0) * (refund ? -1 : 1);
      const base: any = { orders: isSale(o) ? 1 : 0, guests: isSale(o) ? Math.max(1, +o.guests || 1) : 0, ret: refund ? -tot : 0, retQty: refund ? -qty : 0, charges: chg };
      const voids = [...(o.status === "void" ? items : []), ...(Array.isArray(o.voidedItems) ? o.voidedItems : [])];
      base.void = voids.reduce((a: number, i: any) => a + (+i.price || 0) * (+i.qty || 1), 0); base.voidQty = voids.reduce((a: number, i: any) => a + (+i.qty || 1), 0);
      const zero = { gross: 0, tax: 0, disc: 0, total: 0, qty: 0, orders: 0, guests: 0, ret: 0, retQty: 0, charges: 0 };
      if (byLine && voids.length && !(isSale(o) || refund)) return voids.map((i: any) => ({ line: i, ...zero, void: (+i.price || 0) * (+i.qty || 1), voidQty: +i.qty || 1 }));
      if (!(isSale(o) || refund)) return [{ line: null, ...zero, void: base.void, voidQty: base.voidQty }];
      if (!byLine || !items.length) return [{ line: null, gross: tot + disc, tax, disc, total: tot, qty, ...base }];
      const sum = items.reduce((a: number, i: any) => a + lineNet(i), 0) || 1, k = refund ? -1 : 1;
      return items.map((i: any, n: number) => { const w = lineNet(i) / sum, t = (tot - chg) * w, dd = (+i.disc || 0) * (refund ? 0 : 1) + (+o.discount || 0) * w;
        return { line: i, gross: t + dd, tax: tax * w, disc: dd, total: t, qty: (+i.qty || 0) * k, orders: n === 0 ? base.orders : 0, guests: n === 0 ? base.guests : 0, ret: refund ? -t : 0, retQty: refund ? (+i.qty || 0) : 0, charges: 0, void: n === 0 ? base.void : 0, voidQty: n === 0 ? base.voidQty : 0 }; });
    };
    const agg = (dm: string, gr: string) => { const byLine = ["product", "category"].includes(dm) || ["product", "category"].includes(gr), map = new Map<string, any>();
      for (const o of R) for (const s of slices(o, byLine)) { const a = key(o, dm, s.line), b = gr ? key(o, gr, s.line) : "", k = a + "\u0001" + b;
        let x = map.get(k); if (!x) { x = { a, b, gross: 0, tax: 0, disc: 0, total: 0, qty: 0, orders: 0, guests: 0, ret: 0, retQty: 0, void: 0, voidQty: 0, charges: 0 }; map.set(k, x); }
        for (const f of ["gross", "tax", "disc", "total", "qty", "orders", "guests", "ret", "retQty", "void", "voidQty", "charges"]) x[f] += (s as any)[f] || 0; }
      const list = [...map.values()].filter(x => x.gross || x.orders || x.ret || x.void || x.qty), G = list.reduce((a, x) => a + x.gross, 0), N = list.reduce((a, x) => a + (x.total - x.tax), 0);
      list.forEach(x => { x.net = x.total - x.tax; x.netTax = x.total; x.grossNoTax = x.gross - x.tax; x.avg = x.orders ? x.net / x.orders : 0; x.avgGuest = x.guests ? x.net / x.guests : 0; x.grossPct = G ? x.gross / G * 100 : 0; x.netPct = N ? x.net / N * 100 : 0; });
      const ord = ["day", "week", "month", "hour"].includes(dm) ? (x: any, y: any) => x.a.localeCompare(y.a) || x.b.localeCompare(y.b) : dm === "dow" ? (x: any, y: any) => DOW.indexOf(x.a) - DOW.indexOf(y.a) : (x: any, y: any) => y.net - x.net || x.b.localeCompare(y.b);
      list.sort(ord);
      const h12 = (v: string) => /^\d\d:00$/.test(v) ? ampm(+v.slice(0, 2)) : v;
      // shown as dd-mm-yyyy (and mm-yyyy for a month) once sorted on the yyyy-mm-dd keys
      const dt = (k: string, v: string) => k === "day" ? D(dmy(v)) : k === "week" ? (/^\d{4}-\d\d-\d\d$/.test(v) ? L("Week of {date}", { date: D(dmy(v)) }) : v) : k === "month" && /^\d{4}-\d\d$/.test(v) ? D(v.slice(5) + "-" + v.slice(0, 4)) : k === "hour" ? h12(v) : k === "dow" ? L(v) : v;
      list.forEach(x => { x.a = dt(dm, x.a); if (gr) x.b = dt(gr, x.b); });
      return list; };
    const sum = (l: any[], f: (x: any) => number) => l.reduce((a, x) => a + f(x), 0);
    if (rk === "sales") {
      const dl = L(({ branch: "Store", product: "Item", category: "Category", type: "Order Type", source: "Order Source", channel: "Sales Channel", cashier: "Cashier", payment: "Payment Type", customer: "Customer" } as any)[dim]), gl = L(GROUPS.find(g => g[0] === group)?.[1] || ""), list = agg(dim, group);
      const cols = COLS.filter(c => !(["product", "category"].includes(dim) && ["charges", "guests", "avgGuest"].includes(c[0])));
      const ref = (a: string) => branches.find(b => N(b) === a)?.code || "—";
      const T: any = list.reduce((x, r) => { for (const c of cols) x[c[0]] = (x[c[0]] || 0) + (+r[c[0]] || 0); return x; }, {});
      T.avg = T.orders ? T.net / T.orders : 0; T.avgGuest = T.guests ? T.net / T.guests : 0; T.grossPct = list.length ? 100 : 0; T.netPct = list.length ? 100 : 0;
      const byDay: Record<string, number> = {}; R.filter(isSale).forEach(o => { const d = day(o); byDay[d] = (byDay[d] || 0) + (+o.total || 0); });
      const days: string[] = []; for (let d = from; d <= to && days.length < 92; d = addDay(d, 1)) days.push(d);
      return { title: L(DIMS.find(d => d[0] === dim)?.[1] || "Sales"), head: [[dl], ...(dim === "branch" ? [[L("Store Reference")]] : []) as any, ...(group ? [[gl]] : []), ...H(cols.map(c => [c[1], c[2], 1] as [string, string, number]))],
        rows: list.map(r => [r.a, ...(dim === "branch" ? [ref(r.a)] : []), ...(group ? [r.b] : []), ...cols.map(c => fmt(r[c[0]], c[3]))]),
        foot: [L("Total"), ...(dim === "branch" ? [""] : []), ...(group ? [""] : []), ...cols.map(c => fmt(T[c[0]], c[3]))],
        kpis: [[L("Gross sales"), fmt(T.gross, "m"), "gross"], [L("Net sales"), fmt(T.net, "m"), "net"], [L("Orders"), fmt(T.orders, "n"), "orders"], [L("Average order"), fmt(T.avg, "m"), "avg"], [L("Discounts"), fmt(T.disc, "m"), "disc"]], T,
        series: days.length > 1 ? { labels: days.map(d => D(dmy(d))), values: days.map(d => +(byDay[d] || 0).toFixed(2)) } : undefined };
    }
    if (rk === "payments") { const m = new Map<string, any>(); R.filter(o => isSale(o) || o.status === "refund").forEach(o => { const k = payOf(o) + "\u0001" + bName(o.branchId); const x = m.get(k) || { p: payOf(o), b: bName(o.branchId), n: 0, amt: 0, ret: 0 };
        if (o.status === "refund") x.ret += -(+o.total || 0); else { x.n++; x.amt += +o.total || 0; } m.set(k, x); });
      const l = [...m.values()].sort((a, b) => b.amt - a.amt);
      return { title: L("Payment Reports"), head: H([["Payment Type"], ["Store"], ["Payments Count", "", 1], ["Amount", "", 1], ["Returned Amount", "", 1], ["Net Amount", "", 1]]), rows: l.map(x => [x.p, x.b, x.n, money(x.amt), money(x.ret), money(x.amt - x.ret)]),
        foot: [L("Total"), "", sum(l, x => x.n), money(sum(l, x => x.amt)), money(sum(l, x => x.ret)), money(sum(l, x => x.amt - x.ret))] }; }
    if (rk === "taxes") { const m = new Map<string, any>(); R.filter(o => isSale(o) || o.status === "refund").forEach(o => { const k = day(o) + "\u0001" + bName(o.branchId); const x = m.get(k) || { d: day(o), b: bName(o.branchId), tax: 0, net: 0 }; x.tax += +o.tax || 0; x.net += (+o.total || 0) - (+o.tax || 0); m.set(k, x); });
      const l = [...m.values()].sort((a, b) => a.d.localeCompare(b.d) || a.b.localeCompare(b.b));
      return { title: L("Taxes"), head: H([["Business Date"], ["Store"], ["Taxable Sales", "", 1], ["Tax Amount", "", 1]]), rows: l.map(x => [D(dmy(x.d)), x.b, money(x.net), money(x.tax)]), foot: [L("Total"), "", money(sum(l, x => x.net)), money(sum(l, x => x.tax))] }; }
    if (rk === "days") { const l = R.slice().sort((a, b) => String(b.businessDate).localeCompare(String(a.businessDate)));
      return { title: L("Business Days"), head: H([["Store"], ["Business Date"], ["Ended At"], ["Ended By"], ["Orders", "", 1], ["Sales", "", 1]]), rows: l.map(x => [bName(x.branchId), D(dmy(x.businessDate)), dtm(x.closedAt), x.closedBy || "—", +x.orders || 0, money(+x.sales || 0)]),
        foot: [L("Total"), "", "", "", sum(l, x => +x.orders || 0), money(sum(l, x => +x.sales || 0))] }; }
    if (rk === "shifts") { const l = R.slice().sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)));
      return { title: L("Shifts"), head: H([["Store"], ["Device"], ["Cashier"], ["Opened At"], ["Closed At"], ["Orders", "", 1], ["Sales", "", 1], ["Opening Cash", "", 1], ["Expected Cash", "", 1], ["Counted Cash", "", 1], ["Difference", "", 1]]),
        rows: l.map(x => [bName(x.branchId), devices.find(d => d.id === x.deviceId)?.name || "—", x.cashier || "—", dtm(x.openedAt), x.closedAt ? dtm(x.closedAt) : Lc("Open", "status"), +x.orders || 0, money(+x.sales || 0), money(+x.openingCash || 0), x.closedAt ? money(+x.expectedCash || 0) : "—", x.closedAt ? (x.countedCash == null ? L("Not counted") : money(+x.countedCash)) : "—", x.closedAt ? (x.difference == null ? L("Not counted") : money(+x.difference)) : "—"]) }; }
    if (rk === "voids") { const l: any[][] = [];
      R.forEach(o => { const ref = o.status === "refund" && !o.invoiceNo ? "RET-" + String(o.returnNo || "").padStart(6, "0") : o.invoiceNo ? invNo(o.invoiceNo) : String(o.no || "—");
        if (o.status === "void") (o.items || []).forEach((i: any) => l.push([dtm(o.createdAt), bName(o.branchId), ref, L("Void order"), pName(i), +i.qty || 1, money((+i.price || 0) * (+i.qty || 1)), o.voidReason || "—", o.voidedBy || "—"]));
        (o.voidedItems || []).forEach((i: any) => l.push([dtm(i.voidedAt || o.createdAt), bName(o.branchId), ref, L("Void item"), pName(i), +i.qty || 1, money((+i.price || 0) * (+i.qty || 1)), i.reason || "—", i.voidedBy || "—"]));
        if (o.status === "refund") (o.items || []).forEach((i: any) => l.push([dtm(o.createdAt), bName(o.branchId), ref, L("Return"), pName(i), +i.qty || 1, money(lineNet(i)), o.returnReason || "—", o.returnedBy || o.agent || "—"])); });
      return { title: L("Voids & Returns"), head: H([["Time"], ["Store"], ["Reference"], ["Kind"], ["Item"], ["Quantity", "", 1], ["Amount", "", 1], ["Reason"], ["By"]]), rows: l }; }
    if (rk === "mix") {
      // cost of what was sold, at today's costs: fixed cost, or the recipe (ingredients); chosen modifier options add theirs
      const C = costing(invItems), unitCost = (r: any) => !r ? 0 : r.costingMethod === "fixed" ? +r.cost || 0 : C.recipe(r.ingredients || []);
      // a combo's choice (cmb:…) costs its item and that item's own options; any other option costs its modifier option's
      const optCost = (op: any): number => String(op?.id || "").startsWith("cmb:") ? (op.productId ? unitCost(products.find(y => y.id === op.productId)) + (op.options || []).reduce((a: number, o: any) => a + (String(o?.id || "").startsWith("cmb:") ? 0 : optCost(o)), 0) : 0) : unitCost(modOpts.find(y => y.id === op.id));
      const m = new Map<string, any>();
      R.filter(o => isSale(o) || o.status === "refund").forEach(o => (o.items || []).forEach((i: any) => {
        const sign = o.status === "refund" ? -1 : 1, q = (+i.qty || 1) * sign, p = products.find(y => y.id === i.productId);
        const uc = unitCost(p) + (i.options || []).reduce((a: number, op: any) => a + optCost(op), 0);
        const k = i.productId || i.name, x = m.get(k) || { n: (p ? N(p) : i.name) || "—", cat: p ? N(cats.find(c => c.id === p.categoryId)) || "—" : "—", qty: 0, net: 0, cost: 0, noCost: !p || !(uc > 0) };
        x.qty += q; x.net += lineNet(i) * sign; x.cost += uc * q; m.set(k, x); }));
      const l = [...m.values()].filter(x => x.qty || x.net).sort((a, b) => b.net - a.net), N = sum(l, x => x.net) || 1, Pr = sum(l, x => x.net - x.cost);
      const pct = (a: number, b: number) => b ? (a / b * 100).toFixed(1) + " %" : "—";
      return { title: L("Product Mix & Profit"), head: H([["Item"], ["Category"], ["Quantity Sold", "", 1], ["Net Sales", "Item prices less item discounts (order discounts not spread)", 1], ["Sales Mix %", "", 1], ["Unit Cost", "Today's cost", 1], ["Total Cost", "", 1], ["Profit", "Net Sales - Total Cost", 1], ["Margin %", "Profit / Net Sales", 1]]),
        rows: l.map(x => [x.n, x.cat, fmt(x.qty, "n"), money(x.net), (x.net / N * 100).toFixed(2) + " %", x.noCost ? L("No cost") : money(x.qty ? x.cost / x.qty : 0), money(x.cost), money(x.net - x.cost), pct(x.net - x.cost, x.net)]),
        foot: [L("Total"), "", fmt(sum(l, x => x.qty), "n"), money(sum(l, x => x.net)), l.length ? "100.00 %" : "", "", money(sum(l, x => x.cost)), money(Pr), pct(Pr, sum(l, x => x.net))],
        kpis: [[L("Net sales"), money(sum(l, x => x.net))], [L("Cost of sales"), money(sum(l, x => x.cost))], [L("Profit"), money(Pr)], [L("Margin"), pct(Pr, sum(l, x => x.net))], [L("Items without a cost"), String(l.filter(x => x.noCost).length)]] }; }
    if (rk === "discounts") {
      // order discounts (saved discounts, manual ones, promotions) and item discounts, by name
      const m = new Map<string, any>(), add = (kind: string, name: string, amt: number, oid: string, br: string) => { if (!(amt > 0)) return; const k = kind + "\u0001" + name;
        const x = m.get(k) || { kind, name, amt: 0, orders: new Set<string>(), br: new Set<string>() }; x.amt += amt; x.orders.add(oid); x.br.add(br); m.set(k, x); };
      let G = 0;
      R.filter(isSale).forEach(o => { const items = o.items || [], br = bName(o.branchId), sub = items.reduce((a: number, i: any) => a + lineNet(i), 0); G += items.reduce((a: number, i: any) => a + (+i.price || 0) * (+i.qty || 1), 0);
        items.forEach((i: any) => { const f = (+i.price || 0) * (+i.qty || 1), ds = i.discs || [];
          if (ds.length) { let left = +i.disc || ds.reduce((a: number, d: any) => a + (d.pct ? f * d.pct / 100 : +d.amt || 0), 0);
            ds.forEach((d: any) => { const a = Math.min(left, d.pct ? f * d.pct / 100 : +d.amt || 0); left -= a; add(L("Item discount"), d.name || L("Item discount"), a, o.id, br); }); }
          else add(L("Item discount"), L("Item discount"), +i.disc || 0, o.id, br); });
        const od = +o.discount || 0; if (!(od > 0)) return;
        if (o.promo) return add(L("Promotion"), o.promo.name || L("Promotion"), od, o.id, br);
        const list: any[] = Array.isArray(o.discounts) ? o.discounts : [];
        if (!list.length) return add(L("Order discount"), o.discountType === "amt" ? L("Manual amount") : L("Manual {pct}%", { pct: +o.discountPct || 0 }), od, o.id, br);
        // several on one order: each its own size (an amount, or a % of the items), the last ones taking what's left
        let left = od; list.forEach((d: any, ix: number) => { const a = ix === list.length - 1 ? left : Math.min(left, d.type === "amt" ? +d.value || 0 : sub * (+d.value || 0) / 100); left -= a; add(L("Order discount"), d.name || L("Discount"), a, o.id, br); }); });
      const l = [...m.values()].sort((a, b) => b.amt - a.amt), T = sum(l, x => x.amt), n = R.filter(isSale).length;
      return { title: L("Discounts"), head: H([["Discount"], ["Kind"], ["Stores"], ["Times Used", "Orders it was given on", 1], ["Amount", "", 1], ["Share Of Discounts", "", 1], ["% Of Gross Sales", "Amount / item prices before discounts", 1]]),
        rows: l.map(x => [x.name, x.kind, [...x.br].join(", "), x.orders.size, money(x.amt), T ? (x.amt / T * 100).toFixed(1) + " %" : "—", G ? (x.amt / G * 100).toFixed(2) + " %" : "—"]),
        foot: [L("Total"), "", "", sum(l, x => x.orders.size), money(T), l.length ? "100.0 %" : "", G ? (T / G * 100).toFixed(2) + " %" : "—"],
        kpis: [[L("Discounts given"), money(T)], [L("Orders with a discount"), String(new Set(l.flatMap(x => [...x.orders])).size)], [L("Of all orders"), n ? (new Set(l.flatMap(x => [...x.orders])).size / n * 100).toFixed(1) + " %" : "—"], [L("Of gross sales"), G ? (T / G * 100).toFixed(2) + " %" : "—"]] }; }
    if (rk === "zreport") {
      // one column per store (and a total): the classic end-of-day summary for the dates picked
      const O = R, S = SH, brs = [...new Set([...O, ...S].map(o => o.branchId))].sort((a, b) => bName(a).localeCompare(bName(b)));
      const per = new Map<string, any>(agg("branch", "").map(x => [x.a, x])), cols = [...brs.map(b => bName(b)), ...(brs.length > 1 ? ["Total"] : [])];
      const of = (b: string) => b === "Total" ? [...per.values()].reduce((a, x) => { for (const k of Object.keys(x)) if (typeof x[k] === "number") a[k] = (a[k] || 0) + x[k]; return a; }, {} as any) : per.get(b) || {};
      const inB = (b: string, o: any) => b === "Total" || bName(o.branchId) === b;
      const line = (label: string, f: (b: string) => string | number) => [L(label), ...cols.map(f)];
      const head = (label: string) => [L(label).toUpperCase(), ...cols.map(() => "")];
      const pays = [...new Set(O.filter(o => isSale(o) || o.status === "refund").map(payOf))].sort((a, b) => String(a).localeCompare(String(b))), types = [...new Set(O.filter(isSale).map(typeOf))].sort((a, b) => a.localeCompare(b));
      const payAmt = (b: string, p: string) => O.filter(o => (isSale(o) || o.status === "refund") && payOf(o) === p && inB(b, o)).reduce((a, o) => a + (+o.total || 0), 0);
      const typ = (b: string, t: string) => O.filter(o => isSale(o) && typeOf(o) === t && inB(b, o));
      const sh = (b: string) => S.filter(x => inB(b, x)), shSum = (b: string, k: string) => sh(b).filter(x => x.closedAt && x[k] != null).reduce((a, x) => a + (+x[k] || 0), 0);
      const rows: (string | number)[][] = [
        head("Sales"), line("Orders", b => of(b).orders || 0), line("Guests", b => of(b).guests || 0), line("Gross Sales", b => money(of(b).gross || 0)), line("Discounts", b => money(-(of(b).disc || 0))),
        line("Returns", b => money(-(of(b).ret || 0))), line("Net Sales", b => money(of(b).net || 0)), line("Taxes", b => money(of(b).tax || 0)), line("Charges", b => money(of(b).charges || 0)),
        line("Net Sales With Tax", b => money(of(b).netTax || 0)), line("Average Order", b => money(of(b).avg || 0)),
        head("Voids"), line("Voided Items", b => fmt(of(b).voidQty || 0, "n")), line("Void Amount", b => money(of(b).void || 0)), line("Returned Items", b => fmt(of(b).retQty || 0, "n")),
        head("Payments"), ...pays.map(p => [p, ...cols.map(b => money(payAmt(b, p)))]), line("Total Payments", b => money(pays.reduce((a, p) => a + payAmt(b, p), 0))),
        head("Order Types"), ...types.map(ty => [ty, ...cols.map(b => { const l = typ(b, ty); return l.length + " · " + money(l.reduce((a, o) => a + (+o.total || 0), 0)); })]),
        head("Cash Drawer"), line("Shifts", b => sh(b).some(x => !x.closedAt) ? L("{n} ({open} open)", { n: sh(b).length, open: sh(b).filter(x => !x.closedAt).length }) : sh(b).length),
        line("Opening Cash", b => money(sh(b).reduce((a, x) => a + (+x.openingCash || 0), 0))), line("Expected Cash", b => money(shSum(b, "expectedCash"))),
        line("Counted Cash", b => sh(b).some(x => x.closedAt && x.countedCash == null) ? L("{amount} (some not counted)", { amount: money(shSum(b, "countedCash")) }) : money(shSum(b, "countedCash"))),
        line("Difference", b => money(shSum(b, "difference")))];
      const ends = closes.filter(c => brs.includes(c.branchId) && String(c.businessDate).slice(0, 10) >= from && String(c.businessDate).slice(0, 10) <= to);
      if (from === to) rows.push(head("Day"), line("Day Ended", b => { const c = ends.find(x => b !== "Total" && bName(x.branchId) === b); return c ? dtm(c.closedAt) + (c.closedBy ? " · " + c.closedBy : "") : b === "Total" ? "" : L("Not ended"); }));
      return { title: L("End Of Day (Z Report)") + (from === to ? " · " + D(dmy(from)) : " · " + D(dmy(from)) + " – " + D(dmy(to))), head: [[""], ...cols.map(c => [c === "Total" ? L("Total") : c, "", 1] as [string, string, number])], rows: O.length || S.length ? rows : [] }; }
    if (rk === "reservations") {
      // seated tables' sales: the first dine-in order on one of its tables opened from 15 minutes before to an hour after they sat down (each order counted once)
      const used = new Set<string>(), dine = R.filter(o => isSale(o) && o.type === "dinein").sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const sales = new Map<string, number>();
      RS.filter(x => x.status === "seated" && x.seatedAt && (x.tables || []).length).sort((a, b) => String(a.seatedAt).localeCompare(String(b.seatedAt))).forEach(x => { const t0 = +new Date(x.seatedAt);
        const o = dine.find(o => !used.has(o.id) && o.branchId === x.branchId && tblParts(o.table).some((t: string) => x.tables.includes(t)) && +new Date(o.createdAt) >= t0 - 15 * 60000 && +new Date(o.createdAt) <= t0 + 60 * 60000);
        if (o) { used.add(o.id); sales.set(x.id, (+o.total || 0) - (+o.tax || 0)); } });
      const rkey = (x: any) => { const d = bizDate(x.at, x.branchId);
        switch (rby) { case "branch": return bName(x.branchId); case "source": return RSRC[x.source] || (x.source ? cap(x.source) : "Back office"); case "dow": return DOW[new Date(d + "T12:00:00").getDay()];
          case "hour": return String(hourOf(x.at, tz)).padStart(2, "0") + ":00"; default: return d; } };
      const blank = () => ({ book: 0, seated: 0, ns: 0, canc: 0, walk: 0, wseat: 0, left: 0, wait: 0, guests: 0, party: 0, sales: 0, matched: 0 });
      const add = (y: any, x: any) => { if (isWalkin(x)) { y.walk++; if (x.status === "seated") { y.wseat++; y.wait += waitedMins(x); } if (x.status === "left") y.left++; }
        else { y.book++; y.party += +x.party || 0; if (x.status === "seated") y.seated++; if (x.status === "no_show") y.ns++; if (x.status === "cancelled") y.canc++; }
        if (x.status === "seated") { y.guests += +x.party || 0; if (sales.has(x.id)) { y.sales += sales.get(x.id)!; y.matched++; } } };
      const m = new Map<string, any>(), T = blank(); RS.forEach(x => { const k = rkey(x), y = m.get(k) || { k, ...blank() }; add(y, x); add(T, x); m.set(k, y); });
      const ord = rby === "dow" ? (k: string) => (DOW.indexOf(k) + 6) % 7 : null;
      const l = [...m.values()].sort((a, b) => ord ? ord(a.k) - ord(b.k) : rby === "branch" || rby === "source" ? b.book + b.walk - a.book - a.walk : String(a.k).localeCompare(String(b.k)));
      const pc = (a: number, b: number) => b ? (a / b * 100).toFixed(1) + " %" : "—", av = (a: number, b: number) => b ? (a / b).toFixed(1) : "—";
      const line = (y: any) => [y.book, y.seated, y.ns, y.canc, pc(y.ns, y.seated + y.ns), av(y.party, y.book), y.walk, y.wseat, y.left, y.wseat ? L("{n} min", { n: Math.round(y.wait / y.wseat) }) : "—", y.guests, money(y.sales)];
      const online = RS.filter(x => !isWalkin(x) && x.source === "online").length;
      return { title: L("Reservations & Walk-ins"), head: H([[RBY.find(b => b[0] === rby)?.[1] || "Day"], ["Bookings", "Every booking made for the time, whatever happened to it", 1], ["Seated", "", 1], ["No-shows", "", 1], ["Cancelled", "", 1],
          ["No-show Rate", "No-shows / (seated + no-shows)", 1], ["Avg. Party", "Guests per booking", 1], ["Walk-ins", "Added to the register's waitlist", 1], ["Walk-ins Seated", "", 1], ["Left", "Walk-ins who left before a table was free", 1],
          ["Avg. Wait", "From joining the waitlist to sitting down", 1], ["Guests Seated", "Bookings and walk-ins", 1], ["Sales From Seated Tables", "Net sales of the dine-in order opened on their table when they sat down", 1]]),
        rows: l.map(y => [rby === "day" ? D(dmy(y.k)) : rby === "hour" ? ampm(+y.k.slice(0, 2)) : rby === "source" && y.k === "Online" ? Lc("Online", "booking") : rby === "dow" || rby === "source" ? L(y.k) : y.k, ...line(y)]), foot: [L("Total"), ...line(T)],
        kpis: [[L("Bookings"), String(T.book)], [L("Seated"), String(T.seated)], [L("No-show rate"), pc(T.ns, T.seated + T.ns)], [L("Booked online"), pc(online, T.book)],
          [L("Walk-ins"), String(T.walk)], [L("Average wait"), T.wseat ? L("{n} min", { n: Math.round(T.wait / T.wseat) }) : "—"], [L("Guests seated"), String(T.guests)], [L("Sales from seated tables"), money(T.sales)]] }; }
    if (rk === "menu") { const l = agg("product", ""), Q = sum(l, x => x.qty) || 1;
      return { title: L("Menu Engineering"), head: H([["Item"], ["Category"], ["Quantity Sold", "", 1], ["Popularity %", "", 1], ["Net Sales", "", 1], ["Average Price", "", 1]]),
        rows: l.filter(x => x.qty > 0).map(x => { const p = products.find(y => y.name === x.a) || products.find(y => N(y) === x.a); return [x.a, p ? N(cats.find(c => c.id === p.categoryId)) || "—" : "—", fmt(x.qty, "n"), (x.qty / Q * 100).toFixed(2) + " %", money(x.net), money(x.qty ? x.net / x.qty : 0)]; }) }; }
    if (rk === "trend") { const days = [...new Set(R.filter(isSale).map(day))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)), brs = [...new Set(R.map(o => bName(o.branchId)))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));
      const v = (b: string, d: string) => R.filter(o => (isSale(o) || o.status === "refund") && bName(o.branchId) === b && day(o) === d).reduce((a, o) => a + (+o.total || 0) - (+o.tax || 0), 0);
      return { title: L("Stores Trend"), head: [[L("Business Date")], ...brs.map(b => [b, "", 1] as any), [L("Total"), "", 1]], rows: days.map(d => [D(dmy(d)), ...brs.map(b => money(v(b, d))), money(brs.reduce((a, b) => a + v(b, d), 0))]) }; }
    // speed of service (the kitchen view): minutes to accept, to prepare (accepted → done) and in all, orders over 45 minutes,
    // and incoming orders (call center, web) declined
    if (rk === "speed") { const m = new Map<string, any>(), mins = (a: string, b: string) => (+new Date(a) - +new Date(b)) / 60000, avg = (s: number, n: number) => n ? (s / n).toFixed(1) : "—";
      const all = { n: 0, acc: 0, na: 0, prep: 0, np: 0, done: 0, nd: 0, late: 0, dec: 0, inc: 0 };
      R.filter(o => isSale(o) || o.status === "declined").forEach(o => { const k = bName(o.branchId); const x = m.get(k) || { b: k, n: 0, acc: 0, na: 0, prep: 0, np: 0, done: 0, nd: 0, late: 0, dec: 0, inc: 0 };
        const add = (y: any) => { if (o.channel !== "pos") y.inc++; if (o.status === "declined") { y.dec++; return; } y.n++;
          if (o.acceptedAt) { y.acc += mins(o.acceptedAt, o.createdAt); y.na++; }
          if (o.doneAt) { const t = mins(o.doneAt, o.createdAt); y.done += t; y.nd++; if (t > 45) y.late++; y.prep += mins(o.doneAt, o.acceptedAt || o.createdAt); y.np++; } };
        add(x); add(all); m.set(k, x); });
      return { title: L("Speed Of Service"), kpis: [[L("Orders"), String(all.n)], [L("Minutes to accept"), avg(all.acc, all.na)], [L("Prep minutes"), avg(all.prep, all.np)], [L("Minutes to done"), avg(all.done, all.nd)],
          [L("Over 45 minutes"), String(all.late)], [L("Declined"), all.inc ? L("{n} of {total} incoming", { n: all.dec, total: all.inc }) : "0"]],
        head: H([["Store"], ["Orders", "", 1], ["Avg. Minutes to Accept", "", 1], ["Avg. Prep Minutes", "From accepted to done", 1], ["Avg. Minutes to Done", "", 1], ["Over 45 Minutes", "Orders that took more than 45 minutes from placing to done", 1], ["Declined", "Incoming orders (call center, web) declined", 1]]),
        rows: [...m.values()].map(x => [x.b, x.n, avg(x.acc, x.na), avg(x.prep, x.np), avg(x.done, x.nd), x.late, x.dec]) }; }
    if (rk === "employees") { const m = new Map<string, any>(); R.filter(o => isSale(o) || o.status === "refund").forEach(o => { const k = cashierOf(o); const x = m.get(k) || { e: k, br: new Set(), n: 0, net: 0, tot: 0, ret: 0, disc: 0 };
        x.br.add(bName(o.branchId)); if (o.status === "refund") x.ret += -(+o.total || 0); else { x.n++; x.disc += +o.discount || 0; } x.tot += +o.total || 0; x.net += (+o.total || 0) - (+o.tax || 0); m.set(k, x); });
      const l = [...m.values()].sort((a, b) => b.net - a.net), n = sum(l, x => x.n);
      return { title: L("Employee Sales"), head: H([["Employee"], ["Stores"], ["Orders", "", 1], ["Net Sales", "", 1], ["Net Sales With Tax", "", 1], ["Average Order", "", 1], ["Discounts", "", 1], ["Returns", "", 1]]),
        rows: l.map(x => [x.e, [...x.br].join(", "), x.n, money(x.net), money(x.tot), money(x.n ? x.net / x.n : 0), money(x.disc), money(x.ret)]),
        foot: [L("Total"), "", n, money(sum(l, x => x.net)), money(sum(l, x => x.tot)), money(n ? sum(l, x => x.net) / n : 0), money(sum(l, x => x.disc)), money(sum(l, x => x.ret))] }; }
    if (rk === "drivers") { const m = new Map<string, any>(); R.filter(o => o.type === "delivery" && o.driverName && isSale(o)).forEach(o => { const k = o.driverName; const x = m.get(k) || { d: k, n: 0, tot: 0, cash: 0, mins: 0, nm: 0, rd: 0, nrd: 0, ro: 0, nro: 0 };
        x.n++; x.tot += +o.total || 0; if (o.deliveredAt || o.driverStatus === "delivered") x.cash += +o.total || 0;
        if (o.pickedAt && o.deliveredAt) { x.mins += (+new Date(o.deliveredAt) - +new Date(o.pickedAt)) / 60000; x.nm++; } if (+o.ratingDriver) { x.rd += +o.ratingDriver; x.nrd++; } if (+o.ratingOrder) { x.ro += +o.ratingOrder; x.nro++; } m.set(k, x); });
      const l = [...m.values()].sort((a, b) => b.n - a.n), avg = (s: number, n: number) => n ? (s / n).toFixed(1) : "—";
      return { title: L("Driver Deliveries"), head: H([["Driver"], ["Deliveries", "", 1], ["Orders Total", "", 1], ["Collected In The App", "", 1], ["Avg. Minutes On The Way", "", 1], ["Driver Rating", "", 1], ["Order Rating", "", 1], ["Ratings", "", 1]]),
        rows: l.map(x => [x.d, x.n, money(x.tot), money(x.cash), avg(x.mins, x.nm), avg(x.rd, x.nrd), avg(x.ro, x.nro), x.nrd]),
        foot: [L("Total"), sum(l, x => x.n), money(sum(l, x => x.tot)), money(sum(l, x => x.cash)), avg(sum(l, x => x.mins), sum(l, x => x.nm)), avg(sum(l, x => x.rd), sum(l, x => x.nrd)), avg(sum(l, x => x.ro), sum(l, x => x.nro)), sum(l, x => x.nrd)] }; }
    return { title: L("Report"), head: [], rows: [] };
  };
  const B = useMemo(() => rows ? build(rows) : null, [rows, dim, group, rby, branches, closes, products, invItems, modOpts]); // eslint-disable-line react-hooks/exhaustive-deps
  const P = useMemo(() => rk === "sales" && prev ? build(prev).T : null, [prev, dim, group]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = tr(RPT_HUB[hubKey][1].find(x => x[0] === rk)?.[1] || "Report"), nDays = Math.round((+new Date(to + "T12:00:00") - +new Date(from + "T12:00:00")) / 864e5) + 1;
  const delta = (k?: string) => { if (!k || !P || !B?.T) return null;
    const a = +B.T[k] || 0, b = +P[k] || 0; if (!b) return a ? <TBadge variant="neutral">{tr("New")}</TBadge> : null;
    const pc = (a - b) / Math.abs(b) * 100, up = pc >= 0, good = k === "disc" ? !up : up;
    return <TBadge title={tr("Compared with the {n} days before", { n: nDays })} variant={Math.abs(pc) < .05 ? "neutral" : good ? "success" : "error"}>{Math.abs(pc) < .05 ? "0.0%" : (up ? "+" : "−") + Math.abs(pc).toFixed(1) + "%"}</TBadge>; };
  const strip = (v: any) => String(v ?? "");
  // the CSV is in English (headers and words), whatever the page's language: the file is read by other tools
  const exportCsv = () => { if (!rows) return; const X = build(rows, true); csv(`skwyd-${X.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${from}-to-${to}.csv`, [X.head.map(h => h[0]), ...X.rows.map(r => r.map(strip)), ...(X.foot ? [X.foot.map(strip)] : [])]); };
  const print = () => { if (!B) return; const w = window.open("", "_blank"); if (!w) return; const e = (x: any) => String(x ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    const ar = arPage();
    w.document.write(`<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><title>${e(B.title)}</title><style>body{font:12px Inter,system-ui,sans-serif;margin:24px;color:#1d2939}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #eaecf0;padding:6px 8px;text-align:start}.n{text-align:end}h2{margin:0 0 4px}</style><h2>${e(B.title)}</h2><p>${ltr(dmy(from))} – ${ltr(dmy(to))} · ${e(branch ? selList(branch).map(id => nm(branches.find(b => b.id === id))).filter(Boolean).join(", ") : brand ? selList(brand).map(id => nm(brands.find(b => b.id === id))).filter(Boolean).join(", ") + " · " + tr("All Stores") : tr("All Stores"))}</p>
      <table><thead><tr>${B.head.map(h => `<th class="${h[2] ? "n" : ""}">${e(h[0])}</th>`).join("")}</tr></thead><tbody>${B.rows.map(r => `<tr>${r.map((c, i) => `<td class="${B.head[i]?.[2] ? "n" : ""}">${e(c)}</td>`).join("")}</tr>`).join("")}${B.foot && B.rows.length ? `<tr>${B.foot.map((c, i) => `<td class="${B.head[i]?.[2] ? "n" : ""}"><b>${e(c)}</b></td>`).join("")}</tr>` : ""}</tbody></table><script>print()</script>`); w.document.close(); };
  return (
    <>
      <PageBreadcrumb pageTitle={rk === "sales" ? tr(DIMS.find(d => d[0] === dim)?.[1] || "") || name : name} />
      <Card className="mb-6 flex flex-col gap-3 p-4 xl:flex-row xl:items-center">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button type="button" variant="secondary" className="aspect-square p-2.5 self-start" aria-label={tr("Back")} onClick={back}><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" /></Button>
          {rk === "sales" && <SelectNative aria-label={tr("Report")} className="sm:w-52" value={dim} onChange={e => { setDim(e.target.value); if (group === e.target.value) setGroup(""); }}>{DIMS.map(([v, t]) => <option key={v} value={v}>{tr(t)}</option>)}</SelectNative>}
          {rk === "sales" && <SelectNative aria-label={tr("Group By")} className="sm:w-44" value={group} onChange={e => setGroup(e.target.value)}>{GROUPS.filter(g => g[0] !== dim).map(([v, t]) => <option key={v} value={v}>{tr("Group By: {name}", { name: tr(t) })}</option>)}</SelectNative>}
          {rk === "reservations" && <SelectNative aria-label={tr("By")} className="sm:w-44" value={rby} onChange={e => setRby(e.target.value)}>{RBY.map(([v, t]) => <option key={v} value={v}>{tr("By: {name}", { name: tr(t) })}</option>)}</SelectNative>}
          <FilterSelect multiple title={tr("Brand")} value={brand} onChange={v => { setBrand(v); setBranch(selList(branch).filter(id => inSel(v, branches.find(b => b.id === id)?.brandId)).join(",")); }} all={tr("All Brands")} options={brands.filter(live).map(b => ({ value: String(b.id), label: nm(b) }))} />
          <FilterSelect multiple title={tr("Store")} value={branch} onChange={v => setBranch(v)} all={tr("All Stores")} options={branches.filter(b => live(b) && b.active !== false && inSel(brand, b.brandId)).map(b => ({ value: String(b.id), label: nm(b) }))} />
          <div className="sm:w-60"><RangeInput from={from} to={to} onChange={(a, b) => { if (a) { setFrom(a); setTo(b || a); } }} /></div>
        </div>
        <div className="flex gap-3">{loading && <span className="self-center text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</span>}<Button type="button" variant="secondary" disabled={!B} onClick={exportCsv} className="gap-2"><RiDownload2Line className="size-5" />{tr("Export")}</Button><Button type="button" variant="secondary" disabled={!B} onClick={print}>{tr("Print")}</Button></div>
      </Card>
      {err ? <Callout variant="error" title={tr("Couldn't load the report")}>{err}</Callout>
        : !B ? <Card className="text-center text-sm text-gray-500 dark:text-gray-400">{tr("Loading report…")}</Card>
        : <>
          {B.kpis && B.rows.length > 0 && <div className="@container"><dl className="mb-6 grid grid-cols-2 gap-4 @2xl:grid-cols-3 @5xl:grid-cols-5">{B.kpis.map(([l, v, k]) => <Card key={l}>
            <div className="flex items-center justify-between gap-2"><dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{l}</dt>{delta(k)}</div><dd className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50"><span dir="ltr">{v}</span></dd></Card>)}</dl></div>}
          {B.series && B.rows.length > 0 && <Card className="mb-6 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{tr("Sales By Day")}</h3><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{B.series.labels[0]} – {B.series.labels[B.series.labels.length - 1]}{prev ? " · " + tr("compared with the {n} days before", { n: nDays }) : ""}</p>
            <AreaChart className="mt-4 h-64" data={B.series!.labels.map((l: string, i: number) => ({ day: l, [tr("Sales")]: B.series!.values[i] }))} index="day" categories={[tr("Sales")]} colors={["blue"]} valueFormatter={v => money(v)} showLegend={false} yAxisWidth={axisW(B.series!.values)} /></Card>}
          <div className="space-y-3">
            <div className="custom-scrollbar max-w-full overflow-x-auto">
              {!B.rows.length ? <EmptyState text={tr("No data to display")} />
                : <Table className="min-w-full"><TableHead><TableRow>{B.head.map(([l, tip, num]) => <TableHeaderCell key={l} title={tip || undefined} className={(num ? " text-end" : "")}>{l}{tip ? <span className="ms-1 text-gray-500 dark:text-gray-400">ⓘ</span> : null}</TableHeaderCell>)}</TableRow></TableHead>
                  <TableBody>{B.rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={"whitespace-nowrap" + (B.head[j]?.[2] ? " text-end" : j === 0 ? " font-medium text-gray-900 dark:text-gray-50" : "")}>{B.head[j]?.[2] ? <span dir="ltr">{c}</span> : c}</TableCell>)}</TableRow>)}</TableBody>
                  {B.foot && <TableFoot><TableRow>{B.foot.map((c, j) => <TableCell key={j} className={"whitespace-nowrap font-semibold text-gray-900 dark:text-gray-50" + (B.head[j]?.[2] ? " text-end" : "")}>{B.head[j]?.[2] ? <span dir="ltr">{c}</span> : c}</TableCell>)}</TableRow></TableFoot>}</Table>}
            </div>
          </div>
        </>}
    </>
  );
}
