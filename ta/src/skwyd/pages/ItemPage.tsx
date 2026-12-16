import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { Label } from "@/components/tremor/Label";
import { RiCloseLine, RiDeleteBinLine, RiPencilLine } from "@remixicon/react";
import { Card } from "@/components/tremor/Card";
import { refClean } from "@/lib/ref";
import { XLink } from "@/components/shared/xlink";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
// An item's page (Catalog → Items → an item), laid out and behaving like an inventory product's page:
// back button, details tiles, then Tags, Variants, Modifiers, Ingredients, Nutritional Values and Allergens (as in the current portal). Store prices, active and out of stock are set in Sales Channels.
import { PickMany } from "../ui/PickMany";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { newId, put, type Row } from "@/lib/db";
import { SelectNative } from "@/components/tremor/SelectNative";
import { money } from "@/lib/util";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { EditDialog, type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { CRUD } from "../crud/configs";
import { toast } from "../ui/toast-lib";
import { askYes } from "../ui/confirm-lib";
import { Allergens, Head, Ingredients, Missing, None, Nutrition, Sec, Tags } from "./Details";
import { ComboChoices } from "./ComboChoices";
import { t as tr, nm } from "@/lib/i18n";

export default function ItemPage() {
  const [sp] = useSearchParams(); const id = sp.get("id") || "";
  const s = useS(["products", "categories", "tax_groups", "modifiers", "modifier_options", "inv_items", "settings", "variant_sets"]);
  const nav = useNavigate(), [addV, setAddV] = useState(false), [editV, setEditV] = useState<{ v: any; k: Row } | null>(null);
  if (!s) return null;
  const p = s.products.find(x => x.id === id);
  if (!p) return <Missing back="Items" to="/products" />;
  const combo = !!p.combo, back = combo ? "/combos" : "/products";
  const save = async (data: Record<string, any>, msg = tr("Item saved")) => { try { await put("products", p.id, data); toast(msg); } catch (e: any) { toast(e?.message || tr("Couldn't save."), "error"); } };
  const links: any[] = p.modifiers || [];
  const costOf = (q: Row) => q.costingMethod === "fixed" ? +q.cost || 0 : (q.ingredients || []).reduce((a: number, g: any) => { const it = s.inv_items.find(x => x.id === g.itemId); return a + (it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0); }, 0);
  // a combo costs what its picks cost: here the cheapest item of each group, as many as it picks
  const comboCost = () => (p.combo?.groups || []).reduce((a: number, g: any) => { const c = (g.items || []).map((it: any) => s.products.find(x => x.id === it.productId)).filter(Boolean).map((q: Row) => costOf(q));
    return a + (c.length ? Math.min(...c) * Math.max(1, +g.pick || 1) : 0); }, 0);
  const cost = combo ? comboCost() : costOf(p as Row), price = +p.price || 0;
  const kids = (p.variants || []).map((v: any) => ({ v, k: s.products.find(x => x.id === v.productId && live(x)) })).filter((x: any) => x.k);
  const par = s.products.find(x => live(x) && (x.variants || []).some((v: any) => v.productId === p.id));
  const vset = (q: Row) => { const vs = s.variant_sets.find(x => x.id === q.variantSetId); return vs ? nm(vs) : tr("Variant"); };
  // remove a variant: its item is deleted (past orders keep it); when the last one goes, its modifiers and ingredients come back to this item
  const removeV = async (v: any, k: Row) => {
    if (!(await askYes(tr("Remove the {v} variant? {item} is deleted; its past orders are kept.", { v: v.name, item: nm(k) }), tr("Remove"), true))) return;
    try { const rest = (p.variants || []).filter((x: any) => x.productId !== k.id);
      await put("products", k.id, { deleted: true });
      await put("products", p.id, rest.length ? { variants: rest } : { variants: [], variantSetId: null, modifiers: k.modifiers || [], ingredients: k.ingredients || [] });
      toast(tr("Variant removed")); } catch (e: any) { toast(e?.message || tr("Couldn't remove."), "error"); } };
  const mods = s.modifiers.filter(m => live(m) && !links.some(l => l.modifierId === m.id)).sort((a, b) => a.name.localeCompare(b.name));

  // the item opens on its edit fields; Tags, Variants, Modifiers, Ingredients, Nutritional Values and Allergens follow on the same page
  const noteVar = <None t={par ? tr("This item is a variant of {item}.", { item: nm(par) }) : tr("This item has variants: each variant has its own modifiers, ingredients and allergens.")} />;
  return <>
    <EditDialog key={p.id} cfg={combo ? CRUD.combos : CRUD.products} s={s} row={p as Row} onClose={() => nav(back)} inline={{
      head: btns => <Head back={combo ? "Combos" : "Items"} backTo={back} title={nm(p)}>{p.deleted && <Badge variant="error">{tr("Deleted")}</Badge>}{btns}</Head>,
      after: <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">{([[tr(combo ? "Cost (cheapest choices)" : p.costingMethod === "fixed" ? "Fixed cost" : "Ingredients cost"), money(cost)], [tr("Price"), p.pricingMethod === "open" ? tr("Open price") : money(price)], [tr("Cost %"), price ? (cost / price * 100).toFixed(1) + "%" : "—"]] as [string, string][]).map(([a, b]) =>
        <Card key={a}><p className="text-sm text-gray-500 dark:text-gray-400">{a}</p><p className="mt-2 text-2xl font-semibold text-gray-900 dark:text-gray-50">{b}</p></Card>)}</div>,
    }} />
    <div className="mt-6 space-y-6">
    <Tags s={s} type="product" id={p.id} />
    {combo ? <ComboChoices s={s} p={p as Row} /> : par ? <Sec title={tr("Variants")}>{noteVar}</Sec> : <>
    {!par && kids.length > 0 && <Sec title={tr("Variants · {set}", { set: vset(p) })}><div className="overflow-x-auto"><Table><TableHead><TableRow>{["Name", "Item", "SKU", "Price", ""].map(h => <TableHeaderCell key={h}>{h && tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
      {kids.map(({ v, k }: any) => <TableRow key={k.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell className="font-medium text-gray-900 dark:text-gray-50">{v.name}</TableCell><TableCell><XLink className="text-blue-600 dark:text-blue-500 hover:underline" to={"/item?id=" + k.id}>{nm(k)}</XLink></TableCell><TableCell>{k.sku || "—"}</TableCell><TableCell>{money(k.price)}</TableCell>
        <TableCell className="text-end whitespace-nowrap"><Button type="button" variant="ghost" aria-label={tr("Edit {name}", { name: v.name })} onClick={() => setEditV({ v, k })} className="aspect-square p-1.5"><RiPencilLine className="size-5" /></Button>
          <Button type="button" variant="ghost" aria-label={tr("Remove {name}", { name: v.name })} onClick={() => removeV(v, k)} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>)}</TableBody></Table></div></Sec>}
    {!par && !kids.length && <Sec title={tr("Variants")} act={<Button type="button" variant="secondary" onClick={() => setAddV(true)} className="gap-1.5 px-2.5 py-1.5">{tr("Add Variants")}</Button>}><None t={tr("No variants. Add variants (e.g. Small, Medium, Large) to sell this item in several versions, each with its own price, modifiers and ingredients.")} /></Sec>}
    </>}
    {combo ? null : kids.length ? <Sec title={tr("Modifiers, Ingredients and Allergens")}>{noteVar}</Sec> : <>
    <Sec title={tr("Modifiers")} act={<div className="flex gap-2"><PickMany label={tr("Add modifier")} opts={mods.map(m => ({ id: m.id, name: nm(m) }))} onAdd={ids => save({ modifiers: [...links, ...ids.map(v => ({ modifierId: v, min: 1, max: 1, free: 0 }))] }, ids.length > 1 ? tr("{n} modifiers added", { n: ids.length }) : tr("Modifier added"))} /></div>}>
      {!links.length ? <None t={tr("No modifiers on this item.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Modifier", "Options", "Minimum", "Maximum", "Free", ""].map(h => <TableHeaderCell key={h}>{h && tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {links.map((l, i) => { const upd = (k: string, v: any) => save({ modifiers: links.map((x, j) => j === i ? { ...x, [k]: Math.max(0, parseInt(v) || 0) } : x) });
          return <TableRow key={l.modifierId} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell className="font-medium text-gray-900 dark:text-gray-50">{nm(s.modifiers.find(m => m.id === l.modifierId)) || tr("(deleted modifier)")}</TableCell>
            <TableCell>{s.modifier_options.filter(o => live(o) && o.modifierId === l.modifierId).length}</TableCell>
            {["min", "max", "free"].map(k => <TableCell key={k}><Input type="number" aria-label={tr(k === "min" ? "Minimum" : k === "max" ? "Maximum" : "Free")} defaultValue={l[k] ?? 0} onBlur={e => +e.target.value !== +(l[k] ?? 0) && upd(k, e.target.value)} className="w-20" /></TableCell>)}
            <TableCell className="text-end"><Button type="button" variant="ghost" aria-label={tr("Remove")} onClick={async () => { if (await askYes(tr("Remove {x} from {item}?", { x: nm(s.modifiers.find(m => m.id === l.modifierId)) || tr("this modifier"), item: nm(p) }), tr("Remove"), true)) void save({ modifiers: links.filter((_, j) => j !== i) }, tr("Modifier removed")); }} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>; })}
      </TableBody></Table></div>}
    </Sec>
    <Ingredients s={s} col="products" rec={p as Row} />
    <Nutrition col="products" rec={p as Row} />
    <Allergens s={s} col="products" rec={p as Row} /></>}
    </div>
    {addV && <AddVariants p={p as Row} s={s} onClose={() => setAddV(false)} />}
    {editV && <EditVariant p={p as Row} v={editV.v} k={editV.k} s={s} onClose={() => setEditV(null)} />}
  </>;
}

/** Add Variants: pick a variant set; each option becomes its own item (price, SKU). The item's modifiers and ingredients move to the variants. */
function AddVariants({ p, s, onClose }: { p: Row; s: S; onClose: () => void }) {
  const sets = s.variant_sets.filter(live), [vs, setVs] = useState(sets[0]?.id || ""), set = sets.find(x => x.id === vs);
  const [rows, setRows] = useState<Record<string, { name: string; price: string }>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const opts: string[] = set?.options || [];
  const val = (o: string) => rows[vs + "|" + o] || { name: p.name + " " + o, price: String(p.price ?? "") };
  const setV = (o: string, k: "name" | "price", v: string) => setRows(x => ({ ...x, [vs + "|" + o]: { ...val(o), [k]: v } }));
  async function save() {
    if (!set) return setErr(tr("Choose a variant set (Catalog → Variants)."));
    for (const o of opts) { const v = val(o); if (!v.name.trim()) return setErr(tr("Name the {o} variant.", { o })); if (v.price === "" || isNaN(+v.price)) return setErr(tr("Enter the {o} price.", { o })); if (+v.price < 0) return setErr(tr("The {o} price can't be below 0.", { o })); }
    setErr(""); setBusy(true);
    try {
      let n = 0; s.products.forEach(r => { const m = /^PR-?(\d+)$/i.exec(r.sku || ""); if (m) n = Math.max(n, +m[1]); });
      const kids: { name: string; productId: string }[] = [];
      for (const o of opts) { const v = val(o), id = newId("pro"); n++;
        await put("products", id, { name: v.name.trim(), categoryId: p.categoryId, price: +v.price, pricingMethod: "fixed", taxGroup: p.taxGroup, costingMethod: p.costingMethod || "ingredients", cost: p.cost ?? null,
          sellingMethod: p.sellingMethod || "unit", sku: "PR-" + String(n).padStart(4, "0"), modifiers: p.modifiers || [], ingredients: p.ingredients || [], allergens: p.allergens || [], active: true, deleted: false });
        kids.push({ name: o, productId: id }); }
      await put("products", p.id, { variantSetId: set.id, variants: kids, modifiers: [], ingredients: [] });
      toast(tr("{n} variants added", { n: kids.length })); onClose();
    } catch (e: any) { setErr(e?.message || tr("Couldn't save.")); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full p-0 sm:max-w-xl" aria-describedby={undefined}>
        <div className="p-6 sm:p-8">
          <DialogHeader className="pe-8 gap-1 sm:gap-2">
            <DialogTitle>{tr("Add Variants")}</DialogTitle>
            <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">{tr("Each option becomes its own item with its own price. {item}'s modifiers and ingredients move to the variants; {item} keeps none.", { item: nm(p) })}</DialogDescription>
          </DialogHeader>
          {!sets.length ? <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">{tr("No variant sets yet. Create one in Catalog → Variants (e.g. Size: Small, Medium, Large).")}</p> : <div className="mt-6 space-y-4">
            <div className="flex w-full flex-col gap-1.5"><Label className="font-medium">{tr("Variant set")}</Label><SelectNative value={vs} onChange={e => setVs(e.target.value)}>{sets.map(x => <option key={x.id} value={x.id}>{nm(x)}</option>)}</SelectNative></div>
            <div className="space-y-2">{opts.map(o => <div key={o} className="grid grid-cols-[6rem_1fr_7rem] items-center gap-3">
              <span className="text-sm font-medium text-gray-900 dark:text-gray-50">{o}</span>
              <Input aria-label={tr("{o} name", { o })} value={val(o).name} onChange={e => setV(o, "name", e.target.value)} />
              <Input aria-label={tr("{o} price", { o })} type="number" min="0" step="any" placeholder={tr("Price")} value={val(o).price} onChange={e => setV(o, "price", e.target.value)} /></div>)}</div>
          </div>}
          {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>{tr("Cancel")}</Button>
            <Button type="button" disabled={busy || !set} onClick={save}>{busy ? tr("Saving…") : opts.length ? tr("Add {n} variants", { n: opts.length }) : tr("Add Variants")}</Button>
          </div>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/** edit one variant: its option name (e.g. Small), its item name, SKU and price */
function EditVariant({ p, v, k, s, onClose }: { p: Row; v: any; k: Row; s: S; onClose: () => void }) {
  const [opt, setOpt] = useState(v.name || ""), [name, setName] = useState(k.name || ""), [sku, setSku] = useState(k.sku || ""), [price, setPrice] = useState(String(k.price ?? "")), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function save() {
    if (!opt.trim() || !name.trim()) return setErr(tr("Option and item name are required.")); if (price === "" || isNaN(+price)) return setErr(tr("Enter the price.")); if (+price < 0) return setErr(tr("The price can't be below 0."));
    if (sku.trim() && s.products.some(x => live(x) && x.id !== k.id && String(x.sku || "").toLowerCase() === sku.trim().toLowerCase())) return setErr(tr("Another item has this SKU."));
    if ((p.variants || []).some((x: any) => x.productId !== k.id && String(x.name).toLowerCase() === opt.trim().toLowerCase())) return setErr(tr("Another variant of this item has this option name."));
    setBusy(true);
    try { await put("products", k.id, { name: name.trim(), sku: sku.trim(), price: +price });
      if (opt.trim() !== v.name) await put("products", p.id, { variants: (p.variants || []).map((x: any) => x.productId === k.id ? { ...x, name: opt.trim() } : x) });
      toast(tr("Variant saved")); onClose(); } catch (e: any) { setErr(e?.message || tr("Couldn't save.")); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr("Edit Variant")}</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <div className="flex w-full flex-col gap-1.5"><Label htmlFor="ip-4" className="font-medium">{tr("Option")}</Label><Input id="ip-4" value={opt} onChange={e => setOpt(e.target.value)} /></div>
          <div className="flex w-full flex-col gap-1.5"><Label htmlFor="ip-3" className="font-medium">{tr("Price")}</Label><Input id="ip-3" type="number" min="0" step="any" value={price} onChange={e => setPrice(e.target.value)} /></div>
          <div className="flex w-full flex-col gap-1.5 sm:col-span-2"><Label htmlFor="ip-2" className="font-medium">{tr("Item name")}</Label><Input id="ip-2" value={name} onChange={e => setName(e.target.value)} /></div>
          <div className="flex w-full flex-col gap-1.5 sm:col-span-2"><Label htmlFor="ip-1" className="font-medium">{tr("SKU")}</Label><Input id="ip-1" value={sku} maxLength={20} onChange={e => setSku(refClean(e.target.value))} /></div>
          {err && <p className="text-sm text-red-600 dark:text-red-500 sm:col-span-2">{err}</p>}
          <div className="flex flex-col-reverse gap-3 pt-2 sm:col-span-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>{tr("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : tr("Save")}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
