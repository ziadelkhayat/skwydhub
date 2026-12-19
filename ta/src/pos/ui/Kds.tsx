"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Kitchen display: what a device of type KDS (Manage → Devices) shows instead of the register. Every order of this store that has
// gone to the kitchen is a ticket, oldest first, with the lines this station makes (Manage → Kitchen Flows). Tap a line when it's
// made; Bump when the ticket is done (it goes to Recall, where a tap brings it back). The clock on a ticket turns amber, then red,
// at the minutes set in Kitchen Flows. A new ticket plays the new-order sound once (Sound On / Off in the bar).
import { RiArrowGoBackLine, RiCheckLine, RiListCheck2, RiVolumeMuteLine, RiVolumeUpLine } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { SelectNative } from "@/components/tremor/SelectNative";
import { Toaster } from "@/components/tremor/Toaster";
import { cx } from "@/components/tremor/utils";
import { useEffect, useRef, useState } from "react";
import kv from "../lib/kv";
import { useStore } from "../lib/store-lib";
import { ALL, allDay, bumped, chLabel, clock, recalled, stationsAt, tapped, tickets, typeLabel, type StKds, type Ticket } from "./kds-lib";

export function Kds() {
  const { S, device, branch, online, pending, write } = useStore();
  const [now, setNow] = useState(Date.now()), [panel, setPanel] = useState<"" | "recall" | "allday">(""), [mute, setMute] = useState(false);
  useEffect(() => { const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, []);
  useEffect(() => { void kv.getItem("skwyd_sound").then(v => setMute(v === "off")); }, []);
  const sts = stationsAt(S, device?.branchId), stId = device?.settings?.kdsStation, st = sts.find(s => s.id === stId) || null;
  const T = device ? tickets(S, device, st, now) : null;   // worked out every second anyway (the clocks)
  // a new ticket: the new-order sound once (the browser plays sound only after a first tap on the screen)
  const seen = useRef<Set<string> | null>(null), audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => { if (!T) return; const ids = new Set(T.open.map(t => t.o.id + (t.added ? "+" : "")));
    if (seen.current && !mute && [...ids].some(i => !seen.current!.has(i))) { audio.current ||= new Audio(import.meta.env.BASE_URL + "pos-files/new-order.wav"); audio.current.currentTime = 0; void audio.current.play().catch(() => {}); }
    seen.current = ids; }, [T, mute]);
  if (!device || !T) return null;
  const save = (t: Ticket, k: StKds) => write("orders", t.o.id, { kds: { [T.stKey]: k } });
  const pickStation = (id: string) => write("devices", device.id, { settings: { kdsStation: id === ALL ? null : id } }, "update", true);
  const sound = () => { const v = !mute; setMute(v); void kv.setItem("skwyd_sound", v ? "off" : "on"); };
  const ad = panel === "allday" ? allDay(T.open) : [];
  return (
    <div className="flex h-full flex-col bg-gray-100 dark:bg-gray-950">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <div className="min-w-0"><div className="truncate text-base font-semibold text-gray-900 dark:text-gray-50">Kitchen · {branch?.name || "Store"}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{T.open.length} open{T.later ? ` · ${T.later} later` : ""}{pending ? ` · ${pending} to send` : ""}</div></div>
        <SelectNative aria-label="Station" className="ml-2 h-11 w-52" value={st?.id || ALL} onChange={e => pickStation(e.target.value)}>
          <option value={ALL}>All items</option>{sts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</SelectNative>
        <span className="flex-1" />
        <span className={cx("flex items-center gap-2 text-xs font-medium", online ? "text-emerald-600 dark:text-emerald-500" : "text-red-600 dark:text-red-500")}><span className={cx("size-2 rounded-full", online ? "bg-emerald-500" : "bg-red-500")} />{online ? "Online" : "Offline"}</span>
        <Button variant={panel === "allday" ? "primary" : "secondary"} className="h-11 gap-2" onClick={() => setPanel(p => p === "allday" ? "" : "allday")}><RiListCheck2 className="size-5" aria-hidden />All Day</Button>
        <Button variant={panel === "recall" ? "primary" : "secondary"} className="h-11 gap-2" onClick={() => setPanel(p => p === "recall" ? "" : "recall")}><RiArrowGoBackLine className="size-5" aria-hidden />Recall</Button>
        <Button variant="secondary" className="size-11 p-0" aria-label={mute ? "Sound on" : "Sound off"} onClick={sound}>{mute ? <RiVolumeMuteLine className="size-5" /> : <RiVolumeUpLine className="size-5" />}</Button>
        <span className="w-20 text-right text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50">{new Date(now).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
      </header>
      <div className="flex min-h-0 flex-1">
        <main className="min-h-0 flex-1 overflow-y-auto p-4">
          {!T.open.length ? <div className="flex h-full flex-col items-center justify-center gap-2 text-center"><RiCheckLine className="size-10 text-emerald-500" aria-hidden />
            <p className="text-lg font-semibold text-gray-900 dark:text-gray-50">All caught up</p><p className="text-sm text-gray-500 dark:text-gray-400">New orders show here as soon as they're sent to the kitchen.</p></div>
          : <div className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] items-start gap-4">{T.open.map(t => <TicketCard key={t.o.id} t={t} now={now}
              onLine={key => save(t, tapped(t, key, new Date().toISOString()))} onBump={() => save(t, bumped(t, new Date().toISOString()))} />)}</div>}
        </main>
        {panel ? <aside className="flex w-80 shrink-0 flex-col border-l border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <div className="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900 dark:border-gray-800 dark:text-gray-50">{panel === "recall" ? "Recall · tap to bring back" : "All Day · still to make"}</div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {panel === "recall" ? (T.recall.length ? T.recall.map(t => <button key={t.o.id} type="button" onClick={() => save(t, recalled(t))}
                className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-3 text-left hover:bg-gray-50 active:bg-gray-100 dark:hover:bg-gray-800/60">
                <span className="min-w-0"><span className="block text-sm font-semibold text-gray-900 dark:text-gray-50">#{t.o.no || "—"} · {typeLabel(t.o)}</span>
                  <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{t.lines.map(l => l.qty + "× " + l.name).join(", ")}</span></span>
                <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{t.k.at ? new Date(t.k.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : ""}</span></button>)
              : <p className="p-3 text-sm text-gray-500 dark:text-gray-400">Bumped tickets show here.</p>)
            : ad.length ? ad.map(([n, q]) => <div key={n} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"><span className="truncate text-gray-900 dark:text-gray-50">{n}</span><b className="tabular-nums text-gray-900 dark:text-gray-50">{q}</b></div>)
            : <p className="p-3 text-sm text-gray-500 dark:text-gray-400">Nothing to make.</p>}
          </div></aside> : null}
      </div>
      <Toaster />
    </div>);
}

