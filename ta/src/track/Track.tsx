// The tracking page, the same as the old track.html: the order's progress, the driver's live location, and rating the driver and the order once it arrives.
// ?embed=1 shows only the live map (the ordering page's tracker draws it in a frame).
import { RiCheckLine, RiEBike2Line, RiStarFill } from "@remixicon/react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";

interface O {
  code?: string; status?: string; driverStatus?: string; deliveredAt?: string | null; canRate?: boolean; rated?: boolean; rateAt?: string | null;
  brand?: string; no?: string | number; driver?: string; pickedAt?: string | null; driverLat?: number | null; driverLng?: number | null; driverAt?: string | null; lat?: number | null; lng?: number | null;
}

const token = (location.pathname.split("/track/")[1] || new URLSearchParams(location.search).get("t") || "").replace(/[^0-9a-f-]/gi, "");
const embed = /[?&]embed=1/.test(location.search);
const rpc = (fn: string, body: object) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) })
  .then(async r => { const j = await r.json().catch(() => null); if (!r.ok) throw Object.assign(new Error(j?.message || "Something went wrong."), { code: j?.code || r.status }); return j; });   // the server's errors come back as { code, message }
const t12 = (t?: string | null) => (t && !isNaN(+new Date(t)) ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "");
const TAGS = ["Fast delivery", "Friendly driver", "Food was hot", "Well packed", "Late delivery", "Missing item", "Food was cold"];
const STEPS = ["Order received", "Preparing", "On its way", "Delivered"];
const TITLES = ["Order received", "Preparing your order", "On its way", "Delivered"];
const BAD = ["void", "voided", "declined", "returned", "refund"];   // cancelled, declined or refunded: no more steps
const step = (o: O) => (o.deliveredAt || o.driverStatus === "delivered" ? 3 : o.driverStatus === "picked" ? 2 : o.status === "active" ? 1 : 0);

const Note = ({ children }: { children: ReactNode }) => <Card className="mb-3 text-center text-sm text-gray-500 dark:text-gray-400">{children}</Card>;

