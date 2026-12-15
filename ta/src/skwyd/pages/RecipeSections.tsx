// An item's Modifiers and Ingredients as the Foodics Console shows them on a product (console.foodics.com › Menu › Products › a product):
// read-only tables; every change goes through a pop-up window.
//  Modifiers:   Sort Product Modifiers · Copy Modifiers · Add Modifiers; a row opens "Update Modifier: …" (minimum, maximum, free; Delete).
//  Ingredients: Edit Quantities · Add Ingredients; ticking rows shows "N Selected" with Actions › Delete.
import { useState } from "react";
import { MdDragIndicator } from "react-icons/md";
import { Button } from "@/components/tremor/Button";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Input } from "@/components/tremor/Input";
import { Label } from "@/components/tremor/Label";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { MultiField } from "@/components/tremor/data-table/FilterSelect";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { cx } from "@/components/tremor/utils";
import { put, type Row } from "@/lib/db";
import type { S } from "../crud/CrudPage";
import { live } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { FxModal } from "../ui/FxModal";
import { Section } from "../ui/Section";
import { toast } from "../ui/toast-lib";

const Empty = ({ t }: { t: string }) => <p className="py-2 text-center text-[15px] text-gray-900 dark:text-gray-50">{t}</p>;
const Num = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) =>
  <div className="space-y-1.5"><Label className="text-[14px] leading-6 font-normal">{label}<span className="text-red-600">*</span></Label><Input type="number" min="0" step="any" value={value} onChange={e => onChange(e.target.value)} /></div>;
const rowCls = "cursor-pointer hover:bg-gray-50 hover:dark:bg-gray-900";

/* ---------- Modifiers ---------- */
export function ProductModifiers({ s, p }: { s: S; p: Row }) {
  const links: any[] = p.modifiers || [], name = (id: string) => s.modifiers.find(m => m.id === id)?.name || "(deleted modifier)";
  const [dlg, setDlg] = useState<"" | "add" | "sort" | "copy" | number>("");
  const save = async (modifiers: any[], msg: string) => { try { await put("products", p.id, { modifiers }); toast(msg); return true; } catch (e: any) { toast(e?.message || "Couldn't save.", "error"); return false; } };
  return <Section title="Modifiers" act={<>
    {links.length > 1 && <Button type="button" variant="secondary" onClick={() => setDlg("sort")}>Sort Product Modifiers</Button>}
    {links.length > 0 && <Button type="button" variant="secondary" onClick={() => setDlg("copy")}>Copy Modifiers</Button>}
    <Button type="button" variant="secondary" onClick={() => setDlg("add")}>Add Modifiers</Button></>}>
    {!links.length ? <Empty t="No data to display!" /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Name", "Minimum Options", "Maximum Options", "Free Options"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
      <TableBody>{links.map((l, i) => <TableRow key={l.modifierId} className={rowCls} onClick={() => setDlg(i)}><TableCell>{name(l.modifierId)}</TableCell><TableCell>{l.min ?? 0}</TableCell><TableCell>{l.max ?? 0}</TableCell><TableCell>{l.free ?? 0}</TableCell></TableRow>)}</TableBody></Table></div>}
    {dlg === "add" && <AddModifiers s={s} links={links} onClose={() => setDlg("")} onSave={ids => save([...links, ...ids.map(v => ({ modifierId: v, min: 0, max: 1, free: 0 }))], ids.length > 1 ? `${ids.length} modifiers added` : "Modifier added")} />}
    {typeof dlg === "number" && links[dlg] && <UpdateModifier l={links[dlg]} name={name(links[dlg].modifierId)} onClose={() => setDlg("")}
      onSave={v => save(links.map((x, j) => j === dlg ? { ...x, ...v } : x), "Modifier saved")}
      onDelete={async () => { if (!(await askYes(`Remove ${name(links[dlg].modifierId)} from ${p.name}?`, "Delete", true))) return false; return save(links.filter((_, j) => j !== dlg), "Modifier removed"); }} />}
    {dlg === "sort" && <SortModifiers links={links} name={name} onClose={() => setDlg("")} onSave={l => save(l, "Order saved")} />}
    {dlg === "copy" && <CopyModifiers s={s} p={p} links={links} onClose={() => setDlg("")} />}
  </Section>;
}

