import { RiCloseLine } from "@remixicon/react";
import { FilterPop } from "../ui/ListFilters";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { XLink } from "@/components/shared/xlink";
import { FilterSelect, inSel } from "@/components/tremor/data-table/FilterSelect";
import { Searchbar } from "@/components/tremor/Searchbar";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Web Ordering → Delivery Charges: which charge each store adds when it delivers to a zone (settings "dcharges": { map: { zoneId: chargeId } }).
// Assigning also sets the zone's delivery fee to the charge, so web ordering and the POS show the same amount (same as the current portal).
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Button } from "@/components/tremor/Button";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Input } from "@/components/tremor/Input";
import { newId, put, type Row } from "@/lib/db";
import { money, sym } from "@/lib/util";
import { useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";

// only fixed-amount charges that apply to delivery orders alone can be a delivery charge
const dcCharges = (s: S) => s.charges.filter(c => live(c) && c.active !== false && (c.type || "fixed") === "fixed" && (c.orderTypes || []).length && c.orderTypes.every((t: string) => t === "delivery")).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

async function assign(s: S, ids: string[], chargeId: string, value?: number) {
  const c = chargeId ? { id: chargeId, value: value ?? s.charges.find(x => x.id === chargeId)?.value } : null;
  try {
    const map = { ...((s.settings.find(x => x.id === "dcharges") as any)?.map || {}) }; ids.forEach(id => { if (c) map[id] = c.id; else delete map[id]; });
    await put("settings", "dcharges", { map });
    for (const id of ids) await put("zones", id, { fee: c ? +c.value || 0 : 0 });
    return true;
  } catch { toast("Couldn't save. Only the owner or an admin can change delivery charges.", "error"); return false; }
}

export default function DeliveryChargesPage() {
  const s = useS(["zones", "branches", "charges", "settings", "brands"]);
  const [q, setQ] = useState(""), [br, setBr] = useState(""), [brand, setBrand] = useState(""), [sel, setSel] = useState<Set<string>>(new Set()), [form, setForm] = useState<string[] | null>(null);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const bName = (id?: string) => s.branches.find(b => b.id === id)?.name || "";
  const dmap: Record<string, string> = (s.settings.find(x => x.id === "dcharges") as any)?.map || {};
  const chargeOf = (z: Row) => { const id = dmap[z.id]; return id ? s.charges.find(c => c.id === id && live(c)) : null; };
  const all = s.zones.filter(z => live(z) && z.branchId && s.branches.some(b => b.id === z.branchId)).sort((a, b) => bName(a.branchId).localeCompare(bName(b.branchId)) || String(a.name).localeCompare(String(b.name)));
  const qq = q.trim().toLowerCase();
  const inB = (id: string) => !brand || inSel(brand, s.branches.find(b => b.id === id)?.brandId);
  const list = all.filter(z => inSel(br, z.branchId) && inB(z.branchId) && (!qq || (z.name + " " + bName(z.branchId) + " " + (chargeOf(z)?.name || "")).toLowerCase().includes(qq)));
  const picked = list.filter(z => sel.has(z.id)).map(z => z.id), allOn = list.length > 0 && picked.length === list.length;
  const brs = s.branches.filter(b => all.some(z => z.branchId === b.id) && inB(b.id));
  return (
    <>
      <PageBreadcrumb pageTitle="Delivery Charges" />
      <p className="mb-6 text-sm text-gray-500 in-[.bo]:hidden dark:text-gray-400">Set the charge each store adds when it delivers to a delivery zone. Call center orders get it automatically when the customer's address is in the zone and the order is made by that store; web ordering uses it as the delivery fee.</p>
      {/* Foodics: the table in one card, its Filter (brand, store) at the top right */}
      <div className="space-y-3 in-[.bo]:space-y-0 in-[.bo]:overflow-hidden in-[.bo]:rounded-lg in-[.bo]:bg-white in-[.bo]:shadow-(--shadow-fx) dark:in-[.bo]:border dark:in-[.bo]:border-gray-800 dark:in-[.bo]:bg-gray-950">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 in-[.bo]:sm:justify-end">
          {document.documentElement.classList.contains("bo") ? <FilterPop count={(brand ? 1 : 0) + (br ? 1 : 0)} onReset={() => { setBrand(""); setBr(""); setSel(new Set()); }}><FilterSelect multiple title="Brand" value={brand} onChange={v => { setBrand(v); setBr(""); setSel(new Set()); }} all="All Brands" options={s.brands.filter(b => !b.deleted).map(b => ({ value: String(b.id), label: String(b.name) }))} />
            <FilterSelect multiple title="Store" value={br} onChange={v => { setBr(v); setSel(new Set()); }} all="All Stores" options={brs.map(b => ({ value: String(b.id), label: String(b.name) }))} /></FilterPop> :
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center"><FilterSelect multiple title="Brand" value={brand} onChange={v => { setBrand(v); setBr(""); setSel(new Set()); }} all="All Brands" options={s.brands.filter(b => !b.deleted).map(b => ({ value: String(b.id), label: String(b.name) }))} />
          <FilterSelect multiple title="Store" value={br} onChange={v => { setBr(v); setSel(new Set()); }} all="All Stores" options={brs.map(b => ({ value: String(b.id), label: String(b.name) }))} /></div>}
          <Searchbar type="search" className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px] in-[.bo]:hidden" placeholder="Search..." value={q} onChange={e => setQ(e.target.value)} />
        </div>
        {picked.length > 0 && <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 bg-blue-50/50 px-5 py-3 sm:px-6 dark:border-gray-800 dark:bg-blue-500/5">
          <b className="text-sm text-gray-900 dark:text-gray-50">{picked.length} Selected</b>
          <Button type="button" onClick={() => setForm(picked)} className="gap-1.5 px-2.5 py-1.5">Assign Charge</Button>
          <Button type="button" variant="secondary" onClick={async () => { if (await askYes(`Unassign the charge from ${picked.length} zone${picked.length > 1 ? "s" : ""}?`, "Unassign") && await assign(s, picked, "")) { setSel(new Set()); toast("Charge unassigned"); } }} className="gap-1.5 px-2.5 py-1.5">Unassign Charge</Button></div>}
        <div className="relative overflow-x-auto">
          {!list.length ? <EmptyState text={all.length ? "Nothing matches." : "No delivery zones yet. Add delivery zones to the stores first."}>{!all.length && <XLink to="/delivery-zones"><Button type="button" variant="secondary">Delivery Zones</Button></XLink>}</EmptyState>
            : <Table className="min-w-full"><TableHead><TableRow>
              <TableHeaderCell className="w-12"><Checkbox aria-label="Select all" checked={allOn} onCheckedChange={c => setSel(c ? new Set(list.map(z => z.id)) : new Set())} /></TableHeaderCell>
              <TableHeaderCell>From (Store)</TableHeaderCell><TableHeaderCell>To (Delivery Zone)</TableHeaderCell><TableHeaderCell>Charge</TableHeaderCell></TableRow></TableHead>
              <TableBody>{list.map(z => { const c = chargeOf(z); return (
                <TableRow key={z.id} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => setForm([z.id])} {...rowKeys(() => setForm([z.id]))}>
                  <TableCell onClick={e => e.stopPropagation()}><Checkbox aria-label={"Select " + z.name} checked={sel.has(z.id)} onCheckedChange={v => { const n = new Set(sel); if (v) n.add(z.id); else n.delete(z.id); setSel(n); }} /></TableCell>
                  <TableCell>{bName(z.branchId)}</TableCell><TableCell className="font-medium text-gray-900 dark:text-gray-50">{z.name}</TableCell>
                  <TableCell>{c ? <>{c.name} <span className="text-gray-500 dark:text-gray-400">{money(+c.value || 0)}</span></> : "—"}</TableCell></TableRow>); })}</TableBody></Table>}
        </div>
      </div>
      {form && <AssignDialog s={s} ids={form} bName={bName} cur={form.length === 1 ? chargeOf(s.zones.find(z => z.id === form[0])!) : null} onClose={() => setForm(null)} onDone={() => setSel(new Set())} />}
    </>
  );
}

