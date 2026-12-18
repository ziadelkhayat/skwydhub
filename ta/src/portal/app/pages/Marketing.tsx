// Marketing: discounts (with the page of one discount and what it applies on), coupons and loyalty, on the Tremor
// Dashboard frame. Same documents, rules and checks as the old Marketing pages (see marketing-lib); promotions are in Promotions.tsx.
import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router";
import { RiArrowDownLine, RiArrowLeftLine, RiArrowUpLine } from "@remixicon/react";
import type { ColumnDef } from "@tanstack/react-table";
import { newId, put, putListEntries, useCol, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { money, sym } from "@/lib/util";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { ListTable } from "../ui/ListTable";
import { Block, Err, None } from "../ui/Sections";
import { Head, Section } from "./Catalog";
import { bizToday, couponCode, discAmt, docOf, fmtDay, OT, QUAL, tagOpts } from "../marketing-lib";
import { Checks, DateField, Fld } from "../ui/Form";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const strong = (s?: string | null) => <span className="font-medium text-gray-900 dark:text-gray-50">{s}</span>;
const NOT_ADMIN = "Couldn't save. Only the owner or an admin can change this.";

export const MarketingLayout = () => <Section title="Marketing" tabs={[["/marketing/promotions", "Promotions"], ["/marketing/discounts", "Discounts"], ["/marketing/coupons", "Coupons"], ["/marketing/loyalty", "Loyalty"]]} />;

/** shows deleted rows instead of the others; deleted ones are restored from their row */
const DeletedToggle = ({ on, n, set }: { on: boolean; n: number; set: (v: boolean) => void }) =>
  <Button variant="secondary" onClick={() => set(!on)}>{on ? "Back to the list" : `Deleted (${n})`}</Button>;

/* ---------------- Discounts ---------------- */
export function Discounts() {
  const sets = useCol("settings"), nav = useNavigate();
  const [form, setForm] = useState(false), [del, setDel] = useState(false), [sorting, setSorting] = useState(false), [err, setErr] = useState("");
  const list: any[] = docOf(sets, "discounts").list || [];
  const saveList = async (l: any[]) => { setErr(""); try { await put("settings", "discounts", { list: l }); return true; } catch { setErr(NOT_ADMIN); return false; } };
  const rows = sets ? list.filter(d => !!d.deleted === del) : null;
  const columns: ColumnDef<any, any>[] = [
    { id: "name", accessorFn: d => `${d.name || ""} ${d.nameAr || ""} ${d.reference || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "qual", accessorFn: d => (QUAL.find(x => x[0] === d.qualification) || QUAL[0])[1], header: sortHead("Applies to"), filterFn: "arrIncludesSome", meta: meta("Applies to") },
    { id: "amt", accessorFn: d => discAmt(d), header: sortHead("Discount"), meta: meta("Discount", "text-right"), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span> },
    { id: "types", accessorFn: d => (d.orderTypes || []).map((k: string) => OT.find(o => o[0] === k)?.[1] || k).join(", "), header: sortHead("Order types"), meta: meta("Order types") },
    { id: "tax", accessorFn: d => (d.taxable ? "Taxable" : "Not taxable"), header: sortHead("Tax"), meta: meta("Tax") },
    ...(del ? [{ id: "restore", header: "", cell: ({ row }: any) => <Button variant="secondary" className="py-1" onClick={(e: React.MouseEvent) => { e.stopPropagation(); void saveList(list.map(d => d.id === row.original.id ? { ...d, deleted: false } : d)); }}>Restore</Button>, meta: meta("", "text-right") }] : []),
  ];
  return (
    <>
      <Head title="Discounts" desc="Discounts your staff can apply to orders or items on the POS. They also back coupons." onNew={del ? undefined : () => setForm(true)} label="Add discount"
        extra={<>{!del && list.filter(live).length > 1 && <Button variant="secondary" onClick={() => setSorting(true)}>Order</Button>}<DeletedToggle on={del} n={list.filter(d => d.deleted).length} set={setDel} /></>} />
      <Err t={err} />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search discounts..." exportName="Discounts" empty={del ? "No deleted discounts." : "No discounts yet."}
        onRowClick={del ? undefined : d => { void nav("/marketing/discounts/" + d.id); }}
        filters={[{ column: "qual", title: "Applies to", type: "checkbox", options: QUAL.map(([, l]) => ({ label: l, value: l })) }]} />
      {form && <DiscountForm d={null} list={list} onClose={() => setForm(false)} onSave={async (l, id) => { const ok = await saveList(l); if (ok && id) void nav("/marketing/discounts/" + id); return ok; }} />}
      {sorting && <OrderDialog items={list.filter(live)} onClose={() => setSorting(false)} onSave={ids => saveList([...ids.map(i => list.find(d => d.id === i)), ...list.filter(d => d.deleted)])} />}
    </>
  );
}

/** the order the POS shows them in */
function OrderDialog({ items, onSave, onClose }: { items: any[]; onSave: (ids: string[]) => Promise<boolean>; onClose: () => void }) {
  const [ids, setIds] = useState(items.map(d => d.id as string)), [busy, setBusy] = useState(false);
  const mv = (i: number, d: number) => setIds(o => { const n = [...o]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Order of discounts</DialogTitle><DialogDescription className="mt-1 text-sm">The order they're listed in on the POS.</DialogDescription></DialogHeader>
        <ol className="mt-4 max-h-[55vh] divide-y divide-gray-200 overflow-y-auto dark:divide-gray-800">{ids.map((id, i) => (
          <li key={id} className="flex items-center gap-2 py-2 text-sm"><span className="w-6 text-gray-500 tabular-nums">{i + 1}</span><span className="flex-1 text-gray-900 dark:text-gray-50">{items.find(d => d.id === id)?.name}</span>
            <Button variant="ghost" className="p-1.5" aria-label="Move up" disabled={!i} onClick={() => mv(i, -1)}><RiArrowUpLine className="size-4" aria-hidden="true" /></Button>
            <Button variant="ghost" className="p-1.5" aria-label="Move down" disabled={i === ids.length - 1} onClick={() => mv(i, 1)}><RiArrowDownLine className="size-4" aria-hidden="true" /></Button></li>))}</ol>
        <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
          <Button isLoading={busy} onClick={() => { setBusy(true); void onSave(ids).then(ok => { setBusy(false); if (ok) onClose(); }); }}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DiscountForm({ d, list, onClose, onSave, onDelete }: { d: any; list: any[]; onClose: () => void; onSave: (l: any[], newId?: string) => Promise<boolean>; onDelete?: () => Promise<void> }) {
  const x = d || { type: "pct", qualification: "order", orderTypes: OT.map(o => o[0]) }, n = (v: any) => (v == null ? "" : String(v));
  const [v, setV] = useState<Record<string, any>>({ name: x.name || "", nameAr: x.nameAr || "", qualification: x.qualification || "order", type: x.type === "fixed" ? "fixed" : "pct", open: !!x.open,
    amount: n(x.amount), maxDiscount: n(x.maxDiscount), minOrder: n(x.minOrder), minProduct: n(x.minProduct), orderTypes: x.orderTypes || [], reference: x.reference || "", taxable: !!x.taxable, combine: !x.alone });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, val: any) => setV(p => ({ ...p, [k]: val })), fx = v.type === "fixed";
  async function save() {
    const name = v.name.trim(), ref = v.reference.trim(), a = v.open ? "" : v.amount;
    if (!name) return setErr("Enter a name."); if (!v.open && (a === "" || +a < 0)) return setErr("Enter the discount amount."); if (!v.open && !fx && +a > 100) return setErr("A percentage can't be more than 100.");
    if (!v.orderTypes.length) return setErr("Choose at least one order type."); if (ref && !/^[A-Za-z0-9_-]+$/.test(ref)) return setErr("The reference may only contain letters, numbers, dashes and underscores.");
    if (list.some(o => !o.deleted && o.id !== x.id && String(o.name).toLowerCase() === name.toLowerCase())) return setErr("A discount with this name already exists.");
    const num = (s: string) => (s === "" ? null : +s);
    const data = { color: x.color || null, imageUrl: null, name, nameAr: v.nameAr.trim(), qualification: v.qualification, type: v.type, open: v.open, amount: v.open ? null : +a, maxDiscount: fx ? null : num(v.maxDiscount),
      minOrder: num(v.minOrder), minProduct: num(v.minProduct), orderTypes: v.orderTypes, reference: ref, taxable: v.taxable, alone: v.combine ? null : true };
    const nid = d ? undefined : newId("dsc");
    const l = d ? list.map(o => o.id === x.id ? { ...o, ...data } : o) : [...list, { id: nid, ...data, branchIds: [], categoryIds: [], productIds: [], productTags: [], customerTags: [], createdAt: new Date().toISOString() }];
    setBusy(true); const ok = await onSave(l, nid); setBusy(false); if (ok) onClose(); else setErr(NOT_ADMIN);
  }
  const num = (k: string, l: string, help?: string) => <Fld id={"d-" + k} l={l} help={help}><Input id={"d-" + k} type="number" min={0} step="any" value={v[k]} onChange={e => set(k, e.target.value)} /></Fld>;
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{d ? "Edit discount" : "Add discount"}</DialogTitle><DialogDescription className="mt-1 text-sm">{d ? d.name : "Pick where it applies after creating it."}</DialogDescription></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Fld id="d-name" l="Name" req><Input id="d-name" value={v.name} onChange={e => set("name", e.target.value)} /></Fld>
            <Fld id="d-ar" l="Name localized"><Input id="d-ar" dir="auto" value={v.nameAr} onChange={e => set("nameAr", e.target.value)} /></Fld>
            <Fld id="d-q" l="Applies to" req><Select value={v.qualification} onValueChange={x2 => set("qualification", x2)}><SelectTrigger id="d-q"><SelectValue /></SelectTrigger><SelectContent>{QUAL.map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld id="d-ref" l="Reference"><Input id="d-ref" maxLength={20} value={v.reference} onChange={e => set("reference", e.target.value.replace(/[^A-Za-z0-9_-]/g, ""))} /></Fld>
            <Fld id="d-t" l="Type" req><Select value={v.type} onValueChange={x2 => set("type", x2)}><SelectTrigger id="d-t"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pct">Percentage</SelectItem><SelectItem value="fixed">Amount</SelectItem></SelectContent></Select></Fld>
            <Fld id="d-o" l="Value" req help={v.open ? `The cashier enters the ${fx ? "amount" : "percentage"} when applying it.` : undefined}>
              <Select value={v.open ? "open" : "fixed"} onValueChange={x2 => set("open", x2 === "open")}><SelectTrigger id="d-o"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed">Fixed</SelectItem><SelectItem value="open">Open (entered at the POS)</SelectItem></SelectContent></Select></Fld>
            {!v.open && num("amount", `Discount (${fx ? sym() : "%"})`)}
            {!fx && num("maxDiscount", `Maximum discount (${sym()})`, "Empty: no cap.")}
            {num("minOrder", `Minimum order (${sym()})`)}{num("minProduct", `Minimum item price (${sym()})`)}
            <Fld l="Order types" req full><Checks opts={OT} value={v.orderTypes} onChange={x2 => set("orderTypes", x2)} /></Fld>
            <Label className="flex items-start gap-3 sm:col-span-2"><Switch checked={v.taxable} onCheckedChange={c => set("taxable", c)} />
              <span><span className="block font-medium">Taxable</span><span className="text-xs text-gray-500">On: the customer pays the full tax of the order before the discount. Off: the tax goes down with the discount.</span></span></Label>
            <Label className="flex items-start gap-3 sm:col-span-2"><Switch checked={v.combine} onCheckedChange={c => set("combine", c)} />
              <span><span className="block font-medium">Can be combined</span><span className="text-xs text-gray-500">Off: picking it takes other discounts off the order, and no other can be added while it's on.</span></span></Label>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{onDelete && <Button type="button" variant="destructive" disabled={busy} onClick={() => { void onDelete(); }}>Delete</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>{d ? "Save" : "Create"}</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Sec = { k: string; title: string; hint: string; opts: () => [string, string, string?][] };
export function Discount() {
  const { id = "" } = useParams(), nav = useNavigate(), sets = useCol("settings"), stores = useCol("branches") || [], cats = useCol("categories") || [], items = useCol("products") || [];
  const [edit, setEdit] = useState(false), [pick, setPick] = useState<Sec | null>(null), [err, setErr] = useState("");
  if (!sets) return <p className="text-sm text-gray-500">Loading…</p>;
  const list: any[] = docOf(sets, "discounts").list || [], d = list.find(x => x.id === id);
  if (!d) return <div className="py-10"><None t="This discount wasn't found." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/marketing/discounts"); }}>Back to discounts</Button></div></div>;
  const saveList = async (l: any[]) => { setErr(""); try { await put("settings", "discounts", { list: l }); return true; } catch { setErr(NOT_ADMIN); return false; } };
  const patch = (p: any) => saveList(list.map(x => x.id === d.id ? { ...x, ...p } : x));
  const coupons: any[] = (docOf(sets, "coupons").list || []).filter((c: any) => !c.deleted && c.discountId === d.id);
  const SECS: Sec[] = [
    { k: "branchIds", title: "Stores", hint: "None picked: it can be used at every store.", opts: () => stores.filter(b => live(b) && b.active !== false).map(b => [b.id, String(b.name), b.code || ""]) },
    { k: "categoryIds", title: "Categories", hint: "Item discounts: none picked means any category.", opts: () => cats.filter(c => live(c) && !c.channel).map(c => [c.id, String(c.name), c.reference || ""]) },
    { k: "productIds", title: "Items", hint: "Item discounts: none picked means any item.", opts: () => items.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(p => [p.id, String(p.name), p.sku || ""]) },
    { k: "productTags", title: "Item tags", hint: "Item discounts: items with these tags.", opts: () => tagOpts(sets, "product") },
    { k: "customerTags", title: "Customer tags", hint: "None picked: any customer can get it.", opts: () => tagOpts(sets, "customer") },
  ];
  const info: [string, string][] = [["Applies to", (QUAL.find(x => x[0] === d.qualification) || QUAL[0])[1]], ["Discount", discAmt(d) + (d.type !== "fixed" && d.maxDiscount ? ` up to ${money(d.maxDiscount)}` : "")],
    ["Minimum order", d.minOrder != null && d.minOrder !== "" ? money(d.minOrder) : "—"], ["Minimum item price", d.minProduct != null && d.minProduct !== "" ? money(d.minProduct) : "—"],
    ["Order types", (d.orderTypes || []).map((k: string) => OT.find(o => o[0] === k)?.[1] || k).join(", ") || "—"], ["Tax", d.taxable ? "Taxable" : "Not taxable"], ["Combined with others", d.alone ? "No" : "Yes"], ["Reference", d.reference || "—"]];
  return (
    <>
      <Link to="/marketing/discounts" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Discounts</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{d.name}</h1><p className="mt-1 text-sm text-gray-500">{d.nameAr || "Discount"}{coupons.length ? ` · used by ${coupons.length} coupon${coupons.length === 1 ? "" : "s"}` : ""}</p></div>
        <Button variant="secondary" onClick={() => setEdit(true)}>Edit details</Button>
      </div>
      <Card className="mt-6"><dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">{info.map(([a, b]) => <div key={a}><dt className="text-sm text-gray-500">{a}</dt><dd className="mt-1 font-medium text-gray-900 dark:text-gray-50">{b}</dd></div>)}</dl></Card>
      <Err t={err} />
      <div className="mt-12 space-y-12">{SECS.map(sec => { const all = sec.opts(), ids: string[] = d[sec.k] || [], rows = ids.map(i => all.find(o => o[0] === i)).filter(Boolean) as [string, string, string?][]; return (
        <Block key={sec.k} title={sec.title} desc={sec.hint} act={<Button variant="secondary" onClick={() => setPick(sec)}>{rows.length ? "Edit" : "Pick"} {sec.title.toLowerCase()}</Button>}>
          {!rows.length ? <None t="None picked." /> : <div className="flex flex-wrap gap-2">{rows.map(r => <Badge key={r[0]} variant="neutral">{r[1]}{r[2] ? ` · ${r[2]}` : ""}</Badge>)}</div>}
        </Block>); })}</div>
      {edit && <DiscountForm d={d} list={list} onClose={() => setEdit(false)} onSave={saveList}
        onDelete={async () => {
          if (coupons.length) return setErr(`Can't delete: ${coupons.length} coupon${coupons.length > 1 ? "s use" : " uses"} it (${coupons.map(c => c.name || c.code).join(", ")}). Change or delete ${coupons.length > 1 ? "those coupons" : "that coupon"} first.`), setEdit(false);
          if (!confirm(`Delete ${d.name}?`)) return;
          if (await patch({ deleted: true })) void nav("/marketing/discounts");
        }} />}
      {pick && <PickDialog title={pick.title} opts={pick.opts()} value={d[pick.k] || []} onClose={() => setPick(null)} onSave={ids => patch({ [pick.k]: ids })} />}
    </>
  );
}

