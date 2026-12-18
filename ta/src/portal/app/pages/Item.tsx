// One item (Catalog → Items or Combos → a row), laid out as the Tremor Dashboard template's settings pages: a header with
// the item's details, its cost against its price, then its modifiers and ingredients, or a combo's choices.
// Saved on the item as the old back office did: modifiers [{ modifierId, min, max, free }], ingredients [{ itemId, qty }]
// (qty in the ingredient unit), combo { groups: [{ id, name, pick, items: [{ productId, extra }] }] }.
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { PickMany } from "../ui/PickMany";
import { RecordHead, RecordTabs } from "../ui/Record";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiAddLine, RiArrowDownLine, RiArrowUpLine, RiPencilLine } from "@remixicon/react";
import { newId, put, softDelete, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { EditDrawer } from "../ui/EditDrawer";
import { Allergens, Nutrition, Tags } from "../ui/Extras";
import { Block, Err, Ingredients, None, Remove } from "../ui/Sections";
import { byName, int, live } from "../catalog-lib";
import { money } from "../lib";
import { itemFields, comboFields, nextSku, restoreItem, skuTaken } from "../catalog-lib";

export default function Item() {
  const { id = "" } = useParams(), nav = useNavigate();
  const products = useCol("products"), cats = useCol("categories") || [], groups = useCol("tax_groups") || [], inv = useCol("inv_items") || [];
  const mods = useCol("modifiers") || [], options = useCol("modifier_options") || [], sets = useCol("variant_sets") || [];
  const [edit, setEdit] = useState(false), [err, setErr] = useState("");
  if (!products) return <p className="text-sm text-gray-500">Loading…</p>;
  const p = products.find(x => x.id === id);
  if (!p) return <div className="py-10"><None t="This item wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => nav("/catalog/items")}>Back to items</Button></div></div>;

  const combo = !!p.combo, back = combo ? "/catalog/combos" : "/catalog/items";
  const save = async (data: Record<string, any>) => { setErr(""); try { await put("products", p.id, data); } catch (e: any) { setErr(e?.message || "Couldn't save."); } };
  const item = (iid: string) => inv.find(x => x.id === iid);
  const costOf = (q: Row) => q.costingMethod === "fixed" ? +q.cost || 0
    : (q.ingredients || []).reduce((a: number, g: any) => { const it = item(g.itemId); return a + (it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0); }, 0);
  // a combo costs what its picks cost: the cheapest item of each group, as many as it picks
  const cost = combo ? (p.combo?.groups || []).reduce((a: number, g: any) => {
    const c = (g.items || []).map((x: any) => products.find(q => q.id === x.productId)).filter(Boolean).map((q: Row) => costOf(q));
    return a + (c.length ? Math.min(...c) * Math.max(1, +g.pick || 1) : 0); }, 0) : costOf(p);
  const price = +p.price || 0, hasVariants = (p.variants || []).length > 0;
  const parent = products.find(x => live(x) && (x.variants || []).some((v: any) => v.productId === p.id));
  const catName = String(cats.find(c => c.id === p.categoryId)?.name || "No category");
  // deleting an item takes its variants with it (restoring brings them back); a variant is removed from its item's Variants instead
  const kidIds = (p.variants || []).map((v: any) => String(v.productId));
  const inCombos = products.filter(c => live(c) && c.combo && (c.combo.groups || []).some((g: any) => (g.items || []).some((x: any) => x.productId === p.id || kidIds.includes(x.productId)))).map(c => c.name);
  const delText = `Delete ${p.name}?${kidIds.length ? " Its variants are deleted with it." : ""}${inCombos.length ? `\n\nIt is a choice in: ${inCombos.join(", ")}. It stops showing there.` : ""}\n\nYou can restore it from Deleted under ${combo ? "Combos" : "Items"}.`;
  async function delItem(): Promise<string | void> {
    if (parent) return `This is a variant of ${parent.name}. Remove it from that item's Variants.`;
    try { for (const k of kidIds) await softDelete("products", k); await softDelete("products", p!.id); void nav(back); } catch { return "Couldn't delete it. Only the owner or an admin can."; }
  }

  const variantNode = combo ? null : parent ? <Block title="Variants" desc="This item is a variant: it has its own price, modifiers and ingredients.">
      <p className="text-sm text-gray-700 dark:text-gray-300">A variant of <Link className="font-medium text-blue-600 hover:underline dark:text-blue-500" to={"/catalog/items/" + parent.id}>{parent.name}</Link>.</p></Block>
    : <Variants p={p} products={products} sets={sets} />;
  const plain = !combo && !hasVariants;
  return (
    <>
      <RecordHead back={back} backLabel={combo ? "Combos" : "Items"} image={p.imageUrl} title={p.name} deleted={p.deleted}
        sub={[catName, p.sku, p.barcode].filter(Boolean).join(" · ")}
        actions={p.deleted ? <Button variant="secondary" onClick={() => { void restoreItem(products, p).catch(() => setErr("Couldn't restore it.")); }}>Restore</Button> : undefined}
        onEdit={p.deleted ? undefined : () => setEdit(true)}
        stats={[["Price", p.pricingMethod === "open" ? "Open" : money(price)], [combo ? "Cost (cheapest)" : p.costingMethod === "fixed" ? "Fixed cost" : "Cost", money(cost)], ["Cost %", price ? (cost / price * 100).toFixed(1) + "%" : "—"]]} />
      <Err t={err} />

      <RecordTabs tabs={[
        combo && { key: "choices", label: "Combo choices", n: (p.combo?.groups || []).length, node: <Combo p={p} products={products} cats={cats} save={save} /> },
        !combo && { key: "variants", label: "Variants", n: parent ? undefined : (p.variants || []).length, node: variantNode },
        plain && { key: "modifiers", label: "Modifiers", n: (p.modifiers || []).length, node: <Modifiers p={p} mods={mods} options={options} save={save} /> },
        plain && { key: "ingredients", label: "Ingredients", n: (p.ingredients || []).length, node: <Ingredients p={p} inv={inv} save={save} /> },
        plain && { key: "allergens", label: "Allergens", n: (p.allergens || []).length, node: <Allergens col="products" rec={p} /> },
        plain && { key: "nutrition", label: "Nutritional values", node: <Nutrition col="products" rec={p} /> },
        { key: "tags", label: "Tags", node: <Tags type="product" rec={p} /> },
      ]} />

      <EditDrawer col="products" row={edit ? p : null} title={combo ? "Combo" : "Item"} onClose={() => setEdit(false)} onDelete={delItem} deleteText={delText}
        fields={combo ? comboFields(cats, groups) : itemFields(cats, groups)} check={d => skuTaken(products, d.sku, p.id)} />
    </>
  );
}

function Modifiers({ p, mods, options, save }: { p: Row; mods: Row[]; options: Row[]; save: (d: Record<string, any>) => Promise<void> }) {
  const links: any[] = p.modifiers || [], [bad, setBad] = useState("");
  const name = (mid: string) => String(mods.find(m => m.id === mid)?.name || "(deleted modifier)");
  const nOpts = (mid: string) => options.filter(o => live(o) && o.modifierId === mid).length;
  const setLink = (i: number, k: "min" | "max" | "free", v: string) => {
    const n = { ...links[i], [k]: int(v) };
    if (n.max < n.min) return setBad(`${name(n.modifierId)}: the maximum can't be below the minimum.`);
    if (n.free > n.max) return setBad(`${name(n.modifierId)}: free options can't be more than the maximum.`);
    setBad(""); if (n[k] !== (links[i][k] ?? 0)) void save({ modifiers: links.map((x, j) => j === i ? n : x) });
  };
  const move = (i: number, d: number) => { const l = [...links], j = i + d; [l[i], l[j]] = [l[j], l[i]]; void save({ modifiers: l }); };
  return (
    <Block title="Modifiers" desc="Choices the cashier asks for this item, like sauces or sizes. Minimum and maximum set how many options can be picked; free ones cost nothing.">
      <div className="mb-4"><PickMany opts={mods.filter(m => live(m) || links.some(l => l.modifierId === m.id)).sort(byName).map(m => [m.id, String(m.name)] as [string, string])} value={links.map(l => l.modifierId)} ph="Choose modifiers"
        onAdd={mid => save({ modifiers: [...links, { modifierId: mid, min: 0, max: 1, free: 0 }] })} onRemove={mid => save({ modifiers: links.filter(l => l.modifierId !== mid) })} /></div>
      {!links.length ? <None t="No modifiers on this item." /> : (
        <TableRoot><Table>
          <TableHead><TableRow><TableHeaderCell>Modifier</TableHeaderCell><TableHeaderCell className="text-right">Minimum</TableHeaderCell><TableHeaderCell className="text-right">Maximum</TableHeaderCell><TableHeaderCell className="text-right">Free</TableHeaderCell><TableHeaderCell className="text-center">Same option more than once</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
          <TableBody>{links.map((l, i) => (
            <TableRow key={l.modifierId}>
              <TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{name(l.modifierId)}</span><span className="ml-2 text-xs text-gray-500">{nOpts(l.modifierId)} options</span></TableCell>
              {(["min", "max", "free"] as const).map(k => <TableCell key={k} className="text-right">
                <Input type="number" min={0} inputMode="numeric" aria-label={`${name(l.modifierId)} ${k}`} defaultValue={l[k] ?? 0} key={`${k}${l[k]}`} className="ml-auto w-20" onBlur={e => setLink(i, k, e.target.value)} /></TableCell>)}
              <TableCell className="text-center"><Switch aria-label={`${name(l.modifierId)}: the same option can be picked more than once`} checked={!!l.multi} onCheckedChange={v => { void save({ modifiers: links.map((x, k) => k === i ? { ...x, multi: v } : x) }); }} /></TableCell>
              <TableCell className="whitespace-nowrap text-right">
                <Button variant="ghost" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)} className="p-1.5"><RiArrowUpLine className="size-4" aria-hidden="true" /></Button>
                <Button variant="ghost" aria-label="Move down" disabled={i === links.length - 1} onClick={() => move(i, 1)} className="p-1.5"><RiArrowDownLine className="size-4" aria-hidden="true" /></Button>
                <Remove what={name(l.modifierId)} onClick={() => save({ modifiers: links.filter((_, j) => j !== i) })} />
              </TableCell>
            </TableRow>))}
          </TableBody>
        </Table></TableRoot>)}
      <Err t={bad} />
    </Block>
  );
}

