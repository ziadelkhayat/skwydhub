// Marketing (promotions, discounts, coupons, loyalty): the rules of the old Marketing pages, and the small form pieces
// their dialogs share. Everything is saved in settings documents, as before: "discounts" { list } (saved whole, in the
// order the POS shows them), "promotions" and "coupons" { list } (saved entry by entry), "loyalty" (one document).
// The form pieces the marketing dialogs share are in ui/Form.tsx.
import type { Row } from "@/lib/db";
import { money } from "@/lib/util";
import { todayOf, tzOf } from "@/skwyd/ui/date-lib";

export const OT: [string, string][] = [["dinein", "In Store"], ["pickup", "Pickup"], ["delivery", "Delivery"]];
export const DAYS: [string, string][] = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]];
export const QUAL: [string, string][] = [["order", "Order"], ["product", "Item"], ["both", "Order & Item"]];
export const docOf = (sets: Row[] | null, id: string): any => (sets || []).find(x => x.id === id) || {};
/** today in the business's time zone (promotion and coupon dates are business dates) */
export const bizToday = (sets: Row[] | null) => todayOf(tzOf(docOf(sets, "company")));
export const discAmt = (d: any) => d.open ? (d.type === "fixed" ? "Open amount" : "Open %") : d.type === "fixed" ? money(+d.amount || 0) : (+d.amount || 0) + "%";
export const couponCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };
export const tagOpts = (sets: Row[] | null, type: string): [string, string][] => (docOf(sets, "tags").list || []).filter((t: any) => t.type === type && !t.deleted).map((t: any) => [t.id, String(t.name)]);
const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (d?: Date) => d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : "";
export const dateOf = (s?: string) => { if (!s) return undefined; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const fmtDay = (s?: string) => s ? dateOf(s)!.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

