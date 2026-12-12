"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// New orders and order edits from the web, API or call center: a Tremor banner over every screen (also the PIN screen),
// and the new-order sound looping until every one of them is accepted or declined.
import { RiNotification3Line } from "@remixicon/react";
import { Card } from "@/components/tremor/Card";
import { useEffect, useRef, useState } from "react";
import type { Data, Row } from "../lib/db";
import kv from "../lib/kv";
import { money, nextOrderNo, openShift, type Ctx } from "../lib/pos";
import { useStore } from "../lib/store";

const waiting = (S: Data, branchId: string) => S.orders.filter(o => o.branchId === branchId && !o.deleted && ((o.channel !== "pos" && o.status === "pending") || o.editRequest?.status === "pending"))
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
const ctxOf = (S: Data, device: Row): Ctx => ({ S, device, branch: S.branches.find(b => b.id === device.branchId) || null, otype: "dinein" });
const autoOn = (S: Data, device: Row) => { const ms = S.devices.filter(d => !d.deleted && d.branchId === device.branchId && d.settings?.master);
  return !!device.settings?.autoAccept && (!ms.length || ms.some(d => d.id === device.id)) && !!openShift(ctxOf(S, device)); };
const autoTakes = (S: Data, device: Row, o: Row) => o.status === "pending" && o.channel !== "pos" && o.channel !== "callcenter" && o.editRequest?.status !== "pending"
  && !(o.scheduledAt && +new Date(o.scheduledAt) - Date.now() > 3600000) && autoOn(S, device);
// always mounted (also under the PIN screen); the orders are taken one after the other, each with its own number
export function AutoAccept() {
  const { S, device, cashier, write } = useStore(), seen = useRef(new Set<string>()), busy = useRef(false), [tick, setTick] = useState(0);
  useEffect(() => { const h = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(h); }, []);   // a scheduled order's hour comes
  useEffect(() => {
    if (!device || busy.current) return;
    const l = S.orders.filter(o => o.branchId === device.branchId && !o.deleted && !seen.current.has(o.id) && autoTakes(S, device, o)); if (!l.length) return;
    busy.current = true;
    void (async () => { try { for (const o of l) { seen.current.add(o.id); const now = new Date().toISOString();
        write("orders", o.id, { status: "active", updatedAt: now, ...(o.acceptedAt ? {} : { acceptedAt: now }), handledBy: (cashier?.name || device.name) + " (auto)", ...(o.no ? {} : { no: await takeOrderNo(ctxOf(S, device)), deviceId: device.id }) }); } }
      finally { busy.current = false; setTick(n => n + 1); } })();   // orders that came in meanwhile are looked at again
  }, [S, device, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// the register listens for "open this order"; asked from the PIN screen, it waits until the register is up
let listener: ((o: Row) => void) | null = null, queued: Row | null = null;
export const onAlertOpen = (f: (o: Row) => void) => { listener = f; if (queued) { const q = queued; queued = null; setTimeout(() => f(q), 0); } return () => { if (listener === f) listener = null; }; };
const openIt = (o: Row) => { if (listener) listener(o); else queued = o; };

export function AlertBanner() {
  const { S, device, cashier } = useStore();
  const list = device ? waiting(S, device.branchId) : [], o = list[0];
  // the sound rings for every order the register won't accept by itself (auto accept off, not the master, till closed, scheduled for later…)
  const ring = !!device && list.some(z => !autoTakes(S, device, z));
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => { void (async () => {
    const mute = (await kv.getItem("skwyd_sound")) === "off";
    if (!audio.current) { audio.current = new Audio(import.meta.env.BASE_URL + "pos-files/new-order.wav"); audio.current.loop = true; }
    const a = audio.current;
    try { if (ring && !mute) { if (a.paused) { a.currentTime = 0; await a.play(); } } else a.pause(); } catch { /* the browser waits for a first tap before it plays sound */ }
  })(); }, [ring]);
  useEffect(() => () => audio.current?.pause(), []);
  if (!o || !ring) return null;
  const edit = o.editRequest?.status === "pending";
  const what = edit ? "Order edit" : "New " + (o.channel === "callcenter" ? "call center" : o.channel === "web" || o.channel === "online" ? "web" : "API") + " order";
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex justify-center">
      {/* the whole banner is the button: a tap opens Pickup & Delivery */}
      <Card asChild className="pointer-events-auto flex w-[660px] max-w-[94%] items-center gap-4 border-amber-300 p-4 text-left shadow-lg dark:border-amber-700"><button type="button" onClick={() => openIt(o)}>
        <span className="flex size-11 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"><RiNotification3Line className="size-6" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900 dark:text-gray-50">{what} · {o.type === "delivery" ? "Delivery" : "Pickup"}{list.length > 1 ? `  (+${list.length - 1} more)` : ""}</p>
          <p className="truncate text-sm text-gray-500">{[o.customerName, (o.items || []).length + " items", money(S, o.total)].filter(Boolean).join(" · ")}</p>
        </div>
        {!cashier ? <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">Sign in to accept</span> : null}
      </button></Card>
    </div>);
}