function AddModifiers({ s, links, onClose, onSave }: { s: S; links: any[]; onClose: () => void; onSave: (ids: string[]) => Promise<boolean> }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const opts = s.modifiers.filter(m => live(m) && !links.some(l => l.modifierId === m.id)).sort((a, b) => a.name.localeCompare(b.name)).map(m => ({ value: String(m.id), label: String(m.name) }));
  const go = async () => { const ids = v.split(",").filter(Boolean); if (!ids.length) return setErr("Choose at least one modifier."); setBusy(true); if (await onSave(ids)) onClose(); setBusy(false); };
  return <FxModal title="Add Modifiers" onClose={onClose} onSave={go} busy={busy} err={err}><MultiField label="Modifiers*" placeholder="Choose..." options={opts} value={v} onChange={setV} /></FxModal>;
}

function UpdateModifier({ l, name, onClose, onSave, onDelete }: { l: any; name: string; onClose: () => void; onSave: (v: any) => Promise<boolean>; onDelete: () => Promise<boolean> }) {
  const [v, setV] = useState({ min: String(l.min ?? 0), max: String(l.max ?? 0), free: String(l.free ?? 0) }), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: keyof typeof v) => (x: string) => setV(o => ({ ...o, [k]: x }));
  const go = async () => { const n = { min: Math.max(0, parseInt(v.min) || 0), max: Math.max(0, parseInt(v.max) || 0), free: Math.max(0, parseInt(v.free) || 0) };
    if (n.max < n.min) return setErr("Maximum Options can't be below Minimum Options."); if (n.free > n.max) return setErr("Free Options can't be above Maximum Options.");
    setBusy(true); if (await onSave(n)) onClose(); setBusy(false); };
  return <FxModal title={`Update Modifier: ${name}`} onClose={onClose} onSave={go} busy={busy} err={err} onDelete={async () => { setBusy(true); if (await onDelete()) onClose(); setBusy(false); }}>
    <Num label="Minimum Options" value={v.min} onChange={set("min")} /><Num label="Maximum Options" value={v.max} onChange={set("max")} /><Num label="Free Options" value={v.free} onChange={set("free")} />
  </FxModal>;
}

/** Foodics: the modifiers as tiles in a row; drag a tile to its place (pointer events, so a finger works as well as a mouse) */
function SortModifiers({ links, name, onClose, onSave }: { links: any[]; name: (id: string) => string; onClose: () => void; onSave: (l: any[]) => Promise<boolean> }) {
  const [l, setL] = useState(links), [drag, setDrag] = useState(-1), [busy, setBusy] = useState(false);
  const move = (to: number) => { if (drag < 0 || drag === to) return; setL(x => { const y = [...x]; const [m] = y.splice(drag, 1); y.splice(to, 0, m); return y; }); setDrag(to); };
  return <FxModal wide title="Sort Product Modifiers" onClose={onClose} busy={busy} onSave={async () => { setBusy(true); if (await onSave(l)) onClose(); setBusy(false); }}>
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{l.map((x, i) => <div key={x.modifierId} data-i={i} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(i); }}
      onPointerMove={e => { if (drag < 0) return; const t = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest("[data-i]"); if (t) move(+(t.getAttribute("data-i") || 0)); }}
      onPointerUp={() => setDrag(-1)} onPointerCancel={() => setDrag(-1)}
      className={cx("flex min-h-16 cursor-grab touch-none items-center justify-center gap-1 rounded-lg bg-white px-3 text-center text-[15px] text-gray-900 shadow-(--shadow-fx) select-none dark:bg-gray-900 dark:text-gray-50", drag === i && "opacity-50")}>
      <MdDragIndicator className="size-4 shrink-0 text-gray-400" aria-hidden />{name(x.modifierId)}</div>)}</div>
  </FxModal>;
}