/** the driver (purple) and the delivery address (navy) on an OpenStreetMap map */
function LiveMap({ o }: { o: O }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null), lay = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, { zoomControl: false, attributionControl: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(m);
    map.current = m; lay.current = L.layerGroup().addTo(m);
    return () => { m.remove(); map.current = null; };
  }, []);
  const { driverLat: a, driverLng: b, lat, lng } = o;
  useEffect(() => {
    const m = map.current, g = lay.current; if (!m || !g || a == null || b == null) return;
    g.clearLayers(); const d: L.LatLngTuple = [a, b];
    L.circleMarker(d, { radius: 10, color: "#fff", weight: 3, fillColor: "#6d28d9", fillOpacity: 1 }).addTo(g).bindTooltip("Driver");
    if (lat != null && lng != null) { L.circleMarker([lat, lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#1e3a8a", fillOpacity: 1 }).addTo(g); m.fitBounds([d, [lat, lng]], { padding: [40, 40], maxZoom: 16 }); }
    else m.setView(d, 15);
  }, [a, b, lat, lng]);
  return <div ref={el} className={cx("isolate h-[300px] overflow-hidden", embed ? "" : "mt-2 rounded-lg")} />;
}

function Stars({ label, v, set }: { label: string; v: number; set: (n: number) => void }) {
  return <div className="text-center">
    <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-gray-50">{label}</p>
    <div className="mt-2 mb-4 flex justify-center gap-2" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map(n => <Button key={n} variant="ghost" type="button" role="radio" aria-checked={v === n} aria-label={n + " stars"} onClick={() => set(n)}
        className={cx("border-0 p-0.5 hover:bg-transparent dark:hover:bg-transparent", n <= v ? "text-amber-400 dark:text-amber-400" : "text-gray-300 dark:text-gray-700")}><RiStarFill className="size-9" /></Button>)}
    </div>
  </div>;
}

function Rate({ o, done }: { o: O; done: () => void }) {
  const [d, setD] = useState(0), [r, setR] = useState(0), [tags, setTags] = useState<string[]>([]), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const send = async () => {
    setBusy(true); setErr("");
    const n = note.trim(), text = tags.join(", ") + (n ? (tags.length ? " · " : "") + n : "");
    const res = await rpc("skwyd_rate", { p_token: token, p_driver: d, p_order: r, p_note: text }).catch((e: Error & { code?: unknown }) => ({ error: e.code ? "We couldn't send your rating: " + e.message : "No internet connection." }));
    if (res?.error) { setErr(String(res.error)); setBusy(false); return; }
    done();
  };
  return <Card className="mb-3">
    <h2 className="text-center text-lg font-semibold text-gray-900 dark:text-gray-50">How was it?</h2>
    <Stars label={"Your driver" + (o.driver ? ", " + o.driver : "")} v={d} set={setD} />
    <Stars label="Your order" v={r} set={setR} />
    <div className="mb-3 flex flex-wrap gap-2">{TAGS.map(t => { const on = tags.includes(t);
      return <Button key={t} variant="secondary" type="button" aria-pressed={on} onClick={() => setTags(x => (on ? x.filter(y => y !== t) : [...x, t]))}
        className={cx("rounded-full px-3 py-1.5 font-normal shadow-none", on ? "border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-50 dark:border-blue-500 dark:bg-blue-500/15 dark:text-blue-400 dark:hover:bg-blue-500/15" : "border-gray-200 bg-transparent text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-transparent dark:text-gray-300 dark:hover:bg-gray-900")}>{t}</Button>; })}</div>
    <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Suggestions (optional)" maxLength={900} aria-label="Suggestions" className="min-h-21" />
    {err && <p className="mt-2 text-center text-sm text-red-600 dark:text-red-500">{err}</p>}
    <Button className="mt-3 h-11 w-full" disabled={!(d && r)} isLoading={busy} loadingText="Sending…" onClick={send}>Send Rating</Button>
  </Card>;
}

export default function Track() {
  const [o, setO] = useState<O | null>(null), [msg, setMsg] = useState(token ? "Loading your order…" : "This tracking link isn't valid."), [rated, setRated] = useState(false);
  const have = useRef(false);
  useEffect(() => {
    if (!token) return;
    let timer = 0, dead = false;
    const load = async () => {
      let x: O;
      try { x = await rpc("skwyd_track", { p_token: token }); } catch (e) { if (!have.current && !dead) setMsg((e as { code?: unknown }).code ? "We couldn't find this order." : "No internet connection. Pull to refresh."); return; }
      if (dead) return;
      if (!x || x.code) { have.current = false; setO(null); setMsg("We couldn't find this order."); return; }
      have.current = true; setO(x); clearTimeout(timer);
      if (!x.rated && !(x.deliveredAt && x.canRate) && !BAD.includes(x.status || "")) timer = window.setTimeout(load, x.driverStatus === "picked" ? 10000 : 30000);
    };
    void load();
    const vis = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { dead = true; clearTimeout(timer); document.removeEventListener("visibilitychange", vis); };
  }, []);

  const wrap = (c: ReactNode) => (embed ? <>{c}</> : <main className="mx-auto max-w-xl px-4 pt-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))]">{c}</main>);
  if (!o) return embed ? null : wrap(<Note>{msg}</Note>);

  const s = step(o), bad = BAD.includes(o.status || "");
  if (embed) {
    if (s !== 2) return null;
    return o.driverLat != null ? <LiveMap o={o} /> : <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">Waiting for the driver's location…</p>;
  }
  return wrap(<>
    <Card className="mb-3 text-center">
      <span className={cx("mx-auto mb-3 flex size-18 items-center justify-center rounded-full", s === 3 ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400" : "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400")}>
        {s === 3 ? <RiCheckLine className="size-9" /> : <RiEBike2Line className="size-9" />}</span>
      <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-50">{bad ? (o.status === "declined" ? "Order declined" : "Order cancelled") : TITLES[s]}</h1>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{o.brand || ""}{o.no ? " · Order #" + o.no : ""}</p>
      {o.driver && s >= 1 && s < 3 && <p className="mt-3 flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-400"><RiEBike2Line className="size-5 shrink-0" aria-hidden="true" />
        <span>Your driver <b className="font-semibold text-gray-900 dark:text-gray-50">{o.driver}</b>{s === 2 && o.pickedAt ? " · left at " + t12(o.pickedAt) : ""}</span></p>}
    </Card>
    {!bad && <Card className="mb-3"><ol className="space-y-1">{STEPS.map((t, i) => { const done = i < s || s === 3, now = !done && i === s;
      return <li key={t} className={cx("flex items-center gap-3 py-1.5 text-sm", done ? "text-gray-900 dark:text-gray-50" : now ? "font-semibold text-gray-900 dark:text-gray-50" : "text-gray-500 dark:text-gray-400")}>
        <span className={cx("flex size-6 shrink-0 items-center justify-center rounded-full border-2", done ? "border-blue-600 bg-blue-600 dark:border-blue-500 dark:bg-blue-500" : now ? "border-violet-600 ring-4 ring-violet-600/15" : "border-gray-200 dark:border-gray-800")}>
          {done && <span className="size-2 rounded-full bg-white" />}</span>{t}</li>; })}</ol></Card>}
    {s === 2 && o.driverLat != null && <Card className="mb-3">
      <b className="text-sm font-semibold text-gray-900 dark:text-gray-50">Live location</b><LiveMap o={o} />
      {o.driverAt && <p className="mt-2 text-center text-xs text-gray-500 dark:text-gray-400">Updated {t12(o.driverAt)}</p>}
    </Card>}
    {s === 3 && !o.rated && !rated && (o.canRate ? <Rate o={o} done={() => setRated(true)} /> : <Note>Enjoy your meal! You can rate your driver and order {o.rateAt && t12(o.rateAt) ? "from " + t12(o.rateAt) : "soon"}.</Note>)}
    {(o.rated || rated) && <Note>Thank you for your rating!</Note>}
    <p className="mt-4 text-center text-xs text-gray-500 dark:text-gray-400">Powered by skwyd hub</p>
  </>);
}
