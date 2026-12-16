import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiArrowLeftSLine, RiCloseLine, RiDeleteBinLine } from "@remixicon/react";
import { Card } from "@/components/tremor/Card";
import { XLink } from "@/components/shared/xlink";
import { InfoList, PageHead } from "../ui/Record";
import { Section } from "../ui/Section";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Detail pages the lists open, as in the current portal: Modifier Option (ingredients, allergens), Supplier (tags, linked inventory products),
// Inventory Product (units, cost, tags, ingredients, suppliers, levels per location, stock), Warehouse (details, delete its inventory, delete it).
import { PickMany } from "../ui/PickMany";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { put, putTags, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { stockAll } from "./inv-lib";
import { fmtDate, money, sym } from "@/lib/util";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { EditDialog, type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { CRUD } from "../crud/configs";
import { askYes } from "../ui/confirm-lib";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { PickDialog } from "../ui/PickDialog";
import { toast } from "../ui/toast-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { t as tr, tc, nm, ltr } from "@/lib/i18n";

const n2 = (v: any) => (+v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const cost5 = (v: any) => money(+v || 0);
const DEF_ALLERGENS = ["Celery", "Cereals containing gluten", "Crustaceans", "Eggs", "Fish", "Lupin", "Milk", "Molluscs", "Mustard", "Tree nuts", "Peanuts", "Sesame", "Soy", "Sulphites"];
export const Head = ({ back, backTo, title, children }: { back: string; backTo: string; title: string; children?: React.ReactNode }) => <>
  <PageBreadcrumb pageTitle={tr(back)} current={title} />
  <PageHead back={<Button asChild variant="secondary" className="gap-1.5 px-2.5 py-1.5"><Link to={backTo}><RiArrowLeftSLine className="size-4 rtl:-scale-x-100" />{tr(back)}</Link></Button>} title={title} actions={children} /></>;
export const Info = ({ rows }: { rows: [string, React.ReactNode][] }) => <InfoList rows={rows} />;
export const Sec = ({ title, act, children }: { title: React.ReactNode; act?: React.ReactNode; children: React.ReactNode }) => <Section title={title} act={act}>{children}</Section>;
export const None = ({ t }: { t: string }) => <p className="text-sm text-gray-500 dark:text-gray-400">{t}</p>;
export const Missing = ({ back, to }: { back: string; to: string }) => { const nav = useNavigate(); return <><PageBreadcrumb pageTitle={tr(back)} /><EmptyState text={tr("This record wasn't found.")}><Button type="button" variant="secondary" onClick={() => nav(to)}>{tr(back)}</Button></EmptyState></>; };
const useId = () => useSearchParams()[0].get("id") || "";
const setDoc = async (id: string, data: any, msg: string) => { try { await put("settings", id, data); toast(msg); } catch { toast(tr("Couldn't save"), "error"); } };

/* tags of a record: settings "tags" { list:[{id,name,type}], on:{ [type]: { [recordId]: [tagIds] } } } */
export function Tags({ s, type, id }: { s: S; type: string; id: string }) {
  const [open, setOpen] = useState(false), doc: any = s.settings.find(x => x.id === "tags") || {}, list = (doc.list || []).filter((t: any) => t.type === type && !t.deleted);
  const mine: string[] = (((doc.on || {})[type] || {})[id] || []).filter((t: string) => list.some((x: any) => x.id === t));
  return <Sec title={tr("Tags")} act={<Button type="button" variant="secondary" onClick={() => setOpen(true)} className="gap-1.5 px-2.5 py-1.5">{tr("Add")}</Button>}>
    {!mine.length ? <None t={tr("You don't have tags")} /> : <div className="flex flex-wrap gap-2">{mine.map(t => <Badge key={t}>{nm(list.find((x: any) => x.id === t))}</Badge>)}</div>}
    {open && <PickDialog title={tr("Tags")} opts={list.map((t: any) => [t.id, nm(t)])} value={mine} onClose={() => setOpen(false)}
      onSave={async ids => { try { await putTags(type, id, ids); toast(tr("Tags saved")); setOpen(false); } catch { toast(tr("Couldn't save"), "error"); return false; } }} />}
    {!list.length && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{tr("Tags are created in Manage → Tags.")}</p>}
  </Sec>;
}
/* the recipe of a modifier option or a produced inventory product: inventory products in their ingredient unit */
export function Ingredients({ s, col, rec }: { s: S; col: string; rec: Row }) {
  const ings: any[] = rec.ingredients || [], item = (id: string) => s.inv_items.find(x => x.id === id);
  const save = async (l: any[], msg = tr("Ingredients saved")) => { try { await put(col, rec.id, { ingredients: l }); toast(msg); } catch { toast(tr("Couldn't save."), "error"); } };
  const lineCost = (g: any) => { const it = item(g.itemId); return it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0; };
  const opts = s.inv_items.filter(x => live(x) && x.id !== rec.id && !ings.some(g => g.itemId === x.id)).sort((a, b) => a.name.localeCompare(b.name));
  return <Sec title={tr("Ingredients")} act={<div className="flex gap-2"><PickMany label={tr("Add ingredient")} opts={opts.map(x => ({ id: x.id, name: nm(x), sub: x.ingredientUnit || "" }))} onAdd={ids => save([...ings, ...ids.map(v => ({ itemId: v, qty: 1, net: 1, yield: 100 }))], ids.length > 1 ? tr("{n} ingredients added", { n: ids.length }) : tr("Ingredient added"))} /></div>}>
    {!ings.length ? <None t={tr("No ingredients yet.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{[tc("Product", "inventory"), tr("Quantity"), tr("Unit"), tr("Cost"), ""].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
      {ings.map((g, i) => { const it = item(g.itemId); return <TableRow key={g.itemId} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell className="font-medium text-gray-900 dark:text-gray-50">{it ? nm(it) : tr("(deleted item)")}</TableCell>
        <TableCell><Input aria-label={tr("Quantity of {x}", { x: it ? nm(it) : tr("ingredient") })} type="number" min="0" step="any" defaultValue={g.qty} onBlur={e => { if (+e.target.value < 0) { e.target.value = String(g.qty ?? 0); return toast(tr("A quantity can't be below 0."), "error"); }
          if (+e.target.value !== +g.qty) void save(ings.map((x, j) => j === i ? { ...x, qty: +e.target.value || 0, net: +e.target.value || 0 } : x)); }} className="w-28" /></TableCell>
        <TableCell>{it?.ingredientUnit || "—"}</TableCell><TableCell>{cost5(lineCost(g))}</TableCell>
        <TableCell className="text-end"><Button type="button" variant="ghost" aria-label={tr("Remove")} onClick={async () => { if (await askYes(tr("Remove this ingredient?"), tr("Remove"), true)) void save(ings.filter((_, j) => j !== i), tr("Ingredient removed")); }} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>; })}
      <TableRow><TableCell colSpan={3} className="text-end font-medium">{tr("Total")}</TableCell><TableCell className="font-semibold text-gray-900 dark:text-gray-50">{cost5(ings.reduce((a, g) => a + lineCost(g), 0))}</TableCell><TableCell /></TableRow></TableBody></Table></div>}
  </Sec>;
}
export function Allergens({ s, col, rec }: { s: S; col: string; rec: Row }) {
  const [open, setOpen] = useState(false), doc: any = s.settings.find(x => x.id === "allergens") || {}, list: string[] = Array.isArray(doc.list) ? doc.list : DEF_ALLERGENS, mine: string[] = rec.allergens || [];
  // an allergen's shown name: its localized name (Catalog → Allergens) on an Arabic page, else the built-in one's Arabic, else as saved
  const an = (a: string) => nm({ name: tr(a), nameAr: (doc.ar || {})[a] });
  return <Sec title={tr("Allergens")} act={<Button type="button" variant="secondary" onClick={() => setOpen(true)} className="gap-1.5 px-2.5 py-1.5">{tr("Edit")}</Button>}>
    {!mine.length ? <None t={tr("No allergens.")} /> : <div className="flex flex-wrap gap-2">{mine.map(a => <Badge variant="warning" key={a}>{an(a)}</Badge>)}</div>}
    {open && <PickDialog title={tr("Allergens")} opts={list.map(a => [a, an(a)])} value={mine} onClose={() => setOpen(false)} onSave={async v => { try { await put(col, rec.id, { allergens: v }); toast(tr("Allergens saved")); setOpen(false); } catch { toast(tr("Couldn't save"), "error"); return false; } }} />}
  </Sec>;
}

/* nutritional values of an item: product.nutrition { calories, fat, … } */
const NUTR: [string, string, string][] = [["calories", "Calories", "kcal"], ["fat", "Total fat", "g"], ["satFat", "Saturated fat", "g"], ["transFat", "Trans fat", "g"], ["cholesterol", "Cholesterol", "mg"], ["carbs", "Carbohydrate", "g"], ["fiber", "Fiber", "g"], ["sugars", "Total sugars", "g"], ["addedSugars", "Added sugars", "g"], ["protein", "Protein", "g"], ["salt", "Salt", "g"], ["sodium", "Sodium", "mg"], ["caffeine", "Caffeine", "mg"]];
export function Nutrition({ col, rec }: { col: string; rec: Row }) {
  const cur: any = rec.nutrition || {}, [open, setOpen] = useState(false), [v, setV] = useState<Record<string, string>>({});
  const has = (k: string) => cur[k] != null && cur[k] !== "";
  const start = () => { setV(Object.fromEntries(NUTR.map(([k]) => [k, has(k) ? String(cur[k]) : ""]))); setOpen(true); };
  const save = async () => { const o: any = {}; Object.entries(v).forEach(([k, n]) => { if (n.trim() !== "") o[k] = +n; });
    try { await put(col, rec.id, { nutrition: o }); toast(tr("Nutritional values saved")); setOpen(false); } catch { toast(tr("Couldn't save"), "error"); } };
  return <Sec title={tr("Nutritional Values")} act={<Button type="button" variant="secondary" onClick={start} className="gap-1.5 px-2.5 py-1.5">{tr("Edit")}</Button>}>
    {!NUTR.some(([k]) => has(k)) ? <None t={tr("No nutritional values.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{[tc("Ingredient", "nutrition"), tr("Value"), tr("Unit")].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
      {NUTR.filter(([k]) => has(k)).map(([k, l, u]) => <TableRow key={k} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{tr(l)}</TableCell><TableCell>{cur[k]}</TableCell><TableCell>{u}</TableCell></TableRow>)}</TableBody></Table></div>}
    {open && <Dialog open onOpenChange={x => !x && setOpen(false)}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-lg" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{tr("Nutritional Values")}</DialogTitle></DialogHeader>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">{NUTR.map(([k, l, u]) => <F key={k} l={`${tr(l)} (${u})`}><Input type="number" min="0" step="any" value={v[k]} onChange={e => setV(o => ({ ...o, [k]: e.target.value }))} /></F>)}</div>
      <div className="mt-6 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>{tr("Cancel")}</Button><Button type="button" onClick={save}>{tr("Save")}</Button></div><DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>}
  </Sec>;
}

export function OptionPage() {
  const s = useS(["modifier_options", "modifiers", "tax_groups", "inv_items", "settings"]), id = useId(), nav = useNavigate();
  if (!s) return null; const o = s.modifier_options.find(x => x.id === id); if (!o) return <Missing back="Modifier Options" to="/modifier-options" />;
  const fixed = o.costingMethod === "fixed", ingCost = (o.ingredients || []).reduce((a: number, g: any) => { const it = s.inv_items.find(x => x.id === g.itemId); return a + (it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0); }, 0), cost = fixed ? +o.cost || 0 : ingCost, price = +o.price || 0;
  // the option opens on its edit fields (as an item does); Tags, Ingredients, Nutritional Values and Allergens follow on the same page
  return <>
    <EditDialog key={o.id} cfg={CRUD["modifier-options"]} s={s} row={o} onClose={() => nav("/modifier-options")} inline={{
      head: btns => <Head back="Modifier Options" backTo="/modifier-options" title={nm(o)}>{btns}</Head>,
      after: <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">{([[tr(fixed ? "Fixed cost" : "Ingredients cost"), cost5(cost)], [tr("Price"), price ? money(price) : tr("Free")], [tr("Cost %"), price ? (cost / price * 100).toFixed(1) + " %" : "—"]] as [string, string][]).map(([a, b]) =>
        <Card key={a}><p className="text-sm text-gray-500 dark:text-gray-400">{a}</p><p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{b}</p></Card>)}</div>,
    }} />
    <div className="mt-6 space-y-6">
    <Tags s={s} type="option" id={o.id} />
    {!fixed && <Ingredients s={s} col="modifier_options" rec={o} />}
    <Nutrition col="modifier_options" rec={o} />
    <Allergens s={s} col="modifier_options" rec={o} />
    </div>
  </>;
}

/* supplier ⇄ inventory product links, kept in settings "supplier_items" */
function SupLinks({ s, side, id }: { s: S; side: "item" | "sup"; id: string }) {
  const doc: any = s.settings.find(x => x.id === "supplier_items") || {}, links: any[] = (doc.links || []).filter((l: any) => side === "item" ? l.itemId === id : l.supplierId === id); 
  const opts: [string, string][] = side === "item" ? s.suppliers.filter(live).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, nm(x)]) : s.inv_items.filter(live).sort((a, b) => a.name.localeCompare(b.name)).map(x => [x.id, nm(x) + (x.sku ? " · " + x.sku : "")]);
  const all = doc.links || [], [pk, setPk] = useState<any>(null);
  return <Sec title={tr(side === "item" ? "Suppliers" : "Inventory Products")} act={<PickMany label={tr(side === "item" ? "Add supplier" : "Add product")} opts={opts.filter(([v]) => !links.some(l => (side === "item" ? l.supplierId : l.itemId) === v)).map(([v, t]) => ({ id: v, name: t }))}
    onAdd={ids => { const add = ids.map(v => side === "item" ? { supplierId: v, itemId: id } : { supplierId: id, itemId: v }); void setDoc("supplier_items", { links: [...all.filter((x: any) => !add.some(a => a.supplierId === x.supplierId && a.itemId === x.itemId)), ...add] }, ids.length > 1 ? tr("{n} linked", { n: ids.length }) : tr("Linked")); }} />}>
    {!links.length ? <None t={tr(side === "item" ? "Link this product to the suppliers you purchase from." : "Link this supplier to the inventory products you purchase from them.")} /> :
      <Table><TableBody>{links.map(l => { const it = s.inv_items.find(x => x.id === l.itemId), sp = s.suppliers.find(x => x.id === l.supplierId); return <TableRow key={l.supplierId + l.itemId} onClick={() => setPk(l)} title={tr("Set the pack this supplier sells it in")} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900">
        <TableCell>{side === "item" ? <XLink className="text-blue-600 dark:text-blue-500 hover:underline" to={"/supplier?id=" + l.supplierId}>{nm(sp) || "—"}</XLink> : <><XLink className="text-blue-600 dark:text-blue-500 hover:underline" to={"/inv-item?id=" + l.itemId}>{nm(it) || "—"}</XLink> <span className="text-xs text-gray-500 dark:text-gray-400">{it?.sku || ""}</span></>}</TableCell>
        <TableCell className="text-gray-600 dark:text-gray-400">{+l.packSize > 0 ? tr("{pack} of {n} {unit}", { pack: l.packName || tr("Pack"), n: +l.packSize, unit: it?.storageUnit || tr("unit") }) + (l.packCost != null ? " · " + money(+l.packCost) : "") : <span className="text-gray-500 dark:text-gray-400">{tr("No pack size")}</span>}</TableCell>
        <TableCell className="text-end"><Button type="button" variant="ghost" aria-label={tr("Remove")} onClick={async e => { e.stopPropagation(); if (await askYes(tr("Remove this supplier link?"), tr("Remove"), true)) void setDoc("supplier_items", { links: all.filter((x: any) => !(x.supplierId === l.supplierId && x.itemId === l.itemId)) }, tr("Link removed")); }} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>; })}</TableBody></Table>}
    {pk && <PackDialog l={pk} unit={s.inv_items.find(x => x.id === pk.itemId)?.storageUnit || tr("unit")} onClose={() => setPk(null)}
      onSave={async p => { await setDoc("supplier_items", { links: all.map((x: any) => x.supplierId === pk.supplierId && x.itemId === pk.itemId ? { supplierId: x.supplierId, itemId: x.itemId, ...p } : x) }, tr("Pack saved")); setPk(null); }} />}
  </Sec>;
}

/* the pack a supplier sells a product in (a box of 12 kg at 30.00): purchase orders can then be entered and rounded in packs */
function PackDialog({ l, unit, onClose, onSave }: { l: any; unit: string; onClose: () => void; onSave: (p: any) => Promise<void> }) {
  const [v, setV] = useState({ n: l.packName || "", z: l.packSize != null ? String(l.packSize) : "", c: l.packCost != null ? String(l.packCost) : "" }), [err, setErr] = useState("");
  const save = () => { if (v.z.trim() === "" && v.c.trim() === "") return void onSave({});
    if (!(+v.z > 0)) return setErr(tr("Enter how many {unit} are in one pack.", { unit })); if (v.c.trim() !== "" && (isNaN(+v.c) || +v.c < 0)) return setErr(tr("The pack price can't be below 0."));
    void onSave({ packName: v.n.trim() || "Pack", packSize: +v.z, ...(v.c.trim() !== "" ? { packCost: +v.c } : {}) }); };
  return <Dialog open onOpenChange={x => !x && onClose()}><DialogContent className="grid gap-4 text-sm text-gray-700 dark:text-gray-300 sm:max-w-md" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{tr("Supplier Pack")}</DialogTitle></DialogHeader>
    <p className="text-gray-500 dark:text-gray-400">{tr("How this supplier sells it. Purchase orders then show the packs and round up to whole packs. Leave all empty to buy it by the {unit}.", { unit })}</p>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <F l={tr("Pack Name")}><Input value={v.n} placeholder={tr("Box")} onChange={e => setV(o => ({ ...o, n: e.target.value }))} /></F>
      <F l={tr("{unit} Per Pack", { unit })}><Input type="number" min="0" step="any" value={v.z} onChange={e => setV(o => ({ ...o, z: e.target.value }))} /></F>
      <F l={tr("Pack Price ({cur})", { cur: sym() })}><Input type="number" min="0" step="any" value={v.c} onChange={e => setV(o => ({ ...o, c: e.target.value }))} /></F></div>
    {err && <p className="text-red-600 dark:text-red-500">{err}</p>}
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" type="button" onClick={onClose}>{tr("Close")}</Button><Button type="button" onClick={save}>{tr("Save")}</Button></div>
    <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}

export function SupplierPage() {
  const s = useS(["suppliers", "inv_items", "settings"]), id = useId(), nav = useNavigate();
  if (!s) return null; const sp = s.suppliers.find(x => x.id === id); if (!sp) return <Missing back="Suppliers" to="/suppliers" />;
  return <>
    {/* the supplier opens on its edit fields (as an item does); Tags and Inventory Products follow on the same page */}
    <EditDialog key={sp.id} cfg={CRUD.suppliers} s={s} row={sp} onClose={() => nav("/suppliers")} inline={{ head: btns => <Head back="Suppliers" backTo="/suppliers" title={nm(sp)}>{btns}</Head> }} />
    <div className="mt-6 space-y-6">
    <Tags s={s} type="supplier" id={sp.id} />
    <SupLinks s={s} side="sup" id={sp.id} />
    </div>
  </>;
}

export function InvItemPage() {
  const s = useS(["inv_items", "inv_categories", "suppliers", "settings", "branches", "warehouses", "products", "brands"]), id = useId(), nav = useNavigate(), [lv, setLv] = useState<string | null>(null), [stock, setStock] = useState<Record<string, number> | null>(null);
  useEffect(() => { void stockAll().then(({ data }) => { const m: Record<string, number> = {}; (data || []).forEach((r: any) => { if (r.item_id === id) m[r.location_id] = +r.qty; }); setStock(m); }); }, [id]);
  if (!s) return null; const it = s.inv_items.find(x => x.id === id); if (!it) return <Missing back="Products" to="/inv-items" />;
  const locs: [string, string][] = [...s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, nm(b)] as [string, string]), ...s.warehouses.filter(live).map(w => [w.id, nm(w) + (w.reference ? ` (${w.reference})` : "")] as [string, string])];
  const ingCost = (it.ingredients || []).reduce((a: number, g: any) => { const x = s.inv_items.find(y => y.id === g.itemId); return a + (x ? (+g.qty || 0) / (+x.factor || 1) * (+x.cost || 0) : 0); }, 0);
  const levels: any = ((s.settings.find(x => x.id === "inv_levels") as any)?.levels) || {}, mine = levels[it.id] || {}, lvb = Object.entries(mine).filter(([b]) => locs.some(x => x[0] === b)) as [string, any][];
  const usedIn = s.products.filter(p => live(p) && (p.ingredients || []).some((l: any) => l.itemId === it.id));
  return <>
    {/* the product opens on its edit fields (Save and Delete at the top); its tags, ingredients, suppliers, levels, stock and items follow on the same page */}
    <EditDialog key={it.id} cfg={CRUD["inv-items"]} s={s} row={it} onClose={() => nav("/inv-items")} inline={{
      head: btns => <Head back="Products" backTo="/inv-items" title={nm(it)}>{btns}</Head>,
      after: <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">{([[tr("Cost"), it.cost ? `${cost5(it.cost)} / ${it.storageUnit || tr("unit")}` : "—"], ...((it.ingredients || []).length ? [[tr("Total cost of production"), `${cost5(ingCost)} / ${it.storageUnit || tr("unit")}`]] : []),
        [tr("Stock (all places)"), stock === null ? "…" : `${n2(Object.values(stock).reduce((a, b) => a + b, 0))} ${it.storageUnit || ""}`], [tr("Used in"), usedIn.length === 1 ? tr("1 item") : tr("{n} items", { n: usedIn.length })]] as [string, string][]).slice(0, 3).map(([a, b]) =>
        <Card key={a}><p className="text-sm text-gray-500 dark:text-gray-400">{a}</p><p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{b}</p></Card>)}</div>,
    }} />
    <div className="mt-6 space-y-6">
    <Tags s={s} type="inventory" id={it.id} />
    <Ingredients s={s} col="inv_items" rec={it} />
    <SupLinks s={s} side="item" id={it.id} />
    <Sec title={tr("Inventory Levels")} act={<Button type="button" variant="secondary" disabled={lvb.length >= locs.length} onClick={() => setLv("")} className="gap-1.5 px-2.5 py-1.5"><RiAddLine className="size-4" />{tr("Add")}</Button>}>
      {!lvb.length ? <None t={tr("Add the minimum, par and maximum level of this product for a store or warehouse.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Store / Warehouse", "Minimum Level", "Par Level", "Maximum Level", ""].map(h => <TableHeaderCell key={h}>{h && tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {lvb.map(([b, v]) => <TableRow key={b} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 cursor-pointer " + rowRing} onClick={() => setLv(b)} {...rowKeys(() => setLv(b))}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{locs.find(x => x[0] === b)?.[1]}<span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{nm(s.brands.find(x => x.id === s.branches.find(y => y.id === b)?.brandId)) || (s.warehouses.some(w => w.id === b) ? tr("Warehouse") : "")}</span></TableCell><TableCell>{v.min ?? "—"}</TableCell><TableCell>{v.par ?? "—"}</TableCell><TableCell>{v.max ?? "—"}</TableCell>
          <TableCell className="text-end"><Button type="button" variant="ghost" aria-label={tr("Remove")} onClick={async e => { e.stopPropagation(); if (!(await askYes(tr("Remove the levels for this store or warehouse?"), tr("Remove"), true))) return; const o = { ...mine }; delete o[b]; const next = { ...levels }; if (Object.keys(o).length) next[it.id] = o; else delete next[it.id]; void setDoc("inv_levels", { levels: next }, tr("Level removed")); }} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>)}</TableBody></Table></div>}</Sec>
    <Sec title={tr("Stock")}>{stock === null ? <None t={tr("Loading…")} /> : !Object.keys(stock).length ? <None t={tr("Not counted anywhere yet.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>{tr("Store / Warehouse")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Quantity")}</TableHeaderCell></TableRow></TableHead><TableBody>
      {locs.filter(([k]) => stock[k] !== undefined).map(([k, n]) => <TableRow key={k} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{n}</TableCell><TableCell className="text-end">{n2(stock[k])} {it.storageUnit || ""}</TableCell></TableRow>)}</TableBody></Table></div>}</Sec>
    {usedIn.length > 0 && <Sec title={tr("Used In Items")}><div className="flex flex-wrap gap-2">{usedIn.map(p => <XLink key={p.id} to={"/item?id=" + p.id}><Badge>{nm(p)}</Badge></XLink>)}</div></Sec>}
    </div>
    {lv !== null && <LevelsDialog s={s} it={it} loc={lv} free={k => k === lv || !mine[k]} cur={mine} all={levels} onClose={() => setLv(null)} />}
  </>;
}
// one store or warehouse at a time: pick it, then its minimum, par and maximum levels
// the store is picked inside its brand (a business can have several brands, each with its stores); warehouses are their own group
function LevelsDialog({ s, it, loc, free, cur, all, onClose }: { s: S; it: Row; loc: string; free: (k: string) => boolean; cur: any; all: any; onClose: () => void }) {
  const stores = s.branches.filter(x => live(x) && x.active !== false), whs = s.warehouses.filter(live), WH = "__wh";
  const groupOf = (k: string) => whs.some(w => w.id === k) ? WH : stores.find(x => x.id === k)?.brandId || "";
  const brands = s.brands.filter(x => live(x) && stores.some(st => st.brandId === x.id && free(st.id)) || x.id === groupOf(loc));
  const [g, setG] = useState(loc ? groupOf(loc) : brands.length === 1 && !whs.some(w => free(w.id)) ? brands[0].id : "");
  const opts: [string, string][] = g === WH ? whs.filter(w => free(w.id)).map(w => [w.id, nm(w) + (w.reference ? ` (${w.reference})` : "")]) : stores.filter(x => x.brandId === g && free(x.id)).map(x => [x.id, nm(x)]);
  const [b, setB] = useState(loc), [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(["min", "par", "max"].map(x => [x, cur[loc]?.[x] != null ? String(cur[loc][x]) : ""])));
  const save = async () => { const r: any = {}; Object.entries(v).forEach(([k, n]) => { if (n.trim() !== "") r[k] = +n; });
    const o = { ...cur }; if (loc && loc !== b) delete o[loc]; if (Object.keys(r).length) o[b] = r; else delete o[b];
    const next = { ...all }; if (Object.keys(o).length) next[it.id] = o; else delete next[it.id]; await setDoc("inv_levels", { levels: next }, tr("Level saved")); onClose(); };
  return <Dialog open onOpenChange={x => !x && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-md" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{tr(loc ? "Edit Inventory Level" : "Add Inventory Level")}</DialogTitle></DialogHeader>
    <div className="mt-4 grid grid-cols-1 gap-4">
      <F l={tr("Brand")} req><SelectNative value={g} onChange={e => { setG(e.target.value); setB(""); }}><option value="">{tr("Choose…")}</option>{brands.map(x => <option key={x.id} value={x.id}>{nm(x)}</option>)}{whs.some(w => free(w.id) || w.id === loc) && <option value={WH}>{tr("Warehouses")}</option>}</SelectNative></F>
      <F l={tr(g === WH ? "Warehouse" : "Store")} req><SelectNative value={b} disabled={!g} onChange={e => setB(e.target.value)}><option value="">{tr("Choose…")}</option>{opts.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</SelectNative></F>
      {([["min", "Minimum Level"], ["par", "Par Level"], ["max", "Maximum Level"]] as const).map(([k, l]) => <F key={k} l={`${tr(l)} (${it.storageUnit || tr("storage unit")})`}><Input type="number" min="0" step="any" value={v[k]} onChange={e => setV(o => ({ ...o, [k]: e.target.value }))} /></F>)}
    </div>
    <div className="mt-6 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={onClose}>{tr("Cancel")}</Button><Button type="button" disabled={!b} onClick={save}>{tr("Save")}</Button></div><DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}

export function WarehousePage() {
  const s = useS(["warehouses", "brands"]), id = useId(), nav = useNavigate();
  if (!s) return null; const w = s.warehouses.find(x => x.id === id); if (!w) return <Missing back="Warehouses" to="/warehouses" />;
  return <>
    {/* the warehouse opens on its edit fields (as an item does) */}
    <EditDialog key={w.id} cfg={CRUD.warehouses} s={s} row={w} onClose={() => nav("/warehouses")} inline={{ head: btns => <Head back="Warehouses" backTo="/warehouses" title={nm(w)}>{btns}</Head>,
      after: <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">{tr("Created {date}", { date: ltr(fmtDate(w.createdAt)) })}</p> }} />
    <div className="mt-6 space-y-6">
    <Sec title={tr("Delete Inventory")}><p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{tr("If you delete this warehouse inventory, all the data will be permanently deleted.")}</p>
      <Button type="button" variant="destructive" onClick={async () => { if (!(await askYes(tr("Delete all the inventory of {x}? Its stock levels and counts are permanently deleted.", { x: nm(w) }), tr("Delete"), true))) return;
        const { error, count } = await sb.from("stock_counts").delete({ count: "exact" }).eq("branch_id", w.id); if (error) toast(tr("Couldn't delete the inventory: {x}", { x: error.message }), "error"); else if (!count) toast(tr("Nothing was deleted: there is no stock here, or only owners and admins can delete inventory."), "error"); else toast(tr("Inventory deleted")); }}>{tr("Delete Inventory")}</Button></Sec>
    {!w.deleted && <Sec title={tr("Delete Warehouse")}><p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{tr("If you delete this warehouse, all of its data will be deleted.")}</p>
      <Button type="button" variant="destructive" onClick={async () => { if (!(await askYes(tr("Delete the warehouse {x}?", { x: nm(w) }), tr("Delete"), true))) return; try { await put("warehouses", w.id, { deleted: true }); toast(tr("Warehouse deleted")); void nav("/warehouses"); } catch { toast(tr("Couldn't delete the warehouse"), "error"); } }}>{tr("Delete")}</Button></Sec>}
    </div>
  </>;
}

/* a modifier (Sauce, Add Toppings…): its options and the items it is linked to */
export function ModifierPage() {
  const s = useS(["modifiers", "modifier_options", "products", "tax_groups"]), id = useId(), nav = useNavigate(), [newOpt, setNewOpt] = useState(false);
  if (!s) return null; const m = s.modifiers.find(x => x.id === id); if (!m) return <Missing back="Modifiers" to="/modifiers" />;
  const opts = s.modifier_options.filter(o => live(o) && o.modifierId === m.id).sort((a, b) => (+a.sort || 0) - (+b.sort || 0) || a.name.localeCompare(b.name));
  const items = s.products.filter(p => live(p) && (p.modifiers || []).some((l: any) => l.modifierId === m.id)).sort((a, b) => a.name.localeCompare(b.name));
  const link = (p: Row) => (p.modifiers || []).find((l: any) => l.modifierId === m.id) || {};
  const setLink = async (p: Row, d: Record<string, any>, msg = tr("Saved")) => { try { await put("products", p.id, { modifiers: (p.modifiers || []).map((l: any) => l.modifierId === m.id ? { ...l, ...d } : l) }); toast(msg); } catch { toast(tr("Couldn't save."), "error"); } };
  const rule = (l: any) => { const mn = +l.min || 0, mx = +l.max || 0; return mn && mx && mn === mx ? tr("Choose {n}", { n: mn }) : mn && mx ? tr("Choose {a} to {b}", { a: mn, b: mx }) : mn ? tr("At least {n}", { n: mn }) : mx ? tr("Up to {n}", { n: mx }) : tr("Optional"); };
  const optCfg = { ...CRUD["modifier-options"], fields: CRUD["modifier-options"].fields.map(f => f.k === "modifierId" ? { ...f, def: m.id } : f) };
  const Num = ({ p, k }: { p: Row; k: string }) => <Input key={p.id + k + (link(p)[k] ?? "")} type="number" min="0" defaultValue={link(p)[k] ?? 0} aria-label={tr(k === "min" ? "Minimum" : k === "max" ? "Maximum" : "Free")} onBlur={e => { const v = Math.max(0, +e.target.value || 0); if (v !== +(link(p)[k] || 0)) void setLink(p, { [k]: v }); }} className="w-20" />;
  return <>
    {/* the modifier opens on its edit fields (as an item does); Options and Linked Items follow on the same page */}
    <EditDialog key={m.id} cfg={CRUD.modifiers} s={s} row={m} onClose={() => nav("/modifiers")} inline={{
      head: btns => <Head back="Modifiers" backTo="/modifiers" title={nm(m)}>{m.deleted && <Badge variant="error">{tr("Deleted")}</Badge>}{btns}</Head>,
      after: <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">{([[tr("Options"), String(opts.length)], [tr("Linked Items"), String(items.length)], [tr("Free Options"), tr("{a} of {b}", { a: opts.filter(o => !+o.price).length, b: opts.length })]] as [string, string][]).map(([a, b]) =>
        <Card key={a}><p className="text-sm text-gray-500 dark:text-gray-400">{a}</p><p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{b}</p></Card>)}</div>,
    }} />
    <div className="mt-6 space-y-6">
    <Sec title={tr("Options")} act={<Button type="button" onClick={() => setNewOpt(true)} className="gap-1.5 px-2.5 py-1.5"><RiAddLine className="size-4" />{tr("Add Option")}</Button>}>
      {!opts.length ? <None t={tr("No options yet. Add the choices of this modifier, like Spicy or Extra Cheese.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Name", "SKU", "Price", "Tax Group"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {opts.map(o => <TableRow key={o.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell><XLink className="font-medium text-blue-600 dark:text-blue-500 hover:underline" to={"/option?id=" + o.id}>{nm(o)}</XLink></TableCell><TableCell>{o.sku || "—"}</TableCell>
          <TableCell>{+o.price ? money(o.price) : tr("Free")}</TableCell><TableCell>{nm(s.tax_groups.find(g => g.id === o.taxGroup)) || "—"}</TableCell></TableRow>)}</TableBody></Table></div>}
    </Sec>
    <Sec title={tr("Linked Items")} act={<PickMany label={tr("Add item")} opts={s.products.filter(p => live(p) && !items.some(x => x.id === p.id)).sort((a, b) => a.name.localeCompare(b.name)).map(p => ({ id: p.id, name: nm(p), sub: p.sku || "" }))}
      onAdd={async ids => { try { for (const pid of ids) { const p = s.products.find(x => x.id === pid)!; await put("products", pid, { modifiers: [...(p.modifiers || []), { modifierId: m.id, min: 1, max: 1, free: 0 }] }); } toast(ids.length > 1 ? tr("Linked to {n} items", { n: ids.length }) : tr("Linked")); } catch { toast(tr("Couldn't save."), "error"); } }} />}>
      {!items.length ? <None t={tr("Not linked to any item yet. Add the items that ask for this modifier.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Item", "Rule", "Minimum", "Maximum", "Free", ""].map(h => <TableHeaderCell key={h}>{h && tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {items.map(p => <TableRow key={p.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell><XLink className="font-medium text-blue-600 dark:text-blue-500 hover:underline" to={"/item?id=" + p.id}>{nm(p)}</XLink></TableCell><TableCell>{rule(link(p))}</TableCell>
          <TableCell><Num p={p} k="min" /></TableCell><TableCell><Num p={p} k="max" /></TableCell><TableCell><Num p={p} k="free" /></TableCell>
          <TableCell className="text-end"><Button type="button" variant="ghost" aria-label={tr("Unlink {item}", { item: nm(p) })} onClick={async () => { if (await askYes(tr("Remove {x} from {item}?", { x: nm(m), item: nm(p) }), tr("Remove"), true)) { try { await put("products", p.id, { modifiers: (p.modifiers || []).filter((l: any) => l.modifierId !== m.id) }); toast(tr("Removed")); } catch { toast(tr("Couldn't save."), "error"); } } }} className="aspect-square p-1.5"><RiDeleteBinLine className="size-4 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>)}</TableBody></Table></div>}
    </Sec>
    </div>
    {newOpt && <EditDialog cfg={optCfg} s={s} row={null} onClose={() => setNewOpt(false)} />}
  </>;
}
