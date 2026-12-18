// Tags, allergens and nutritional values of an item or a modifier option, saved where the old back office kept them:
// tags in the settings document "tags" ({ list: [{ id, name, type }], on: { [type]: { [recordId]: [tagIds] } } }),
// allergens on the record (allergens: [names], the business's list in settings "allergens"), nutrition on the record.
import { useState } from "react";
import { Link } from "react-router";
import { PickMany } from "./PickMany";
import { put, putTags, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Block, Err, None } from "./Sections";

const DEF_ALLERGENS = ["Celery", "Cereals containing gluten", "Crustaceans", "Eggs", "Fish", "Lupin", "Milk", "Molluscs", "Mustard", "Tree nuts", "Peanuts", "Sesame", "Soy", "Sulphites"];
const NUTR: [string, string, string][] = [["calories", "Calories", "kcal"], ["fat", "Total fat", "g"], ["satFat", "Saturated fat", "g"], ["transFat", "Trans fat", "g"], ["cholesterol", "Cholesterol", "mg"], ["carbs", "Carbohydrate", "g"],
  ["fiber", "Fiber", "g"], ["sugars", "Total sugars", "g"], ["addedSugars", "Added sugars", "g"], ["protein", "Protein", "g"], ["salt", "Salt", "g"], ["sodium", "Sodium", "mg"], ["caffeine", "Caffeine", "mg"]];

/** a dialog of checkboxes, with an optional box to add a new entry */
function PickDialog({ title, desc, opts, value, onSave, onClose, addLabel, onAdd }: {
  title: string; desc: string; opts: [string, string][]; value: string[]; onSave: (v: string[]) => Promise<void>; onClose: () => void;
  addLabel?: string; onAdd?: (name: string) => Promise<string | void>;
}) {
  const [v, setV] = useState(value), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [nw, setNw] = useState("");
  const go = async () => { setBusy(true); setErr(""); try { await onSave(v); onClose(); } catch (e: any) { setErr(e?.message || "Couldn't save."); } setBusy(false); };
  const add = async () => {
    const n = nw.trim(); if (!n || !onAdd) return;
    if (opts.some(([, l]) => l.toLowerCase() === n.toLowerCase())) return setErr(`"${n}" is already in the list.`);
    setBusy(true); setErr("");
    try { const id = await onAdd(n); if (id) setV(x => [...x, id]); setNw(""); } catch (e: any) { setErr(e?.message || "Couldn't add it."); }
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="mt-1 text-sm">{desc}</DialogDescription></DialogHeader>
        {!opts.length ? <p className="mt-6 text-sm text-gray-500">Nothing in the list yet.</p>
          : <div className="mt-6 grid max-h-[50vh] grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2">{opts.map(([id, l]) => (
            <Label key={id} className="flex items-center gap-2"><Checkbox checked={v.includes(id)} onCheckedChange={c => setV(x => c === true ? [...x, id] : x.filter(y => y !== id))} />{l}</Label>))}</div>}
        {onAdd && <form className="mt-6 flex gap-2" onSubmit={e => { e.preventDefault(); void add(); }}>
          <Input aria-label={addLabel} placeholder={addLabel} value={nw} onChange={e => setNw(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={!nw.trim() || busy}>Add</Button></form>}
        <Err t={err} />
        <DialogFooter className="mt-6">
          <DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
          <Button isLoading={busy} onClick={() => { void go(); }}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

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

export function Allergens({ col, rec }: { col: string; rec: Row }) {
  const settings = useCol("settings") || [], [open, setOpen] = useState(false);
  const doc: any = settings.find(x => x.id === "allergens") || {}, list: string[] = Array.isArray(doc.list) ? doc.list : DEF_ALLERGENS, mine: string[] = rec.allergens || [];
  return (
    <Block title="Allergens" desc="Shown to customers on the menu and the ordering pages."
      act={<Button variant="secondary" onClick={() => { setOpen(true); }}>Edit allergens</Button>}>
      {!mine.length ? <None t="No allergens." /> : <div className="flex flex-wrap gap-2">{mine.map(a => <Badge key={a} variant="warning">{a}</Badge>)}</div>}
      {open && <PickDialog title="Allergens" desc={`What ${rec.name} contains.`} opts={[...new Set([...list, ...mine])].map(a => [a, a])} value={mine}
        onClose={() => setOpen(false)} onSave={v => put(col, rec.id, { allergens: v })} />}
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
            <div className="mt-6 grid max-h-[55vh] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">{NUTR.map(([k, l, u]) => (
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
