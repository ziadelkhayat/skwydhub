import { RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { newId, put, type Row } from "@/lib/db";
import { money } from "@/lib/util";
import type { S } from "../crud/CrudPage";
import { live } from "../crud/crud-lib";
import { PickMany } from "../ui/PickMany";
import { askYes } from "../ui/confirm-lib";
import { toast } from "../ui/toast-lib";
import { None, Sec } from "./Details";
import { t as tr, nm } from "@/lib/i18n";

// A combo's choices (Catalog → Combos → a combo): groups such as Burger, Side, Drink. The cashier picks "pick" items in each
// group; an item can add an extra to the combo's price. A group with one item and one pick is included without asking.
// Saved on the item as combo = { groups: [{ id, name, pick, items: [{ productId, extra }] }] }; the POS keeps each pick on
// the order line as an option, and the items picked come off stock as if sold alone.
type ComboGroup = { id: string; name: string; pick: number; items: { productId: string; extra?: number }[] };

export function ComboChoices({ s, p }: { s: S; p: Row }) {
  const groups: ComboGroup[] = p.combo?.groups || [];
  const save = async (g: ComboGroup[], msg = "Combo saved") => { try { await put("products", p.id, { combo: { ...(p.combo || {}), groups: g } }); toast(tr(msg)); } catch (e: any) { toast(e?.message || tr("Couldn't save."), "error"); } };
  const upd = (i: number, ch: Partial<ComboGroup>) => save(groups.map((g, j) => (j === i ? { ...g, ...ch } : g)));
  // items a combo can offer: sellable items (a variant is offered by itself), not other combos, not an item with variants itself
  const parentOf = (id: string) => s.products.find(x => live(x) && (x.variants || []).some((v: any) => v.productId === id));
  const label = (id: string) => { const q = s.products.find(x => x.id === id); if (!q) return tr("(deleted item)"); return nm(q); };   // a variant's own name already says its item (e.g. "Pepsi Large")
  const offer = s.products.filter(x => live(x) && !x.combo && x.id !== p.id && !(x.variants || []).some((v: any) => v.productId));
  const catName = (id: string) => nm(s.categories.find(c => c.id === id));
  const add = () => save([...groups, { id: newId("cg"), name: groups.length ? "Choice " + (groups.length + 1) : "Main", pick: 1, items: [] }], "Group added");
  const del = async (i: number) => { if (await askYes(groups[i].name ? tr("Remove the {x} group from {y}?", { x: groups[i].name, y: nm(p) }) : tr("Remove this group from {y}?", { y: nm(p) }), tr("Remove"), true)) void save(groups.filter((_, j) => j !== i), "Group removed"); };
  const move = (i: number, d: number) => { const g = [...groups], j = i + d; if (j < 0 || j >= g.length) return; [g[i], g[j]] = [g[j], g[i]]; void save(g); };
  const gone = (id: string) => { const q = s.products.find(x => x.id === id); return !q || !live(q) || q.active === false; };

  return <Sec title={tr("Combo Choices")} act={<Button type="button" variant="secondary" onClick={add} className="gap-1.5 px-2.5 py-1.5">{tr("Add Group")}</Button>}>
    {!groups.length ? <None t={tr("No choices yet. Add a group (e.g. Burger, Side, Drink), then the items the cashier can pick in it. A combo without choices can't be sold.")} /> :
      <div className="space-y-5">{groups.map((g, i) => {
        const have = new Set(g.items.map(x => x.productId)), opts = offer.filter(x => !have.has(x.id)).map(x => ({ id: x.id, name: label(x.id), sub: catName((parentOf(x.id) || x).categoryId) }));
        return <div key={g.id} className="rounded-lg border border-gray-200 p-4 dark:border-gray-800">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm"><span className="text-gray-500 dark:text-gray-400">{tr("Group name")}</span>
              <Input aria-label={tr("Group name")} dir="auto" defaultValue={g.name} onBlur={e => { const v = e.target.value.trim(); if (v && v !== g.name) void upd(i, { name: v }); }} className="w-56" /></label>
            <label className="grid gap-1 text-sm"><span className="text-gray-500 dark:text-gray-400">{tr("Items to pick")}</span>
              <Input type="number" min={1} aria-label={tr("Items to pick")} defaultValue={g.pick || 1} onBlur={e => { const v = Math.max(1, Math.min(20, parseInt(e.target.value) || 1)); if (v !== (g.pick || 1)) void upd(i, { pick: v }); }} className="w-24" /></label>
            <div className="ms-auto flex gap-1">
              <Button type="button" variant="ghost" aria-label={tr("Move up")} disabled={!i} onClick={() => move(i, -1)} className="aspect-square p-1.5"><RiArrowUpLine className="size-5" /></Button>
              <Button type="button" variant="ghost" aria-label={tr("Move down")} disabled={i === groups.length - 1} onClick={() => move(i, 1)} className="aspect-square p-1.5"><RiArrowDownLine className="size-5" /></Button>
              <PickMany label={tr("Add items")} opts={opts} onAdd={ids => upd(i, { items: [...g.items, ...ids.map(id => ({ productId: id, extra: 0 }))] })} />
              <Button type="button" variant="ghost" aria-label={tr("Remove {x}", { x: g.name })} onClick={() => del(i)} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button>
            </div>
          </div>
          {!g.items.length ? <p className="mt-3 text-sm text-amber-600 dark:text-amber-500">{tr("No items in this group yet.")}</p> :
            <div className="mt-3 overflow-x-auto"><Table><TableHead><TableRow>{["Item", "Item price", "Extra in the combo", ""].map(h => <TableHeaderCell key={h}>{h && tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
              {g.items.map((it, k) => { const q = s.products.find(x => x.id === it.productId);
                return <TableRow key={it.productId}>
                  <TableCell className="font-medium text-gray-900 dark:text-gray-50">{label(it.productId)}{gone(it.productId) ? <span className="ms-2 text-xs font-normal text-amber-600 dark:text-amber-500">{tr("not sold now")}</span> : null}</TableCell>
                  <TableCell>{q ? (q.pricingMethod === "open" ? tr("Open price") : money(q.price)) : "—"}</TableCell>
                  <TableCell><Input type="number" min={0} step="any" aria-label={tr("Extra for {x}", { x: label(it.productId) })} defaultValue={+(it.extra || 0)} onBlur={e => { const v = Math.max(0, +e.target.value || 0); if (v !== +(it.extra || 0)) void upd(i, { items: g.items.map((x, j) => (j === k ? { ...x, extra: v } : x)) }); }} className="w-28" /></TableCell>
                  <TableCell className="text-end"><Button type="button" variant="ghost" aria-label={tr("Remove {x}", { x: label(it.productId) })} onClick={() => upd(i, { items: g.items.filter((_, j) => j !== k) })} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell>
                </TableRow>; })}
            </TableBody></Table></div>}
          {g.items.length === 1 && (g.pick || 1) === 1 ? <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{tr("One item: it is always included, the cashier isn't asked.")}</p> : null}
        </div>; })}</div>}
    <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">{tr("An item picked comes off stock with its own ingredients, as if sold alone. Its modifiers are asked on the POS after the choices. Combos are sold on the POS app, the web ordering page and the call center (put them in those menus in Sales Channels); the POS in a web browser doesn't offer them.")}</p>
  </Sec>;
}