function TicketCard({ t, now, onLine, onBump }: { t: Ticket; now: number; onLine: (key: string) => void; onBump: () => void }) {
  const o = t.o, ch = chLabel(o), head = t.voided ? "bg-red-600 text-white" : t.late === 2 ? "bg-red-600 text-white" : t.late === 1 ? "bg-amber-400 text-gray-950" : "bg-gray-800 text-white dark:bg-gray-700";
  const newVoids = t.voided ? t.voids : t.voids.slice(+(t.k.voids || 0));
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900">
      <div className={cx("flex items-start justify-between gap-2 px-3 py-2.5", head)}>
        <div className="min-w-0"><div className="text-xl font-bold leading-tight">#{o.no || "—"}</div>
          <div className="truncate text-xs font-medium opacity-90">{[typeLabel(o), ch, o.customerName].filter(Boolean).join(" · ")}</div></div>
        <div className="shrink-0 text-right"><div className="text-lg font-bold tabular-nums">{clock(now - t.start)}</div>
          {t.voided ? <div className="text-xs font-bold">VOIDED</div> : t.added ? <div className="text-xs font-bold">ADDED</div> : o.status === "closed" ? <div className="text-xs opacity-90">Paid</div> : null}</div>
      </div>
      {o.scheduledAt ? <div className="border-b border-gray-100 px-3 py-1.5 text-xs font-medium text-blue-700 dark:border-gray-800 dark:text-blue-400">For {new Date(o.scheduledAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</div> : null}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {/* courses (dine in): the lines course by course, each course under its own heading */}
        {(() => { const crs = t.lines.some(l => (l.course || 1) > 1); return [...t.lines].sort((a, b) => crs ? (a.course || 1) - (b.course || 1) : 0); })().map((l, n, all) => { const off = l.left === 0, crs = all.some(z => (z.course || 1) > 1), first = crs && (n === 0 || (all[n - 1].course || 1) !== (l.course || 1)); return <li key={l.key}>
          {first ? <p className="bg-gray-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-gray-600 dark:bg-gray-800/60 dark:text-gray-300">Course {l.course || 1}</p> : null}
          <button type="button" onClick={() => onLine(l.key)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left active:bg-gray-50 dark:active:bg-gray-800/60">
            <span className={cx("min-w-8 text-base font-bold tabular-nums", off ? "text-gray-400 dark:text-gray-600" : "text-gray-900 dark:text-gray-50")}>{l.left > 0 && l.left < l.qty ? l.left + "/" + l.qty : l.qty}×</span>
            <span className="min-w-0 flex-1"><span className={cx("block text-base font-semibold", off ? "text-gray-400 line-through dark:text-gray-600" : "text-gray-900 dark:text-gray-50")}>{l.name}</span>
              {l.opts.map((m, k) => <span key={k} className={cx("block text-sm", off ? "text-gray-400 line-through dark:text-gray-600" : m.startsWith("Note: ") ? "font-medium text-amber-700 dark:text-amber-400" : "text-gray-600 dark:text-gray-400")}>{m}</span>)}</span>
            {off ? <RiCheckLine className="mt-0.5 size-5 shrink-0 text-emerald-500" aria-label="Done" /> : null}
          </button></li>; })}
        {newVoids.map((v, k) => <li key={"v" + k} className="flex items-start gap-3 bg-red-50 px-3 py-2.5 dark:bg-red-500/10">
          <span className="min-w-8 text-base font-bold tabular-nums text-red-700 dark:text-red-400">{v.qty}×</span>
          <span className="min-w-0 flex-1"><span className="block text-base font-semibold text-red-700 line-through dark:text-red-400">{v.name}</span><Badge variant="error">Void</Badge></span></li>)}
      </ul>
      {o.notes ? <div className="border-t border-gray-100 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 dark:border-gray-800 dark:bg-amber-400/10 dark:text-amber-300">Note: {o.notes}</div> : null}
      <div className="p-2"><Button className="h-12 w-full text-base" variant={t.voided ? "destructive" : "primary"} onClick={onBump}>{t.voided || (!t.lines.some(l => l.left > 0)) ? "OK" : "Bump"}</Button></div>
    </div>);
}
