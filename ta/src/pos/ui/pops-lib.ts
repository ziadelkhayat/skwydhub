"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// pops-lib.ts: helpers of Pops.tsx (kept apart so that file exports only components)
import type { Data } from "../lib/db";

// a saved discount that can't be combined (Marketing → Discounts, "Can Be Combined" off): picking it takes the others off,
// and the others are greyed out while it's picked; a new item discount replaces one already on the item
export const alone = (d: any) => !!d?.alone && !d.free;
export const soloAdd = <Z extends { set: any }>(l: Z[], z: Z): Z[] => (alone(z.set) ? [z] : [...l, z]);
export const soloBlocked = (picked: { set: any }[], id: string) => picked.some(y => alone(y.set) && y.set.id !== id);
export const forItems = (d: any) => d.qualification === "product" || d.qualification === "both";

export const forOrder = (d: any) => d.qualification !== "product";

// coupons (Marketing → Coupons): the code is checked on the server (skwyd_coupon_check: active, dates, uses, per customer), which
// gives its discount. A coupon's tile is that discount with the coupon on it (id "cpn:…", setId the discount's), so the order keeps
// the discount's link and the coupon; saving the order records the use (as on the POS tablets).
export type CouponCheck = (code: string) => Promise<{ ok: boolean; msg?: string; coupon?: { id: string; code: string; name?: string; type?: string }; discount?: any }>;
export const couponSet = (ds: any, c: { id: string; code: string; name?: string }) => ({ ...ds, id: "cpn:" + c.id, setId: ds.id, coupon: { id: c.id, code: c.code }, name: c.name || ds.name });
export const setIdOf = (d: any): string => d.setId || d.id;

// Order tags (Manage → Tags, type Order): picked on the register, saved on the order (settings "tags" on.order[orderId]).
export const tagDoc = (S: Data) => (S.settings.find(x => x.id === "tags") || {}) as any;

export const orderTags = (S: Data) => (tagDoc(S).list || []).filter((t: any) => t.type === "order" && !t.deleted) as { id: string; name: string; color?: string | null }[];

/** a loyalty reward as a discount tile: worked out like a saved discount (its % or amount, up to its cap); the sale keeps its id
 *  (loyaltyRewardOf → payment.loyalty.rewardId) and the server marks the reward used, or gives it back if the sale is voided */
export const loyaltySets = (rewards: any[]) => rewards.map(r => ({ id: "loy:" + r.id, name: "Loyalty reward", type: r.type === "pct" ? "pct" : "fixed", amount: +r.value || 0,
  maxDiscount: r.max == null ? null : +r.max, qualification: "order", loyalty: r.id }));
export const loyaltyRewardOf = (d: any): string | null => { const l = d ? (d.list?.length ? d.list : [d]) : []; const z = l.find((y: any) => String(y.setId || "").startsWith("loy:")); return z ? String(z.setId).slice(4) : null; };