/** Foodics: copy this item's modifiers to another item (the ones it doesn't have yet are added with the same minimum / maximum / free) */
function CopyModifiers({ s, p, links, onClose }: { s: S; p: Row; links: any[]; onClose: () => void }) {
  const [to, setTo] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const opts = s.products.filter(x => live(x) && x.id !== p.id && !x.combo).sort((a, b) => a.name.localeCompare(b.name)).map(x => ({ value: String(x.id), label: String(x.name) }));
  const go = async () => { const ids = to.split(",").filter(Boolean); if (!ids.length) return setErr("Choose an item to copy the modifiers to."); setBusy(true);
    try { for (const id of ids) { const t = s.products.find(x => x.id === id)!, has: any[] = t.modifiers || []; await put("products", id, { modifiers: [...has, ...links.filter(l => !has.some(h => h.modifierId === l.modifierId))] }); }
      toast(ids.length > 1 ? `Modifiers copied to ${ids.length} items` : "Modifiers copied"); onClose(); } catch (e: any) { setErr(e?.message || "Couldn't copy."); } setBusy(false); };
  return <FxModal title="Copy Modifiers" onClose={onClose} onSave={go} saveLabel="Apply" busy={busy} err={err}><MultiField label="Item to copy modifiers to*" placeholder="Choose..." options={opts} value={to} onChange={setTo} /></FxModal>;
}

