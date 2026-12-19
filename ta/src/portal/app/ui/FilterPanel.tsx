// Filter: a button that opens a side panel from the right with a page's filters (as Foodics does), Apply and Clear.
// Text fields match any part, choice fields match any picked value; Brand and Store set the page's brand and store.
import { PickMany } from "./PickMany";
import { useState } from "react";
import { RiFilter3Line } from "@remixicon/react";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import type { useBrandStore } from "./BrandStore";
import type { PanelField, PanelValues } from "./filter-lib";

// Brand shows only when the account has several brands; Store only when the list's records belong to stores
// (scope "both") and there are several stores. Catalog, gift cards and the stores list are by brand only.
export function FilterPanel<T>({ fields, values, onApply, bs, scope = "both", always }: { fields: PanelField<T>[]; values: PanelValues; onApply: (v: PanelValues) => void; bs?: ReturnType<typeof useBrandStore>; scope?: "brand" | "both"; /** Brand and Store shown even with one of each (the Summary) */ always?: boolean }) {
  const showB = !!bs && (always || bs.many.brands), showS = !!bs && scope === "both" && (always || bs.many.stores);
  const [open, setOpen] = useState(false), [d, setD] = useState<PanelValues>({}), [bd, setBd] = useState(""), [st, setSt] = useState("");
  const n = Object.values(values).filter(v => Array.isArray(v) ? v.length : !!v).length + (bs?.brand ? 1 : 0) + (bs?.store ? 1 : 0);
  const show = (o: boolean) => { if (o) { setD(values); setBd(bs?.brand || ""); setSt(bs?.store || ""); } setOpen(o); };
  const set = (k: string, v: string | string[]) => setD(x => ({ ...x, [k]: v }));
  return (
    <Drawer open={open} onOpenChange={show}>
      <Button variant="secondary" className="order-last ms-auto shrink-0 gap-2 py-1.5" onClick={() => show(true)}>{/* at the right edge of its row, everywhere */}<RiFilter3Line className="-ml-0.5 size-4" aria-hidden="true" />Filter{n > 0 && <Badge variant="default">{n}</Badge>}</Button>
      <DrawerContent className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>Filter</DrawerTitle></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-5 overflow-y-auto px-6">
          {bs && showB && <div className="space-y-2"><Label className="font-medium">Brand</Label>
            <Select value={bd || "all"} onValueChange={v => { const x = v === "all" ? "" : v; setBd(x); if (st && !bs.storeOpts(x).some(o => o[0] === st)) setSt(""); }}><SelectTrigger aria-label="Brand"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All brands</SelectItem>{bs.brandOpts.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>}
          {bs && showS && <div className="space-y-2"><Label className="font-medium">Store</Label>
            <Select value={st || "all"} onValueChange={v => setSt(v === "all" ? "" : v)}><SelectTrigger aria-label="Store"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All stores</SelectItem>{bs.storeOpts(bd).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>}
          {fields.map(f => <div key={f.id} className="space-y-2"><Label htmlFor={"pf-" + f.id} className="font-medium">{f.label}</Label>
            {f.type !== "choice" ? <Input id={"pf-" + f.id} type={f.type === "date" || f.type === "after" ? "date" : "text"} value={String(d[f.id] || "")} onChange={e => set(f.id, e.target.value)} placeholder={f.ph} />
              : <Choices id={"pf-" + f.id} options={f.options || []} cur={(d[f.id] as string[]) || []} onChange={v => set(f.id, v)} />}
          </div>)}
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6">
          <Button variant="secondary" className="w-full sm:w-fit" onClick={() => { setD({}); setBd(""); setSt(""); onApply({}); bs?.setBoth("", ""); setOpen(false); }}>Clear</Button>
          <DrawerClose asChild><Button variant="ghost" className="w-full sm:w-fit">Cancel</Button></DrawerClose>
          <Button className="w-full sm:w-fit" onClick={() => { onApply(d); bs?.setBoth(bd, st); setOpen(false); }}>Apply</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>);
}

// a field's choices, with the portal's own dropdowns: Yes/No (and other two-way choices) as a Tremor select with "Any";
// lists as the searchable pick list used across the portal. The same name shows once (it picks every value with it).
function Choices({ id, options, cur, onChange }: { id: string; options: [string, string][]; cur: string[]; onChange: (v: string[]) => void }) {
  const groups = [...options.reduce((m, [k, l]) => m.set(l, [...(m.get(l) || []), k]), new Map<string, string[]>())].sort((x, y) => x[0].localeCompare(y[0]));
  const yesNo = options.length === 2 && options.every(([k]) => k === "yes" || k === "no");
  if (yesNo) return (
    <Select value={cur.length === 1 ? cur[0] : "__any"} onValueChange={v => onChange(v === "__any" ? [] : [v])}><SelectTrigger id={id}><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="__any">Any</SelectItem><SelectItem value="yes">Yes</SelectItem><SelectItem value="no">No</SelectItem></SelectContent></Select>);
  const picked = groups.filter(([, ks]) => ks.every(k => cur.includes(k))).map(([l]) => l);
  return <PickMany showChosen className="sm:w-full" opts={groups.map(([l]) => [l, l] as [string, string])} value={picked} ph="Any"
    onAdd={l => onChange([...new Set([...cur, ...(groups.find(g => g[0] === l)?.[1] || [])])])}
    onRemove={l => { const ks = groups.find(g => g[0] === l)?.[1] || []; onChange(cur.filter(x => !ks.includes(x))); }} />;
}
