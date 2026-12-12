// Where the order goes. Delivery: search an address, use the phone's location, pin it on the map (OpenStreetMap, or Google Maps with the brand's key), saved addresses.
// Pickup and dine-in: the list of stores. Also the order type picker.
import { RiAddLine, RiBuilding2Line, RiCheckLine, RiCrosshair2Line, RiHome4Line, RiMapPin2Fill, RiMapPin2Line, RiMore2Fill, RiNavigationLine } from "@remixicon/react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { cx } from "@/components/tremor/utils";
import { addrLine, bcfg, brHoursToday, brOpenNow, modeOn, modesOn, zoneAt } from "../lib/logic";
import { useOrder, type Draft, type Sheet as S } from "../lib/store";
import type { Addr, Mode } from "../lib/types";
import { MODE_ICON } from "./head-lib";
import { Err, Field, Sec } from "./Fields";
import { Row, Sheet } from "./Sheet";
import { setRef } from "@/lib/util";

// ---------- Google Maps, only when the brand saved a key (Web Ordering settings) ----------
interface GLatLng { lat(): number; lng(): number }
interface GMap { setCenter(c: { lat: number; lng: number }): void; setZoom(z: number): void; fitBounds(b: unknown, p?: number): void; getCenter(): GLatLng; addListener(e: string, f: () => void): void }
interface GPred { mainText?: { toString(): string }; secondaryText?: { toString(): string }; text: { toString(): string }; toPlace(): { fetchFields(o: { fields: string[] }): Promise<void>; location: GLatLng } }
interface GM {
  Map: new (el: HTMLElement, o: object) => GMap; LatLngBounds: new () => { extend(p: { lat: number; lng: number }): void }; Polygon: new (o: object) => unknown;
  event: { clearInstanceListeners(m: unknown): void };
  importLibrary(n: "places"): Promise<{ AutocompleteSuggestion: { fetchAutocompleteSuggestions(o: object): Promise<{ suggestions: { placePrediction?: GPred }[] }> } }>;
}
let gmP: Promise<GM> | null = null;
function gmLoad(key: string): Promise<GM> {
  if (gmP) return gmP; if (!key) return Promise.reject(new Error("no key"));
  const w = window as unknown as { google?: { maps?: GM & { Map?: unknown } }; __gmOk?: () => void };
  gmP = new Promise<GM>((res, rej) => { if (w.google?.maps?.Map) return res(w.google.maps);
    w.__gmOk = () => res(w.google!.maps as GM); const sc = document.createElement("script"); sc.async = true;
    sc.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&loading=async&callback=__gmOk`;
    sc.onerror = () => { gmP = null; rej(new Error("maps failed")); }; document.head.appendChild(sc); setTimeout(() => rej(new Error("timeout")), 9000); });
  return gmP;
}
const accNow = () => getComputedStyle(document.documentElement).getPropertyValue("--acc").trim() || "#185fa5";
function gps(msg: (t: string) => void, after: (lat: number, lng: number) => void) {
  if (!navigator.geolocation) return msg("Your browser can't share location");
  msg("Finding you…");
  navigator.geolocation.getCurrentPosition(p => after(p.coords.latitude, p.coords.longitude), () => msg("Couldn't get your location · allow location access"), { enableHighAccuracy: true, timeout: 12000 });
}

/** the map with a pin in the middle: move the map under the pin */
function PinMap({ start, zoom, onMove, gpsTo }: { start: [number, number] | null; zoom: number; onMove: (lat: number, lng: number) => void; gpsTo: React.RefObject<((lat: number, lng: number) => void) | null> }) {
  const o = useOrder(), el = useRef<HTMLDivElement>(null), [up, setUp] = useState(false), mv = useRef(onMove);
  useEffect(() => { mv.current = onMove; });
  useEffect(() => {
    let off = () => {}, dead = false; const zl = o.zoneList(), key = String(o.m.cfg.gmapsKey || "").trim(), acc = accNow();
    const leaflet = () => { if (dead || !el.current) return;
      const map = L.map(el.current, { zoomControl: false, attributionControl: true }); L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
      const polys = zl.map(z => L.polygon(z.polygon as [number, number][], { color: acc, weight: 1.5, fillOpacity: 0.06, interactive: false }));
      if (polys.length) L.featureGroup(polys).addTo(map);
      if (start) map.setView(start, zoom); else if (polys.length) map.fitBounds(L.featureGroup(polys).getBounds(), { padding: [10, 10] }); else map.setView([33.89, 35.52], 12);
      const upd = () => { const c = map.getCenter(); mv.current(c.lat, c.lng); };
      map.on("move", () => setUp(true)); map.on("moveend", () => { setUp(false); upd(); }); upd();
      gpsTo.current = (a, b) => map.setView([a, b], 17); off = () => map.remove(); };
    if (key) gmLoad(key).then(g => { if (dead || !el.current) return;
      const map = new g.Map(el.current, { center: { lat: 33.89, lng: 35.52 }, zoom: 12, disableDefaultUI: true, zoomControl: true, gestureHandling: "greedy", clickableIcons: false });
      const bnd = new g.LatLngBounds(); zl.forEach(z => { const path = (z.polygon || []).map(([a, b]) => ({ lat: a, lng: b })); path.forEach(x => bnd.extend(x)); new g.Polygon({ paths: path, strokeColor: acc, strokeWeight: 1.5, fillColor: acc, fillOpacity: 0.06, clickable: false, map }); });
      if (start) { map.setCenter({ lat: start[0], lng: start[1] }); map.setZoom(zoom); } else if (zl.length) map.fitBounds(bnd, 10);
      map.addListener("dragstart", () => setUp(true)); map.addListener("idle", () => { setUp(false); const c = map.getCenter(); mv.current(c.lat(), c.lng()); });
      gpsTo.current = (a, b) => { map.setCenter({ lat: a, lng: b }); map.setZoom(17); }; off = () => g.event.clearInstanceListeners(map); }).catch(leaflet);
    else leaflet();
    return () => { dead = true; off(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is made once; later moves come through the refs
  }, []);    
  return (
    <div className="relative h-[52dvh] overflow-hidden rounded-xl border border-gray-200 sm:h-96 dark:border-gray-800">
      <div ref={el} className="size-full" />
      <RiMapPin2Fill className={cx("pointer-events-none absolute top-1/2 left-1/2 z-[500] size-10 -translate-x-1/2 -translate-y-full text-blue-600 drop-shadow transition-transform", up && "-translate-y-[120%]")} aria-hidden="true" />
      <Button variant="secondary" type="button" onClick={() => gps(() => {}, (a, b) => gpsTo.current?.(a, b))} aria-label="My location" className="absolute right-3 bottom-3 z-[500] size-10 rounded-full border-0 p-0 shadow-md dark:hover:bg-gray-950"><RiCrosshair2Line className="size-5" /></Button>
    </div>
  );
}

type Res = { name: string; sub: string; lat?: number; lng?: number; place?: GPred };
function Main() {
  const o = useOrder(), { m, mode, addr, addrs, user, branchId } = o, [q, setQ] = useState(""), [res, setRes] = useState<Res[] | null>(null), [gmsg, setGmsg] = useState("Deliver to my current location"), [menu, setMenu] = useState(""), tm = useRef(0);
  const cc = (m.pub.countryCode || "lb").toLowerCase(), key = String(m.cfg.gmapsKey || "").trim();
  const toMap = (draft: Draft) => o.setSheet({ k: "loc", view: "map", draft, ret: "" });
  const search = (v: string) => { setQ(v); clearTimeout(tm.current); if (v.trim().length < 3) return setRes(null);
    tm.current = window.setTimeout(async () => { let out: Res[] | null = null;
      if (key) { try { const g = await gmLoad(key), { AutocompleteSuggestion } = await g.importLibrary("places"), c = addr ? { lat: addr.lat, lng: addr.lng } : { lat: 33.89, lng: 35.52 };
        const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: v, locationBias: { center: c, radius: 40000 }, includedRegionCodes: [cc] });
        out = suggestions.filter(x => x.placePrediction).slice(0, 6).map(x => { const p = x.placePrediction!; return { name: p.mainText?.toString() || p.text.toString(), sub: p.secondaryText?.toString() || "", place: p }; }); } catch (e) { console.warn("Google search failed", e); } }
      if (!out) { try { const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=${cc}&q=${encodeURIComponent(v)}`, { headers: { "Accept-Language": "en" } }).then(x => x.json()) as { name?: string; display_name?: string; lat: string; lon: string }[];
        out = (r || []).map(x => { const p = String(x.display_name || "").split(", "); return { name: x.name || p[0], sub: p.slice(1, 4).join(", "), lat: +x.lat, lng: +x.lon }; }); } catch (e) { console.warn(e); return; } }
      const seen = new Set<string>(); setRes(out.filter(r => { const k = (r.name + "|" + r.sub).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })); }, 350); };
  const pickRes = async (r: Res) => { if (r.place && r.lat == null) { try { const pl = r.place.toPlace(); await pl.fetchFields({ fields: ["location"] }); r.lat = pl.location.lat(); r.lng = pl.location.lng(); } catch (e) { console.warn(e); return; } }
    toMap({ lat: r.lat, lng: r.lng, street: r.name }); };
  const newAddr = () => (user ? toMap({ forNew: true }) : o.openAuth("Sign in to save an address.", () => toMap({ forNew: true })));
  const del = (id: string) => { const list = addrs.filter(x => x.id !== id); void o.saveAddrs(list); if (addr?.id === id) o.setAddr(null, list); setMenu(""); };
  const menuItem = "block w-full rounded-none border-0 px-3 py-2 text-left text-sm font-normal hover:bg-gray-50 dark:hover:bg-gray-900";
  const AI = (a: Addr) => (a.label === "Home" ? <RiHome4Line /> : a.label === "Work" ? <RiBuilding2Line /> : <RiMapPin2Line />);

  if (mode !== "delivery") {
    const list = m.branches.filter(b => modeOn(m, mode, b.id));
    return <div className="space-y-1">{list.length ? list.map(b => { const x = bcfg(m, b.id), op = brOpenNow(b, mode, new Date(o.now)), ok = (op || !!o.co.schedule) && !x.paused, hh = brHoursToday(b), on = branchId === b.id;
      return <Card asChild key={b.id} className={cx("flex w-full items-start gap-3 px-3 py-3 shadow-none disabled:opacity-50", on ? "border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-500/10" : "border-transparent bg-transparent hover:bg-gray-50 dark:border-transparent dark:bg-transparent dark:hover:bg-gray-900")}><button type="button" disabled={!ok} onClick={() => o.pickBranch(b.id)}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 [&>svg]:size-5">{MODE_ICON[mode]}</span>
        <span className="min-w-0 flex-1"><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{b.name}</b>
          <small className="block text-xs text-gray-500 dark:text-gray-400">{x.paused ? "Not taking orders now" : <>{op ? <em className="font-medium text-emerald-600 not-italic dark:text-emerald-500">Open</em> : "Closed now"}{hh ? " · " + hh : ""}</>}{mode === "takeaway" && x.prep ? " · ready in ~" + x.prep + " min" : ""}</small>
          {x.address && <small className="block text-xs text-gray-500 dark:text-gray-400">{x.address}</small>}</span>
        {on && <RiCheckLine className="size-5 shrink-0 text-blue-600 dark:text-blue-400" />}</button></Card>; }) : <p className="text-sm text-gray-500 dark:text-gray-400">No store takes these orders right now.</p>}</div>;
  }
  return (
    <div>
      {!o.zoneList().length && <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-400">Delivery areas are being set up.{modeOn(m, "takeaway") ? " Pickup is available." : ""}</p>}
      <Input type="search" placeholder="Search for an address" autoComplete="off" value={q} onChange={e => search(e.target.value)} aria-label="Search for an address" />
      {res && <div className="mt-2 space-y-0.5">{res.length ? res.map((r, i) => <Row key={i} icon={<RiMapPin2Line />} title={r.name} sub={r.sub} onClick={() => pickRes(r)} />)
        : <p className="px-1 py-1.5 text-sm text-gray-500 dark:text-gray-400">No places found. Try another name, or choose on the map.</p>}</div>}
      <div className="mt-3 [&>*:not(:last-child)]:border-b [&>*:not(:last-child)]:border-gray-100 dark:[&>*:not(:last-child)]:border-gray-900">
        <Row icon={<RiNavigationLine />} title="Use current location" sub={gmsg} onClick={() => gps(setGmsg, (lat, lng) => o.addrDone({ id: "gps", label: "Current location", lat, lng }))} />
        <Row icon={<RiMapPin2Line />} title="Deliver somewhere else" sub="Choose location on map" onClick={newAddr} />
        <Row icon={<RiAddLine />} title="Add new address" sub="Save a new delivery address" onClick={newAddr} />
      </div>
      {user && addrs.length > 0 && <><Sec>Saved addresses</Sec><div className="space-y-1.5">{addrs.map(a => { const z = zoneAt(m, a.lat, a.lng), on = addr?.id === a.id;
        return <div key={a.id} className={cx("relative flex items-center rounded-lg border", on ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10" : "border-gray-200 dark:border-gray-800")}>
          <Row className="flex-1" icon={AI(a)} title={a.label || "Address"} sub={<>{addrLine(a)}{!z && <span className="block text-red-600 dark:text-red-500">Outside our delivery areas</span>}</>} onClick={() => o.addrDone(a)} />
          <Button variant="ghost" type="button" onClick={() => setMenu(menu === a.id ? "" : a.id)} aria-label="More" className="mr-1 size-9 border-0 p-0 text-gray-500 hover:bg-gray-100 dark:text-gray-500 dark:hover:bg-gray-900"><RiMore2Fill className="size-5" /></Button>
          {menu === a.id && <div className="absolute top-full right-1 z-10 mt-1 w-32 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-800 dark:bg-gray-950">
            <Button variant="ghost" type="button" className={menuItem} onClick={() => o.setSheet({ k: "loc", view: "form", draft: { ...a, edit: true }, ret: "" })}>Edit</Button>
            <Button variant="ghost" type="button" className={cx(menuItem, "text-red-600 dark:text-red-500")} onClick={() => del(a.id)}>Delete</Button></div>}
        </div>; })}</div></>}
    </div>
  );
}

function MapView({ s }: { s: Extract<S, { k: "loc" }> }) {
  const o = useOrder(), d = s.draft || {}, [pt, setPt] = useState<[number, number] | null>(null), gpsTo = useRef<((lat: number, lng: number) => void) | null>(null);
  const z = pt ? zoneAt(o.m, pt[0], pt[1]) : undefined, zb = z && o.m.branches.find(b => b.id === z.branch_id);
  const start: [number, number] | null = d.lat != null && d.lng != null ? [d.lat, d.lng] : o.addr ? [o.addr.lat, o.addr.lng] : null;
  const confirm = () => { if (!pt) return; const nd = { ...d, lat: pt[0], lng: pt[1] };
    if (d.forNew || d.edit) return o.setSheet({ ...s, view: "form", draft: { ...nd, back: true } });
    o.addrDone({ id: "pin", label: "Pinned location", lat: pt[0], lng: pt[1], street: d.street || "" }); };
  return <>
    <PinMap start={start} zoom={d.lat != null ? 17 : 16} onMove={(a, b) => setPt([a, b])} gpsTo={gpsTo} />
    <p className={cx("mt-3 text-sm font-medium", z ? "text-emerald-700 dark:text-emerald-500" : "text-red-600 dark:text-red-500")}>{pt ? (z ? `✓ Delivered by ${zb?.name || o.m.brand.name} · ${o.usd(z.fee)}${z.eta ? " · about " + z.eta + " min" : ""}` : "We don't deliver to this spot yet") : " "}</p>
    <Button className="mt-3 h-11 w-full" onClick={confirm} disabled={!pt}>Confirm location</Button>
  </>;
}

function Form({ s }: { s: Extract<S, { k: "loc" }> }) {
  const o = useOrder(), d = s.draft || {}, init = ["Home", "Work"].includes(d.label || "") ? d.label! : d.label ? "Other" : "Home";
  const [kind, setKind] = useState(init), [f, setF] = useState({ name: init === "Other" ? d.label || "" : "", street: d.street || "", building: d.building || "", floor: d.floor || "", door: d.door || "", extra: d.extra || "" }), [err, setErr] = useState("");
  const z = d.lat != null ? zoneAt(o.m, d.lat, d.lng) : undefined;
  const kinds: [string, ReactNode][] = [["Home", <RiHome4Line key="h" />], ["Work", <RiBuilding2Line key="w" />], ["Other", <RiMapPin2Line key="o" />]];
  const save = () => {
    const draft = { ...d, label: kind === "Other" ? f.name : kind, street: f.street, building: f.building, floor: f.floor, door: f.door, extra: f.extra };
    if (!o.user) return o.openAuth("Sign in to save an address.", () => o.setSheet({ ...s, draft }));
    const a: Addr = { id: d.edit && d.id ? d.id : "a" + Date.now().toString(36), label: kind === "Other" ? f.name.trim() || "Other" : kind, street: f.street.trim(), building: f.building.trim(), floor: f.floor.trim(), door: f.door.trim(), extra: f.extra.trim(), lat: d.lat as number, lng: d.lng as number };
    if (d.lat == null) return setErr("Pin the address on the map first.");
    if (!a.street || !a.building || !a.floor) return setErr("Fill in the street, building and floor.");
    const list = d.edit ? o.addrs.map(x => (x.id === a.id ? a : x)) : [a, ...o.addrs]; void o.saveAddrs(list);
    if (s.ret === "checkout") { setRef(o.goCart, false); o.setAddr(a, list); return o.setSheet({ k: "checkout" }); }
    if (s.ret) { if (o.addr?.id === a.id) o.setAddr(a, list); return o.setSheet({ k: "acct", view: "addrs" }); }
    o.addrDone(a, list);
  };
  const inp = (k: keyof typeof f, id: string, label: string, ph?: string, cls?: string) => <Field id={id} label={label} className={cls}><Input id={id} placeholder={ph} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></Field>;
  return <>
    <Row className="rounded-lg border border-gray-200 dark:border-gray-800" icon={<RiMapPin2Line />} title={d.lat != null ? (z ? "Pinned · we deliver here" : "Pinned · outside our delivery areas") : "No pin yet"} sub="Tap to move the pin"
      onClick={() => o.setSheet({ ...s, view: "map", draft: { ...d, back: true } })} />
    <Sec>Label</Sec>
    <div className="grid grid-cols-3 gap-2">{kinds.map(([k, ic]) => <Button key={k} variant="secondary" type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
      className={cx("flex h-10 gap-1.5 rounded-lg py-0 shadow-none [&>svg]:size-4", kind === k ? "border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-50 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-400 dark:hover:bg-blue-500/10" : "border-gray-300 bg-transparent text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:bg-transparent dark:text-gray-300 dark:hover:bg-gray-900")}>{ic}{k}</Button>)}</div>
    <div className="mt-4 grid grid-cols-2 gap-3">
      {kind === "Other" && inp("name", "lName", "Name", "e.g. Mom's house", "col-span-2")}
      {inp("street", "lStreet", "Area / street *", undefined, "col-span-2")}
      {inp("building", "lBldg", "Building name / no. *")}{inp("floor", "lFloor", "Floor / Apartment no. *")}
      {inp("door", "lDoor", "Door details / Name on intercom", undefined, "col-span-2")}
      {inp("extra", "lExtra", "Instructions", "Apartment, landmark, directions", "col-span-2")}
    </div>
    <Err>{err}</Err>
    <Button className="mt-4 h-11 w-full" onClick={save}>{o.user ? "Save address" : "Sign in to save address"}</Button>
  </>;
}

export function LocSheet() {
  const o = useOrder(), s = o.sheet?.k === "loc" ? o.sheet : null, mode = o.mode;
  const close = () => { setRef(o.acctThen, null); o.setSheet(null); };
  const back = !s || s.view === "main" ? undefined : () => {
    if (s.ret && !(s.view === "map" && s.draft?.back)) return s.ret === "checkout" ? o.openCart("details") : o.setSheet({ k: "acct", view: "addrs" });
    o.setSheet({ ...s, view: s.view === "map" && (s.draft?.edit || s.draft?.forNew) && s.draft?.back ? "form" : "main", ret: s.view === "map" && s.draft?.back ? s.ret : "" });
  };
  const title = !s ? "" : s.view === "map" ? (s.draft?.edit || s.draft?.forNew ? "Pin the address" : "Choose location") : s.view === "form" ? (s.draft?.edit ? "Edit address" : "Address details")
    : mode === "delivery" ? "Where should we deliver to?" : mode === "takeaway" ? "Where will you pick up?" : "Where are you eating?";
  return <Sheet open={!!s} onClose={close} title={title} back={back} wide={s?.view === "map"}>
    {s?.view === "main" && <Main />}{s?.view === "map" && <MapView key={JSON.stringify(s.draft || {})} s={s} />}{s?.view === "form" && <Form key={JSON.stringify(s.draft || {})} s={s} />}
  </Sheet>;
}

export function TypeSheet() {
  const o = useOrder(), open = o.sheet?.k === "type";
  return <Sheet open={open} onClose={() => o.setSheet(null)} title="Order type">
    <div className="space-y-1.5">{modesOn(o.m).map(([k, t]: [Mode, string]) => <Card asChild key={k}
      className={cx("flex w-full items-center gap-3 px-3 py-3 shadow-none", o.mode === k ? "border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-500/10" : "border-gray-200 bg-transparent hover:bg-gray-50 dark:border-gray-800 dark:bg-transparent dark:hover:bg-gray-900")}><button type="button" onClick={() => o.setMode(k)}>
      <span className="flex size-10 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 [&>svg]:size-5">{MODE_ICON[k]}</span>
      <b className="flex-1 text-sm font-semibold text-gray-900 dark:text-gray-50">{t}</b>{o.mode === k && <RiCheckLine className="size-5 text-blue-600 dark:text-blue-400" />}</button></Card>)}</div>
  </Sheet>;
}
