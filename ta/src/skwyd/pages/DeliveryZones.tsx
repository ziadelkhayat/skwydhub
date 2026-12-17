import { RiAddLine, RiCloseLine } from "@remixicon/react";
import { TitleActions } from "@/components/shared/page-title";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { BrandStoreFilters } from "../ui/BrandStore";
import { inBS, useBrandStore } from "../ui/brand-store";
import { Label } from "@/components/tremor/Label";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Web Ordering → Delivery Zones: overview map of every zone, the zones table (All / Deleted) and the zone form with the polygon drawn on the map,
// same fields and rules as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Input as TInput } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { newId, put, softDelete, type Row } from "@/lib/db";
import { money, sym } from "@/lib/util";
import { useEffect, useRef, useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { baseMap, loadLeaflet, ZCOL } from "../ui/leaflet";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { overlaps } from "@/lib/geo";

const drawn = (z: Row) => Array.isArray(z.polygon) && z.polygon.length >= 3;

export default function DeliveryZonesPage() {
  const s = useS(["zones", "branches", "brands", "charges", "settings"]), bs = useBrandStore();
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [edit, setEdit] = useState<Row | null | undefined>(undefined);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const bName = (id?: string) => s.branches.find(b => b.id === id)?.name || "";
  const color = (id?: string) => ZCOL[Math.max(0, s.branches.findIndex(b => b.id === id)) % ZCOL.length];
  const dmap: Record<string, string> = (s.settings.find(x => x.id === "dcharges") as any)?.map || {};
  const chargeOf = (z: Row) => { const id = dmap[z.id]; return id ? s.charges.find(c => c.id === id && live(c)) : null; };
  const del = tab === "deleted", qq = q.trim().toLowerCase();
  const rows = s.zones.filter(z => !!z.deleted === del && inBS(s.branches, bs.brand, bs.store, z.branchId) && (!qq || (z.name + " " + bName(z.branchId)).toLowerCase().includes(qq))).sort((a, b) => bName(a.branchId).localeCompare(bName(b.branchId)) || String(a.name).localeCompare(String(b.name)));
  return (
    <>
      <PageBreadcrumb pageTitle="Delivery Zones" />
      <Overview zones={s.zones.filter(z => live(z) && drawn(z) && inBS(s.branches, bs.brand, bs.store, z.branchId))} bName={bName} color={color} onOpen={z => setEdit(z)} />
      <Card className="overflow-hidden mt-6 p-0">
        <div className="flex flex-col gap-4 px-5 py-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2"><SegTabs value={tab} onChange={setTab} items={[["all", "All"], ["deleted", "Deleted"]]} />
            {/* Foodics: brand and store beside the page title, Create Delivery Zone there too; no search box */}
            <TitleActions><BrandStoreFilters brands={s.brands} stores={s.branches} {...bs} /><Button type="button" onClick={() => setEdit(null)} className="gap-2"><RiAddLine className="size-5" />{document.documentElement.classList.contains("bo") ? "Create Delivery Zone" : "Add Delivery Zone"}</Button></TitleActions></div>
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center xl:w-auto in-[.bo]:hidden">
            <TInput type="search" className="flex-1 sm:w-64 sm:flex-initial" placeholder="Search..." value={q} onChange={e => setQ(e.target.value)} />
          </div>
        </div>
        <div className="max-w-full overflow-x-auto border-t border-gray-200 dark:border-gray-800">
          {!rows.length ? <EmptyState text={del ? "No deleted zones" : q ? "No zones match." : "No delivery zones yet"} />
            : <Table className="min-w-full"><TableHead><TableRow>
              {["Zone", "Store", "Delivery Charge"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell className="text-end">Min. Order</TableHeaderCell>{["Est. Time", "Map Area", "Status"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}{del && <TableHeaderCell />}</TableRow></TableHead>
              <TableBody>{rows.map(z => { const c = chargeOf(z); return (
                <TableRow key={z.id} className={del ? "" : "group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => !del && setEdit(z)} {...rowKeys(!del && (() => setEdit(z)))}>
                  <TableCell><span className="flex items-center gap-2 font-medium text-gray-900 dark:text-gray-50"><span className="size-2.5 rounded-full" style={{ background: color(z.branchId) }} />{z.name}</span></TableCell>
                  <TableCell>{bName(z.branchId) || "—"}</TableCell><TableCell>{c ? <>{c.name} <span className="text-gray-500 dark:text-gray-400">{money(+c.value || 0)}</span></> : "—"}</TableCell>
                  <TableCell className="text-end">{z.minOrder != null && z.minOrder !== "" ? money(z.minOrder) : "—"}</TableCell><TableCell>{z.eta ? z.eta + " min" : "—"}</TableCell>
                  <TableCell>{drawn(z) ? <Badge variant="success">Drawn · {z.polygon.length} points</Badge> : <Badge variant="neutral">Not drawn</Badge>}</TableCell>
                  <TableCell>{z.active === false ? <Badge variant="neutral">Off</Badge> : <Badge variant="success">On</Badge>}</TableCell>
                  {del && <TableCell className="text-end"><Button type="button" variant="secondary" onClick={async () => { await softDelete("zones", z.id, false); toast("Zone restored"); }} className="gap-1.5 px-2 py-1 text-xs">Restore</Button></TableCell>}</TableRow>); })}</TableBody></Table>}
        </div>
      </Card>
      {edit !== undefined && <ZoneForm z={edit} s={s} color={color} onClose={() => setEdit(undefined)} />}
    </>
  );
}

function Overview({ zones, bName, color, onOpen }: { zones: Row[]; bName: (id?: string) => string; color: (id?: string) => string; onOpen: (z: Row) => void }) {
  const el = useRef<HTMLDivElement>(null), [err, setErr] = useState(""), key = zones.map(z => z.id + JSON.stringify(z.polygon) + z.active).join();
  const cb = useRef(onOpen); useEffect(() => { cb.current = onOpen; });
  useEffect(() => { let m: any, off = false;
    loadLeaflet().then(L => { if (off || !el.current) return; m = baseMap(L, el.current);
      const layers = zones.map(z => L.polygon(z.polygon, { color: color(z.branchId), weight: 2, fillOpacity: z.active === false ? .03 : .18, dashArray: z.active === false ? "4" : null })
        .bindTooltip(`${z.name} · ${bName(z.branchId)}`, { sticky: true }).on("click", () => cb.current(z)).addTo(m));
      if (layers.length) m.fitBounds(L.featureGroup(layers).getBounds(), { padding: [20, 20] });
      setTimeout(() => m.invalidateSize(), 200);
    }).catch(e => setErr(e.message));
    return () => { off = true; m?.remove(); }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const legend = [...new Set(zones.map(z => z.branchId))];
  return (
    <div className="space-y-3">
      {err ? <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{err}</p> : <div ref={el} className="relative z-0 h-80 isolate sm:h-96" />}
      <div className="flex flex-wrap gap-4 px-5 py-3 text-sm text-gray-600 sm:px-6 dark:text-gray-400">{legend.length ? legend.map(id => <span key={id} className="flex items-center gap-2"><i className="size-3 rounded-full" style={{ background: color(id) }} />{bName(id)}</span>)
        : <span className="text-gray-500 dark:text-gray-400">No zones drawn yet. Add a zone and draw it on the map.</span>}</div>
    </div>);
}

function ZoneForm({ z, s, color, onClose }: { z: Row | null; s: S; color: (id?: string) => string; onClose: () => void }) {
  const [v, setV] = useState({ name: z?.name || "", branchId: z?.branchId || "", minOrder: z?.minOrder == null ? "" : String(z.minOrder), eta: z?.eta == null ? "" : String(z.eta), active: z?.active !== false });
  const [pts, setPts] = useState<[number, number][]>((z?.polygon || []).map((p: number[]) => [p[0], p[1]]));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(p => ({ ...p, [k]: x }));
  async function save() {
    if (!v.name.trim()) return setErr("Zone / area name is required."); if (!v.branchId) return setErr("Delivering store is required.");
    if (pts.length < 3) return setErr("Draw the zone on the map (at least 3 points).");
    // an address in two zones goes to the smaller one, so overlapping zones are allowed but only after a warning
    const hit = s.zones.filter(o => live(o) && o.id !== z?.id && o.active !== false && Array.isArray(o.polygon) && o.polygon.length >= 3 && overlaps(pts, o.polygon));
    if (hit.length && !(await askYes(`This zone overlaps ${hit.map(o => o.name).join(", ")}. An address in both goes to the smaller zone (its store, fee and minimum order).\n\nSave anyway?`, "Save Anyway"))) return;
    setBusy(true);
    try { await put("zones", z?.id || newId("zone"), { name: v.name.trim(), branchId: v.branchId, minOrder: v.minOrder === "" ? null : +v.minOrder, eta: v.eta === "" ? null : +v.eta, active: v.active, polygon: pts.map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]) });
      toast(z ? "Zone saved" : "Zone added"); onClose(); } catch (e: any) { setErr(e?.message || "Couldn't save."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-4xl" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>{z ? "Edit" : "Add"} Delivery Zone</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <F l="Zone / area name" req><Input autoFocus value={v.name} onChange={e => set("name", e.target.value)} /></F>
          <F l="Delivering Store" req><SelectNative value={v.branchId} onChange={e => set("branchId", e.target.value)}><option value="">Choose…</option>{s.branches.filter(b => live(b) && b.active !== false).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</SelectNative></F>
          <F l={`Minimum order (${sym()})`}><Input type="number" min="0" step="any" value={v.minOrder} onChange={e => set("minOrder", e.target.value)} /></F>
          <F l="Estimated Time (min)"><Input type="number" min="0" value={v.eta} onChange={e => set("eta", e.target.value)} /></F>
          <Label className="col-span-full flex cursor-pointer items-center gap-3"><Switch checked={v.active} onCheckedChange={x => set("active", !!x)} /><span className="text-sm font-medium text-gray-900 dark:text-gray-50">Accept orders for this zone</span></Label>
          <F l="Zone Area on the Map" req full help="Click the map to add corners around the area this store delivers to. Drag a corner to adjust it.">
            <ZoneMap pts={pts} setPts={setPts} others={s.zones.filter(o => live(o) && o.id !== z?.id && drawn(o))} color={color} />
            <div className="mt-3 flex flex-wrap items-center gap-3"><Button variant="secondary" type="button" onClick={() => setPts(p => p.slice(0, -1))} className="gap-1.5 px-2.5 py-1.5">Undo last point</Button>
              <Button variant="secondary" type="button" onClick={() => setPts([])} className="gap-1.5 px-2.5 py-1.5">Clear</Button>
              <span className="text-sm text-gray-500 dark:text-gray-400">{pts.length < 3 ? `${pts.length} point${pts.length === 1 ? "" : "s"} · add at least 3` : `${pts.length} points`}</span></div></F>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {z && <Button variant="destructive" type="button" className="sm:me-auto" onClick={async () => { if (await askYes("Delete this zone?", "Delete", true)) { await softDelete("zones", z.id); toast("Zone deleted"); onClose(); } }}>Delete</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>Close</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

function ZoneMap({ pts, setPts, others, color }: { pts: [number, number][]; setPts: React.Dispatch<React.SetStateAction<[number, number][]>>; others: Row[]; color: (id?: string) => string }) {
  const el = useRef<HTMLDivElement>(null), st = useRef<any>({}), [err, setErr] = useState("");
  useEffect(() => { let off = false;
    loadLeaflet().then(L => { if (off || !el.current) return; const m = baseMap(L, el.current);
      others.forEach(o => L.polygon(o.polygon, { color: color(o.branchId), weight: 1, fillOpacity: .08, dashArray: "4", interactive: false }).addTo(m).bindTooltip(o.name));
      const poly = L.polygon(pts, { color: "#185fa5", weight: 2, fillOpacity: .2 }).addTo(m);
      st.current = { L, m, poly, handles: [] };
      m.on("click", (e: any) => setPts(p => [...p, [e.latlng.lat, e.latlng.lng]]));
      if (pts.length >= 3) m.fitBounds(poly.getBounds(), { padding: [20, 20] });
      setTimeout(() => m.invalidateSize(), 150); setTimeout(() => m.invalidateSize(), 450);
    }).catch(e => setErr(e.message));
    return () => { off = true; st.current.m?.remove(); st.current = {}; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // redraw the shape and its draggable corners when the points change
  useEffect(() => { const { L, m, poly } = st.current; if (!L) return;
    poly.setLatLngs(pts); st.current.handles.forEach((h: any) => h.remove());
    st.current.handles = pts.map((p, i) => L.marker(p, { draggable: true, icon: L.divIcon({ className: "", html: '<span style="display:block;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #3b82f6"></span>', iconSize: [12, 12] }) }).addTo(m)
      .on("drag", (e: any) => { const ll = e.target.getLatLng(), n = pts.slice(); n[i] = [ll.lat, ll.lng]; poly.setLatLngs(n); })
      .on("dragend", (e: any) => { const ll = e.target.getLatLng(); setPts(p => p.map((x, j) => j === i ? [ll.lat, ll.lng] : x)); }));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setPts is the parent's state setter and never changes
  }, [pts, err]);
  return err ? <p className="text-sm text-gray-500 dark:text-gray-400">{err}</p> : <div ref={el} className="relative z-0 h-80 overflow-hidden rounded-md border border-gray-200 isolate dark:border-gray-800" />;
}
