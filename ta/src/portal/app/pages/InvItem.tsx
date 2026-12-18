// An inventory item's page and a supplier's page (Inventory → Items / Suppliers → a row), as the previous back office's
// (skwyd/pages/Details.tsx): the item's cost, stock per place, its suppliers with the pack each sells it in, its minimum / par /
// maximum levels per store or warehouse, what it's made of (produced items) and the items that use it; the supplier's items.
// Supplier links are kept in settings "supplier_items" ({ links: [{ supplierId, itemId, packName, packSize, packCost }] }) and
// levels in settings "inv_levels" ({ levels: { itemId: { place: { min, par, max } } } }), as before.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine, RiDeleteBinLine, RiPencilLine } from "@remixicon/react";
import { put, softDelete, useCol, type Row } from "@/lib/db";
import { coSet, money } from "@/lib/util";
import { stockAll, supLinks, type SupLink } from "@/skwyd/pages/inv-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { EditDrawer } from "../ui/EditDrawer";
import { AddOne, Block, Err, Ingredients, None } from "../ui/Sections";
import { delInvItem, invCats, invItemFields, n2, SUPPLIER_FIELDS } from "../invdocs-lib";

const live = (r: Row) => !r.deleted;
const byName = (a: Row, b: Row) => String(a.name).localeCompare(String(b.name));
const sym = () => String(coSet().currencySymbol || "").trim() || "$";
const saveLinks = (links: SupLink[]) => put("settings", "supplier_items", { links });

function Back({ to, label }: { to: string; label: string }) {
  return <Link to={to} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />{label}</Link>;
}
function Stat({ l, v }: { l: string; v: string }) { return <Card><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</dd></Card>; }

/** an item's suppliers, or a supplier's items, each with the pack it's sold in */
function SupLinks({ side, id, items, sups, all }: { side: "item" | "sup"; id: string; items: Row[]; sups: Row[]; all: SupLink[] }) {
  const mine = all.filter(l => (side === "item" ? l.itemId : l.supplierId) === id), [pk, setPk] = useState<SupLink | null>(null), [err, setErr] = useState("");
  const opts: [string, string][] = side === "item" ? sups.filter(live).sort(byName).map(x => [x.id, String(x.name)]) : items.filter(live).sort(byName).map(x => [x.id, x.name + (x.sku ? " · " + x.sku : "")]);
  const run = async (f: () => Promise<void>) => { setErr(""); try { await f(); } catch { setErr("Couldn't save. Only the owner or an admin can change this."); } };
  return (
    <Block title={side === "item" ? "Suppliers" : "Inventory items"} desc={side === "item" ? "Who you buy this from. Set the pack each supplier sells it in, so purchase orders round up to whole packs." : "What you buy from this supplier, with the pack they sell each in."}>
      <div className="mb-4"><AddOne opts={opts.filter(([v]) => !mine.some(l => (side === "item" ? l.supplierId : l.itemId) === v))} ph={side === "item" ? "Choose a supplier" : "Choose an inventory item"} label="Add"
        onAdd={v => run(() => saveLinks([...all, side === "item" ? { supplierId: v, itemId: id } : { supplierId: id, itemId: v }]))} /></div>
      {!mine.length ? <None t={side === "item" ? "No suppliers yet." : "No items yet."} /> :
        <TableRoot><Table>
          <TableHead><TableRow><TableHeaderCell>{side === "item" ? "Supplier" : "Item"}</TableHeaderCell><TableHeaderCell>Pack</TableHeaderCell><TableHeaderCell className="text-right"><span className="sr-only">Actions</span></TableHeaderCell></TableRow></TableHead>
          <TableBody>{mine.map(l => { const it = items.find(x => x.id === l.itemId), sp = sups.find(x => x.id === l.supplierId); return (
            <TableRow key={l.supplierId + "|" + l.itemId}>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{side === "item" ? <Link className="hover:underline" to={"/inventory/suppliers/" + l.supplierId}>{sp?.name || "—"}</Link>
                : <Link className="hover:underline" to={"/inventory/items/" + l.itemId}>{it?.name || "—"}{it?.sku ? <span className="ml-2 text-xs font-normal text-gray-500">{it.sku}</span> : null}</Link>}</TableCell>
              <TableCell>{+(l.packSize || 0) > 0 ? `${l.packName || "Pack"} of ${+(l.packSize || 0)} ${it?.storageUnit || "unit"}${l.packCost != null ? " · " + money(+l.packCost) : ""}` : <span className="text-gray-500">By the {it?.storageUnit || "unit"}</span>}</TableCell>
              <TableCell className="whitespace-nowrap text-right">
                <Button variant="ghost" className="p-1.5" aria-label="Set the pack" onClick={() => setPk(l)}><RiPencilLine className="size-4" aria-hidden="true" /></Button>
                <Button variant="ghost" className="p-1.5 text-red-600 dark:text-red-500" aria-label="Remove" onClick={() => { if (confirm(`Remove ${side === "item" ? sp?.name : it?.name}?`)) void run(() => saveLinks(all.filter(x => !(x.supplierId === l.supplierId && x.itemId === l.itemId)))); }}>
                  <RiDeleteBinLine className="size-4" aria-hidden="true" /></Button></TableCell>
            </TableRow>); })}</TableBody>
        </Table></TableRoot>}
      <Err t={err} />
      {pk && <PackDialog l={pk} unit={String(items.find(x => x.id === pk.itemId)?.storageUnit || "unit")} onClose={() => setPk(null)}
        onSave={p => run(async () => { await saveLinks(all.map(x => x.supplierId === pk.supplierId && x.itemId === pk.itemId ? { supplierId: x.supplierId, itemId: x.itemId, ...p } : x)); setPk(null); })} />}
    </Block>);
}

