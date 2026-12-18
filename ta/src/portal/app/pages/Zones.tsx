// Settings → Delivery zones: a map of every zone (coloured by store), the zones table, and the zone dialog where the area
// is drawn on the map (click to add corners, drag to move them). Same fields and rules as the old page: an overlap asks
// first (an address in two zones goes to the smaller one); the fee comes from the zone's delivery charge.
import { useEffect, useRef, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { newId, put, softDelete, useCol, type Row } from "@/lib/db";
import { overlaps } from "@/lib/geo";
import { money, sym } from "@/lib/util";
import { baseMap, loadLeaflet, ZCOL } from "@/skwyd/ui/leaflet";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { ListTable } from "../ui/ListTable";
import { Err } from "../ui/Sections";
import { Fld } from "../ui/Form";
import { Head } from "./Catalog";

const live = (r: Row) => !r.deleted;
const drawn = (z: Row) => Array.isArray(z.polygon) && z.polygon.length >= 3;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });

export default function Zones() {
  const zones = useCol("zones"), stores = useCol("branches") || [], charges = useCol("charges") || [], sets = useCol("settings") || [];
  const [edit, setEdit] = useState<Row | null | undefined>(undefined), [del, setDel] = useState(false), [err, setErr] = useState("");
  const sName = (id?: string) => String(stores.find(b => b.id === id)?.name || "");
  const color = (id?: string) => ZCOL[Math.max(0, stores.findIndex(b => b.id === id)) % ZCOL.length];
  const dmap: Record<string, string> = (sets.find(x => x.id === "dcharges") as any)?.map || {};
  const chargeOf = (z: Row) => { const id = dmap[z.id]; return id ? charges.find(c => c.id === id && live(c)) : null; };
  const rows = zones ? zones.filter(z => !!z.deleted === del).sort((a, b) => sName(a.branchId).localeCompare(sName(b.branchId)) || String(a.name).localeCompare(String(b.name))) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: z => `${z.name || ""} ${sName(z.branchId)}`, header: sortHead("Zone"), meta: meta("Zone"), enableHiding: false,
      cell: ({ row }) => <span className="flex items-center gap-2 font-medium text-gray-900 dark:text-gray-50"><span className="size-2.5 shrink-0 rounded-full" style={{ background: color(row.original.branchId) }} aria-hidden="true" />{row.original.name}</span> },
    { id: "store", accessorFn: z => sName(z.branchId) || "—", header: sortHead("Store"), filterFn: "arrIncludesSome", meta: meta("Store") },
    { id: "fee", accessorFn: z => { const c = chargeOf(z); return c ? `${c.name} ${money(+c.value || 0)}` : "—"; }, header: sortHead("Delivery charge"), meta: meta("Delivery charge") },
    { id: "min", accessorFn: z => (z.minOrder != null && z.minOrder !== "" ? +z.minOrder : -1), header: sortHead("Min. order"), cell: ({ getValue }) => <span className="tabular-nums">{getValue() >= 0 ? money(getValue()) : "—"}</span>, meta: meta("Min. order", "text-right") },
    { id: "eta", accessorFn: z => (z.eta ? z.eta + " min" : "—"), header: sortHead("Time"), meta: meta("Time") },
    { id: "area", accessorFn: z => (drawn(z) ? "Drawn" : "Not drawn"), header: sortHead("Map"), cell: ({ row }) => drawn(row.original) ? <Badge variant="success">{row.original.polygon.length} points</Badge> : <Badge variant="warning">Not drawn</Badge>, meta: meta("Map") },
    { id: "on", accessorFn: z => (z.active === false ? "Off" : "On"), header: sortHead("Orders"), cell: ({ getValue }) => <Badge variant={getValue() === "On" ? "success" : "neutral"}>{getValue()}</Badge>, meta: meta("Orders") },
    ...(del ? [{ id: "restore", header: "", meta: meta("", "text-right"),
      cell: ({ row }: any) => <Button variant="secondary" className="py-1" onClick={(e: React.MouseEvent) => { e.stopPropagation(); void softDelete("zones", row.original.id, false).catch(() => setErr("Couldn't restore it.")); }}>Restore</Button> }] : []),
  ];
  const shown = (zones || []).filter(z => live(z) && drawn(z));
  return (
    <>
      <Head title="Delivery zones" desc="The areas each store delivers to, with their minimum order and delivery time. Click a zone on the map or in the list to edit it." onNew={del ? undefined : () => setEdit(null)} label="Add zone"
        extra={<Button variant="secondary" onClick={() => setDel(!del)}>{del ? "Back to the list" : `Deleted (${(zones || []).filter(z => z.deleted).length})`}</Button>} />
      {!del && <Card className="mb-6 overflow-hidden p-0"><Overview zones={shown} sName={sName} color={color} onOpen={setEdit} /></Card>}
      <Err t={err} />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search zones..." exportName="Delivery zones" empty={del ? "No deleted zones." : "No delivery zones yet."}
        onRowClick={del ? undefined : setEdit} filters={[{ column: "store", title: "Store", type: "checkbox", options: stores.filter(live).map(b => ({ label: String(b.name), value: String(b.name) })) }]} />
      {edit !== undefined && zones && <ZoneForm z={edit} zones={zones} stores={stores} color={color} charges={charges} dmap={dmap} onClose={() => setEdit(undefined)} />}
    </>
  );
}

