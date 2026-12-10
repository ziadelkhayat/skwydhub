// The register's state: the device key, every collection (cached first, then from the server), live reloads,
// and who is signed in with their PIN.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { applyOp, client, COLLECTIONS, deviceOk, emptyData, fetchAll, forgetDevice, isNet, isTransient, listen, readCache, readDeviceKey, readOutbox, saveOutbox, send, tableOf, type Col, type Data, type DeviceKey, type Op, type Row } from "./db";

type Phase = "boot" | "activate" | "ready";
type Store = {
  phase: Phase; S: Data; device: Row | null; branch: Row | null; online: boolean;
  cashier: Row | null; setCashier: (u: Row | null) => void;
  sb: SupabaseClient | null; reload: () => void; restart: () => void;
  // a change made on the register: on screen at once, sent to the server in order (now, or when back online)
  write: (col: Col, id: string, data: Record<string, any>, op?: "set" | "update", deep?: boolean) => void;
  // failed: writes the server refused 3 times, kept (and on screen) until Retry sends them again
  pending: number; failed: number; retry: () => void;
};
const Ctx = createContext<Store>(null as any);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [base, setBase] = useState<Data>(emptyData);   // as the server (or the cache) has it
  const [box, setBox] = useState<{ outbox: Op[]; failed: Op[] }>({ outbox: [], failed: [] });
  const boxRef = useRef(box); boxRef.current = box;
  const S = useMemo(() => { if (!box.outbox.length && !box.failed.length) return base; const o: any = { ...base }; [...box.failed, ...box.outbox].forEach(op => { o[op.col] = applyOp(o[op.col] || [], op); }); return o as Data; }, [base, box]);
  const [online, setOnline] = useState(true);
  const [cashier, setCashier] = useState<Row | null>(null);
  const [dk, setDk] = useState<DeviceKey | null>(null);
  const [gen, setGen] = useState(0);
  const sb = useMemo(() => (dk ? client(dk) : null), [dk]);
  const timers = useRef<Record<string, any>>({});

  // 1. the device key on this tablet decides: activate, or open the register
  // each step on its own: a cache that can't be read still opens the register (the server sends it again)
  useEffect(() => { (async () => {
    let k: DeviceKey | null = null;
    try { k = await readDeviceKey(); } catch (e) { console.warn("device key", e); }
    if (!k) { setPhase("activate"); return; }
    try { setBase({ ...emptyData(), ...(await readCache()) }); } catch (e) { console.warn("cache", e); }
    try { const b = await readOutbox(); boxRef.current = b; setBox(b); } catch (e) { console.warn("outbox", e); }
    setDk(k);
  })(); }, [gen]);

  const load = (col: Col) => {
    if (!sb) return;
    clearTimeout(timers.current[col]);
    timers.current[col] = setTimeout(async () => {
      try { const rows = await fetchAll(sb, col); setOnline(true); setBase(s => ({ ...s, [col]: rows })); }
      catch (e) { if (isNet(e)) setOnline(false); else console.warn("load", col, e); }
    }, 150);
  };
  const reload = () => { COLLECTIONS.forEach(load); flush(); };

  // send the waiting writes in order. No connection or a server error (5xx): stop and try again later, nothing is lost.
  // A write the server refuses is tried 3 times, then set aside in "failed": still on screen, never thrown away, sent again with Retry.
  // Later writes to the same record wait with it in "failed", so they're sent in the same order.
  const busy = useRef(false);
  const put = (nb: { outbox: Op[]; failed: Op[] }) => { boxRef.current = nb; setBox(nb); saveOutbox(nb.outbox, nb.failed); };
  const flush = async () => {
    if (!sb || busy.current) return; busy.current = true;
    try {
      const touched = new Set<Col>();
      while (boxRef.current.outbox.length) {
        const op = boxRef.current.outbox[0], rest = () => boxRef.current.outbox.filter(o => o !== op);   // read again after the send: writes may have come in meanwhile
        if (boxRef.current.failed.some(f => f.col === op.col && f.id === op.id)) { put({ outbox: rest(), failed: [...boxRef.current.failed, op] }); continue; }
        try { await send(sb, op); touched.add(op.col); setOnline(true); put({ outbox: rest(), failed: boxRef.current.failed }); }
        catch (e: any) {
          if (isNet(e)) { setOnline(false); break; }
          if (isTransient(e)) { console.warn("sync later", op, e); break; }
          const tries = (op.tries || 0) + 1, bad = { ...op, tries, lastError: e?.message || String(e) };
          put(tries >= 3 ? { outbox: rest(), failed: [...boxRef.current.failed, bad] } : { outbox: boxRef.current.outbox.map(o => (o === op ? bad : o)), failed: boxRef.current.failed });
          console.warn("sync", op, e); if (tries < 3) break;
        }
      }
      touched.forEach(load);
    } finally { busy.current = false; }
  };
  const write = (col: Col, id: string, data: Record<string, any>, op: "set" | "update" = "update", deep = false) => {
    put({ outbox: [...boxRef.current.outbox, { col, op, id, data, ...(deep ? { deep } : {}) }], failed: boxRef.current.failed }); setTimeout(flush, 0);
  };
  // Retry: the set-aside writes go first again, in their order
  const retry = () => { if (!boxRef.current.failed.length) return; put({ outbox: [...boxRef.current.failed.map(({ tries, lastError, ...op }) => op), ...boxRef.current.outbox], failed: [] }); setTimeout(flush, 0); };

  // 2. a deactivated or deleted register goes back to the activation screen
  const check = async () => {
    if (!sb) return;
    const ok = await deviceOk(sb);
    if (ok === false) { await forgetDevice(); setDk(null); setBase(emptyData()); setCashier(null); setPhase("activate"); }
  };

  // 3. load everything, then listen to the database's bell; poll as a safety net and when the app comes back
  useEffect(() => {
    if (!sb || !dk) return;
    setPhase("ready"); reload(); check();
    let liveOk = false;
    const off = listen(sb, dk.topic, t => COLLECTIONS.forEach(c => { if (!t || tableOf(c) === t) load(c); }), ok => { if (ok && !liveOk) reload(); liveOk = ok; });
    const poll = setInterval(() => { if (!liveOk) reload(); else if (boxRef.current.outbox.length) flush(); }, 10000);
    const quiet = setInterval(reload, 120000), watch = setInterval(check, 20000);
    const sub = AppState.addEventListener("change", s => { if (s === "active") { reload(); check(); } });
    return () => { off(); clearInterval(poll); clearInterval(quiet); clearInterval(watch); sub.remove(); };
  }, [sb]);

  const device = dk ? S.devices.find(d => d.id === dk.deviceId) || null : null;
  const branch = device ? S.branches.find(b => b.id === device.branchId) || null : null;
  const value: Store = { phase, S, device, branch, online, cashier, setCashier, sb, reload, restart: () => setGen(g => g + 1), write, pending: box.outbox.length, failed: box.failed.length, retry };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
