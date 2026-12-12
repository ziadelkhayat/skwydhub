"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The register's state: the device key, every collection (cached first, then from the server), live reloads,
// and who is signed in with their PIN.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { applyOp, cacheRows, client, COLLECTIONS, deviceOk, emptyData, fetchAll, forgetDevice, isNet, listen, readCache, readDeviceKey, readOutbox, saveOutbox, send, tableOf, transient, type Col, type Data, type DeviceKey, type Op, type Row } from "./db";

type Phase = "boot" | "activate" | "ready";
type Store = {
  phase: Phase; S: Data; device: Row | null; branch: Row | null; online: boolean;
  cashier: Row | null; setCashier: (u: Row | null) => void;
  sb: SupabaseClient | null; reload: () => void; restart: () => void;
  // a change made on the register: on screen at once, sent to the server in order (now, or when back online)
  write: (col: Col, id: string, data: Record<string, any>, op?: "set" | "update" | "delete") => void;
  pending: number; failed: number;
  retry: () => void;   // the writes the server refused are sent again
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
  const S = useMemo(() => { const ops = [...box.failed, ...box.sent.map(s => s.op), ...box.outbox]; if (!ops.length) return base;
    const o: any = { ...base }; ops.forEach(op => { o[op.col] = applyOp(o[op.col] || [], op); }); return o as Data; }, [base, box]);
  const [online, setOnline] = useState(true);
  const [cashier, setCashier] = useState<Row | null>(null);
  const [dk, setDk] = useState<DeviceKey | null>(null);
  const [gen, setGen] = useState(0);
  const sb = useMemo(() => (dk ? client(dk) : null), [dk]);
  const timers = useRef<Record<string, any>>({});

  // 1. the device key on this tablet decides: activate, or open the register
  useEffect(() => { void (async () => {
    const k = await readDeviceKey();
    if (!k) { setPhase("activate"); return; }
    setBase({ ...emptyData(), ...(await readCache()) }); setBox({ ...(await readOutbox()), sent: [] });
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
        setBase(s => ({ ...s, [col]: rows })); cacheRows(col, rows);
        const nb = { ...boxRef.current, sent: boxRef.current.sent.filter(z => z.op.col !== col || z.mark > n) }; boxRef.current = nb; setBox(nb); }
      catch (e) { if (isNet(e)) setOnline(false); else console.warn("load", col, e); }
    }, 150);
  };
  const reload = () => { COLLECTIONS.forEach(load); void flush(); };

  // send the waiting writes in order. No connection or a busy server (5xx, 429): stop and try again later.
  // A refused write is tried 3 times, then set aside in failed (still shown, Retry sends it again); a new order or shift is never set aside:
  // it stays first in line, so the changes made to it after it don't go ahead of it
  const busy = useRef(false);
  const put = (nb: Box) => { boxRef.current = nb; setBox(nb); void saveOutbox(nb.outbox, nb.failed); };
  const flush = async () => {
    if (!sb || busy.current) return; busy.current = true;
    try {
      const touched = new Set<Col>();
      while (boxRef.current.outbox.length) {
        const op = boxRef.current.outbox[0];
        try { await send(sb, op); touched.add(op.col); setOnline(true);
          const b = boxRef.current; put({ ...b, outbox: b.outbox.slice(1), sent: [...b.sent, { op, mark: ++seq.current }] }); }
        catch (e: any) {
          if (isNet(e)) { setOnline(false); break; }
          console.warn("sync", op, e);
          if (transient(e)) break;
          const tries = (op.tries || 0) + 1, bad = { ...op, tries, lastError: e?.message || String(e) }, b = boxRef.current;
          const keep = op.op === "set" && (op.col === "orders" || op.col === "shifts");
          if (tries >= 3 && !keep) { put({ ...b, outbox: b.outbox.slice(1), failed: [...b.failed, bad] }); continue; }
          put({ ...b, outbox: [bad, ...b.outbox.slice(1)] }); break;
        }
      }
      touched.forEach(load);
    } finally { busy.current = false; }
  };
  const write = (col: Col, id: string, data: Record<string, any>, op: "set" | "update" | "delete" = "update") => {
    put({ ...boxRef.current, outbox: [...boxRef.current.outbox, { col, op, id, data }] }); setTimeout(flush, 0);
  };
  // Retry: the refused writes go back first in line (they are older than the ones waiting), counted from zero again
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
    setPhase("ready"); reload(); void check();
    let liveOk = false;
    const off = listen(sb, dk.topic, t => COLLECTIONS.forEach(c => { if (!t || tableOf(c) === t) load(c); }), ok => { if (ok && !liveOk) reload(); liveOk = ok; });
    const poll = setInterval(() => { if (!liveOk) reload(); else if (boxRef.current.outbox.length) void flush(); }, 10000);
    const quiet = setInterval(reload, 120000), watch = setInterval(check, 20000);
    const vis = () => { if (document.visibilityState === "visible") { reload(); void check(); } }; document.addEventListener("visibilitychange", vis);
    return () => { off(); clearInterval(poll); clearInterval(quiet); clearInterval(watch); document.removeEventListener("visibilitychange", vis); };
  }, [sb]);

  const device = dk ? S.devices.find(d => d.id === dk.deviceId) || null : null;
  const branch = device ? S.branches.find(b => b.id === device.branchId) || null : null;
  const value: Store = { phase, S, device, branch, online, cashier, setCashier, sb, reload, restart: () => setGen(g => g + 1), write, pending: box.outbox.length, retry,
    failed: box.failed.length + box.outbox.filter(op => (op.tries || 0) >= 3).length };   // refused: set aside, or a new order stuck first in line
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
