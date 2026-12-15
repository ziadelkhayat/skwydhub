"use no memo"; // as the rest of the POS: runs without the React Compiler
// Customer display (a device of type Display, Manage → Devices): it shows a register's cart, totals and the thank-you screen as the cashier works.
// The register sends what's on screen over a realtime channel; nothing is saved. The display picks the register it follows
// (device settings cdsFor) and keeps its own random key (cdsKey) that names the channel: only devices of the same business can read it.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef } from "react";
import type { Data, Row } from "./db";

export type CdsLine = { n: string; q: number; a: number; m?: string };
export type CdsState = { st: "idle" | "cart" | "pay" | "done"; lines: CdsLine[]; sub: number; disc: number; discName?: string; charges: { n: string; a: number }[]; tax: number; taxIn?: number; total: number;
  change?: number; name?: string; brandId?: string; at: number; from?: string };   // from: the register that sent it
export const cdsTopic = (key: string) => "skwyd-cds-" + key;
export const newCdsKey = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
/** the displays following this register */
export const displaysOf = (S: Data, deviceId: string) => S.devices.filter(d => !d.deleted && d.type === "display" && d.settings?.cdsFor === deviceId && /^[0-9a-f]{32}$/.test(String(d.settings?.cdsKey || "")));
/** registers a display can follow: the store's POS and Sub POS that can send to it. A register on this web POS marks its device
 *  (settings.cds) the first time it opens; the tablet POS app has no customer display, so its registers aren't offered */
export const registersAt = (S: Data, branchId: string) => S.devices.filter(d => !d.deleted && (d.type === "cashier" || d.type === "sub_cashier" || !d.type) && d.branchId === branchId && d.settings?.cds === true);

/** the register's side: sends the state to each display following it when it changes (and every few seconds, for a display that just opened) */
export function useCdsSend(sb: SupabaseClient | null, S: Data, device: Row | null, state: CdsState) {
  const keys = device ? displaysOf(S, device.id).map(d => String(d.settings.cdsKey)).sort().join(",") : "";
  const chans = useRef<any[]>([]), last = useRef(state);
  const body = JSON.stringify({ ...state, at: 0 });
  last.current = state;
  useEffect(() => {
    if (!sb || !keys) return;
    chans.current = keys.split(",").map(k => sb.channel(cdsTopic(k), { config: { broadcast: { self: false, ack: false } } }).subscribe());
    const beat = setInterval(() => send(), 4000);
    return () => { clearInterval(beat); chans.current.forEach(c => { void sb.removeChannel(c); }); chans.current = []; };
  }, [sb, keys]);   // eslint-disable-line react-hooks/exhaustive-deps -- one channel per display; send reads the latest state from the ref
  const send = () => { const p = { ...last.current, at: Date.now(), from: device?.id }; chans.current.forEach(c => { void c.send({ type: "broadcast", event: "cds", payload: p }); }); };
  useEffect(() => { if (!keys) return; const h = setTimeout(send, 80); return () => clearTimeout(h); }, [body, keys]);   // eslint-disable-line react-hooks/exhaustive-deps -- sent when what's shown changes
}
