// Settings → Reasons and Tags, Catalog → Allergens: lists kept in settings documents ("app", "tags", "allergens"), as in the previous
// back office (skwyd/pages/Lists.tsx). Rows can be dragged to change their order; a Deleted button at the top shows the deleted ones
// with Restore. Renaming an allergen renames it on every item and modifier option that has it.
import { Info } from "../ui/Info";
import { useState } from "react";
import { RiAddLine, RiDraggable, RiCheckLine } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { put, useCol } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { DelButton, RestoreButton } from "../ui/Deleted";
import { Err } from "../ui/Sections";
import { Fld } from "./Team";

type Item = { key: string; name: string; nameAr?: string; color?: string | null; note?: string };
const TILE_COLORS = ["#185FA5", "#2563EB", "#0284C7", "#0D9488", "#16A34A", "#65A30D", "#D97706", "#EA580C", "#DC2626", "#DB2777", "#475569", "#92400E"];
const Swatch = ({ value }: { value?: string | null }) => value ? <span className="size-5 shrink-0 rounded-full" style={{ background: value + "1f", boxShadow: `inset 0 0 0 2px ${value}55` }} /> : <span className="text-xs text-gray-500">Default</span>;

function Head({ title, desc, del, n, setDel, err, onNew, label }: { title: string; desc: string; del: boolean; n: number; setDel: (v: boolean) => void; err: string; onNew?: () => void; label?: string }) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl"><h2 className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-50">{title}<Info text={desc} /></h2></div>
        {onNew && <Button onClick={onNew} className="gap-2"><RiAddLine className="-ml-1 size-4 shrink-0" aria-hidden="true" />{label || "Add"}</Button>}
      </div>
      <div className="mt-4"><DelButton on={del} n={n} set={setDel} /></div>
      <Err t={err} />
    </>);
}

/** one titled list with drag-to-move rows */
function ListCard({ title, help, items, empty, onNew, onOpen, onMove, onRestore, busy, right, bare }: { bare?: boolean; title: string; help?: string; items: Item[]; empty: string; onNew?: () => void; onOpen?: (it: Item) => void; onMove?: (keys: string[]) => void;
  onRestore?: (it: Item) => void; busy?: string; right?: (it: Item) => React.ReactNode }) {
  const [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null);
  const drop = (target: string) => {
    if (!drag || drag === target || !onMove) return;
    const keys = items.map(i => i.key).filter(k => k !== drag); keys.splice(keys.indexOf(target) + (items.findIndex(i => i.key === drag) < items.findIndex(i => i.key === target) ? 1 : 0), 0, drag); onMove(keys);
  };
  const list = (
      <Card className={cx("p-0", !bare && "md:col-span-2")}>
        <ul className="divide-y divide-gray-200 dark:divide-gray-800">
          {!items.length ? <li className="px-4 py-4 text-sm text-gray-500">{empty}</li> : items.map(it => (
            <li key={it.key} draggable={!!onMove} onDragStart={() => setDrag(it.key)} onDragEnd={() => { setDrag(null); setOver(null); }}
              onDragOver={e => { if (onMove) { e.preventDefault(); setOver(it.key); } }} onDrop={e => { e.preventDefault(); drop(it.key); setDrag(null); setOver(null); }}
              onClick={() => onOpen?.(it)} onKeyDown={e => { if (e.key === "Enter") onOpen?.(it); }} tabIndex={onOpen ? 0 : undefined}
              className={cx("flex items-center gap-3 px-4 py-3 text-sm", onOpen && "cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900", over === it.key && drag !== it.key && "bg-blue-50 dark:bg-blue-500/10", drag === it.key && "opacity-50")}>
              {onMove && <RiDraggable className="size-4 cursor-grab text-gray-400" aria-label="Drag to move" />}
              <span className="font-medium text-gray-900 dark:text-gray-50">{it.name}</span>
              {it.nameAr && <span className="text-gray-500" dir="auto">{it.nameAr}</span>}
              <span className="flex-1" />{right?.(it)}{it.color !== undefined && !onRestore ? <Swatch value={it.color} /> : null}
              {onRestore && <RestoreButton busy={busy === it.key} onClick={() => onRestore(it)} />}
            </li>))}
        </ul>
      </Card>);
  if (bare) return list;
  return (
    <section className="grid grid-cols-1 gap-x-14 gap-y-4 md:grid-cols-3">
      <div><h3 className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-50">{title}<Info text={help} /></h3>
        {onNew && <Button variant="secondary" className="mt-3 gap-1.5" onClick={onNew}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />Add</Button>}</div>
      {list}
    </section>);
}

