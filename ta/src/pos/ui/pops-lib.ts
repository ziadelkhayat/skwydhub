"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// pops-lib.ts: helpers of Pops.tsx (kept apart so that file exports only components)
import type { Data } from "../lib/db";

export const forItems = (d: any) => d.qualification === "product" || d.qualification === "both";

export const forOrder = (d: any) => d.qualification !== "product";

// Order tags (Manage → Tags, type Order): picked on the register, saved on the order (settings "tags" on.order[orderId]).
export const tagDoc = (S: Data) => (S.settings.find(x => x.id === "tags") || {}) as any;

export const orderTags = (S: Data) => (tagDoc(S).list || []).filter((t: any) => t.type === "order" && !t.deleted) as { id: string; name: string; color?: string | null }[];
