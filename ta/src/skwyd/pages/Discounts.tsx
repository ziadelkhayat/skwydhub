import { RiAddLine, RiArrowLeftSLine, RiCloseLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { refClean } from "@/lib/ref";
import { DataTable } from "@/components/tremor/data-table/DataTable";
import { Label } from "@/components/tremor/Label";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Marketing → Discounts: list (All / Deleted, search), discount page (details + the five "applies on" sections) and the create / edit form,
// same rules as the current portal. Discounts live in the "discounts" settings document.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Button } from "@/components/tremor/Button";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { newId, put } from "@/lib/db";
import { money, sym, openWin } from "@/lib/util";
import { useState } from "react";
import { FiltersButton, ListFilters, type FDef, type FVals } from "../ui/ListFilters";
import { applyF } from "../ui/filters-lib";
import { useNavigate, useSearchParams } from "react-router";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { EmptyState } from "../ui/EmptyState";
import { Card, F } from "../ui/kit";
import { PickDialog, type PickOpt } from "../ui/PickDialog";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { ReorderDialog } from "../ui/ReorderDialog";
import { ColorField, Swatch } from "../ui/ColorField";
import { FxModal } from "../ui/FxModal";
import { FieldCard, PageHead } from "../ui/Record";
import { Section } from "../ui/Section";

const QUAL: [string, string][] = [["order", "Order"], ["product", "Item"], ["both", "Order & Item"]];
const OT: [string, string][] = [["dinein", "In Store"], ["pickup", "Pick Up"], ["delivery", "Delivery"]];
const amtLbl = (d: any) => d.open ? (d.type === "fixed" ? "Open amount" : "Open %") : d.type === "fixed" ? money(+d.amount || 0) : (+d.amount || 0) + "%";
const tagsOf = (s: S, type: string): PickOpt[] => ((s.settings.find(x => x.id === "tags") as any)?.list || []).filter((t: any) => t.type === type && !t.deleted).map((t: any) => [t.id, t.name]);

type Sec = { k: string; title: string; btn: string; hint: string; head: string[]; opts: (s: S) => PickOpt[] };
const SECS: Sec[] = [
  { k: "branchIds", title: "Applies On Stores", btn: "Edit Stores", hint: "No stores chosen: this discount can be used at every store.", head: ["Name", "Reference"], opts: s => s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, b.name, b.code || ""]) },
  { k: "categoryIds", title: "Applies On Categories", btn: "Add Categories", hint: "Select the menu categories where this discount can be applied.", head: ["Name", "Reference"], opts: s => s.categories.filter(c => live(c) && !c.channel).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(c => [c.id, c.name, c.reference || ""]) },
  { k: "productIds", title: "Applies On Items", btn: "Add Items", hint: "Select the items where this discount can be applied.", head: ["Name", "SKU"], opts: s => s.products.filter(live).sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.id, p.name, p.sku || ""]) },
  { k: "productTags", title: "Apply On Item Tags", btn: "Add Item Tags", hint: "Select the item tags where this discount can be applied.", head: ["Name"], opts: s => tagsOf(s, "product") },
  { k: "customerTags", title: "Limit To Customer Tags", btn: "Add Customer Tags", hint: "Select the customers who are eligible for this discount.", head: ["Name"], opts: s => tagsOf(s, "customer") }];