/* ---------- Ingredients ---------- */
export function FxIngredients({ s, col, rec, cost5 }: { s: S; col: string; rec: Row; cost5: (n: number) => string }) {
  const ings: any[] = rec.ingredients || [], item = (id: string) => s.inv_items.find(x => x.id === id);
  const [dlg, setDlg] = useState<"" | "add" | "qty">(""), [sel, setSel] = useState<string[]>([]);
  const save = async (l: any[], msg: string) => { try { await put(col, rec.id, { ingredients: l }); toast(msg); return true; } catch (e: any) { toast(e?.message || "Couldn't save.", "error"); return false; } };
  const lineCost = (g: any) => { const it = item(g.itemId); return it ? (+g.qty || 0) / (+it.factor || 1) * (+it.cost || 0) : 0; };
  const all = ings.length > 0 && sel.length === ings.length, tick = (id: string) => setSel(x => x.includes(id) ? x.filter(y => y !== id) : [...x, id]);
  const del = async () => { if (!(await askYes(sel.length > 1 ? `Delete ${sel.length} ingredients?` : "Delete this ingredient?", "Delete", true))) return;
    if (await save(ings.filter(g => !sel.includes(g.itemId)), sel.length > 1 ? `${sel.length} ingredients deleted` : "Ingredient deleted")) setSel([]); };
  const box = (on: boolean | "indeterminate", f: () => void, l: string) => <Checkbox checked={on} onCheckedChange={f} aria-label={l} onClick={e => e.stopPropagation()} />;
  return <Section title="Ingredients" act={<>{ings.length > 0 && <Button type="button" variant="secondary" onClick={() => setDlg("qty")}>Edit Quantities</Button>}<Button type="button" variant="secondary" onClick={() => setDlg("add")}>Add Ingredients</Button></>}>
    {!ings.length ? <Empty t={col === "inv_items" ? `To produce this product, add the ingredients needed to produce 1 ${rec.storageUnit || "unit"} of this product here from your inventory products list.` : "No data to display!"} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>
      <TableHeaderCell className="w-[68px]">{box(all ? true : sel.length ? "indeterminate" : false, () => setSel(all ? [] : ings.map(g => g.itemId)), "Select all")}</TableHeaderCell>
      {sel.length ? <TableHeaderCell colSpan={4}><span className="inline-flex items-center gap-4"><span>{sel.length} Selected</span>
        <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="secondary" className="h-8 min-h-0! px-2 py-0 text-sm font-normal">Actions</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="start"><DropdownMenuItem onSelect={del} className="text-red-600 dark:text-red-500">Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu></span></TableHeaderCell>
        : ["Name", "SKU", "Quantity", "Cost"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}
    </TableRow></TableHead><TableBody>{ings.map(g => { const it = item(g.itemId); return <TableRow key={g.itemId} className={cx(rowCls, sel.includes(g.itemId) && "bg-gray-50 dark:bg-gray-900")} onClick={() => tick(g.itemId)}>
      <TableCell>{box(sel.includes(g.itemId), () => tick(g.itemId), "Select " + (it?.name || "ingredient"))}</TableCell><TableCell>{it?.name || "(deleted item)"}</TableCell><TableCell>{it?.sku || "—"}</TableCell>
      <TableCell>{(+g.qty || 0) + " " + (it?.ingredientUnit || "")}</TableCell><TableCell>{cost5(lineCost(g))}</TableCell></TableRow>; })}</TableBody></Table></div>}
    {dlg === "add" && <AddIngredients s={s} rec={rec} ings={ings} onClose={() => setDlg("")} onSave={ids => save([...ings, ...ids.map(v => ({ itemId: v, qty: 1, net: 1, yield: 100 }))], ids.length > 1 ? `${ids.length} ingredients added` : "Ingredient added")} />}
    {dlg === "qty" && <EditQuantities ings={ings} item={item} onClose={() => setDlg("")} onSave={l => save(l, "Quantities saved")} />}
  </Section>;
}

function AddIngredients({ s, rec, ings, onClose, onSave }: { s: S; rec: Row; ings: any[]; onClose: () => void; onSave: (ids: string[]) => Promise<boolean> }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const opts = s.inv_items.filter(x => live(x) && x.id !== rec.id && !ings.some(g => g.itemId === x.id)).sort((a, b) => a.name.localeCompare(b.name)).map(x => ({ value: String(x.id), label: String(x.name) + (x.sku ? ` (${x.sku})` : "") }));
  const go = async () => { const ids = v.split(",").filter(Boolean); if (!ids.length) return setErr("Choose at least one item."); setBusy(true); if (await onSave(ids)) onClose(); setBusy(false); };
  return <FxModal title="Add Items" onClose={onClose} onSave={go} busy={busy} err={err}><MultiField label="Items" placeholder="Choose..." options={opts} value={v} onChange={setV} /></FxModal>;
}

function EditQuantities({ ings, item, onClose, onSave }: { ings: any[]; item: (id: string) => Row | undefined; onClose: () => void; onSave: (l: any[]) => Promise<boolean> }) {
  const [q, setQ] = useState<Record<string, string>>(Object.fromEntries(ings.map(g => [g.itemId, String(g.qty ?? 0)]))), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const go = async () => { if (Object.values(q).some(x => x === "" || isNaN(+x) || +x < 0)) return setErr("Enter a quantity of 0 or more for every ingredient.");
    setBusy(true); if (await onSave(ings.map(g => ({ ...g, qty: +q[g.itemId], net: +q[g.itemId] })))) onClose(); setBusy(false); };
  return <FxModal title="Update Ingredients Quantities" onClose={onClose} onSave={go} busy={busy} err={err}>
    {ings.map(g => { const it = item(g.itemId); return <Num key={g.itemId} label={`${it?.name || "(deleted item)"}${it?.ingredientUnit ? ` (${it.ingredientUnit})` : ""}`} value={q[g.itemId]} onChange={x => setQ(o => ({ ...o, [g.itemId]: x }))} />; })}
  </FxModal>;
}
