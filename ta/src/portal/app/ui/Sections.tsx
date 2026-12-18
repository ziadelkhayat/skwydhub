// Pieces shared by the item and option pages: titled blocks laid out as the Tremor Dashboard template's settings
// sections, a pick-and-add row, a remove button and the ingredients table (ingredients [{ itemId, qty }], qty in the
// ingredient unit; cost = qty ÷ factor × the inventory item's cost).
import { useContext, useState } from "react";
import { FlatCtx } from "./record-lib";
import { RiAddLine, RiDeleteBinLine } from "@remixicon/react";
import type { Row } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { money } from "../lib";
import { byName, live } from "../catalog-lib";


/** a titled block, as the template's settings sections */
export function Block({ title, desc, act, children }: { title: string; desc: string; act?: React.ReactNode; children: React.ReactNode }) {
  const tab = useContext(FlatCtx);
  // inside a record page's tab: one column, the title only when it isn't the tab's own name
  if (tab != null) return (
    <section>
      {(!tab || !title.toLowerCase().startsWith(tab.toLowerCase())) && <h2 className="font-semibold text-gray-900 dark:text-gray-50">{title}</h2>}
      <p className="mt-1 mb-4 max-w-2xl text-sm leading-6 text-gray-500">{desc}</p>
      {act && <div className="mb-4 flex flex-wrap items-center gap-2">{act}</div>}{children}
    </section>);
  return (
    <section className="grid grid-cols-1 gap-x-14 gap-y-6 md:grid-cols-3">
      <div><h2 className="font-semibold text-gray-900 dark:text-gray-50">{title}</h2><p className="mt-1 text-sm leading-6 text-gray-500">{desc}</p></div>
      <div className="md:col-span-2">{act && <div className="mb-4 flex flex-wrap items-center gap-2">{act}</div>}{children}</div>
    </section>
  );
}
export const None = ({ t }: { t: string }) => <p className="rounded-md border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-gray-700">{t}</p>;
export const Err = ({ t }: { t: string }) => t ? <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-500">{t}</p> : null;

/** a Select plus an Add button: picks one more from the list */
export function AddOne({ opts, ph, label, onAdd, extra }: { opts: [string, string][]; ph: string; label: string; onAdd: (id: string) => Promise<void> | void; extra?: React.ReactNode }) {
  const [v, setV] = useState("");
  return (
    <>
      <Select value={v} onValueChange={setV} disabled={!opts.length}>
        <SelectTrigger className="w-full sm:w-64" aria-label={ph}><SelectValue placeholder={opts.length ? ph : "Nothing more to add"} /></SelectTrigger>
        <SelectContent>{opts.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent>
      </Select>
      {extra}
      <Button variant="secondary" className="gap-2" disabled={!v} onClick={async () => { await onAdd(v); setV(""); }}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />{label}</Button>
    </>
  );
}
export const Remove = ({ what, onClick }: { what: string; onClick: () => void }) =>
  <Button variant="ghost" aria-label={"Remove " + what} onClick={onClick} className="p-1.5"><RiDeleteBinLine className="size-4 text-red-600 dark:text-red-500" aria-hidden="true" /></Button>;

export function Ingredients({ p, inv, save, what = "item" }: { p: Row; inv: Row[]; what?: string; save: (d: Record<string, any>) => Promise<void> }) {
  const ings: any[] = p.ingredients || [], [qty, setQty] = useState("");
  const item = (iid: string) => inv.find(x => x.id === iid);
  const unit = (it?: Row) => String(it?.ingredientUnit || it?.storageUnit || "");
  const lineCost = (g: any) => { const it = item(g.itemId); return it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0; };
  const add = inv.filter(x => live(x) && !ings.some(g => g.itemId === x.id)).sort(byName).map(x => [x.id, `${x.name}${unit(x) ? ` (${unit(x)})` : ""}`] as [string, string]);
  const total = ings.reduce((a, g) => a + lineCost(g), 0);
  return (
    <Block title="Ingredients" desc={p.costingMethod === "fixed" ? `What one ${what} uses from inventory. Stock goes down by these amounts when it's sold (its cost is fixed in its details).` : `What one ${what} uses from inventory, in each ingredient's unit. Stock goes down by these amounts when it's sold, and they make its cost.`}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <AddOne opts={add} ph="Choose an inventory item" label="Add ingredient"
          extra={<Input type="number" min={0} step="any" inputMode="decimal" placeholder="Quantity" aria-label="Quantity" value={qty} onChange={e => setQty(e.target.value)} className="w-full sm:w-28" />}
          onAdd={async iid => { await save({ ingredients: [...ings, { itemId: iid, qty: Math.max(0, +qty || 0) }] }); setQty(""); }} />
      </div>
      {!ings.length ? <None t={`No ingredients on this ${what}.`} /> : (
        <TableRoot><Table>
          <TableHead><TableRow><TableHeaderCell>Ingredient</TableHeaderCell><TableHeaderCell className="text-right">Quantity</TableHeaderCell><TableHeaderCell className="text-right">Cost</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
          <TableBody>{ings.map((g, i) => { const it = item(g.itemId); return (
            <TableRow key={g.itemId}>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{it ? String(it.name) : "(deleted item)"}</TableCell>
              <TableCell className="text-right"><div className="flex items-center justify-end gap-2">
                <Input type="number" min={0} step="any" inputMode="decimal" aria-label={`Quantity of ${it?.name || "ingredient"}`} defaultValue={g.qty ?? 0} key={String(g.qty)} className="w-24"
                  onBlur={e => { const v = Math.max(0, +e.target.value || 0); if (v !== +(g.qty || 0)) void save({ ingredients: ings.map((x, j) => j === i ? { ...x, qty: v } : x) }); }} />
                <span className="w-10 text-left text-sm text-gray-500">{unit(it)}</span></div></TableCell>
              <TableCell className="text-right tabular-nums">{money(lineCost(g))}</TableCell>
              <TableCell className="text-right"><Remove what={String(it?.name || "ingredient")} onClick={() => save({ ingredients: ings.filter((_, j) => j !== i) })} /></TableCell>
            </TableRow>); })}
            <TableRow><TableCell className="font-semibold text-gray-900 dark:text-gray-50">Total</TableCell><TableCell /><TableCell className="text-right font-semibold text-gray-900 tabular-nums dark:text-gray-50">{money(total)}</TableCell><TableCell /></TableRow>
          </TableBody>
        </Table></TableRoot>)}
    </Block>
  );
}

