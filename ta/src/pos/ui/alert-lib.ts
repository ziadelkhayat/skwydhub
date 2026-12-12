"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// alert-lib.ts: helpers of Alert.tsx (kept apart so that file exports only components)
import type { Data, Row } from "../lib/db";
import kv from "../lib/kv";
import { nextOrderNo, openShift, type Ctx } from "../lib/pos";

export const waiting = (S: Data, branchId: string) => S.orders.filter(o => o.branchId === branchId && !o.deleted && ((o.channel !== "pos" && o.status === "pending") || o.editRequest?.status === "pending"))
  .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

export const pendingCount = (S: Data, branchId: string) => waiting(S, branchId).length;

// the store's next call number; the last one is kept on the tablet so the sequence carries on offline.
// One at a time (the register and auto accept share it), so two orders never get the same number
let noQ: Promise<unknown> = Promise.resolve();

export const takeOrderNo = (x: Ctx): Promise<string> => { const r = noQ.then(async () => {
  const k = "skwydNo_" + x.device.branchId; let last = null; try { last = JSON.parse((await kv.getItem(k)) || "null"); } catch { /* none yet */ }
  const n = nextOrderNo(x, last); await kv.setItem(k, JSON.stringify({ since: n.since, n: n.n })).catch(() => {}); return n.no; });
  noQ = r.catch(() => {}); return r; };

// auto accept (Device settings): the master register takes web and API orders by itself, with the till open; a scheduled one waits until an hour before its time
export const ctxOf = (S: Data, device: Row): Ctx => ({ S, device, branch: S.branches.find(b => b.id === device.branchId) || null, otype: "dinein" });

export const autoOn = (S: Data, device: Row) => { const ms = S.devices.filter(d => !d.deleted && d.branchId === device.branchId && d.settings?.master);
  return !!device.settings?.autoAccept && (!ms.length || ms.some(d => d.id === device.id)) && !!openShift(ctxOf(S, device)); };

export const autoTakes = (S: Data, device: Row, o: Row) => o.status === "pending" && o.channel !== "pos" && o.channel !== "callcenter" && o.editRequest?.status !== "pending"
  && !(o.scheduledAt && +new Date(o.scheduledAt) - Date.now() > 3600000) && autoOn(S, device);

// the register listens for "open this order"; asked from the PIN screen, it waits until the register is up
let listener: ((o: Row) => void) | null = null, queued: Row | null = null;

export const onAlertOpen = (f: (o: Row) => void) => { listener = f; if (queued) { const q = queued; queued = null; setTimeout(() => f(q), 0); } return () => { if (listener === f) listener = null; }; };

export const openIt = (o: Row) => { if (listener) listener(o); else queued = o; };