type Group = { id: string; name: string; pick: number; items: { productId: string; extra?: number }[] };
function Combo({ p, products, cats, save }: { p: Row; products: Row[]; cats: Row[]; save: (d: Record<string, any>) => Promise<void> }) {
  const groups: Group[] = p.combo?.groups || [];
  const put = (g: Group[]) => save({ combo: { ...(p.combo || {}), groups: g } });
  const upd = (i: number, ch: Partial<Group>) => put(groups.map((g, j) => j === i ? { ...g, ...ch } : g));
  const move = (i: number, d: number) => { const g = [...groups], j = i + d; [g[i], g[j]] = [g[j], g[i]]; void put(g); };
  // what a combo can offer: sellable items (a variant by itself), not combos, not an item that has variants
  const offer = products.filter(x => live(x) && !x.combo && x.id !== p.id && !(x.variants || []).some((v: any) => v.productId));
  const label = (pid: string) => String(products.find(x => x.id === pid)?.name || "(deleted item)");
  const gone = (pid: string) => { const q = products.find(x => x.id === pid); return !q || !live(q) || q.active === false; };
  const cat = (q: Row) => String(cats.find(c => c.id === q.categoryId)?.name || "");
  return (
    <Block title="Combo choices" desc="Groups such as Burger, Side and Drink. The cashier picks the set number of items in each group; an item can add an extra to the combo's price. A group with one item and one pick is included without asking."
      act={<Button variant="secondary" className="gap-2" onClick={() => put([...groups, { id: newId("cg"), name: groups.length ? "Choice " + (groups.length + 1) : "Main", pick: 1, items: [] }])}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />Add group</Button>}>
      {!groups.length ? <None t="No choices yet. A combo without choices can't be sold." /> : <div className="space-y-6">{groups.map((g, i) => {
        const opts = offer.slice().sort(byName).map(x => [x.id, `${x.name}${cat(x) ? ` · ${cat(x)}` : ""}`] as [string, string]);
        return (
          <Card key={g.id} className="p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50">Group name
                <Input defaultValue={g.name} key={g.name} className="w-56" onBlur={e => { const v = e.target.value.trim(); if (v && v !== g.name) void upd(i, { name: v }); }} /></label>
              <label className="grid gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50">Items to pick
                <Input type="number" min={1} inputMode="numeric" defaultValue={g.pick || 1} key={String(g.pick)} className="w-24" onBlur={e => { const v = Math.min(20, int(e.target.value, 1)); if (v !== (g.pick || 1)) void upd(i, { pick: v }); }} /></label>
              <div className="ml-auto flex gap-1">
                <Button variant="ghost" aria-label="Move group up" disabled={!i} onClick={() => move(i, -1)} className="p-1.5"><RiArrowUpLine className="size-4" aria-hidden="true" /></Button>
                <Button variant="ghost" aria-label="Move group down" disabled={i === groups.length - 1} onClick={() => move(i, 1)} className="p-1.5"><RiArrowDownLine className="size-4" aria-hidden="true" /></Button>
                <Remove what={g.name || "group"} onClick={() => { if (confirm(`Remove the ${g.name || "group"} group?`)) void put(groups.filter((_, j) => j !== i)); }} />
              </div>
            </div>
            {!g.items.length ? <p className="mt-4 text-sm text-amber-600 dark:text-amber-500">No items in this group yet.</p> : (
              <TableRoot className="mt-4"><Table>
                <TableHead><TableRow><TableHeaderCell>Item</TableHeaderCell><TableHeaderCell className="text-right">Item price</TableHeaderCell><TableHeaderCell className="text-right">Extra in the combo</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
                <TableBody>{g.items.map((it, k) => { const q = products.find(x => x.id === it.productId); return (
                  <TableRow key={it.productId}>
                    <TableCell className="font-medium text-gray-900 dark:text-gray-50">{label(it.productId)}{gone(it.productId) && <Badge variant="warning" className="ml-2">Not sold now</Badge>}</TableCell>
                    <TableCell className="text-right tabular-nums">{q ? (q.pricingMethod === "open" ? "Open price" : money(q.price)) : "—"}</TableCell>
                    <TableCell className="text-right"><Input type="number" min={0} step="any" inputMode="decimal" aria-label={`Extra for ${label(it.productId)}`} defaultValue={+(it.extra || 0)} key={String(it.extra)} className="ml-auto w-24"
                      onBlur={e => { const v = Math.max(0, +e.target.value || 0); if (v !== +(it.extra || 0)) void upd(i, { items: g.items.map((x, j) => j === k ? { ...x, extra: v } : x) }); }} /></TableCell>
                    <TableCell className="text-right"><Remove what={label(it.productId)} onClick={() => upd(i, { items: g.items.filter((_, j) => j !== k) })} /></TableCell>
                  </TableRow>); })}
                </TableBody>
              </Table></TableRoot>)}
            <div className="mt-4"><PickMany opts={[...g.items.filter(x => !opts.some(o => o[0] === x.productId)).map(x => [x.productId, label(x.productId)] as [string, string]), ...opts]} value={g.items.map(x => x.productId)} ph="Choose items"
              onAdd={pid => upd(i, { items: [...g.items, { productId: pid, extra: 0 }] })} onRemove={pid => upd(i, { items: g.items.filter(x => x.productId !== pid) })} /></div>
            {g.items.length === 1 && (g.pick || 1) === 1 && <p className="mt-2 text-xs text-gray-500">One item: it's always included, the cashier isn't asked.</p>}
          </Card>); })}</div>}
      <p className="mt-4 text-xs text-gray-500">An item picked comes off stock with its own ingredients, as if sold alone. Its modifiers are asked on the POS after the choices.</p>
    </Block>
  );
}

