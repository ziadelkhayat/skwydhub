"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// New orders and order edits from the web, API or call center: a Tremor Toast over every screen (also the PIN screen),
// and the new-order sound looping until every one of them is accepted or declined.
import { toast, useToast } from "@/components/tremor/lib/useToast";
import { useEffect, useRef, useState } from "react";
import { t as tr } from "@/lib/i18n";
import kv from "../lib/kv";
import { money } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { note } from "./notify";
import { autoTakes, ctxOf, openIt, takeOrderNo, waiting } from "./alert-lib";

// always mounted (also under the PIN screen); the orders are taken one after the other, each with its own number
export function AutoAccept() {
  const { S, device, cashier, write, fresh } = useStore(), seen = useRef(new Set<string>()), busy = useRef(false), [tick, setTick] = useState(0);
  useEffect(() => { const h = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(h); }, []);   // a scheduled order's hour comes
  useEffect(() => {
    if (!device || !fresh || busy.current) return;   // not on the copy kept on the tablet: another register may have taken these orders meanwhile
    const l = S.orders.filter(o => o.branchId === device.branchId && !o.deleted && !seen.current.has(o.id) && autoTakes(S, device, o)); if (!l.length) return;
    busy.current = true;
    void (async () => { try { for (const o of l) { seen.current.add(o.id); const now = new Date().toISOString();
        write("orders", o.id, { status: "active", updatedAt: now, ...(o.acceptedAt ? {} : { acceptedAt: now }), handledBy: (cashier?.name || device.name) + " (auto)", ...(o.no ? {} : { no: await takeOrderNo(ctxOf(S, device)), deviceId: device.id }) }); note(o.channel === "web" || o.channel === "online" ? tr("New web order accepted automatically") : tr("New API order accepted automatically")); } }
      finally { busy.current = false; setTick(n => n + 1); } })();   // orders that came in meanwhile are looked at again
  }, [S, device, tick, fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function AlertBanner() {
  const { S, device, cashier } = useStore();
  const list = device ? waiting(S, device.branchId) : [], o = list[0];
  // the sound rings for every order the register won't accept by itself (auto accept off, not the master, till closed, scheduled for later…)
  const ring = !!device && list.some(z => !autoTakes(S, device, z));
  const audio = useRef<HTMLAudioElement | null>(null), ringRef = useRef(ring); ringRef.current = ring;
  // looked at again when Sound On / Off is changed (a ring already playing stops at once), and on a tap while it should ring but the
  // browser hasn't let it play yet (it waits for a first tap)
  const [bump, setBump] = useState(0);
  useEffect(() => { const h = () => setBump(n => n + 1), tap = () => { if (ringRef.current && audio.current?.paused) h(); };
    window.addEventListener("skwyd-sound", h); document.addEventListener("pointerdown", tap, { passive: true });
    return () => { window.removeEventListener("skwyd-sound", h); document.removeEventListener("pointerdown", tap); }; }, []);
  useEffect(() => { void (async () => {
    const mute = (await kv.getItem("skwyd_sound")) === "off";
    if (!audio.current) { audio.current = new Audio(import.meta.env.BASE_URL + "pos-files/new-order.wav"); audio.current.loop = true; }
    const a = audio.current;
    try { if (ring && !mute) { if (a.paused) { a.currentTime = 0; await a.play(); } } else a.pause(); } catch { /* the browser waits for a first tap before it plays sound */ }
  })(); }, [ring, bump]);
  useEffect(() => () => audio.current?.pause(), []);
  const edit = o?.editRequest?.status === "pending" && o.status !== "pending";
  const what = !o ? "" : (edit ? tr("Order edit") : o.channel === "callcenter" ? tr("New call center order") : o.channel === "web" || o.channel === "online" ? tr("New web order") : tr("New API order")) + " · " + (o.type === "delivery" ? tr("Delivery") : tr("Pickup")) + (list.length > 1 ? " " + tr("(+{n} more)", { n: list.length - 1 }) : "");
  const nItems = (o?.items || []).length;
  const desc = !o ? "" : [o.customerName, nItems === 1 ? tr("1 item") : tr("{n} items", { n: nItems }), money(S, o.total)].filter(Boolean).join(" · ") + (!cashier ? " · " + tr("Sign in to accept") : "");
  // a Tremor Toast that stays until the orders are taken: Open opens Pickup & Delivery. The Toaster shows one toast at a time, so after another
  // message it comes back; closed with Close, it comes back when another order comes in (the sound keeps ringing while orders wait)
  const { toasts } = useToast(), mine = useRef<{ id: string; key: string } | null>(null), closedKey = useRef(""), openRef = useRef(() => {}); openRef.current = () => { if (o) openIt(o); };
  const key = o ? list.map(z => z.id).join(",") : "";
  // a tick later: the Toaster listens again only after this render's effects (its useToast re-subscribes on every change)
  useEffect(() => { const h = setTimeout(() => {
    const t = mine.current && toasts.find(z => z.id === mine.current!.id);
    if (!ring || !o) { if (t?.open) t.onOpenChange?.(false); mine.current = null; closedKey.current = ""; return; }
    if (t && t.open === false && mine.current!.key === key) { closedKey.current = key; return; }   // closed by staff (still in the list, shut)
    if (closedKey.current && closedKey.current === key) return;
    const props = { title: what, description: desc, variant: "warning" as const, duration: Infinity, action: { label: tr("Open"), altText: tr("Open the order"), onClick: () => openRef.current() } };
    if (t?.open) { if (t.title !== what || t.description !== desc) mine.current = { id: toast({ ...props, id: t.id }).id, key }; else mine.current = { id: t.id, key }; return; }
    if (toasts.some(z => z.open !== false)) return;   // another message is showing: after it
    mine.current = { id: toast(props).id, key }; closedKey.current = "";
  }); return () => clearTimeout(h); }, [ring, key, what, desc, toasts]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