/** the pack a supplier sells an item in (a box of 12 kg at 30.00) */
function PackDialog({ l, unit, onClose, onSave }: { l: SupLink; unit: string; onClose: () => void; onSave: (p: Partial<SupLink>) => Promise<void> }) {
  const [v, setV] = useState({ n: l.packName || "", z: l.packSize != null ? String(l.packSize) : "", c: l.packCost != null ? String(l.packCost) : "" }), [err, setErr] = useState("");
  const save = () => { if (v.z.trim() === "" && v.c.trim() === "") return void onSave({});
    if (!(+v.z > 0)) return setErr(`Enter how many ${unit} are in one pack.`); if (v.c.trim() !== "" && (isNaN(+v.c) || +v.c < 0)) return setErr("The pack price can't be below 0.");
    void onSave({ packName: v.n.trim() || "Pack", packSize: +v.z, ...(v.c.trim() !== "" ? { packCost: +v.c } : {}) }); };
  return (
    <Dialog open onOpenChange={x => !x && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); save(); }}>
          <DialogHeader><DialogTitle>Supplier pack</DialogTitle><DialogDescription className="mt-1 text-sm">How this supplier sells it. Purchase orders show the packs and round up to whole packs. Leave all empty to buy it by the {unit}.</DialogDescription></DialogHeader>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="pk-n">Pack name</Label><Input id="pk-n" placeholder="Box" value={v.n} onChange={e => setV(o => ({ ...o, n: e.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="pk-z">{unit} per pack</Label><Input id="pk-z" type="number" min={0} step="any" value={v.z} onChange={e => setV(o => ({ ...o, z: e.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="pk-c">Pack price ({sym()})</Label><Input id="pk-c" type="number" min={0} step="any" value={v.c} onChange={e => setV(o => ({ ...o, c: e.target.value }))} /></div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

/** minimum, par and maximum for one store or warehouse */
function LevelsDialog({ it, loc, places, cur, all, onClose }: { it: Row; loc: string; places: [string, string][]; cur: Record<string, any>; all: Record<string, any>; onClose: () => void }) {
  const [b, setB] = useState(loc), [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(["min", "par", "max"].map(x => [x, cur[loc]?.[x] != null ? String(cur[loc][x]) : ""]))), [err, setErr] = useState("");
  const free = places.filter(([k]) => k === loc || !cur[k]);
  const save = async () => { const r: any = {}; Object.entries(v).forEach(([k, n]) => { if (n.trim() !== "") r[k] = +n; });
    if (r.min != null && r.max != null && r.min > r.max) return setErr("The minimum can't be above the maximum.");
    const o = { ...cur }; if (loc && loc !== b) delete o[loc]; if (Object.keys(r).length) o[b] = r; else delete o[b];
    const next = { ...all }; if (Object.keys(o).length) next[it.id] = o; else delete next[it.id];
    try { await put("settings", "inv_levels", { levels: next }); onClose(); } catch { setErr("Couldn't save. Only the owner or an admin can change this."); } };
  return (
    <Dialog open onOpenChange={x => !x && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{loc ? "Edit inventory level" : "Add inventory level"}</DialogTitle><DialogDescription className="mt-1 text-sm">In {String(it.storageUnit || "storage units")}. Stock under the minimum shows as low; purchase orders bring it back to par.</DialogDescription></DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2"><Label htmlFor="lv-b">Store or warehouse</Label>
              <Select value={b} onValueChange={setB}><SelectTrigger id="lv-b"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{free.map(([k, n]) => <SelectItem key={k} value={k}>{n}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid grid-cols-3 gap-3">{([["min", "Minimum"], ["par", "Par"], ["max", "Maximum"]] as const).map(([k, l]) =>
              <div key={k} className="space-y-2"><Label htmlFor={"lv-" + k}>{l}</Label><Input id={"lv-" + k} type="number" min={0} step="any" value={v[k]} onChange={e => setV(o => ({ ...o, [k]: e.target.value }))} /></div>)}</div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" disabled={!b}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

/* ---------------- an inventory item ---------------- */
export function InvItem() {
  const { id = "" } = useParams(), nav = useNavigate();
  const items = useCol("inv_items"), cats = useCol("inv_categories") || [], sups = useCol("suppliers") || [], settings = useCol("settings") || [], stores = useCol("branches") || [], whs = useCol("warehouses") || [];
  const products = useCol("products") || [], options = useCol("modifier_options") || [];
  const [edit, setEdit] = useState(false), [lv, setLv] = useState<string | null>(null), [stock, setStock] = useState<Record<string, number> | null>(null), [err, setErr] = useState("");
  useEffect(() => { let off = false; void stockAll().then(({ data }) => { if (off) return; const m: Record<string, number> = {}; (data || []).forEach((r: any) => { if (r.item_id === id) m[r.location_id] = +r.qty; }); setStock(m); }); return () => { off = true; }; }, [id]);
  if (!items) return <p className="text-sm text-gray-500">Loading…</p>;
  const it = items.find(x => x.id === id);
  if (!it) return <div className="py-10"><None t="This inventory item wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/inventory/items"); }}>Back to items</Button></div></div>;
  const places: [string, string][] = [...stores.filter(b => live(b) && b.active !== false).map(b => [b.id, String(b.name)] as [string, string]), ...whs.filter(live).map(w => [w.id, w.name + (w.reference ? ` (${w.reference})` : "")] as [string, string])];
  const levels: Record<string, any> = ((settings.find(x => x.id === "inv_levels") as any)?.levels) || {}, mine: Record<string, any> = levels[it.id] || {}, lvRows = Object.entries(mine).filter(([b]) => places.some(x => x[0] === b));
  const usedIn = products.filter(p => live(p) && (p.ingredients || []).some((l: any) => l.itemId === it.id)), optsIn = options.filter(o => live(o) && (o.ingredients || []).some((l: any) => l.itemId === it.id));
  const ingCost = (it.ingredients || []).reduce((a: number, g: any) => { const x = items.find(y => y.id === g.itemId); return a + (x ? (+g.qty || 0) / (+x.factor || 1) * (+x.cost || 0) : 0); }, 0);
  const unit = String(it.storageUnit || "unit"), total = stock ? Object.values(stock).reduce((a, b) => a + b, 0) : null;
  const save = async (d: Record<string, any>) => { setErr(""); try { await put("inv_items", it.id, d); } catch { setErr("Couldn't save."); } };
  return (
    <>
      <Back to="/inventory/items" label="Inventory items" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><div className="flex items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{it.name}</h1>{it.deleted && <Badge variant="error">Deleted</Badge>}</div>
          <p className="mt-1 text-sm text-gray-500">{[it.sku, it.category, it.barcode].filter(Boolean).join(" · ") || "Inventory item"}</p></div>
        <div className="flex gap-2">{it.deleted ? <Button variant="secondary" onClick={() => { void softDelete("inv_items", it.id, false); }}>Restore</Button> : <>
          <Button variant="secondary" onClick={() => setEdit(true)}>Edit details</Button>
          <Button variant="destructive" onClick={() => { void delInvItem(it, products, options).then(m => { if (m) setErr(m); else void nav("/inventory/items"); }); }}>Delete</Button></>}</div>
      </div>
      <Err t={err} />
      <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat l={(it.ingredients || []).length ? "Cost of production" : "Cost"} v={`${money((it.ingredients || []).length ? ingCost : +it.cost || 0)} / ${unit}`} />
        <Stat l="Stock (all places)" v={total == null ? "…" : `${n2(total)} ${unit}`} />
        <Stat l="Used in" v={`${usedIn.length + optsIn.length} item${usedIn.length + optsIn.length === 1 ? "" : "s"}`} />
      </dl>
      <div className="mt-10 space-y-10">
        <SupLinks side="item" id={it.id} items={items} sups={sups} all={supLinks(settings)} />
        <Block title="Inventory levels" desc="The minimum, par and maximum to keep at each store or warehouse. Inventory → Stock shows what's low.">
          <div className="mb-4"><Button variant="secondary" disabled={lvRows.length >= places.length} onClick={() => setLv("")}>Add level</Button></div>
          {!lvRows.length ? <None t="No levels yet." /> :
            <TableRoot><Table>
              <TableHead><TableRow><TableHeaderCell>Store / warehouse</TableHeaderCell>{["Minimum", "Par", "Maximum"].map(h => <TableHeaderCell key={h} className="text-right">{h}</TableHeaderCell>)}<TableHeaderCell className="text-right"><span className="sr-only">Actions</span></TableHeaderCell></TableRow></TableHead>
              <TableBody>{lvRows.map(([b, v]) => (
                <TableRow key={b} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => setLv(b)}>
                  <TableCell className="font-medium text-gray-900 dark:text-gray-50">{places.find(x => x[0] === b)?.[1]}</TableCell>
                  {(["min", "par", "max"] as const).map(k => <TableCell key={k} className="text-right tabular-nums">{v[k] ?? "—"}</TableCell>)}
                  <TableCell className="text-right"><Button variant="ghost" className="p-1.5 text-red-600 dark:text-red-500" aria-label="Remove" onClick={e => { e.stopPropagation(); if (!confirm("Remove the levels for this place?")) return;
                    const o = { ...mine }; delete o[b]; const next = { ...levels }; if (Object.keys(o).length) next[it.id] = o; else delete next[it.id]; void put("settings", "inv_levels", { levels: next }).catch(() => setErr("Couldn't save.")); }}>
                    <RiDeleteBinLine className="size-4" aria-hidden="true" /></Button></TableCell>
                </TableRow>))}</TableBody>
            </Table></TableRoot>}
        </Block>
        <Block title="Stock" desc="What each place has now, from counts, purchases, transfers, production and sales.">
          {stock === null ? <None t="Loading…" /> : !places.some(([k]) => stock[k] !== undefined) ? <None t="Not counted anywhere yet." /> :
            <TableRoot><Table><TableHead><TableRow><TableHeaderCell>Store / warehouse</TableHeaderCell><TableHeaderCell className="text-right">Quantity</TableHeaderCell></TableRow></TableHead>
              <TableBody>{places.filter(([k]) => stock[k] !== undefined).map(([k, n]) => <TableRow key={k}><TableCell>{n}</TableCell><TableCell className="text-right tabular-nums">{n2(stock[k])} {unit}</TableCell></TableRow>)}</TableBody></Table></TableRoot>}
        </Block>
        <Ingredients p={it} inv={items.filter(x => x.id !== it.id)} save={save} what={"unit of " + it.name} />
        <Block title="Used in" desc="Items and options that use it as an ingredient.">
          {!usedIn.length && !optsIn.length ? <None t="Not used as an ingredient yet." /> :
            <div className="flex flex-wrap gap-2">{usedIn.map(p => <Link key={p.id} to={"/catalog/items/" + p.id}><Badge variant="default">{p.name}</Badge></Link>)}
              {optsIn.map(o => <Link key={o.id} to={"/catalog/options/" + o.id}><Badge variant="neutral">{o.name}</Badge></Link>)}</div>}
        </Block>
      </div>
      {edit && <EditDrawer col="inv_items" row={it} fields={invItemFields(invCats(cats, items))} title="Inventory item" onClose={() => setEdit(false)} />}
      {lv !== null && <LevelsDialog it={it} loc={lv} places={places} cur={mine} all={levels} onClose={() => setLv(null)} />}
    </>);
}

/* ---------------- a supplier ---------------- */
export function Supplier() {
  const { id = "" } = useParams(), nav = useNavigate();
  const sups = useCol("suppliers"), items = useCol("inv_items") || [], settings = useCol("settings") || [], docs = useCol("inv_docs") || [];
  const [edit, setEdit] = useState(false), [err, setErr] = useState("");
  if (!sups) return <p className="text-sm text-gray-500">Loading…</p>;
  const sp = sups.find(x => x.id === id);
  if (!sp) return <div className="py-10"><None t="This supplier wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/inventory/suppliers"); }}>Back to suppliers</Button></div></div>;
  const bought = docs.filter(d => live(d) && d.kind === "purchase" && d.supplierId === sp.id && d.status === "closed");
  const spent = bought.reduce((a, d) => a + (d.items || []).reduce((x: number, l: any) => x + (+l.qty || 0) * (+l.cost || 0), 0), 0);
  return (
    <>
      <Back to="/inventory/suppliers" label="Suppliers" />
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><div className="flex items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{sp.name}</h1>{sp.deleted && <Badge variant="error">Deleted</Badge>}</div>
          <p className="mt-1 text-sm text-gray-500">{[sp.code, sp.contactName, sp.phone, sp.email].filter(Boolean).join(" · ") || "Supplier"}</p></div>
        <div className="flex gap-2">{sp.deleted ? <Button variant="secondary" onClick={() => { void softDelete("suppliers", sp.id, false); }}>Restore</Button> : <>
          <Button variant="secondary" onClick={() => setEdit(true)}>Edit details</Button>
          <Button variant="destructive" onClick={() => { if (confirm(`Delete ${sp.name}? You can restore it from Deleted under Suppliers.`)) void softDelete("suppliers", sp.id).then(() => { void nav("/inventory/suppliers"); }, () => setErr("Couldn't delete it.")); }}>Delete</Button></>}</div>
      </div>
      <Err t={err} />
      <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat l="Items" v={String(supLinks(settings).filter(l => l.supplierId === sp.id).length)} />
        <Stat l="Purchases received" v={String(bought.length)} />
        <Stat l="Total bought" v={money(spent)} />
      </dl>
      {sp.address || sp.notes ? <p className="mt-4 text-sm text-gray-500">{[sp.address, sp.notes].filter(Boolean).join(" · ")}</p> : null}
      <div className="mt-10"><SupLinks side="sup" id={sp.id} items={items} sups={sups} all={supLinks(settings)} /></div>
      {edit && <EditDrawer col="suppliers" row={sp} fields={SUPPLIER_FIELDS} title="Supplier" onClose={() => setEdit(false)} />}
    </>);
}
