// Tags, allergens and nutritional values of an item or a modifier option, saved where the old back office kept them:
// tags in the settings document "tags" ({ list: [{ id, name, type }], on: { [type]: { [recordId]: [tagIds] } } }),
// allergens on the record (allergens: [names], the business's list in settings "allergens"), nutrition on the record.
import { useState } from "react";
import { Link } from "react-router";
import { PickMany } from "./PickMany";
import { put, putTags, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Block, Err, None } from "./Sections";

const DEF_ALLERGENS = ["Celery", "Cereals containing gluten", "Crustaceans", "Eggs", "Fish", "Lupin", "Milk", "Molluscs", "Mustard", "Tree nuts", "Peanuts", "Sesame", "Soy", "Sulphites"];
const NUTR: [string, string, string][] = [["calories", "Calories", "kcal"], ["fat", "Total fat", "g"], ["satFat", "Saturated fat", "g"], ["transFat", "Trans fat", "g"], ["cholesterol", "Cholesterol", "mg"], ["carbs", "Carbohydrate", "g"],
  ["fiber", "Fiber", "g"], ["sugars", "Total sugars", "g"], ["addedSugars", "Added sugars", "g"], ["protein", "Protein", "g"], ["salt", "Salt", "g"], ["sodium", "Sodium", "mg"], ["caffeine", "Caffeine", "mg"]];


/** type: "product" for items and combos, "option" for modifier options (as the old back office named them) */
/** tags are made in Settings → Tags; here they are only picked from that list */
export function Tags({ type, rec }: { type: "product" | "option"; rec: Row }) {
  const settings = useCol("settings") || [], [err, setErr] = useState("");
  const doc: any = settings.find(x => x.id === "tags") || {}, all: any[] = doc.list || [], list = all.filter(t => t.type === type && !t.deleted);
  const mine: string[] = (((doc.on || {})[type] || {})[rec.id] || []).filter((t: string) => list.some(x => x.id === t));
  const save = async (ids: string[]) => { setErr(""); try { await putTags(type, rec.id, ids); } catch { setErr("Couldn't save the tags."); } };
  return (
    <Block title="Tags" desc="Labels to filter and group them, like Spicy or Vegan.">
      <PickMany opts={list.map(t => [t.id, String(t.name)] as [string, string])} value={mine} ph="Choose tags"
        onAdd={id => save([...mine, id])} onRemove={id => save(mine.filter(x => x !== id))} />
      <p className="mt-2 text-xs text-gray-500">{list.length ? "New tags are made in " : "No tags yet. Make them in "}<Link to="/settings/tags" className="text-blue-600 hover:underline dark:text-blue-500">Settings → Tags</Link>.</p>
      <Err t={err} />
    </Block>
  );
}

/** allergens are listed in Catalog → Allergens; here they are picked from that list, like modifiers */
export function Allergens({ col, rec }: { col: string; rec: Row }) {
  const settings = useCol("settings") || [], [err, setErr] = useState("");
  const doc: any = settings.find(x => x.id === "allergens") || {}, list: string[] = Array.isArray(doc.list) ? doc.list : DEF_ALLERGENS, mine: string[] = rec.allergens || [];
  const save = async (v: string[]) => { setErr(""); try { await put(col, rec.id, { allergens: v }); } catch { setErr("Couldn't save the allergens."); } };
  return (
    <Block title="Allergens" desc="Shown to customers on the menu and the ordering pages.">
      <PickMany opts={[...new Set([...list, ...mine])].sort((x, y) => x.localeCompare(y)).map(a => [a, a] as [string, string])} value={mine} ph="Choose allergens"
        onAdd={a => save([...mine, a])} onRemove={a => save(mine.filter(x => x !== a))} />
      {mine.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{[...mine].sort((x, y) => x.localeCompare(y)).map(a => <Badge key={a} variant="warning">{a}</Badge>)}</div>}
      <p className="mt-2 text-xs text-gray-500">The list is kept in <Link to="/catalog/allergens" className="text-blue-600 hover:underline dark:text-blue-500">Catalog → Allergens</Link>.</p>
      <Err t={err} />
    </Block>
  );
}

export function Nutrition({ col, rec }: { col: string; rec: Row }) {
  const cur: Record<string, any> = rec.nutrition || {}, has = (k: string) => cur[k] != null && cur[k] !== "";
  const [v, setV] = useState<Record<string, string> | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const save = async () => {
    if (!v) return; const o: Record<string, number> = {};
    for (const [k, n] of Object.entries(v)) if (n.trim() !== "") { if (isNaN(+n) || +n < 0) return setErr("Values must be numbers, 0 or more."); o[k] = +n; }
    setBusy(true); setErr("");
    try { await put(col, rec.id, { nutrition: o }); setV(null); } catch (e: any) { setErr(e?.message || "Couldn't save."); }
    setBusy(false);
  };
  return (
    <Block title="Nutritional values" desc="Per serving. Leave a value empty to hide it."
      act={<Button variant="secondary" onClick={() => { setErr(""); setV(Object.fromEntries(NUTR.map(([k]) => [k, has(k) ? String(cur[k]) : ""]))); }}>Edit values</Button>}>
      {!NUTR.some(([k]) => has(k)) ? <None t="No nutritional values." /> : (
        <TableRoot><Table>
          <TableHead><TableRow><TableHeaderCell>Nutrient</TableHeaderCell><TableHeaderCell className="text-right">Value</TableHeaderCell></TableRow></TableHead>
          <TableBody>{NUTR.filter(([k]) => has(k)).map(([k, l, u]) => <TableRow key={k}><TableCell>{l}</TableCell><TableCell className="text-right tabular-nums">{cur[k]} {u}</TableCell></TableRow>)}</TableBody>
        </Table></TableRoot>)}
      {v && <Dialog open onOpenChange={o => !o && !busy && setV(null)}>
        <DialogContent className="sm:max-w-lg">
          <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
            <DialogHeader><DialogTitle>Nutritional values</DialogTitle><DialogDescription className="mt-1 text-sm">{rec.name}, per serving.</DialogDescription></DialogHeader>
            <div className="-mx-1 mt-6 grid max-h-[55vh] grid-cols-1 gap-3 overflow-y-auto p-1 sm:grid-cols-2">{NUTR.map(([k, l, u]) => (
              <div key={k} className="flex flex-col space-y-1.5"><Label htmlFor={"n-" + k} className="font-medium">{l} ({u})</Label>
                <Input id={"n-" + k} type="number" min={0} step="any" inputMode="decimal" value={v[k]} onChange={e => setV(o => o && ({ ...o, [k]: e.target.value }))} /></div>))}</div>
            <Err t={err} />
            <DialogFooter className="mt-6">
              <DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
              <Button type="submit" isLoading={busy}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>}
    </Block>
  );
}
