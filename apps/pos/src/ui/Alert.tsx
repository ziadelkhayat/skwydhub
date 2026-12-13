// New orders and order edits from the web, API or call center: a banner over every screen (also the PIN screen),
// and the new-order sound looping until every one of them is accepted or declined.
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useAudioPlayer } from "expo-audio";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Data, Row } from "../lib/db";
import { money, nextOrderNo, openShift, type Ctx } from "../lib/pos";
import { useStore } from "../lib/store";
import { C, R, useThemeTick } from "../lib/theme";
import { Icon } from "./Icon";
import { Btn, T } from "./kit";
import { note } from "./Bubble";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export const waiting = (S: Data, branchId: string) => S.orders.filter(o => o.branchId === branchId && !o.deleted && ((o.channel !== "pos" && o.status === "pending") || o.editRequest?.status === "pending"))
  .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
export const pendingCount = (S: Data, branchId: string) => waiting(S, branchId).length;

// the store's next call number; the last one is kept on the tablet so the sequence carries on offline.
// One at a time (the register and auto accept share it), so two orders never get the same number
let noQ: Promise<unknown> = Promise.resolve();
export const takeOrderNo = (x: Ctx): Promise<string> => { const r = noQ.then(async () => { const k = "skwydNo_" + x.device.branchId; let last = null; try { last = JSON.parse((await AsyncStorage.getItem(k)) || "null"); } catch {}
  const n = nextOrderNo(x, last); await AsyncStorage.setItem(k, JSON.stringify({ since: n.since, n: n.n })).catch(() => {}); return n.no; }); noQ = r.catch(() => {}); return r; };

// auto accept (Device settings): the master register takes web and API orders by itself, with the till open; a scheduled one waits until an hour before its time
export const ctxOf = (S: Data, device: Row): Ctx => ({ S, device, branch: S.branches.find(b => b.id === device.branchId) || null, otype: "dinein" });
const autoOn = (S: Data, device: Row) => { const ms = S.devices.filter(d => !d.deleted && d.branchId === device.branchId && d.settings?.master);
  return !!device.settings?.autoAccept && (!ms.length || ms.some(d => d.id === device.id)) && !!openShift(ctxOf(S, device)); };
export const autoTakes = (S: Data, device: Row, o: Row) => o.status === "pending" && o.channel !== "pos" && o.channel !== "callcenter" && o.editRequest?.status !== "pending"
  && !(o.scheduledAt && +new Date(o.scheduledAt) - Date.now() > 3600000) && autoOn(S, device);

// always mounted (also under the PIN screen); the orders are taken one after the other, each with its own number
export function AutoAccept() {
  const { S, device, cashier, write, fresh } = useStore(), seen = useRef(new Set<string>()), busy = useRef(false), [tick, setTick] = useState(0);
  useEffect(() => { const h = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(h); }, []);   // a scheduled order's hour comes
  useEffect(() => {
    if (!device || !fresh || busy.current) return;   // not on the copy kept on the tablet: another register may have taken these orders meanwhile
    const l = S.orders.filter(o => o.branchId === device.branchId && !o.deleted && !seen.current.has(o.id) && autoTakes(S, device, o)); if (!l.length) return;
    busy.current = true;
    (async () => { try { for (const o of l) { seen.current.add(o.id); const now = new Date().toISOString();
        write("orders", o.id, { status: "active", updatedAt: now, ...(o.acceptedAt ? {} : { acceptedAt: now }), handledBy: (cashier?.name || device.name) + " (auto)", ...(o.no ? {} : { no: await takeOrderNo(ctxOf(S, device)), deviceId: device.id }) });
        note("New " + (o.channel === "web" || o.channel === "online" ? "web" : "API") + " order accepted automatically"); } }   // shown on the register (the PIN screen draws no message)
      finally { busy.current = false; setTick(n => n + 1); } })();   // orders that came in meanwhile are looked at again
  }, [S, device, tick, fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// the register listens for "open this order"; asked from the PIN screen, it waits until the register is up
let listener: ((o: Row) => void) | null = null, queued: Row | null = null;
export const onAlertOpen = (f: (o: Row) => void) => { listener = f; if (queued) { const q = queued; queued = null; setTimeout(() => f(q), 0); } return () => { if (listener === f) listener = null; }; };
const openIt = (o: Row) => { if (listener) listener(o); else queued = o; };

// Functions → Sound On / Off: kept on the tablet and shared, so turning it off also stops a ring already playing
let sound = true, loaded = false; const subs = new Set<(v: boolean) => void>();
const tell = (v: boolean) => { sound = v; subs.forEach(f => f(v)); };
export const setSound = (v: boolean) => { tell(v); AsyncStorage.setItem("skwyd_sound", v ? "on" : "off").catch(() => {}); };
export function useSound() {
  const [v, setV] = useState(sound);
  useEffect(() => { subs.add(setV); setV(sound);
    if (!loaded) { loaded = true; AsyncStorage.getItem("skwyd_sound").then(x => tell(x !== "off")).catch(() => {}); }
    return () => { subs.delete(setV); }; }, []);
  return v;
}

export function AlertBanner() {
  const { S, device, cashier } = useStore();
  const list = device ? waiting(S, device.branchId) : [], o = list[0];
  // the sound rings for every order the register won't accept by itself (auto accept off, not the master, till closed, scheduled for later…)
  const ring = !!device && list.some(z => !autoTakes(S, device, z));
  const player = useAudioPlayer(require("../../assets/new-order.wav")), on = useRef(false), snd = useSound();
  useEffect(() => {
    try { player.loop = true; if (ring && snd && !on.current) { player.seekTo(0); player.play(); on.current = true; } else if ((!ring || !snd) && on.current) { player.pause(); on.current = false; } } catch {}
  }, [ring, snd]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = useSafeAreaInsets().top;
  useThemeTick();
  if (!o || !ring) return null;
  const edit = o.editRequest?.status === "pending" && o.status !== "pending";
  const what = edit ? "Order edit" : "New " + (o.channel === "callcenter" ? "call center" : o.channel === "web" || o.channel === "online" ? "web" : "API") + " order";
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: top + 8, left: 0, right: 0, alignItems: "center", zIndex: 60 }}>
      <View style={{ width: 660, maxWidth: "94%", flexDirection: "row", alignItems: "center", gap: 14, padding: 14, backgroundColor: C.card, borderRadius: 6, borderWidth: 1, borderColor: C.amberLine,
        shadowColor: "#000000", shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 14 }}>
        <View style={{ width: 46, height: 46, borderRadius: R.lg, backgroundColor: C.amberBg, alignItems: "center", justifyContent: "center" }}><Icon name="bell" size={24} color={C.amber} /></View>
        <View style={{ flex: 1 }}>
          <T w="s" size={16}>{what} · {o.type === "delivery" ? "Delivery" : "Pickup"}{list.length > 1 ? `  (+${list.length - 1} more)` : ""}</T>
          <T size={13} color={C.mut} numberOfLines={1}>{[o.customerName, (o.items || []).length + " items", money(S, o.total)].filter(Boolean).join(" · ")}</T>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="sound" size={18} color={C.amber} /><T w="s" size={12.5} color={C.amber}>Ringing</T></View>
        <Btn kind="primary" height={42} label={cashier ? "Open" : "Sign In to Accept"} onPress={() => openIt(o)} />
      </View>
    </View>
  );
}
