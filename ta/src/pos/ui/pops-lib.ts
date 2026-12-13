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

// Order tags (Manage → Tags, type Order): picked on the register, saved on the order (settings "tags" on.order[orderId]).
export const tagDoc = (S: Data) => (S.settings.find(x => x.id === "tags") || {}) as any;

export const orderTags = (S: Data) => (tagDoc(S).list || []).filter((t: any) => t.type === "order" && !t.deleted) as { id: string; name: string; color?: string | null }[];
