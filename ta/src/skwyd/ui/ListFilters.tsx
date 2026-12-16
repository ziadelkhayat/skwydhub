// A Filters button and side panel for list pages (Devices, Stores…): text boxes, dropdowns with tick boxes and a date.
// The panel keeps its own draft; "Show results" applies it. Brand, Store and type tabs stay on the page beside it.
import { t as tr } from "@/lib/i18n";
import { Label } from "@/components/tremor/Label";
import { RiFilter3Line } from "@remixicon/react";
import { useState } from "react";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/tremor/Drawer";
import { MultiField } from "@/components/tremor/data-table/FilterSelect";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";

/** one filter: text (contains), multi (any of the picked values) or date (on or after) */
export type FDef<R = any> = { k: string; l: string; t?: "text" | "multi" | "date"; opts?: [string, string][]; get: (r: R) => unknown; ph?: string };
export type FVals = Record<string, string>;

const countF = (F: FVals) => Object.values(F).filter(v => String(v || "").trim()).length;
export function FiltersButton({ F, onClick }: { F: FVals; onClick: () => void }) {
  const n = countF(F);
  return <Button type="button" variant="secondary" className="gap-2 h-[30px] py-1" onClick={onClick}><RiFilter3Line className="size-4" />{tr("Filters")}{n ? <Badge className="ms-1">{n}</Badge> : null}</Button>;
}

export function ListFilters({ open, defs, F, onApply, onClose }: { open: boolean; defs: FDef[]; F: FVals; onApply: (f: FVals) => void; onClose: () => void }) {
  const [d, setD] = useState<FVals>({ ...F }), [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setD({ ...F }); }   // opening the panel starts from the filters in use
  const set = (k: string, v: string) => setD(x => { const n = { ...x }; if (v) n[k] = v; else delete n[k]; return n; });
  return (
    <Drawer open={open} onOpenChange={o => !o && onClose()}>
      <DrawerContent className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>{tr("Filters")}</DrawerTitle></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-5 overflow-y-auto px-6">
          {defs.map(f => f.t === "multi"
            ? (f.opts || []).length ? <MultiField key={f.k} label={f.l} value={d[f.k] || ""} onChange={v => set(f.k, v)} options={(f.opts || []).map(([value, label]) => ({ value, label }))} /> : null
            : <div key={f.k} className="flex w-full flex-col gap-1.5"><Label htmlFor={"lf-" + f.k} className="font-medium">{f.l}</Label><Input id={"lf-" + f.k} type={f.t === "date" ? "date" : "text"} placeholder={f.ph || ""} value={d[f.k] || ""} onChange={e => set(f.k, e.target.value)} /></div>)}
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 border-t border-gray-200 px-6 pt-4 dark:border-gray-800">
          <Button type="button" variant="ghost" className="sm:me-auto" onClick={() => setD({})}>{tr("Reset all")}</Button>
          <Button type="button" variant="secondary" onClick={onClose}>{tr("Cancel")}</Button><Button type="button" onClick={() => onApply(d)}>{tr("Show results")}</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