// Variants: each option of a variant set (Size: Small, Medium, Large) becomes its own item with its own price, SKU, modifiers
// and ingredients; the item keeps the list as variants [{ name, productId }]. Saved as the old back office did.
function Variants({ p, products, sets }: { p: Row; products: Row[]; sets: Row[] }) {
  const [add, setAdd] = useState(false), [edit, setEdit] = useState<{ v: any; k: Row } | null>(null), [err, setErr] = useState("");
  const kids = (p.variants || []).map((v: any) => ({ v, k: products.find(x => x.id === v.productId && live(x)) })).filter((x: any) => x.k) as { v: any; k: Row }[];
  const setName = String(sets.find(x => x.id === p.variantSetId)?.name || "Variant");
  // remove one: its item is deleted (past orders keep it); when the last goes, its modifiers and ingredients come back to this item
  const remove = async (v: any, k: Row) => {
    if (!confirm(`Remove the ${v.name} variant? ${k.name} is deleted; its past orders are kept.`)) return;
    setErr("");
    try {
      const rest = (p.variants || []).filter((x: any) => x.productId !== k.id);
      await put("products", k.id, { deleted: true });
      await put("products", p.id, rest.length ? { variants: rest } : { variants: [], variantSetId: null, modifiers: k.modifiers || [], ingredients: k.ingredients || [] });
    } catch (e: any) { setErr(e?.message || "Couldn't remove it."); }
  };
  return (
    <Block title={kids.length ? `Variants · ${setName}` : "Variants"} desc={kids.length ? "Each variant is its own item, with its own price, modifiers and ingredients." : "Sell this item in several versions (e.g. Small, Medium, Large), each with its own price."}
      act={!kids.length && <Button variant="secondary" className="gap-2" onClick={() => { setAdd(true); }}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />Add variants</Button>}>
      {!kids.length ? <None t="No variants. Make variant sets in Catalog → Variants first." /> : (
        <TableRoot><Table>
          <TableHead><TableRow><TableHeaderCell>Option</TableHeaderCell><TableHeaderCell>Item</TableHeaderCell><TableHeaderCell>SKU</TableHeaderCell><TableHeaderCell className="text-right">Price</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
          <TableBody>{kids.map(({ v, k }) => (
            <TableRow key={k.id}>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{v.name}</TableCell>
              <TableCell><Link className="text-blue-600 hover:underline dark:text-blue-500" to={"/catalog/items/" + k.id}>{k.name}</Link></TableCell>
              <TableCell>{k.sku || "—"}</TableCell>
              <TableCell className="text-right tabular-nums">{money(k.price)}</TableCell>
              <TableCell className="whitespace-nowrap text-right">
                <Button variant="ghost" aria-label={"Edit " + v.name} onClick={() => { setEdit({ v, k }); }} className="p-1.5"><RiPencilLine className="size-4" aria-hidden="true" /></Button>
                <Remove what={String(v.name)} onClick={() => { void remove(v, k); }} />
              </TableCell>
            </TableRow>))}
          </TableBody>
        </Table></TableRoot>)}
      {kids.length > 0 && <p className="mt-3 text-xs text-gray-500">This item's modifiers and ingredients are on each variant's page.</p>}
      <Err t={err} />
      {add && <AddVariants p={p} products={products} sets={sets} onClose={() => setAdd(false)} />}
      {edit && <EditVariant p={p} v={edit.v} k={edit.k} products={products} onClose={() => setEdit(null)} />}
    </Block>
  );
}