export default function DiscountsPage() {
  const s = useS(["settings", "branches", "categories", "products"]);
  const [sp] = useSearchParams(), nav = useNavigate(), id = sp.get("id");
  const [tab, setTab] = useState("all"), [form, setForm] = useState<any>(undefined), [sorting, setSorting] = useState(false), [F, setF] = useState<FVals>({}), [fOpen, setFOpen] = useState(false);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const list: any[] = (s.settings.find(x => x.id === "discounts") as any)?.list || [];
  const saveList = async (l: any[]) => { try { await put("settings", "discounts", { list: l }); return true; } catch { toast("Couldn't save. Only the owner or an admin can change discounts.", "error"); return false; } };
  const cps: any[] = (s.settings.find(x => x.id === "coupons") as any)?.list || [];
  // a discount a coupon still points at can't be deleted: the coupon would stop working at the POS and online
  const inUse = (did: string) => { const u = cps.filter(c => !c.deleted && c.discountId === did); if (!u.length) return false;
    toast(`Can't delete. ${u.length} coupon${u.length > 1 ? "s use" : " uses"} this discount (${u.map(c => c.name || c.code).join(", ")}). Change or delete ${u.length > 1 ? "those coupons" : "that coupon"} first.`, "error"); return true; };
  const patch = (did: string, p: any) => saveList(list.map(d => d.id === did ? { ...d, ...p } : d));
  const open = id && list.find(d => d.id === id);
  const dlg = form !== undefined && <DiscountForm d={form} list={list} onClose={() => setForm(undefined)} onSave={async (l, nid) => { const ok = await saveList(l); if (ok && nid) void nav("/discounts?id=" + nid); return ok; }}
    onDelete={async () => { if (!inUse(form.id) && await patch(form.id, { deleted: true })) { toast("Discount deleted"); setForm(undefined); void nav("/discounts"); } }} />;
  // a discount opens on its edit fields (as an item does)
  if (open && document.documentElement.classList.contains("bo")) return <>
    <DiscountPage d={open} s={s} back={() => nav("/discounts")} patch={p => patch(open.id, p)} fx={() => setForm(open)} form={() => null} />{dlg}</>;
  if (open) return <DiscountPage d={open} s={s} back={() => nav("/discounts")} patch={p => patch(open.id, p)} form={head => <DiscountForm key={open.id} d={open} list={list} inline={head} onClose={() => {}} onSave={saveList}
    onDelete={async () => { if (!inUse(open.id) && await patch(open.id, { deleted: true })) { toast("Discount deleted"); void nav("/discounts"); } }} />} />;
  const del = tab === "deleted";
  // the Foodics discount filter: Name, Reference, Qualification, Discount Type, Taxable
  const defs: FDef[] = [{ k: "name", l: "Name", get: d => d.name }, { k: "ref", l: "Reference", get: d => d.reference }, { k: "qual", l: "Qualification", t: "multi", opts: QUAL, get: d => d.qualification || "order" },
    { k: "type", l: "Discount Type", t: "multi", opts: [["fixed", "Fixed"], ["pct", "Percentage"]], get: d => d.type === "fixed" ? "fixed" : "pct" }, { k: "tax", l: "Taxable", t: "multi", opts: [["yes", "Yes"], ["no", "No"]], get: d => d.taxable ? "yes" : "no" }];
  const rows = applyF(list.filter(d => !!d.deleted === del), defs, F);   // in the saved order (Sort), which the POS uses too
  return (
    <>
      <PageBreadcrumb pageTitle="Discounts" />
      <DataTable<any>
        key={tab} data={rows} getRowId={d => d.id}
        columns={[
          { id: "name", title: "Name", value: d => d.name, hideable: false, cell: d => <><span className="font-medium text-gray-900 dark:text-gray-50">{d.name}</span>{d.nameAr && <span className="ms-2 text-gray-500 dark:text-gray-400" dir="auto">{d.nameAr}</span>}</> },
          { id: "ref", title: "Reference", value: d => d.reference || "", cell: d => d.reference || "—" },
          { id: "qual", title: "Qualification", value: d => (QUAL.find(x => x[0] === d.qualification) || QUAL[0])[1] },
          { id: "amt", title: "Discount", num: true, value: d => amtLbl(d) },
          { id: "color", title: "Tile Color", value: d => d.color || "", cell: d => <Swatch value={d.color} /> },
        ]}
        toolbar={<SegTabs value={tab} onChange={setTab} items={[["all", document.documentElement.classList.contains("bo") ? "General" : "All"], ["deleted", "Deleted"]]} />}
        tools={<FiltersButton F={F} onClear={() => setF({})} onClick={() => setFOpen(true)} />}
        actions={<>{!del && <Button type="button" variant="secondary" className="h-[30px] py-1" onClick={() => setSorting(true)}>Sort</Button>}<Button type="button" className="gap-2 h-[30px] py-1" onClick={() => setForm(null)}><RiAddLine className="size-4" />Create Discount</Button></>}
        onRowClick={del ? undefined : d => openWin("/discounts?id=" + d.id)}
        rowActions={del ? [{ label: "Restore", onSelect: async d => { if (await patch(d.id, { deleted: false })) toast("Discount restored"); } }]
          : [{ label: "Open", onSelect: d => openWin("/discounts?id=" + d.id) }, { label: "Edit", onSelect: d => setForm(d) }, { label: "Delete", danger: true, onSelect: async d => { if (!inUse(d.id) && await askYes("Delete " + d.name + "?", "Delete", true) && await patch(d.id, { deleted: true })) toast("Discount deleted"); } }]}
        empty={<EmptyState text={document.documentElement.classList.contains("bo") ? "Create discounts that your authorized employees can use with orders." : del ? "No deleted discounts" : "No discounts yet"} />}
      />
      {dlg}
      <ListFilters open={fOpen} defs={defs} F={F} onApply={x => { setF(x); setFOpen(false); }} onClose={() => setFOpen(false)} />
      {sorting && <ReorderDialog title="Sort Discounts" items={list.filter(d => !d.deleted).map(d => ({ id: d.id, name: d.name }))} onClose={() => setSorting(false)}
        onSave={async ids => { const ok = await saveList([...ids.map(i => list.find(d => d.id === i)), ...list.filter(d => d.deleted)]); if (ok) toast("Order saved"); return ok; }} />}
    </>
  );
}

