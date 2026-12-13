// Orders helpers shared by Orders, the order page, the customer page and the Call Center: labels, references,
// the business date and the Orders filters (kept out of Orders.tsx so that file only exports components).
import { useCol } from "@/lib/db";
import { fmtDate } from "@/lib/util";
import { bizDateOf, tzOf } from "../ui/date-lib";

export const ORD_ST: Record<string, string> = { review: "Call Center Review", draft: "Draft", pending: "Pending", active: "Active", closed: "Done", declined: "Declined", void: "Void", returned: "Returned", refund: "Refund", merged: "Merged" };
export const TYPE_LBL: Record<string, string> = { dinein: "In Store", pickup: "Pickup", takeaway: "Pickup", delivery: "Delivery", fast: "In Store", other: "Other" };
export const CHL: Record<string, string> = { pos: "POS", callcenter: "Call Center", online: "Web Ordering", web: "Web Ordering", marketplace: "Marketplace" };
export const cutOf = (v?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(v || ""); return m ? Math.min(719, (+m[1]) * 60 + (+m[2])) : 0; };
export const isoDay = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// business date = the store's business day when the order was closed (paid) — an order opened on the 28th and closed on the 3rd belongs to the 3rd;
// a return counts on the day it was made; orders not closed (open, draft, declined, void) have no business date yet (—).
// A store's day starts at its day start (or the company's day end); a store that ended its day early starts the next one then.
export function useBizDate() {
  const branches = useCol("branches") || [], sets = useCol("settings") || [], closes = useCol("day_closes") || [];
  return (o: any) => { if (o.status !== "closed" && o.status !== "refund") return "";
    const t = o.status === "closed" ? o.closedAt || o.createdAt : o.createdAt, bid = o.branchId, ms = +new Date(t);
    const cut = cutOf(branches.find(b => b.id === bid)?.settings?.dayStart || (sets.find(x => x.id === "company") as any)?.dayEnd);
    let d = bizDateOf(ms, tzOf(sets.find(x => x.id === "company")), cut);   // in the business's time zone, whatever the device's clock says
    for (let i = 0; i < 3 && bid; i++) { const c = closes.find(x => x.branchId === bid && String(x.businessDate).slice(0, 10) === d); if (c && +new Date(c.closedAt) <= ms) { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + 1); d = isoDay(x); } else break; }
    return d; };
}
export const bizDateTxt = (d: string) => d ? fmtDate(d + "T12:00:00") : "—";
export const camel = (r: any) => { const o: any = {}; for (const [k, v] of Object.entries(r)) o[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v; if (o.tableNo != null) o.table = o.tableNo; return o; };
export const invNo = (n: any) => n ? String(n).padStart(6, "0") : "";
// every order, return included, has its own reference; a return gets a check number and an order number in sequence like a done order (older returns kept RET-)
export const ordRef = (o: any) => o.status === "draft" && !o.no ? "Draft" : o.ref || (o.status === "refund" ? retNo(o) : o.no ? String(o.no) : o.invoiceNo ? invNo(o.invoiceNo) : "—");
export const retNo = (o: any) => "RET-" + String(o.returnNo || "…").padStart(6, "0");
export const chkNo = (o: any) => o.invoiceNo ? invNo(o.invoiceNo) : o.status === "refund" ? retNo(o) : "—";
// web ordering and the marketplace are sales channels; their orders always come from the API
export const srcOf = (o: any) => ["online", "web", "marketplace", "api"].includes(o.channel) || /^(web|website)$/i.test(o.source || "") ? "API" : o.source && o.source.toUpperCase() !== "POS" ? o.source : "";
export const tel = (p: string) => String(p || "").replace(/^\+961(\d{1,2})(\d{3})(\d{3})$/, "+961 $1 $2 $3");
export const SGRP: Record<string, string[]> = { draft: ["draft"], pending: ["pending", "review"], open: ["active"], closed: ["closed"], declined: ["declined"], voids: ["void"], returns: ["refund", "returned"], merged: ["merged"] };
// every Orders filter, its label and its choices (Orders and Call Center use the same list)
export function useOrderOpts() {
  const devices = useCol("devices") || [], sources = useCol("order_sources") || [], pms = useCol("payment_methods") || [];
  // every filter, its label and its choices (the side panel and the chips use the same list)
  return {
    status: ["Status", [["pending", "Pending"], ["open", "Active"], ["declined", "Declined"], ["closed", "Done"], ["returns", "Returned"], ["voids", "Void"], ["merged", "Merged"], ["draft", "Draft"]]],
    type: ["Order type", [["dinein", "In Store"], ["pickup", "Pick Up"], ["delivery", "Delivery"]]],
    ahead: ["Ahead", [["yes", "Yes"], ["no", "No"]]],
    source: ["Source", sources.filter(x => !x.deleted).map(x => [String(x.name), String(x.name)])],
    channel: ["Sales channel", Object.entries(CHL).filter(([k]) => k !== "web")],
    pay: ["Payment type", [...new Set([...pms.filter(x => !x.deleted).map(x => String(x.name)), "Cash", "Card", "Other"])].map(x => [x, x])],
    device: ["Device", devices.filter(x => !x.deleted).map(x => [String(x.id), String(x.name)])],
  } as Record<string, [string, [string, string][]]>;
}
const SGRP_ST = SGRP;
// the same filters, checked on orders already loaded (Call Center board)
export function matchF(o: any, F: Record<string, string>) {
  const has = (v: any, t?: string) => !String(t || "").trim() || String(v || "").toLowerCase().includes(String(t).trim().toLowerCase());
  const L = (k: string) => (F[k] ? F[k].split(",") : []), inL = (k: string, v: any) => !F[k] || L(k).includes(String(v ?? ""));
  if (!inL("source", o.source) || !inL("channel", o.channel) || !inL("device", o.deviceId)) return false;
  if (F.type && !L("type").includes(o.type === "takeaway" ? "pickup" : o.type)) return false;
  if (F.pay && !L("pay").some(p => p.toLowerCase() === String(o.payment?.method || "").toLowerCase())) return false;
  if (L("ahead").length === 1 && (F.ahead === "yes") !== !!o.scheduledAt) return false;
  if (F.status && !L("status").some(x => (SGRP_ST[x] || []).includes(o.status))) return false;
  if (String(F.num || "").trim() && String(o.no) !== String(F.num).trim()) return false;
  return has(o.ref, F.ref) && (has(o.customerName, F.cust) || has(o.phone, F.cust)) && has(o.receiptNotes, F.rnotes) && has(o.notes, F.knotes);
}
/** how many of the panel's filters are set (Brand and Store sit outside the panel) */
export const countF = (F: Record<string, string>, noDate?: boolean) => Object.keys(F).filter(k => String(F[k] || "").trim() && !["brand", "branch", "to", ...(noDate ? ["from"] : [])].includes(k)).length;

