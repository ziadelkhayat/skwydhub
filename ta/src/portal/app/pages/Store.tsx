// One store (Settings → Stores → a store), Foodics' branch settings as cards: tax and receipt, business day and opening
// hours, location, tags, orders (call center / web / API), reservations, payment methods, sections and tables, and what
// belongs to the store (delivery zones, devices, charges, users). Saved where the POS, the call center and the ordering
// page already read them: the store row (taxNumber, lat, lng, callCenter, open/close) and its settings (taxGroup, taxName,
// receiptHeader/Footer, dayStart, invEnd, autoDayEnd, hours, inactivePayments), settings "tables" and "reservations".
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiAddLine, RiDeleteBinLine } from "@remixicon/react";
import { newId, put, useCol, type Row } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/dashboard/src/components/Table";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { baseMap, LB, loadLeaflet } from "@/skwyd/ui/leaflet";
import { EditDrawer, type Field } from "../ui/EditDrawer";
import { Info } from "../ui/Info";
import { PickMany } from "../ui/PickMany";
import { RecordHead, RecordTabs } from "../ui/Record";
import { Block, Err, None } from "../ui/Sections";
import { Tags } from "../ui/Extras";
import { money } from "../lib";

const live = (r: Row) => !r.deleted && r.active !== false;
const DAYS: [string, string][] = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];
const times = (maxH = 24) => Array.from({ length: maxH * 4 }, (_, q) => `${String(q / 4 | 0).padStart(2, "0")}:${String(q % 4 * 15).padStart(2, "0")}`);
const t12 = (v: string) => { const [h, m] = v.split(":").map(Number); return `${(h % 12) || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const tblLbl = (n: string) => /^\d+$/.test(n.trim()) ? "Table " + n.trim() : n;
const TYPE_LBL: Record<string, string> = { dinein: "In Store", fast: "In Store", pickup: "Pickup", takeaway: "Pickup", delivery: "Delivery" };

function TimeSel({ v, set, label, maxH, dis }: { v: string; set: (x: string) => void; label: string; maxH?: number; dis?: boolean }) {
  return <Select value={v} onValueChange={set} disabled={dis}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
    <SelectContent>{times(maxH).map(t => <SelectItem key={t} value={t}>{t12(t)}</SelectItem>)}</SelectContent></Select>;
}
// a row of a card: name (with help behind the info icon) on the left, the control on the right
const RowF = ({ l, help, children }: { l: string; help?: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-5 sm:items-center sm:gap-6">
    <span className="flex items-center gap-1.5 sm:col-span-2"><Label className="font-medium">{l}</Label>{help && <Info text={help} />}</span>
    <div className="min-w-0 sm:col-span-3">{children}</div>
  </div>);
const SaveBar = ({ dirty, busy, ok, err, onSave, onReset }: { dirty: boolean; busy: boolean; ok: string; err: string; onSave: () => void; onReset: () => void }) => (
  <div className="mt-4 flex flex-wrap items-center justify-end gap-3">{ok && !dirty && <span role="status" className="text-sm text-emerald-700 dark:text-emerald-500">{ok}</span>}<Err t={err} />
    {dirty && <Button variant="secondary" disabled={busy} onClick={onReset}>Cancel</Button>}<Button disabled={!dirty} isLoading={busy} onClick={onSave}>Save</Button></div>);

/** a card's own values and save: changes stay here until Save */
function useCard<T extends Record<string, any>>(init: () => T, save: (v: T) => Promise<void>) {
  const [v, setV] = useState<T>(init), [base, setBase] = useState<T>(init), [busy, setBusy] = useState(false), [ok, setOk] = useState(""), [err, setErr] = useState("");
  const dirty = JSON.stringify(v) !== JSON.stringify(base);
  const set = <K extends keyof T>(k: K, x: T[K]) => { setOk(""); setV(o => ({ ...o, [k]: x })); };
  const go = async () => { setErr(""); setBusy(true); try { await save(v); setBase(v); setOk("Saved."); } catch (e: any) { setErr(e?.message && !/fetch/i.test(e.message) ? e.message : "Couldn't save. Only the owner or an admin can change stores."); } setBusy(false); };
  return { v, set, setV, dirty, busy, ok, err, bar: <SaveBar dirty={dirty} busy={busy} ok={ok} err={err} onSave={() => { void go(); }} onReset={() => { setV(base); setErr(""); }} /> };
}
class Stop extends Error {}
// a card saves only its own part of the store's settings: what other cards saved this visit is kept even before the list reloads
const saved: Record<string, Record<string, any>> = {};
const putSt = async (b: Row, patch: Record<string, any>, row: Record<string, any> = {}) => {
  const st = { ...(b.settings || {}), ...(saved[b.id] || {}), ...patch };
  await put("branches", b.id, { ...row, settings: st }); saved[b.id] = { ...(saved[b.id] || {}), ...patch }; };

export default function Store() {
  const { id = "" } = useParams(), nav = useNavigate();
  const stores = useCol("branches"), brands = useCol("brands") || [], groups = useCol("tax_groups") || [], sets = useCol("settings") || [], zones = useCol("zones") || [];
  const devices = useCol("devices") || [], charges = useCol("charges") || [], users = useCol("users") || [], pms = useCol("payment_methods") || [];
  const [edit, setEdit] = useState(false);
  if (!stores) return <p className="text-sm text-gray-500">Loading…</p>;
  const b = stores.find(x => x.id === id);
  if (!b) return <div className="py-10"><None t="This store wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/settings/stores"); }}>Back to stores</Button></div></div>;
  const tdoc: any = sets.find(x => x.id === "tables") || {}, tables: any[] = tdoc[b.id] || [];
  const myZones = zones.filter(z => !z.deleted && z.branchId === b.id), myDev = devices.filter(d => !d.deleted && d.branchId === b.id);
  const myCh = charges.filter(c => !c.deleted && (!(c.branchIds || []).length || c.branchIds.includes(b.id)));
  const myUsers = users.filter(u => !u.deleted && u.role !== "owner" && u.role !== "admin" && (!(u.branchIds || []).length || u.branchIds.includes(b.id)));
  const brandName = String(brands.find(x => x.id === b.brandId)?.name || "");
  const fields: Field[] = [{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "brandId", l: "Brand", t: "select", req: true, opts: brands.filter(x => !x.deleted).map(x => [x.id, String(x.name)]) },
    { k: "code", l: "Reference", req: true }, { k: "phone", l: "Phone" }, { k: "city", l: "City" }, { k: "address", l: "Address" }];
  return (
    <>
      <RecordHead back="/settings/stores" backLabel="Stores" noImage title={String(b.name)} deleted={b.active === false || !!b.deleted} sub={[brandName, b.code].filter(Boolean).join(" · ")} onEdit={() => setEdit(true)}
        stats={[["Tables", tables.length], ["Devices", myDev.length], ["Delivery zones", myZones.length]]} />
      <RecordTabs tabs={[
        { key: "tax", label: "Tax and receipt", node: <TaxCard key={b.id + "t"} b={b} groups={groups} /> },
        { key: "hours", label: "Business day and hours", node: <HoursCard key={b.id + "h"} b={b} sets={sets} /> },
        { key: "location", label: "Location", node: <LocationCard key={b.id + "l"} b={b} /> },
        { key: "tags", label: "Tags", node: <Tags type="branch" rec={b} /> },
        { key: "orders", label: "Orders and reservations", node: <OrdersCard key={b.id + "o"} b={b} sets={sets} /> },
        { key: "pay", label: "Payment methods", node: <PayCard b={b} pms={pms} /> },
        { key: "tables", label: "Sections and tables", n: tables.length, node: <TablesCard b={b} doc={tdoc} /> },
        { key: "linked", label: "In this store", node: <Linked zones={myZones} devs={myDev} chs={myCh} users={myUsers} sets={sets} charges={charges} /> },
      ]} />
      <EditDrawer col="branches" row={edit ? b : null} fields={fields} title="Store" onClose={() => setEdit(false)}
        check={(d, sid) => stores.some(x => x.id !== sid && live(x) && String(x.code || "").toUpperCase() === String(d.code || "").trim().toUpperCase()) ? "Another store uses this reference." : undefined} />
    </>
  );
}

function TaxCard({ b, groups }: { b: Row; groups: Row[] }) {
  const st = b.settings || {};
  const C = useCard(() => ({ taxGroup: st.taxGroup || "", taxName: st.taxName || "", taxNumber: b.taxNumber || "", receiptHeader: st.receiptHeader || "", receiptFooter: st.receiptFooter || "" }),
    async v => { await putSt(b, { taxGroup: v.taxGroup || null, taxName: v.taxName.trim(), receiptHeader: v.receiptHeader.trim(), receiptFooter: v.receiptFooter.trim() }, { taxNumber: v.taxNumber.trim() }); });
  return (
    <Block title="Tax and receipt" desc="The store's tax details and the texts printed at the top and bottom of its receipts.">
      <div className="divide-y divide-gray-200 dark:divide-gray-800">
        <RowF l="Tax group" help="Used for items that have no tax group of their own.">
          <Select value={C.v.taxGroup || "__none"} onValueChange={x => C.set("taxGroup", x === "__none" ? "" : x)}><SelectTrigger aria-label="Tax group"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="__none">None</SelectItem>{groups.filter(g => !g.deleted).map(g => <SelectItem key={g.id} value={g.id}>{String(g.name)}</SelectItem>)}</SelectContent></Select></RowF>
        <RowF l="Tax registration name" help="Leave empty to use the business's."><Input value={C.v.taxName} maxLength={80} onChange={e => C.set("taxName", e.target.value)} /></RowF>
        <RowF l="Tax number" help="Leave empty to use the business's."><Input value={C.v.taxNumber} maxLength={40} onChange={e => C.set("taxNumber", e.target.value)} /></RowF>
        <RowF l="Receipt header"><Textarea rows={2} maxLength={300} value={C.v.receiptHeader} onChange={e => C.set("receiptHeader", e.target.value)} /></RowF>
        <RowF l="Receipt footer"><Textarea rows={2} maxLength={300} value={C.v.receiptFooter} onChange={e => C.set("receiptFooter", e.target.value)} /></RowF>
      </div>
      {C.bar}
    </Block>);
}

function HoursCard({ b, sets }: { b: Row; sets: Row[] }) {
  const st = b.settings || {}, co: any = sets.find(x => x.id === "company") || {}, o0 = b.open || "11:00", c0 = b.close || "23:30";
  const C = useCard(() => ({ dayStart: st.dayStart || co.dayEnd || "00:00", invEnd: st.invEnd || st.dayStart || co.dayEnd || "00:00", autoDayEnd: st.autoDayEnd !== false,
    hours: Object.fromEntries(DAYS.map(([k]) => [k, { open: o0, close: c0, closed: false, ...(st.hours?.[k] || {}) }])) as Record<string, { open: string; close: string; closed: boolean }> }),
    async v => { const mon = v.hours.mon;
      await putSt(b, { dayStart: v.dayStart, invEnd: v.invEnd, autoDayEnd: v.autoDayEnd, hours: v.hours }, { open: mon.closed ? o0 : mon.open, close: mon.closed ? c0 : mon.close }); });
  const day = (k: string, x: Partial<{ open: string; close: string; closed: boolean }>) => C.set("hours", { ...C.v.hours, [k]: { ...C.v.hours[k], ...x } });
  return (
    <Block title="Business day and hours" desc="When the store's business day starts, and when it's open each day of the week.">
      <div className="divide-y divide-gray-200 dark:divide-gray-800">
        <RowF l="Business day starts" help="Sales before this time count on the previous business day. Set it after closing, e.g. 3:00 AM if you close at 2 AM."><TimeSel label="Business day starts" maxH={12} v={C.v.dayStart} set={x => C.set("dayStart", x)} /></RowF>
        <RowF l="Inventory end of day" help="Inventory transactions after this time count on the next business day."><TimeSel label="Inventory end of day" v={C.v.invEnd} set={x => C.set("invEnd", x)} /></RowF>
        <div className="flex items-center justify-between gap-4 py-3"><span className="flex items-center gap-1.5"><Label htmlFor="st-auto" className="font-medium">Automatic end of day</Label>
          <Info text="At the start time, if the day wasn't ended and all its orders are closed, the store's POS ends it by itself." /></span>
          <Switch id="st-auto" checked={C.v.autoDayEnd} onCheckedChange={x => C.set("autoDayEnd", x)} /></div>
      </div>
      <div className="mt-4 flex items-center justify-between"><h4 className="text-sm font-medium text-gray-900 dark:text-gray-50">Opening hours</h4>
        <Button variant="ghost" className="px-2 py-1 text-blue-600 dark:text-blue-500" onClick={() => C.set("hours", Object.fromEntries(DAYS.map(([k]) => [k, { ...C.v.hours.mon }])))}>Same as Monday for all</Button></div>
      <div className="mt-2 divide-y divide-gray-200 dark:divide-gray-800">{DAYS.map(([k, t]) => { const d = C.v.hours[k]; return (
        <div key={k} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 py-2.5 sm:grid-cols-[8rem_1fr_auto]">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{t}</span>
          <div className="col-span-2 row-start-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:col-span-1 sm:row-start-1 sm:col-start-2">
            <TimeSel label={t + " opens"} dis={d.closed} v={d.open} set={x => day(k, { open: x })} /><span className="text-sm text-gray-500">to</span><TimeSel label={t + " closes"} dis={d.closed} v={d.close} set={x => day(k, { close: x })} /></div>
          <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-start-3 dark:text-gray-300"><Switch checked={!d.closed} onCheckedChange={x => day(k, { closed: !x })} aria-label={t + " open"} />{d.closed ? "Closed" : "Open"}</label>
        </div>); })}</div>
      {C.bar}
    </Block>);
}

function LocationCard({ b }: { b: Row }) {
  const C = useCard(() => ({ lat: b.lat != null ? String(b.lat) : "", lng: b.lng != null ? String(b.lng) : "" }), async v => {
    if ((v.lat && isNaN(+v.lat)) || (v.lng && isNaN(+v.lng))) throw new Stop("The location must be numbers, e.g. 33.89 and 35.50.");
    await put("branches", b.id, { lat: v.lat ? +v.lat : null, lng: v.lng ? +v.lng : null }); });
  const el = useRef<HTMLDivElement>(null), mk = useRef<any>(null), [mapErr, setMapErr] = useState("");
  const setRef = useRef(C.setV); useEffect(() => { setRef.current = C.setV; });
  useEffect(() => { let m: any;
    loadLeaflet().then((L: any) => { if (!el.current) return; m = baseMap(L, el.current); const p = b.lat != null && b.lng != null ? [+b.lat, +b.lng] : null; m.setView(p || LB, p ? 16 : 11);
      const pin = (a: number, c: number) => { if (!mk.current) { mk.current = L.marker([a, c], { draggable: true }).addTo(m); mk.current.on("dragend", (e: any) => { const ll = e.target.getLatLng(); setRef.current(o => ({ ...o, lat: ll.lat.toFixed(6), lng: ll.lng.toFixed(6) })); }); } else mk.current.setLatLng([a, c]); };
      if (p) pin(p[0], p[1]); m.on("click", (e: any) => { pin(e.latlng.lat, e.latlng.lng); setRef.current(o => ({ ...o, lat: e.latlng.lat.toFixed(6), lng: e.latlng.lng.toFixed(6) })); }); setTimeout(() => m.invalidateSize(), 150); })
      .catch(() => setMapErr("The map couldn't load. Type the coordinates instead."));
    return () => { try { m?.remove(); } catch { /* gone */ } mk.current = null; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Block title="Location" desc="Where the store is: tap the map or drag the pin. Delivery and the ordering page use it.">
      {mapErr ? <p className="text-sm text-gray-500">{mapErr}</p> : <div ref={el} className="h-56 w-full overflow-hidden rounded-md border border-gray-200 dark:border-gray-800" />}
      <div className="mt-3 grid grid-cols-2 gap-3"><Input aria-label="Latitude" placeholder="Latitude" value={C.v.lat} onChange={e => C.set("lat", e.target.value)} /><Input aria-label="Longitude" placeholder="Longitude" value={C.v.lng} onChange={e => C.set("lng", e.target.value)} /></div>
      {C.bar}
    </Block>);
}

function OrdersCard({ b, sets }: { b: Row; sets: Row[] }) {
  const rd: any = sets.find(x => x.id === "reservations") || {}, ids: string[] = rd.branchIds || [];
  const C = useCard(() => ({ callCenter: b.callCenter !== false, res: ids.includes(b.id) }), async v => {
    if (v.callCenter !== (b.callCenter !== false)) await put("branches", b.id, { callCenter: v.callCenter });
    const now: string[] = ((sets.find(x => x.id === "reservations") as any)?.branchIds) || [];
    if (v.res !== now.includes(b.id)) await put("settings", "reservations", { branchIds: v.res ? [...now, b.id] : now.filter(x => x !== b.id) }); });
  const tg = (id: string, l: string, help: string, k: "callCenter" | "res") => (
    <div className="flex items-center justify-between gap-4 py-3"><span className="flex items-center gap-1.5"><Label htmlFor={id} className="font-medium">{l}</Label><Info text={help} /></span>
      <Switch id={id} checked={C.v[k]} onCheckedChange={x => C.set(k, x)} /></div>);
  return (
    <Block title="Orders and reservations" desc="Which orders and bookings this store takes besides its own POS.">
      <div className="divide-y divide-gray-200 dark:divide-gray-800">
        {tg("st-cc", "Receive call center, web and API orders", "Off: the call center and the ordering page can't send orders to this store.", "callCenter")}
        {tg("st-res", "Accept online reservations", "Customers can book a table at this store from the ordering page. Booking length and hours are set in Reservations → Online booking.", "res")}
      </div>
      <p className="mt-2 text-sm"><Link to="/reservations" className="text-blue-600 hover:underline dark:text-blue-500">Reservations settings</Link></p>
      {C.bar}
    </Block>);
}

function PayCard({ b, pms }: { b: Row; pms: Row[] }) {
  const all = pms.filter(m => !m.deleted && m.active !== false), off: string[] = ((b.settings || {}).inactivePayments || []).filter((x: string) => all.some(m => m.id === x));
  const [err, setErr] = useState("");
  const save = async (ids: string[]) => { setErr(""); try { await putSt(b, { inactivePayments: ids }); } catch { setErr("Couldn't save. Only the owner or an admin can change stores."); } };
  return (
    <Block title="Payment methods" desc="Payment methods turned off at this store. The POS doesn't offer them here.">
      <PickMany opts={all.map(m => [m.id, String(m.name)] as [string, string])} value={off} ph="Turn off payment methods" onAdd={x => save([...off, x])} onRemove={x => save(off.filter(y => y !== x))} />
      <p className="mt-2 text-sm text-gray-500">{off.length ? `${off.length} turned off. The others are taken here.` : "Every payment method is taken here."}</p>
      <Err t={err} />
    </Block>);
}

function TablesCard({ b, doc }: { b: Row; doc: any }) {
  const list: any[] = doc[b.id] || [], secs: string[] = [...new Set([...(doc[b.id + "__sections"] || []), ...list.map(t => t.section || "")])];
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  return (
    <Block title="Sections and tables" desc="Dine-in sections with their tables. The POS, reservations and table QR codes use them."
      act={<Button variant="secondary" className="gap-1.5" onClick={() => setOpen(null)}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />Add section</Button>}>
      {!secs.length ? <None t="No sections yet. Add one with its number of tables." /> : <div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>Section</TableHeaderCell><TableHeaderCell className="text-right">Tables</TableHeaderCell><TableHeaderCell>Names</TableHeaderCell></TableRow></TableHead>
        <TableBody>{secs.map(sc => { const l = list.filter(t => (t.section || "") === sc); return (
          <TableRow key={sc || "_"} tabIndex={0} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => setOpen(sc)} onKeyDown={e => { if (e.key === "Enter") setOpen(sc); }}>
            <TableCell className="font-medium text-gray-900 dark:text-gray-50">{sc || "No section"}</TableCell><TableCell className="text-right tabular-nums">{l.length}</TableCell>
            <TableCell className="max-w-xs truncate">{l.map(t => tblLbl(String(t.name))).join(", ") || "—"}</TableCell></TableRow>); })}</TableBody></Table></div>}
      {open !== undefined && <SectionDialog b={b.id} list={list} secs={secs} sc={open} onClose={() => setOpen(undefined)} />}
    </Block>);
}

function SectionDialog({ b, list, secs, sc, onClose }: { b: string; list: any[]; secs: string[]; sc: string | null; onClose: () => void }) {
  const isNew = sc === null, nextNo = (l: any[]) => l.reduce((m, t) => Math.max(m, /^\d+$/.test(String(t.name)) ? +t.name : 0), 0) + 1;
  const [name, setName] = useState(sc || ""), [n, setN] = useState("4"), [rows, setRows] = useState<any[]>(() => isNew ? [] : list.filter(t => (t.section || "") === sc).map(t => ({ ...t })));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false);
  const others = secs.filter(x => x && x !== sc);
  const write = async (l: any[], s: string[]) => { setBusy(true); try { await put("settings", "tables", { [b]: l, [b + "__sections"]: s }); onClose(); } catch { setErr("Couldn't save. Only the owner or an admin can change tables."); } setBusy(false); };
  function save() {
    setErr(""); const nm = name.trim();
    if (isNew) { const k = Math.floor(+n || 0); if (!nm) return setErr("Enter the section name."); if (others.some(x => x.toLowerCase() === nm.toLowerCase())) return setErr("That section already exists."); if (!(k >= 1 && k <= 100)) return setErr("Enter 1 to 100 tables.");
      let no = nextNo(list); return void write([...list, ...Array.from({ length: k }, () => ({ id: newId("tb"), name: String(no++), section: nm }))], [...others, nm]); }
    if (sc && !nm) return setErr("Enter the section name."); if (nm && others.some(x => x.toLowerCase() === nm.toLowerCase())) return setErr("That section already exists.");
    if (rows.some(r => !String(r.name).trim())) return setErr("Every table needs a name or number.");
    const names = rows.map(r => String(r.name).trim().toLowerCase()), rest = list.filter(t => (t.section || "") !== sc);
    if (new Set(names).size !== names.length || rest.some(t => names.includes(String(t.name).toLowerCase()))) return setErr("Two tables have the same name.");
    void write([...rest, ...rows.map(r => ({ ...r, name: String(r.name).trim(), section: sc ? nm : "" }))], sc ? [...others, nm] : others);
  }
  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{isNew ? "Add section" : sc ? "Edit section" : "Tables without a section"}</DialogTitle></DialogHeader>
        <div className="mt-4 max-h-[60vh] space-y-4 overflow-y-auto pr-1">
          {(isNew || sc) && <div className="space-y-2"><Label htmlFor="sc-n" className="font-medium">Name</Label><Input id="sc-n" value={name} placeholder="e.g. Terrace" onChange={e => setName(e.target.value)} /></div>}
          {isNew ? <div className="space-y-2"><Label htmlFor="sc-k" className="font-medium">Number of tables</Label><Input id="sc-k" type="number" min={1} max={100} value={n} onChange={e => setN(e.target.value)} /></div>
            : <div><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium text-gray-900 dark:text-gray-50">Tables</span>
                <Button variant="secondary" className="gap-1.5 px-2.5 py-1.5" onClick={() => setRows(r => [...r, { id: newId("tb"), name: String(nextNo([...list, ...r])), section: sc, seats: null }])}><RiAddLine className="size-4" aria-hidden="true" />Add table</Button></div>
              {!rows.length ? <p className="text-sm text-gray-500">No tables.</p> : <div className="space-y-2">{rows.map((r, i) => (
                <div key={r.id} className="grid grid-cols-[1fr_6rem_auto] items-center gap-2">
                  <Input aria-label="Table name" value={r.name} onChange={e => setRows(o => o.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
                  <Input aria-label="Seats" type="number" min={0} placeholder="Seats" value={r.seats ?? ""} onChange={e => setRows(o => o.map((x, j) => j === i ? { ...x, seats: e.target.value === "" ? null : Math.max(0, +e.target.value) } : x))} />
                  <Button variant="ghost" aria-label="Remove table" className="p-1.5" onClick={() => setRows(o => o.filter((_, j) => j !== i))}><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" aria-hidden="true" /></Button></div>))}</div>}</div>}
          <Err t={err} />
          {ask && <div role="alertdialog" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-500/10 dark:text-red-300">
            Delete {sc} and its {rows.length} table{rows.length === 1 ? "" : "s"}?
            <div className="mt-2 flex gap-2"><Button variant="destructive" isLoading={busy} onClick={() => { void write(list.filter(t => (t.section || "") !== sc), others); }}>Yes, delete</Button><Button variant="secondary" onClick={() => setAsk(false)}>Keep it</Button></div></div>}
        </div>
        <DialogFooter className="mt-6 flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {!isNew && sc ? <Button variant="ghost" className="text-red-600 hover:bg-red-50 dark:text-red-500 dark:hover:bg-red-500/10" disabled={busy || ask} onClick={() => setAsk(true)}>Delete</Button> : <span />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row"><Button variant="secondary" disabled={busy} onClick={onClose}>Cancel</Button><Button isLoading={busy} onClick={save}>{isNew ? "Add" : "Save"}</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>);
}

function Linked({ zones, devs, chs, users, sets, charges }: { zones: Row[]; devs: Row[]; chs: Row[]; users: Row[]; sets: Row[]; charges: Row[] }) {
  const dch: any = (sets.find(x => x.id === "dcharges") as any)?.map || {}, chOf = (z: Row) => charges.find(c => c.id === dch[z.id] && !c.deleted);
  const list = (title: string, to: string, rows: [string, string, string][], empty: string) => (
    <div><div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-medium text-gray-900 dark:text-gray-50">{title} <span className="text-gray-500">({rows.length})</span></h4><Link to={to} className="text-sm text-blue-600 hover:underline dark:text-blue-500">Manage</Link></div>
      {!rows.length ? <p className="text-sm text-gray-500">{empty}</p> : <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 dark:divide-gray-800 dark:border-gray-800">{rows.map(([k, a, c]) => (
        <li key={k} className="flex items-center justify-between gap-3 px-3 py-2 text-sm"><span className="truncate font-medium text-gray-900 dark:text-gray-50">{a}</span><span className="shrink-0 text-gray-500">{c}</span></li>))}</ul>}</div>);
  return (
    <Block title="In this store" desc="What belongs to this store. Change them on their own pages.">
      <div className="space-y-6">
        {list("Delivery zones", "/web-ordering/zones", zones.map(z => { const c = chOf(z); return [z.id, String(z.name), c ? money(+c.value || 0) : "No charge"]; }), "No delivery zones.")}
        {list("Devices", "/settings/devices", devs.map(d => [d.id, String(d.name), String(d.type || "").toUpperCase()]), "No devices.")}
        {list("Charges", "/settings/charges", chs.map(c => [c.id, String(c.name), (c.type === "percent" ? (+c.value || 0) + "%" : money(+c.value || 0)) + ((c.orderTypes || []).length ? " · " + [...new Set((c.orderTypes as string[]).map(t => TYPE_LBL[t] || t))].join(", ") : "")]), "No charges.")}
        {list("Users", "/settings/users", users.map(u => [u.id, String(u.name), u.phone || ""]), "No users.")}
      </div>
    </Block>);
}