function AssignDialog({ s, ids, bName, cur, onClose, onDone }: { s: S; ids: string[]; bName: (id?: string) => string; cur: Row | null | undefined; onClose: () => void; onDone: () => void }) {
  const one = ids.length === 1 ? s.zones.find(z => z.id === ids[0]) : null, chs = dcCharges(s);
  const [mode, setMode] = useState("pick"), [ch, setCh] = useState(cur?.id || ""), [n, setN] = useState(""), [ar, setAr] = useState(""), [val, setVal] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function go() {
    let id: string, v: number | undefined;
    if (mode === "pick") { id = ch; if (!id) return setErr("Choose a charge."); }
    else {
      if (!n.trim()) return setErr("Enter a name."); if (val === "" || +val < 0) return setErr("Enter the value.");
      if (s.charges.some(c => live(c) && String(c.name).toLowerCase() === n.trim().toLowerCase())) return setErr("A charge with this name already exists.");
      id = newId("cha"); setBusy(true);
      try { await put("charges", id, { name: n.trim(), nameAr: ar.trim(), type: "fixed", value: +val, orderTypes: ["delivery"], auto: false, brandIds: [], branchIds: [], active: true }); v = +val; } catch { setBusy(false); return setErr("Couldn't create the charge."); }
    }
    setBusy(true); const ok = await assign(s, ids, id, v); setBusy(false);
    if (ok) { toast(ids.length > 1 ? "Charge assigned to " + ids.length + " zones" : "Charge assigned"); onDone(); onClose(); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>{one ? "Assign Delivery Charge" : `Assign Charge to ${ids.length} Zones`}</DialogTitle></DialogHeader>
        {one && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{bName(one.branchId)} → {one.name}</p>}
        <SegTabs className="mt-5" value={mode} onChange={setMode} items={[["pick", "Existing Charge"], ["new", "New Charge"]]} />
        <div className="mt-5 space-y-5">
          {mode === "pick" ? <F l="Charge" req help={chs.length ? undefined : "Only fixed charges for delivery orders can be delivery charges. Create one with New Charge."}>
            <SelectNative value={ch} onChange={e => setCh(e.target.value)}><option value="">Choose a charge</option>{chs.map(c => <option key={c.id} value={c.id}>{c.name} · {money(+c.value || 0)}</option>)}</SelectNative></F>
            : <><F l="Name" req><Input autoFocus placeholder="e.g. Delivery Charge Zone 1" value={n} onChange={e => setN(e.target.value)} /></F>
              <F l="Name Localized"><Input dir="auto" value={ar} onChange={e => setAr(e.target.value)} /></F>
              <F l={`Value (${sym()})`} req><Input type="number" min="0" step="any" inputMode="decimal" value={val} onChange={e => setVal(e.target.value)} /></F></>}
          {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {cur && <Button type="button" variant="secondary" className="sm:me-auto" onClick={async () => { if (await assign(s, ids, "")) { toast("Charge unassigned"); onClose(); } }}>Unassign</Button>}
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button><Button type="button" disabled={busy} onClick={go}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