function Overview({ zones, sName, color, onOpen }: { zones: Row[]; sName: (id?: string) => string; color: (id?: string) => string; onOpen: (z: Row) => void }) {
  const el = useRef<HTMLDivElement>(null), [err, setErr] = useState(""), key = zones.map(z => z.id + JSON.stringify(z.polygon) + z.active).join();
  const cb = useRef(onOpen); useEffect(() => { cb.current = onOpen; });
  useEffect(() => {
    let m: any, off = false;
    loadLeaflet().then(L => {
      if (off || !el.current) return; m = baseMap(L, el.current);
      const layers = zones.map(z => L.polygon(z.polygon, { color: color(z.branchId), weight: 2, fillOpacity: z.active === false ? 0.03 : 0.18, dashArray: z.active === false ? "4" : null })
        .bindTooltip(`${z.name} · ${sName(z.branchId)}`, { sticky: true }).on("click", () => cb.current(z)).addTo(m));
      if (layers.length) m.fitBounds(L.featureGroup(layers).getBounds(), { padding: [20, 20] });
      setTimeout(() => m.invalidateSize(), 200);
    }).catch(e => setErr(e.message));
    return () => { off = true; m?.remove(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const legend = [...new Set(zones.map(z => z.branchId))];
  return (
    <>
      {err ? <p className="p-6 text-sm text-gray-500">{err}</p> : <div ref={el} className="relative isolate z-0 h-80 sm:h-96" />}
      <div className="flex flex-wrap gap-4 border-t border-gray-200 px-4 py-3 text-sm text-gray-600 dark:border-gray-800 dark:text-gray-400">{legend.length
        ? legend.map(id => <span key={id} className="flex items-center gap-2"><span className="size-3 rounded-full" style={{ background: color(id) }} aria-hidden="true" />{sName(id)}</span>)
        : <span>No zones drawn yet. Add a zone and draw it on the map.</span>}</div>
    </>
  );
}

// only fixed-amount charges that apply to delivery orders alone can be a delivery charge (as the old Delivery Charges page)
const dcCharges = (charges: Row[]) => charges.filter(c => live(c) && c.active !== false && (c.type || "fixed") === "fixed" && (c.orderTypes || []).length && c.orderTypes.every((t: string) => t === "delivery"));
function ZoneForm({ z, zones, stores, color, charges, dmap, onClose }: { z: Row | null; zones: Row[]; stores: Row[]; color: (id?: string) => string; charges: Row[]; dmap: Record<string, string>; onClose: () => void }) {
  const [charge, setCharge] = useState(z ? dmap[z.id] || "" : "");
  const [v, setV] = useState({ name: String(z?.name || ""), branchId: String(z?.branchId || ""), minOrder: z?.minOrder == null ? "" : String(z.minOrder), eta: z?.eta == null ? "" : String(z.eta), active: z?.active !== false });
  const [pts, setPts] = useState<[number, number][]>((z?.polygon || []).map((p: number[]) => [p[0], p[1]]));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(p => ({ ...p, [k]: x }));
  async function save() {
    if (!v.name.trim()) return setErr("Enter the zone or area name."); if (!v.branchId) return setErr("Choose the store that delivers here.");
    if (pts.length < 3) return setErr("Draw the zone on the map (at least 3 corners).");
    // an address in two zones goes to the smaller one, so overlapping zones are allowed, but only after asking
    const hit = zones.filter(o => live(o) && o.id !== z?.id && o.active !== false && drawn(o) && overlaps(pts, o.polygon));
    if (hit.length && !confirm(`This zone overlaps ${hit.map(o => o.name).join(", ")}. An address in both goes to the smaller zone (its store, fee and minimum order).\n\nSave anyway?`)) return;
    setBusy(true); setErr("");
    try {
      const zid = z?.id || newId("zone"), c = charges.find(x => x.id === charge);
      // the zone's delivery fee is its delivery charge's amount (settings "dcharges" maps zones to charges)
      await put("zones", zid, { name: v.name.trim(), branchId: v.branchId, minOrder: v.minOrder === "" ? null : +v.minOrder, eta: v.eta === "" ? null : +v.eta, active: v.active, polygon: pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), fee: c ? +c.value || 0 : 0 });
      if ((dmap[zid] || "") !== charge) { const map = { ...dmap }; if (c) map[zid] = c.id; else delete map[zid]; await put("settings", "dcharges", { map }); }
      onClose();
    } catch (e: any) { setErr(e?.message || "Couldn't save."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{z ? "Edit zone" : "Add zone"}</DialogTitle></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Fld id="z-n" l="Zone or area name" req><Input id="z-n" value={v.name} onChange={e => set("name", e.target.value)} /></Fld>
            <Fld id="z-s" l="Delivering store" req><Select value={v.branchId} onValueChange={x => set("branchId", x)}><SelectTrigger id="z-s"><SelectValue placeholder="Choose…" /></SelectTrigger>
              <SelectContent>{stores.filter(b => live(b) && b.active !== false).map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld id="z-m" l={`Minimum order (${sym()})`}><Input id="z-m" type="number" min={0} step="any" value={v.minOrder} onChange={e => set("minOrder", e.target.value)} /></Fld>
            <Fld id="z-e" l="Delivery time (minutes)"><Input id="z-e" type="number" min={0} value={v.eta} onChange={e => set("eta", e.target.value)} /></Fld>
            <Fld id="z-c" l="Delivery charge" full help={dcCharges(charges).length ? "The fee customers pay for delivery here. Web ordering and call center orders use it." : "Add a fixed-amount charge for Delivery only in Settings → Charges to set a fee."}>
              <Select value={charge || "__none"} onValueChange={x => setCharge(x === "__none" ? "" : x)}><SelectTrigger id="z-c"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__none">No charge (free delivery)</SelectItem>{dcCharges(charges).map(c => <SelectItem key={c.id} value={c.id}>{String(c.name)} · {money(+c.value || 0)}</SelectItem>)}</SelectContent></Select></Fld>
            <Label className="flex items-center gap-3 sm:col-span-2"><Switch checked={v.active} onCheckedChange={x => set("active", x)} /><span className="font-medium">Take orders for this zone</span></Label>
            <Fld l="Area on the map" req full help="Click the map to add corners around the area. Drag a corner to move it. Other zones show dashed.">
              <ZoneMap pts={pts} setPts={setPts} others={zones.filter(o => live(o) && o.id !== z?.id && drawn(o))} color={color} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button type="button" variant="secondary" disabled={!pts.length} onClick={() => setPts(p => p.slice(0, -1))}>Undo last corner</Button>
                <Button type="button" variant="secondary" disabled={!pts.length} onClick={() => setPts([])}>Clear</Button>
                <span className="text-sm text-gray-500">{pts.length < 3 ? `${pts.length} corner${pts.length === 1 ? "" : "s"} · add at least 3` : `${pts.length} corners`}</span>
              </div>
            </Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{z && <Button type="button" variant="destructive" disabled={busy} onClick={() => { if (confirm("Delete this zone?")) void softDelete("zones", z.id).then(onClose, () => setErr("Couldn't delete it.")); }}>Delete</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ZoneMap({ pts, setPts, others, color }: { pts: [number, number][]; setPts: React.Dispatch<React.SetStateAction<[number, number][]>>; others: Row[]; color: (id?: string) => string }) {
  const el = useRef<HTMLDivElement>(null), st = useRef<any>({}), [err, setErr] = useState("");
  useEffect(() => {
    let off = false;
    loadLeaflet().then(L => {
      if (off || !el.current) return; const m = baseMap(L, el.current);
      others.forEach(o => L.polygon(o.polygon, { color: color(o.branchId), weight: 1, fillOpacity: 0.08, dashArray: "4", interactive: false }).addTo(m).bindTooltip(o.name));
      const poly = L.polygon(pts, { color: "#2563eb", weight: 2, fillOpacity: 0.2 }).addTo(m);
      st.current = { L, m, poly, handles: [] };
      m.on("click", (e: any) => setPts(p => [...p, [e.latlng.lat, e.latlng.lng]]));
      if (pts.length >= 3) m.fitBounds(poly.getBounds(), { padding: [20, 20] });
      setTimeout(() => m.invalidateSize(), 150); setTimeout(() => m.invalidateSize(), 450);
    }).catch(e => setErr(e.message));
    return () => { off = true; st.current.m?.remove(); st.current = {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // redraw the shape and its draggable corners when the points change
  useEffect(() => {
    const { L, m, poly } = st.current; if (!L) return;
    poly.setLatLngs(pts); st.current.handles.forEach((h: any) => h.remove());
    st.current.handles = pts.map((p, i) => L.marker(p, { draggable: true, icon: L.divIcon({ className: "", html: '<span style="display:block;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #2563eb"></span>', iconSize: [12, 12] }) }).addTo(m)
      .on("drag", (e: any) => { const ll = e.target.getLatLng(), n = pts.slice(); n[i] = [ll.lat, ll.lng]; poly.setLatLngs(n); })
      .on("dragend", (e: any) => { const ll = e.target.getLatLng(); setPts(q => q.map((x, j) => (j === i ? [ll.lat, ll.lng] : x))); }));
  }, [pts, err]); // eslint-disable-line react-hooks/exhaustive-deps
  return err ? <p className="text-sm text-gray-500">{err}</p> : <div ref={el} className="relative isolate z-0 h-80 overflow-hidden rounded-md border border-gray-200 dark:border-gray-800" />;
}
