// The register's state: the device key, every collection (cached first, then from the server), live reloads,
// and who is signed in with their PIN.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { applyOp, cacheRows, client, COLLECTIONS, deviceOk, emptyData, fetchAll, forgetDevice, isNet, isTransient, listen, readCache, readDeviceKey, readOutbox, saveOutbox, send, tableOf, type Col, type Data, type DeviceKey, type Op, type Row } from "./db";

type Phase = "boot" | "activate" | "ready";
type Store = {
  phase: Phase; S: Data; device: Row | null; branch: Row | null; online: boolean;
  cashier: Row | null; setCashier: (u: Row | null) => void;
  sb: SupabaseClient | null; reload: () => void; restart: () => void;
  // a change made on the register: on screen at once, sent to the server in order (now, or when back online)
  write: (col: Col, id: string, data: Record<string, any>, op?: "set" | "update" | "delete", deep?: boolean) => void;
  // failed: writes the server refused 3 times, kept (and on screen) until Retry sends them again
  pending: number; failed: number; retry: () => void;
  fresh: boolean;   // the orders and registers have come from the server since the app opened (not only the copy kept on the tablet)
};
const Ctx = createContext<Store>(null as any);
export const useStore = () => useContext(Ctx);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [base, setBase] = useState<Data>(emptyData);   // as the server (or the cache) has it
  // outbox: waiting to be sent; failed: refused by the server (kept, shown, sent again with Retry);
  // sent: already sent, still shown until a reload that started after the send brings the server's copy (mark: when it was sent)
  type Box = { outbox: Op[]; failed: Op[]; sent: { op: Op; mark: number }[] };
  const [box, setBox] = useState<Box>({ outbox: [], failed: [], sent: [] });
  const boxRef = useRef(box); boxRef.current = box;
  // laid over in the order they were made: a record's sent writes are older than its refused ones (later writes to it wait in failed)
  const S = useMemo(() => { const ops = [...box.sent.map(z => z.op), ...box.failed, ...box.outbox]; if (!ops.length) return base;
    const o: any = { ...base }; ops.forEach(op => { o[op.col] = applyOp(o[op.col] || [], op); }); return o as Data; }, [base, box]);
  const [online, setOnline] = useState(true);
  const [cashier, setCashier] = useState<Row | null>(null);
  const [dk, setDk] = useState<DeviceKey | null>(null);
  const [gen, setGen] = useState(0);
  const sb = useMemo(() => (dk ? client(dk) : null), [dk]);
  const timers = useRef<Record<string, any>>({});
  const [fresh, setFresh] = useState<Record<string, boolean>>({});   // collections loaded from the server since the app opened

  // 1. the device key on this tablet decides: activate, or open the register
  // each step on its own: a cache that can't be read still opens the register (the server sends it again)
  useEffect(() => { (async () => {
    let k: DeviceKey | null = null;
    try { k = await readDeviceKey(); } catch (e) { console.warn("device key", e); }
    if (!k) { setPhase("activate"); return; }
    setFresh({});
    try { setBase({ ...emptyData(), ...(await readCache()) }); } catch (e) { console.warn("cache", e); setBase(emptyData()); }
    try { const b = { ...(await readOutbox()), sent: [] }; boxRef.current = b; setBox(b); } catch (e) { console.warn("outbox", e); }
    setDk(k);
  })(); }, [gen]);

  // every load and every send takes the next number: an answer older than the one shown is dropped, and a sent write stays on screen until a load started after it
  const seq = useRef(0), shown = useRef<Record<string, number>>({});
  const load = (col: Col) => {
    if (!sb) return;
    clearTimeout(timers.current[col]);
    timers.current[col] = setTimeout(async () => {
      const n = ++seq.current;
      try { const rows = await fetchAll(sb, col); setOnline(true);
        if (n < (shown.current[col] || 0)) return; shown.current[col] = n;
        setBase(s => ({ ...s, [col]: rows })); cacheRows(col, rows); setFresh(f => (f[col] ? f : { ...f, [col]: true }));
        const nb = { ...boxRef.current, sent: boxRef.current.sent.filter(z => z.op.col !== col || z.mark > n) }; boxRef.current = nb; setBox(nb); }
      catch (e) { if (isNet(e)) setOnline(false); else console.warn("load", col, e); }
    }, 150);
  };
  const reload = () => { COLLECTIONS.forEach(load); flush(); };

  // send the waiting writes in order. No connection or a server error (5xx): stop and try again later, nothing is lost.
  // A write the server refuses is tried 3 times, then set aside in "failed": still on screen, never thrown away, sent again with Retry.
  // Later writes to the same record wait with it in "failed", so they're sent in the same order.
  const busy = useRef(false);
  const put = (nb: Box) => { boxRef.current = nb; setBox(nb); saveOutbox(nb.outbox, nb.failed); };
  const flush = async () => {
    if (!sb || busy.current) return; busy.current = true;
    try {
      const touched = new Set<Col>();
      while (boxRef.current.outbox.length) {
        const op = boxRef.current.outbox[0], rest = () => boxRef.current.outbox.filter(o => o !== op);   // read again after the send: writes may have come in meanwhile
        if (boxRef.current.failed.some(f => f.col === op.col && f.id === op.id)) { put({ ...boxRef.current, outbox: rest(), failed: [...boxRef.current.failed, op] }); continue; }
        try { await send(sb, op); touched.add(op.col); setOnline(true); put({ ...boxRef.current, outbox: rest(), sent: [...boxRef.current.sent, { op, mark: ++seq.current }] }); }
        catch (e: any) {
          if (isNet(e)) { setOnline(false); break; }
          if (isTransient(e)) { console.warn("sync later", op, e); break; }
          const tries = (op.tries || 0) + 1, bad = { ...op, tries, lastError: e?.message || String(e) };
          put(tries >= 3 ? { ...boxRef.current, outbox: rest(), failed: [...boxRef.current.failed, bad] } : { ...boxRef.current, outbox: boxRef.current.outbox.map(o => (o === op ? bad : o)) });
          console.warn("sync", op, e); if (tries < 3) break;
        }
      }
      touched.forEach(load);
    } finally { busy.current = false; }
  };
  const write = (col: Col, id: string, data: Record<string, any>, op: "set" | "update" | "delete" = "update", deep = false) => {
    put({ ...boxRef.current, outbox: [...boxRef.current.outbox, { col, op, id, data, ...(deep ? { deep } : {}) }] }); setTimeout(flush, 0);
  };
  // Retry: the set-aside writes go first again, in their order (they are older than the ones waiting), counted from zero again
  // (not while a write is on its way: the line would change under it)
  const retry = () => { if (busy.current) { setTimeout(retry, 300); return; } const b = boxRef.current; put({ ...b, outbox: [...b.failed, ...b.outbox].map(({ tries: _t, lastError: _e, ...op }) => op), failed: [] }); setTimeout(flush, 0); };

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
  const value: Store = { phase, S, device, branch, online, cashier, setCashier, sb, reload, restart: () => setGen(g => g + 1), write, pending: box.outbox.length, failed: box.failed.length, retry, fresh: !!(fresh.orders && fresh.devices) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