function PickDialog({ title, opts, value, onSave, onClose }: { title: string; opts: [string, string, string?][]; value: string[]; onSave: (v: string[]) => Promise<boolean>; onClose: () => void }) {
  const [v, setV] = useState(value), [q, setQ] = useState(""), [busy, setBusy] = useState(false), vis = opts.filter(o => !q || `${o[1]} ${o[2] || ""}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="mt-1 text-sm">{v.length} picked.</DialogDescription></DialogHeader>
        {opts.length > 8 && <Input type="search" className="mt-4" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />}
        <div className="mt-4 max-h-[50vh] space-y-1 overflow-y-auto">{!opts.length ? <p className="text-sm text-gray-500">Nothing to pick yet.</p> : vis.map(([id, l, sub]) => (
          <Label key={id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-900"><Checkbox checked={v.includes(id)} onCheckedChange={c => setV(o => c === true ? [...o, id] : o.filter(x => x !== id))} />{l}{sub && <span className="text-xs text-gray-500">{sub}</span>}</Label>))}</div>
        <DialogFooter className="mt-6 sm:justify-between">
          <Button variant="ghost" disabled={!v.length} onClick={() => setV([])}>Clear all</Button>
          <div className="flex gap-2"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose>
            <Button isLoading={busy} onClick={() => { setBusy(true); void onSave(v).then(ok => { setBusy(false); if (ok) onClose(); }); }}>Save</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Coupons ---------------- */
export function Coupons() {
  const sets = useCol("settings"), [form, setForm] = useState<{ c: any; bulk: boolean } | null>(null), [del, setDel] = useState(false), [counts, setCounts] = useState<Record<string, number> | null>(null), [err, setErr] = useState("");
  useEffect(() => { let on = true; void sb.rpc("skwyd_coupon_counts").then(r => { if (on) setCounts(r.error ? {} : (r.data as any) || {}); }); return () => { on = false; }; }, []);
  const list: any[] = docOf(sets, "coupons").list || [], discs: any[] = docOf(sets, "discounts").list || [], today = bizToday(sets);
  const save = async (l: any[]) => { setErr(""); try { await putListEntries("coupons", l); return true; } catch { setErr(NOT_ADMIN); return false; } };
  const status = (c: any) => c.active === false ? "Inactive" : c.end && c.end < today ? "Expired" : c.start && c.start > today ? "Scheduled" : c.maxUses && (counts?.[c.id] || 0) >= c.maxUses ? "Used up" : "Active";
  const color = (s: string) => (s === "Active" ? "success" : s === "Expired" || s === "Used up" ? "error" : s === "Scheduled" ? "warning" : "neutral") as any;
  const rows = sets ? list.filter(c => !!c.deleted === del).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))) : null;
  const columns: ColumnDef<any, any>[] = [
    { id: "name", accessorFn: c => `${c.name || ""} ${c.code || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "code", accessorFn: c => c.code || "", header: sortHead("Code"), cell: ({ getValue }) => <span className="font-mono">{getValue()}</span>, meta: meta("Code") },
    { id: "disc", accessorFn: c => discs.find(d => d.id === c.discountId)?.name || "—", header: sortHead("Discount"), meta: meta("Discount") },
    { id: "uses", accessorFn: c => counts?.[c.id] || 0, header: sortHead("Uses"), cell: ({ row }) => <span className="tabular-nums">{counts ? counts[row.original.id] || 0 : "…"} / {row.original.maxUses ?? "—"}</span>, meta: meta("Uses", "text-right") },
    { id: "dates", accessorFn: c => c.start || "", header: sortHead("Dates"), cell: ({ row }) => <span className="whitespace-nowrap">{fmtDay(row.original.start) || "—"} – {fmtDay(row.original.end) || "—"}</span>, meta: meta("Dates") },
    { id: "status", accessorFn: c => status(c), header: sortHead("Status"), cell: ({ getValue }) => <Badge variant={color(getValue())}>{getValue()}</Badge>, meta: meta("Status") },
    ...(del ? [{ id: "restore", header: "", cell: ({ row }: any) => <Button variant="secondary" className="py-1" onClick={(e: React.MouseEvent) => { e.stopPropagation(); void save([{ id: row.original.id, deleted: false }]); }}>Restore</Button>, meta: meta("", "text-right") }] : []),
  ];
  return (
    <>
      <Head title="Coupons" desc="Codes customers use for a discount, online or at the POS. Each coupon uses one of your discounts." onNew={del ? undefined : () => setForm({ c: null, bulk: false })} label="Add coupon"
        extra={<>{!del && <Button variant="secondary" onClick={() => setForm({ c: null, bulk: true })}>Create many</Button>}<DeletedToggle on={del} n={list.filter(c => c.deleted).length} set={setDel} /></>} />
      <Err t={err} />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search coupons or codes..." exportName="Coupons" empty={del ? "No deleted coupons." : "No coupons yet."}
        onRowClick={del ? undefined : c => setForm({ c, bulk: false })}
        filters={[{ column: "status", title: "Status", type: "checkbox", options: ["Active", "Scheduled", "Expired", "Used up", "Inactive"].map(x => ({ label: x, value: x })) }]} />
      {form && <CouponForm c={form.c} bulk={form.bulk} list={list} discs={discs} today={today} save={save} onClose={() => setForm(null)} />}
    </>
  );
}