function AddVariants({ p, products, sets, onClose }: { p: Row; products: Row[]; sets: Row[]; onClose: () => void }) {
  const list = sets.filter(live), [vs, setVs] = useState(String(list[0]?.id || "")), set = list.find(x => x.id === vs), opts: string[] = set?.options || [];
  const [rows, setRows] = useState<Record<string, { name: string; price: string }>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const val = (o: string) => rows[vs + "|" + o] || { name: `${p.name} ${o}`, price: String(p.price ?? "") };
  const setV = (o: string, k: "name" | "price", x: string) => setRows(r => ({ ...r, [vs + "|" + o]: { ...val(o), [k]: x } }));
  async function save() {
    if (!set) return setErr("Choose a variant set.");
    for (const o of opts) { const v = val(o); if (!v.name.trim()) return setErr(`Name the ${o} variant.`); if (v.price === "" || isNaN(+v.price) || +v.price < 0) return setErr(`Enter the ${o} price.`); }
    setErr(""); setBusy(true);
    try {
      const made: Row[] = [], kids: { name: string; productId: string }[] = [];
      for (const o of opts) {
        const v = val(o), id = newId("pro"), sku = nextSku([...products, ...made], "PR");
        const row = { id, name: v.name.trim(), categoryId: p.categoryId, price: +v.price, pricingMethod: "fixed", taxGroup: p.taxGroup ?? null, costingMethod: p.costingMethod || "ingredients", cost: p.cost ?? null,
          sellingMethod: p.sellingMethod || "unit", sku, modifiers: p.modifiers || [], ingredients: p.ingredients || [], allergens: p.allergens || [], active: true, deleted: false };
        const { id: _, ...data } = row; await put("products", id, data); made.push(row); kids.push({ name: o, productId: id });
      }
      await put("products", p.id, { variantSetId: set.id, variants: kids, modifiers: [], ingredients: [] });
      onClose();
    } catch (e: any) { setErr(e?.message || "Couldn't save."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader>
            <DialogTitle>Add variants</DialogTitle>
            <DialogDescription className="mt-1 text-sm">Each option becomes its own item with its own price. {p.name}'s modifiers and ingredients move to the variants.</DialogDescription>
          </DialogHeader>
          {!list.length ? <p className="mt-6 text-sm text-gray-500">No variant sets yet. Add one in Catalog → Variants (e.g. Size: Small, Medium, Large).</p> : <div className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col space-y-2"><Label htmlFor="vset" className="font-medium">Variant set</Label>
              <Select value={vs} onValueChange={setVs}><SelectTrigger id="vset"><SelectValue /></SelectTrigger><SelectContent>{list.map(x => <SelectItem key={x.id} value={x.id}>{String(x.name)}</SelectItem>)}</SelectContent></Select></div>
            {opts.map(o => (
              <div key={o} className="grid grid-cols-[5rem_1fr_7rem] items-center gap-3">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-50">{o}</span>
                <Input aria-label={o + " item name"} value={val(o).name} onChange={e => setV(o, "name", e.target.value)} />
                <Input aria-label={o + " price"} type="number" min={0} step="any" inputMode="decimal" placeholder="Price" value={val(o).price} onChange={e => setV(o, "price", e.target.value)} />
              </div>))}
          </div>}
          <Err t={err} />
          <DialogFooter className="mt-6">
            <DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
            <Button type="submit" isLoading={busy} disabled={!set || !opts.length}>{`Add ${opts.length || ""} variants`}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditVariant({ p, v, k, products, onClose }: { p: Row; v: any; k: Row; products: Row[]; onClose: () => void }) {
  const [opt, setOpt] = useState(String(v.name || "")), [name, setName] = useState(String(k.name || "")), [sku, setSku] = useState(String(k.sku || "")), [price, setPrice] = useState(String(k.price ?? ""));
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function save() {
    if (!opt.trim() || !name.trim()) return setErr("The option and the item name are required.");
    if (price === "" || isNaN(+price) || +price < 0) return setErr("Enter the price.");
    const taken = skuTaken(products, sku, k.id); if (taken) return setErr(taken);
    if ((p.variants || []).some((x: any) => x.productId !== k.id && String(x.name).toLowerCase() === opt.trim().toLowerCase())) return setErr("Another variant of this item has this option name.");
    setBusy(true); setErr("");
    try {
      await put("products", k.id, { name: name.trim(), sku: sku.trim(), price: +price });
      if (opt.trim() !== v.name) await put("products", p.id, { variants: (p.variants || []).map((x: any) => x.productId === k.id ? { ...x, name: opt.trim() } : x) });
      onClose();
    } catch (e: any) { setErr(e?.message || "Couldn't save."); }
    setBusy(false);
  }
  const f = (id: string, l: string, el: React.ReactNode) => <div className="flex flex-col space-y-2"><Label htmlFor={id} className="font-medium">{l}</Label>{el}</div>;
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>Edit variant</DialogTitle><DialogDescription className="mt-1 text-sm">{p.name} · {v.name}</DialogDescription></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {f("v-opt", "Option", <Input id="v-opt" value={opt} onChange={e => setOpt(e.target.value)} />)}
            {f("v-price", "Price", <Input id="v-price" type="number" min={0} step="any" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} />)}
            <div className="sm:col-span-2">{f("v-name", "Item name", <Input id="v-name" value={name} onChange={e => setName(e.target.value)} />)}</div>
            <div className="sm:col-span-2">{f("v-sku", "SKU", <Input id="v-sku" value={sku} maxLength={20} onChange={e => setSku(e.target.value)} />)}</div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6">
            <DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
            <Button type="submit" isLoading={busy}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