function NameDialog({ title, name, nameAr, color, onSave, onDelete, onClose }: { title: string; name: string; nameAr?: string; color?: string | false; onSave: (n: string, ar: string, color?: string) => Promise<string | null>; onDelete?: () => Promise<boolean>; onClose: () => void }) {
  const [n, setN] = useState(name), [ar, setAr] = useState(nameAr || ""), [c, setC] = useState(color || ""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  const go = async () => { if (!n.trim()) return setErr("Enter a name."); setBusy(true); const e = await onSave(n.trim(), ar.trim(), c); setBusy(false); if (e) setErr(e); else onClose(); };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form noValidate onSubmit={e => { e.preventDefault(); void go(); }}>
          <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-5">
            {color !== undefined && color !== false && <Fld l="Tile color" help="The tile's background on the POS and the call center.">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={!c} aria-label="No color" onClick={() => setC("")} className={cx("flex size-8 items-center justify-center rounded-full border-2 border-dashed border-gray-300 text-xs text-gray-500 dark:border-gray-700", !c && "ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-950")}>—</button>
                {/* the chosen one: a ring and a check (the border is the colour itself, so the ring isn't covered by it) */}
                {TILE_COLORS.map(x => <button key={x} type="button" aria-pressed={c === x} aria-label={"Color " + x} onClick={() => setC(x)} className={cx("flex size-8 items-center justify-center rounded-full border-2", c === x && "ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-950")} style={{ background: x + (c === x ? "55" : "1f"), borderColor: c === x ? x : x + "55" }}>
                  {c === x && <RiCheckLine className="size-4" style={{ color: x }} aria-hidden="true" />}</button>)}
              </div></Fld>}
            <Fld l="Name"><Input autoFocus value={n} onChange={e => setN(e.target.value)} /></Fld>
            <Fld l="Name localized"><Input dir="auto" value={ar} onChange={e => setAr(e.target.value)} /></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{onDelete && <Button type="button" variant="destructive" onClick={async () => { if (!sure) return setSure(true); if (await onDelete()) onClose(); }}>{sure ? "Delete for sure?" : "Delete"}</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

/* ---------------- Reasons ---------------- */
const RS_KINDS: [string, string][] = [["vr", "Void and return reasons"], ["rejectReasons", "Order decline reasons"], ["editRejectReasons", "Order edit decline reasons"], ["cancelReasons", "Order cancellation reasons"], ["qtyReasons", "Quantity adjustment reasons"], ["drawerReasons", "Drawer operation reasons"]];
const RS_GONE = new Set(["Customer changed mind", "Wrong item entered", "Item not available", "Kitchen mistake", "Quality complaint", "Wrong order delivered", "Late delivery", "Damaged", "Theft", "Staff meal", "Sample", "Found stock"]);
const RS_DEF: Record<string, string[]> = { qtyReasons: ["Waste", "Expired"], drawerReasons: ["Cash Change"], rejectReasons: ["Item not available", "Store too busy", "Order already prepared"], editRejectReasons: ["Order already prepared", "Item not available", "Already out for delivery"], cancelReasons: ["Customer cancelled", "Duplicate order", "Wrong order details"] };
const split = (v: any) => String(v || "").split("\n").map(x => x.trim()).filter(Boolean);

export function Reasons() {
  const sets = useCol("settings"), { staff } = useAuth();
  const [del, setDel] = useState(false), [form, setForm] = useState<{ k: string; i: number | null } | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState("");
  if (!sets) return <p className="text-sm text-gray-500">Loading…</p>;
  const a: any = { voidReasons: "", ...(sets.find(x => x.id === "app") || {}) }, ar: Record<string, string> = a.reasonsAr || {};
  const admin = !staff?.role || staff.role === "owner" || staff.role === "admin";
  const get = (k: string): string[] => k === "vr" ? [...new Set([...split(a.voidReasons), ...split(a.returnReasons)])].filter(x => !RS_GONE.has(x))
    : (a[k] == null ? (RS_DEF[k] || []).slice() : split(a[k])).filter(x => k !== "qtyReasons" || !RS_GONE.has(x));
  const getDel = (k: string) => split(a[k + "Del"]);
  const save = async (k: string, list: string[], dl?: string[], extra: Record<string, any> = {}) => {
    const d: Record<string, any> = k === "vr" ? { voidReasons: list.join("\n"), returnReasons: list.join("\n") } : { [k]: list.join("\n") };
    if (dl) d[k + "Del"] = dl.join("\n");
    setErr(""); try { await put("settings", "app", { ...d, ...extra }); return true; } catch { setErr("Couldn't save. Only the owner or an admin can change reasons."); return false; }
  };
  const nDel = RS_KINDS.reduce((x, [k]) => x + getDel(k).length, 0);
  const secs = RS_KINDS.map(([k, title]) => { const l = del ? getDel(k) : get(k); if (del && !l.length) return null;
    return <ListCard key={k} title={title} empty="No reasons yet." items={l.map((n, i) => ({ key: String(i), name: n, nameAr: ar[n] }))}
      onNew={admin && !del ? () => setForm({ k, i: null }) : undefined} onOpen={admin && !del ? it => setForm({ k, i: +it.key }) : undefined}
      onMove={admin && !del ? keys => { void save(k, keys.map(i => l[+i])); } : undefined} busy={busy}
      onRestore={del && admin ? it => { setBusy(it.key); void save(k, [...get(k).filter(x => x !== it.name), it.name], l.filter((_, j) => j !== +it.key)).finally(() => setBusy("")); } : undefined} />; }).filter(Boolean);
  const f = form, fl = f ? get(f.k) : [], cur = f && f.i != null ? fl[f.i] : "";
  return (
    <>
      <Head title="Reasons" desc={admin ? "The reasons staff pick on the POS, the call center and in inventory." : "Only the owner or an admin can change reasons."} del={del} n={nDel} setDel={setDel} err={err} />
      <div className="mt-8 space-y-10">{secs.length ? secs : <p className="text-sm text-gray-500">No deleted reasons.</p>}</div>
      {f && <NameDialog title={(f.i == null ? "Add " : "Edit ") + RS_KINDS.find(x => x[0] === f.k)![1].replace(/s$/, "").toLowerCase()} name={cur} nameAr={ar[cur]} onClose={() => setForm(null)}
        onSave={async (n, nAr) => {
          if (fl.some((x, j) => j !== f.i && x.toLowerCase() === n.toLowerCase())) return "That reason is already on the list.";
          const next = fl.slice(); if (f.i == null) next.push(n); else next[f.i] = n;
          const map = { ...ar }; if (cur && cur !== n) delete map[cur]; if (nAr) map[n] = nAr; else delete map[n];
          return (await save(f.k, next, undefined, { reasonsAr: map })) ? null : "Couldn't save."; }}
        onDelete={f.i == null ? undefined : () => save(f.k, fl.filter((_, j) => j !== f.i), [...getDel(f.k).filter(x => x !== cur), cur])} />}
    </>
  );
}

/* ---------------- Tags ---------------- */
const TAG_TYPES: [string, string, string][] = [
  ["customer", "Customer tags", "Filter and group customers, e.g. VIP, Corporate."], ["branch", "Store tags", "Filter and group stores, e.g. Mall stores, High traffic."],
  ["inventory", "Inventory item tags", "Filter and group inventory items, e.g. Weekly stocktaking, Vegetables."], ["order", "Order tags", "Picked on orders in the POS and the call center, e.g. Staff meal, Driver order."],
  ["supplier", "Supplier tags", "Filter and group suppliers, e.g. Cash suppliers, High quality."], ["user", "User tags", "Filter and group users, e.g. Supervisors, Night shift."],
  ["product", "Item tags", "Filter and group items, e.g. Spicy, Best seller."], ["option", "Modifier option tags", "Filter and group modifier options, e.g. Spicy, Extra protein."], ["device", "Device tags", "Filter and group devices, e.g. Main cashier, Waiter."]];

export function Tags() {
  const sets = useCol("settings");
  const [del, setDel] = useState(false), [form, setForm] = useState<{ type: string; t?: any } | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState("");
  if (!sets) return <p className="text-sm text-gray-500">Loading…</p>;
  const doc: any = sets.find(x => x.id === "tags") || {}, all: any[] = doc.list || [];
  const list = (type: string) => all.filter(t => t.type === type && !!t.deleted === del).sort((a, b) => (a.sort ?? 9999) - (b.sort ?? 9999) || a.name.localeCompare(b.name));
  const save = async (l: any[]) => { setErr(""); try { await put("settings", "tags", { list: l }); return true; } catch { setErr("Couldn't save. Only the owner or an admin can change tags."); return false; } };
  const secs = TAG_TYPES.map(([k, t, help]) => { const l = list(k); if (del && !l.length) return null;
    return <ListCard key={k} title={t} help={del ? undefined : help} empty="No tags yet." items={l.map(x => ({ key: x.id, name: x.name, nameAr: x.nameAr, ...(k === "order" ? { color: x.color || null } : {}) }))}
      onNew={del ? undefined : () => setForm({ type: k })} onOpen={del ? undefined : it => setForm({ type: k, t: all.find(x => x.id === it.key) })} busy={busy}
      onMove={del ? undefined : keys => { const pos = new Map(keys.map((id, i) => [id, i])); void save(all.map(x => x.type === k && pos.has(x.id) ? { ...x, sort: pos.get(x.id) } : x)); }}
      onRestore={del ? it => { setBusy(it.key); void save(all.map(x => x.id === it.key ? { ...x, deleted: false } : x)).finally(() => setBusy("")); } : undefined} />; }).filter(Boolean);
  const f = form, tl = f ? TAG_TYPES.find(x => x[0] === f.type)![1].replace(/s$/, "").toLowerCase() : "";
  return (
    <>
      <Head title="Tags" desc="Labels to filter and group customers, stores, items, orders and more." del={del} n={all.filter(t => t.deleted).length} setDel={setDel} err={err} />
      <div className="mt-8 space-y-10">{secs.length ? secs : <p className="text-sm text-gray-500">No deleted tags.</p>}</div>
      {f && <NameDialog title={(f.t ? "Edit " : "Add ") + tl} name={f.t?.name || ""} nameAr={f.t?.nameAr} color={f.type === "order" ? (f.t?.color || "") : false} onClose={() => setForm(null)}
        onSave={async (n, ar, color) => {
          if (!f.t) { if (list(f.type).some(t => t.name.toLowerCase() === n.toLowerCase())) return "A tag with this name already exists.";
            return (await save([...all, { id: "tg_" + Date.now().toString(36), name: n, nameAr: ar || null, type: f.type, ...(f.type === "order" ? { color: color || null } : {}) }])) ? null : "Couldn't save."; }
          return (await save(all.map(x => x.id === f.t.id ? { ...x, name: n, nameAr: ar || null, ...(f.type === "order" ? { color: color || null, imageUrl: null } : {}) } : x))) ? null : "Couldn't save."; }}
        onDelete={f.t ? () => save(all.map(x => x.id === f.t.id ? { ...x, deleted: true } : x)) : undefined} />}
    </>
  );
}

/* ---------------- Allergens ---------------- */
const DEF_ALLERGENS = ["Celery", "Cereals containing gluten", "Crustaceans", "Eggs", "Fish", "Lupin", "Milk", "Molluscs", "Mustard", "Tree nuts", "Peanuts", "Sesame", "Soy", "Sulphites"];
export function Allergens() {
  const sets = useCol("settings"), prods = useCol("products"), opts = useCol("modifier_options");
  const [del, setDel] = useState(false), [form, setForm] = useState<{ a?: string } | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState("");
  if (!sets || !prods || !opts) return <p className="text-sm text-gray-500">Loading…</p>;
  const doc: any = sets.find(x => x.id === "allergens") || {}, list: string[] = Array.isArray(doc.list) ? doc.list : DEF_ALLERGENS, gone: string[] = Array.isArray(doc.deleted) ? doc.deleted.filter((x: string) => !list.includes(x)) : [], ar: Record<string, string> = { ...(doc.ar || {}) };
  const used = (a: string) => prods.filter(p => !p.deleted && (p.allergens || []).includes(a)).length + opts.filter(o => !o.deleted && (o.allergens || []).includes(a)).length;
  const save = async (l: string[], m: Record<string, string> = ar, dl: string[] = gone) => { const a2 = { ...m }; Object.keys(a2).forEach(k => { if ((!l.includes(k) && !dl.includes(k)) || !a2[k]) delete a2[k]; });
    setErr(""); try { await put("settings", "allergens", { list: l, ar: a2, deleted: dl }); return true; } catch { setErr("Couldn't save."); return false; } };
  const rename = async (from: string, to: string) => { for (const [col, rows] of [["products", prods], ["modifier_options", opts]] as const)
    for (const r of rows.filter(x => (x.allergens || []).includes(from))) await put(col, r.id, { allergens: r.allergens.map((x: string) => x === from ? to : x) }).catch(() => {}); };
  const a = form?.a;
  return (
    <>
      <Head title="Allergens" desc="The allergens your items can contain. They show on the item page and to customers." onNew={del ? undefined : () => setForm({})} label="Add allergen" del={del} n={gone.length} setDel={setDel} err={err} />
      <div className="mt-8">{del ? <ListCard title="Deleted allergens" empty="No deleted allergens." items={gone.map(x => ({ key: x, name: x, nameAr: ar[x] }))} busy={busy}
          onRestore={it => { setBusy(it.key); void save([...list, it.key], ar, gone.filter(x => x !== it.key)).finally(() => setBusy("")); }} />
        : <ListCard bare title="Allergens" empty="No allergens yet." items={[...list].sort((x, y) => x.localeCompare(y)).map(x => ({ key: x, name: x, nameAr: ar[x] }))}
          onOpen={it => setForm({ a: it.key })}
          right={it => { const n = used(it.key); return <span className="text-xs text-gray-500">{n} item{n === 1 ? "" : "s"}</span>; }} />}</div>
      {form && <NameDialog title={a ?? "Add allergen"} name={a || ""} nameAr={a ? ar[a] || "" : ""} onClose={() => setForm(null)}
        onSave={async (n, nar) => {
          if ((a == null || n !== a) && list.some(x => x.toLowerCase() === n.toLowerCase())) return "This allergen already exists.";
          if (a == null) return (await save([...list, n], { ...ar, [n]: nar || "" }, gone.filter(x => x !== n))) ? null : "Couldn't save.";
          const m = { ...ar }; delete m[a]; m[n] = nar || ""; if (n !== a) await rename(a, n);
          return (await save(list.map(x => x === a ? n : x), m)) ? null : "Couldn't save."; }}
        onDelete={a != null ? () => save(list.filter(x => x !== a), ar, [...gone, a]) : undefined} />}
    </>
  );
}