function CouponForm({ c, bulk, list, discs, today, save, onClose }: { c: any; bulk: boolean; list: any[]; discs: any[]; today: string; save: (l: any[]) => Promise<boolean>; onClose: () => void }) {
  const [v, setV] = useState<Record<string, any>>({ n: "10", name: c?.name || "", type: c?.type === "product" ? "product" : "order", code: c?.code || "", discountId: c?.discountId || "", maxUses: c?.maxUses == null ? "" : String(c.maxUses),
    perCust: c?.maxPerCustomer == null ? "" : String(c.maxPerCustomer), start: c?.start || today, end: c?.end || "", active: c?.active !== false });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(p => ({ ...p, [k]: x }));
  const opts = discs.filter(d => !d.deleted && (d.qualification === v.type || d.qualification === "both"));
  async function go() {
    const n = v.name.trim(), code = bulk ? "" : v.code.trim().toUpperCase(), cnt = bulk ? Math.round(+v.n || 0) : 1;
    if (bulk && !(cnt >= 1 && cnt <= 500)) return setErr("Make between 1 and 500 coupons at a time.");
    if (!n) return setErr("Enter a name."); if (!bulk && !code) return setErr("Enter a code."); if (!bulk && !/^[A-Z0-9]+$/.test(code)) return setErr("The code may only contain letters and numbers.");
    if (!v.discountId) return setErr("Choose a discount."); if (!(+v.maxUses >= 1)) return setErr("Enter the maximum uses.");
    if (v.perCust !== "" && !(+v.perCust >= 1 && Number.isInteger(+v.perCust))) return setErr("Uses per customer must be a whole number, 1 or more, or empty.");
    if (v.perCust !== "" && +v.perCust > +v.maxUses) return setErr("Uses per customer can't be more than the maximum uses.");
    if (!v.start) return setErr("Choose the start date."); if (!v.end) return setErr("Choose the end date."); if (v.end < v.start) return setErr("The end date is before the start date.");
    const used = new Set(list.filter(o => !o.deleted && o.id !== c?.id).map(o => String(o.code).toUpperCase()));
    if (!bulk && used.has(code)) return setErr("Another coupon already uses this code.");
    const data = { name: n, type: v.type, discountId: v.discountId, maxUses: Math.round(+v.maxUses), maxPerCustomer: v.perCust === "" ? null : Math.round(+v.perCust), start: v.start, end: v.end };
    let l: any[];
    if (c) l = [{ id: c.id, ...data, code, active: v.active }];
    else { const add: any[] = [], t0 = Date.now(); for (let i = 0; i < cnt; i++) { let k = code; if (bulk) { k = couponCode(); while (used.has(k)) k = couponCode(); } used.add(k); add.push({ id: newId("cpn"), ...data, code: k, active: true, createdAt: new Date(t0 + i).toISOString() }); } l = add; }
    setBusy(true); const ok = await save(l); setBusy(false); if (ok) onClose(); else setErr(NOT_ADMIN);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void go(); }}>
          <DialogHeader><DialogTitle>{bulk ? "Create many coupons" : c ? "Edit coupon" : "Add coupon"}</DialogTitle><DialogDescription className="mt-1 text-sm">{bulk ? "Each gets its own random 8-character code." : "Customers type the code to get the discount."}</DialogDescription></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            {bulk && <Fld id="c-n" l="How many" req><Input id="c-n" type="number" min={1} max={500} value={v.n} onChange={e => set("n", e.target.value)} /></Fld>}
            <Fld id="c-name" l="Name" req help="Used in reports."><Input id="c-name" value={v.name} onChange={e => set("name", e.target.value)} /></Fld>
            <Fld id="c-type" l="Applies to" req><Select value={v.type} onValueChange={x => setV(p => ({ ...p, type: x, discountId: "" }))}><SelectTrigger id="c-type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="order">Order</SelectItem><SelectItem value="product">Item</SelectItem></SelectContent></Select></Fld>
            {!bulk && <Fld id="c-code" l="Code" req help="Letters and numbers only."><div className="flex gap-2"><Input id="c-code" className="uppercase" value={v.code} onChange={e => set("code", e.target.value)} /><Button type="button" variant="secondary" onClick={() => set("code", couponCode())}>Generate</Button></div></Fld>}
            <Fld id="c-d" l="Discount" req help={opts.length ? "Discounts that apply to this coupon's type." : "No matching discount: add one in Discounts first."}>
              <Select value={v.discountId} onValueChange={x => set("discountId", x)}><SelectTrigger id="c-d"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{opts.map(d => <SelectItem key={d.id} value={d.id}>{d.name} ({discAmt(d)})</SelectItem>)}</SelectContent></Select></Fld>
            <Fld id="c-max" l="Maximum uses" req><Input id="c-max" type="number" min={1} value={v.maxUses} onChange={e => set("maxUses", e.target.value)} /></Fld>
            <Fld id="c-pc" l="Uses per customer" help="Empty: no limit. With a limit, the customer must be on the order."><Input id="c-pc" type="number" min={1} placeholder="No limit" value={v.perCust} onChange={e => set("perCust", e.target.value)} /></Fld>
            <Fld l="Start date" req><DateField value={v.start} onChange={x => set("start", x)} /></Fld>
            <Fld l="End date" req><DateField value={v.end} onChange={x => set("end", x)} /></Fld>
            {c && <Label className="flex items-center gap-3 sm:col-span-2"><Switch checked={v.active} onCheckedChange={x => set("active", x)} /><span className="font-medium">Active</span></Label>}
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{c && <Button type="button" variant="destructive" disabled={busy} onClick={() => { if (confirm("Delete this coupon?")) void save([{ id: c.id, deleted: true }]).then(ok => ok && onClose()); }}>Delete</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>{bulk ? "Create" : c ? "Save" : "Create"}</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Loyalty ---------------- */
const B = ({ children }: { children: React.ReactNode }) => <span className="font-semibold">{children}</span>;
const LY_DEF: Record<string, any> = { enabled: false, method: "points", minOrder: 1, delayMin: 60, rewardType: "pct", rewardValue: 10, maxDiscount: 0, required: 0, validityDays: 365, sms: false };
export function Loyalty() {
  const sets = useCol("settings");
  const [c, setC] = useState<Record<string, any> | null>(null), [err, setErr] = useState(""), [ok, setOk] = useState(""), [busy, setBusy] = useState(false);
  if (sets && !c) { const d = docOf(sets, "loyalty"), o = { ...LY_DEF }; Object.keys(LY_DEF).forEach(k => { if (d[k] !== undefined && d[k] !== null) o[k] = d[k]; }); setC(o); }
  if (!c) return <p className="text-sm text-gray-500">Loading…</p>;
  const set = (k: string, v: any) => { setOk(""); setC(p => ({ ...p!, [k]: v })); }, pt = c.method === "punches", amt = c.rewardType === "amount";
  const unit = (n: number) => pt ? (n === 1 ? "punch" : "punches") : (n === 1 ? "point" : "points");
  async function save() {
    const n = (k: string) => c![k] === "" || c![k] == null ? NaN : +c![k];
    if (c!.enabled) {
      for (const [k, l] of [["minOrder", "The minimum order"], ["delayMin", "The earning delay"], ["rewardValue", "The reward value"], ["required", pt ? "The punches needed" : "The points needed"], ["validityDays", "The reward validity"]]) if (!(n(k) >= 0)) return setErr(l + " is required.");
      if (!amt && !(n("maxDiscount") >= 0)) return setErr("The maximum discount is required.");
      if (!(n("required") > 0)) return setErr(`The ${pt ? "punches" : "points"} needed must be more than 0.`);
      if (!amt && n("rewardValue") > 100) return setErr("A percentage can't be more than 100.");
    }
    setErr(""); setOk(""); setBusy(true);
    const data = { enabled: c!.enabled, method: c!.method, minOrder: +c!.minOrder || 0, delayMin: Math.round(+c!.delayMin || 0), rewardType: c!.rewardType, rewardValue: +c!.rewardValue || 0, maxDiscount: amt ? 0 : (+c!.maxDiscount || 0),
      required: Math.round(+c!.required || 0), validityDays: Math.round(+c!.validityDays || 0), sms: c!.sms };
    try { await put("settings", "loyalty", data); setOk("Saved."); } catch { setErr(NOT_ADMIN); }
    setBusy(false);
  }
  const num = (k: string, l: string) => <Fld id={"l-" + k} l={l} req><Input id={"l-" + k} type="number" min={0} step="any" value={c[k] ?? ""} onChange={e => set(k, e.target.value)} /></Fld>;
  return (
    <>
      <Head title="Loyalty" desc="Customers earn points or punches on their orders and get a discount once they have enough." />
      <form noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="space-y-12">
        <Block title="Loyalty program" desc="Turn it on to let customers with a phone number on their orders earn rewards.">
          <Label className="flex items-center gap-3"><Switch checked={!!c.enabled} onCheckedChange={v => set("enabled", v)} /><span className="font-medium">Loyalty is {c.enabled ? "on" : "off"}</span></Label>
        </Block>
        {c.enabled && <>
          <Block title="Earning" desc="How customers collect points or punches.">
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              <Fld id="l-m" l="Method" req><Select value={c.method} onValueChange={v => set("method", v)}><SelectTrigger id="l-m"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="points">Points (1 per {money(1)} spent)</SelectItem><SelectItem value="punches">Punches (1 per order, once a day)</SelectItem></SelectContent></Select></Fld>
              {num("minOrder", `Minimum order (${sym()})`)}{num("delayMin", "Added after (minutes)")}
            </div>
          </Block>
          <Block title="Reward" desc="What customers get, and for how long.">
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              <Fld id="l-rt" l="Reward" req><Select value={c.rewardType} onValueChange={v => set("rewardType", v)}><SelectTrigger id="l-rt"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pct">Discount percentage</SelectItem><SelectItem value="amount">Discount amount</SelectItem></SelectContent></Select></Fld>
              {num("rewardValue", `Reward value (${amt ? sym() : "%"})`)}{!amt && num("maxDiscount", `Maximum discount (${sym()})`)}
              {num("required", `${pt ? "Punches" : "Points"} needed`)}{num("validityDays", "Reward valid for (days)")}
              <Label className="flex items-start gap-3 sm:col-span-2"><Switch checked={!!c.sms} onCheckedChange={v => set("sms", v)} /><span><span className="block font-medium">Send loyalty notifications by SMS</span></span></Label>
            </div>
          </Block>
          <div className="rounded-md bg-blue-50 p-4 text-sm leading-6 text-blue-900 dark:bg-blue-500/10 dark:text-blue-300"><p className="mb-2 font-semibold">How it works for your customers</p>
            <span className="block">{pt ? <>A customer who spends <B>{money(+c.minOrder || 0)}</B> or more on an order gets a punch <B>{+c.delayMin || 0} minutes</B> after the order closes, at most one a day.</>
              : <>A customer who spends <B>{money(+c.minOrder || 0)}</B> or more on an order gets <B>1 point per {money(1)}</B>, added <B>{+c.delayMin || 0} minutes</B> after the order closes.</>}</span>
            <span className="mt-2 block">With <B>{+c.required || 0} {unit(+c.required || 0)}</B> they get <B>{amt ? money(+c.rewardValue || 0) : (+c.rewardValue || 0) + "%"}</B> off an order{!amt && <> (up to <B>{money(+c.maxDiscount || 0)}</B>)</>}, valid for <B>{+c.validityDays || 0} days</B>.</span>
          </div>
        </>}
        <div className="flex items-center justify-end gap-3 border-t border-gray-200 pt-6 dark:border-gray-800">
          {ok && <span className="text-sm text-emerald-700 dark:text-emerald-500">{ok}</span>}<Err t={err} />
          <Button type="submit" isLoading={busy}>Save changes</Button>
        </div>
      </form>
    </>
  );
}