function DiscountPage({ d, s, back, patch, form, fx }: { d: any; s: S; back: () => void; patch: (p: any) => Promise<boolean>; form: (head: (btns: React.ReactNode) => React.ReactNode) => React.ReactNode; fx?: () => void }) {
  const [pick, setPick] = useState<Sec | null>(null);
  if (fx) return <>
    <PageBreadcrumb pageTitle={d.name} />
    <PageHead back={<Button type="button" variant="secondary" onClick={back}><RiArrowLeftSLine className="size-4" />Discounts</Button>} title={d.name}
      actions={<Button type="button" className="bg-[#004fb5]! hover:bg-[#003f91]!" onClick={fx}>Edit Discount</Button>} />
    <FieldCard rows={[["Name", d.name || "—"], ["Name Localized", d.nameAr || "—"], ["Reference", d.reference || "—"], ["Qualification", (QUAL.find(x => x[0] === d.qualification) || QUAL[0])[1]],
      ["Discount Type", d.type === "fixed" ? "Amount" : "Percentage"], ["Discount Amount", d.open ? "Open" : d.type === "fixed" ? money(d.amount) : (d.amount ?? "—") + "%"],
      ["Minimum Order Price", d.minOrder != null && d.minOrder !== "" ? money(d.minOrder) : "—"], ["Minimum Product Price", d.minProduct != null && d.minProduct !== "" ? money(d.minProduct) : "—"],
      ["Order Types", (d.orderTypes || []).map((k: string) => OT.find(o => o[0] === k)?.[1] || k).join(", ") || "—"], ["Taxable", d.taxable ? "Yes" : "No"]]} />
    {SECS.map(sec => { const all = sec.opts(s), ids: string[] = d[sec.k] || [], rows = ids.map(i => all.find(o => o[0] === i)).filter(Boolean) as PickOpt[];
      return <Section key={sec.k} title={sec.title} act={<Button type="button" variant="secondary" onClick={() => setPick(sec)}>{rows.length && sec.btn.startsWith("Add") ? sec.btn.replace("Add", "Edit") : sec.btn}</Button>}>
        {!rows.length ? <p className="py-2 text-center text-[15px] text-gray-900 dark:text-gray-50">{sec.hint}</p>
          : <div className="overflow-x-auto"><Table><TableHead><TableRow>{sec.head.map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{rows.map(r => <TableRow key={r[0]}><TableCell>{r[1]}</TableCell>{sec.head.length > 1 && <TableCell>{r[2] || "—"}</TableCell>}</TableRow>)}</TableBody></Table></div>}
      </Section>; })}
    {pick && <PickDialog title={pick.btn.replace(/^Add|^Edit/, "Select")} opts={pick.opts(s)} value={d[pick.k] || []} onClose={() => setPick(null)} onSave={ids => patch({ [pick.k]: ids })} />}
  </>;
  return (
    <>
      <PageBreadcrumb pageTitle={d.name} />
      <div className="space-y-6">
        {form(btns => <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" className="aspect-square p-2 shrink-0" aria-label="Back" onClick={back}><RiArrowLeftSLine className="size-5" /></Button>
          <h4 className="flex-1 text-lg font-semibold text-gray-900 dark:text-gray-50">{d.name}</h4><div className="flex flex-wrap gap-3">{btns}</div></div>)}
        {SECS.map(sec => {
          const all = sec.opts(s), ids: string[] = d[sec.k] || [], rows = ids.map(i => all.find(o => o[0] === i)).filter(Boolean) as PickOpt[];
          return (
            <Card key={sec.k} title={sec.title} action={<Button type="button" variant="secondary" onClick={() => setPick(sec)} className="gap-1.5 px-2.5 py-1.5">{rows.length && sec.btn.startsWith("Add") ? sec.btn.replace("Add", "Edit") : sec.btn}</Button>}>
              {!rows.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{sec.hint}</p>
                : <div className="-mx-5 -mb-5 overflow-x-auto border-t border-gray-100 lg:-mx-6 lg:-mb-6 dark:border-gray-800"><Table className="min-w-full"><TableHead><TableRow>{sec.head.map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
                  <TableBody>{rows.map(r => <TableRow key={r[0]}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{r[1]}</TableCell>{sec.head.length > 1 && <TableCell>{r[2] || "—"}</TableCell>}</TableRow>)}</TableBody></Table></div>}
            </Card>);
        })}
      </div>
      {pick && <PickDialog title={pick.btn.replace(/^Add|^Edit/, "Select")} opts={pick.opts(s)} value={d[pick.k] || []} onClose={() => setPick(null)} onSave={ids => patch({ [pick.k]: ids })} />}
    </>
  );
}

// inline: the form laid out as the discount's page (head draws the title with Delete and Save)
function DiscountForm({ d, list, onClose, onSave, onDelete, inline }: { d: any; list: any[]; onClose: () => void; onSave: (l: any[], newId?: string) => Promise<boolean>; onDelete: () => void; inline?: (btns: React.ReactNode) => React.ReactNode }) {
  const x = d || { type: "pct", qualification: "order", orderTypes: ["dinein", "pickup", "delivery"] };
  const n = (v: any) => v == null ? "" : String(v);
  const [v, setV] = useState<Record<string, any>>({ name: x.name || "", nameAr: x.nameAr || "", qualification: x.qualification || "order", type: x.type === "fixed" ? "fixed" : "pct", open: !!x.open,
    amount: n(x.amount), maxDiscount: n(x.maxDiscount), minOrder: n(x.minOrder), minProduct: n(x.minProduct), orderTypes: x.orderTypes || [], reference: x.reference || "", taxable: !!x.taxable, color: x.color || "", combine: !x.alone });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, val: any) => setV(p => ({ ...p, [k]: val })), fx = v.type === "fixed";
  async function save() {
    const name = v.name.trim(), ref = v.reference.trim(), a = v.open ? "" : v.amount;
    if (!name) return setErr("Enter a name."); if (!v.open && (a === "" || +a < 0)) return setErr("Enter the discount amount."); if (!v.open && !fx && +a > 100) return setErr("A percentage can't be more than 100.");
    if (!v.orderTypes.length) return setErr("Choose at least one order type."); if (ref && !/^[A-Za-z0-9_-]+$/.test(ref)) return setErr("The reference may only contain letters, numbers, dashes and underscores.");
    if (list.some(o => !o.deleted && o.id !== x.id && String(o.name).toLowerCase() === name.toLowerCase())) return setErr("A discount with this name already exists.");
    const num = (s: string) => s === "" ? null : +s;
    const data = { color: v.color || null, imageUrl: null, name, nameAr: v.nameAr.trim(), qualification: v.qualification, type: v.type, open: v.open, amount: v.open ? null : +a, maxDiscount: fx ? null : num(v.maxDiscount), minOrder: num(v.minOrder), minProduct: num(v.minProduct), orderTypes: v.orderTypes, reference: ref, taxable: v.taxable, alone: v.combine ? null : true };
    const nid = d ? undefined : newId("dsc");
    const l = d ? list.map(o => o.id === x.id ? { ...o, ...data } : o) : [...list, { id: nid, ...data, branchIds: [], categoryIds: [], productIds: [], productTags: [], customerTags: [], createdAt: new Date().toISOString() }];
    setBusy(true); const ok = await onSave(l, nid); setBusy(false);
    if (ok) { toast(d ? "Discount saved" : "Discount created"); if (!inline) onClose(); }
  }
  const numIn = (k: string, l: string) => <F l={l}><Input type="number" min="0" step="any" value={v[k]} onChange={e => set(k, e.target.value)} /></F>;
  const delBtn = d && <Button variant="destructive" type="button" className="sm:me-auto" onClick={async () => { if (await askYes("Delete this discount?", "Delete", true)) onDelete(); }}>Delete</Button>;
  const fields = <>
          <div className="col-span-full"><F l="Tile Color"><ColorField value={v.color} onChange={c => set("color", c)} /></F><p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">The tile's background in the POS and the Call Center.</p></div>
          <F l="Name" req><Input autoFocus={!inline} value={v.name} onChange={e => set("name", e.target.value)} /></F>
          <F l="Name Localized"><Input dir="auto" value={v.nameAr} onChange={e => set("nameAr", e.target.value)} /></F>
          <F l="Reference"><Input value={v.reference} maxLength={20} onChange={e => set("reference", refClean(e.target.value))} /></F>
          <F l="Qualification" req><SelectNative value={v.qualification} onChange={e => set("qualification", e.target.value)}>{QUAL.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</SelectNative></F>
          <F l="Discount Type" req><SelectNative value={v.type} onChange={e => set("type", e.target.value)}><option value="fixed">Amount</option><option value="pct">Percentage</option></SelectNative></F>
          <F l="Discount Value" req help={v.open ? "The cashier enters the " + (fx ? "amount" : "percentage") + " when applying it." : undefined}>
            <SelectNative value={v.open ? "open" : "fixed"} onChange={e => set("open", e.target.value === "open")}><option value="fixed">Fixed</option><option value="open">Open</option></SelectNative></F>
          {!v.open && <F l={`Discount Amount (${fx ? sym() : "%"})`} req><Input type="number" min="0" step="any" value={v.amount} onChange={e => set("amount", e.target.value)} /></F>}
          {!fx && numIn("maxDiscount", `Maximum Discount (${sym()})`)}
          {numIn("minOrder", `Minimum Order Price (${sym()})`)}{numIn("minProduct", `Minimum Product Price (${sym()})`)}
          <F l="Applies On Order Types" req full><div className="flex flex-wrap gap-5 pt-1">{OT.map(([k, t]) => (
            <Label key={k} className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-700 dark:text-gray-400">
              <Checkbox checked={v.orderTypes.includes(k)} onCheckedChange={c => set("orderTypes", c ? [...v.orderTypes, k] : v.orderTypes.filter((y: string) => y !== k))} />{t}</Label>))}</div></F>
          <Label className="col-span-full flex cursor-pointer items-start gap-3"><Switch checked={v.taxable} onCheckedChange={c => set("taxable", !!c)} />
            <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">Taxable</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">On: the customer still pays the full tax of the order before the discount. Off: the tax is reduced with the discount.</span></span></Label>
          <Label className="col-span-full flex cursor-pointer items-start gap-3"><Switch checked={v.combine} onCheckedChange={c => set("combine", !!c)} />
            <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">Can Be Combined</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">On: the cashier can add other discounts with this one. Off: picking it takes the other discounts off, and no other can be added while it's on.</span></span></Label>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}</>;
  const grid = "grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2", submit = (e: React.FormEvent) => { e.preventDefault(); void save(); };
  if (!inline && document.documentElement.classList.contains("bo")) return <FxModal title={`${d ? "Edit" : "Create"} Discount`} onClose={onClose} onSave={() => void save()} busy={busy}
    onDelete={d ? async () => { if (await askYes("Delete this discount?", "Delete", true)) onDelete(); } : undefined}>
    <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-6">{fields}</form></FxModal>;
  if (inline) return <Card><form noValidate onSubmit={submit}>{inline(<>{delBtn}<Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></>)}<div className={"mt-6 " + grid}>{fields}</div></form></Card>;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>{d ? "Edit" : "Create"} Discount</DialogTitle></DialogHeader>
        <form className={"mt-6 " + grid} onSubmit={submit}>
          {fields}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {delBtn}
            <Button variant="secondary" type="button" onClick={onClose}>Close</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
