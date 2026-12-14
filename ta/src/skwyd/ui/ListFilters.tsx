// The Foodics Console filter: one Filter button on the list (a ⊗ in it clears the filters), opening a centered pop-up (Close, Apply).
// ListFilters keeps its own draft and Apply applies it; FilterPop holds a page's own filter controls, which apply as they change.
// Brand and Store pickers sit beside the page title instead.
import { Label } from "@/components/tremor/Label";
import { MdCancel, MdFilterAlt } from "react-icons/md";
import { useState, type ReactNode } from "react";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/tremor/Drawer";
import { FilterBoxed, MultiField } from "@/components/tremor/data-table/FilterSelect";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";

/** one filter: text (contains), multi (any of the picked values) or date (on or after) */
export type FDef<R = any> = { k: string; l: string; t?: "text" | "multi" | "date"; opts?: [string, string][]; get: (r: R) => unknown; ph?: string };
export type FVals = Record<string, string>;

const countF = (F: FVals) => Object.values(F).filter(v => String(v || "").trim()).length;
export function FiltersButton({ F, onClick, onClear }: { F: FVals; onClick: () => void; onClear?: () => void }) {
  return <FilterBtn count={countF(F)} onClick={onClick} onClear={onClear} />;
}
/** the Filter button; in the back office, with filters in use, a ⊗ inside it clears them (Foodics) instead of a count */
export function FilterBtn({ count, onClick, onClear }: { count: number; onClick: () => void; onClear?: () => void }) {
  const bo = document.documentElement.classList.contains("bo");
  return <Button type="button" variant="secondary" className="gap-2" onClick={onClick}><MdFilterAlt className="size-5" />Filter
    {count ? bo && onClear ? <span role="button" tabIndex={0} aria-label="Clear filters" title="Clear filters" onClick={e => { e.stopPropagation(); onClear(); }} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); e.preventDefault(); onClear(); } }}
      className="-me-1 inline-flex size-6 items-center justify-center rounded-full text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-50"><MdCancel className="size-4" /></span>
      : <Badge className="ms-1">{count}</Badge> : null}</Button>;
}

export function ListFilters({ open, defs, F, onApply, onClose }: { open: boolean; defs: FDef[]; F: FVals; onApply: (f: FVals) => void; onClose: () => void }) {
  const [d, setD] = useState<FVals>({ ...F }), [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setD({ ...F }); }   // opening the panel starts from the filters in use
  const set = (k: string, v: string) => setD(x => { const n = { ...x }; if (v) n[k] = v; else delete n[k]; return n; });
  return (
    <Drawer open={open} onOpenChange={o => !o && onClose()}>
      <DrawerContent centered className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>Filter</DrawerTitle></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-5 overflow-y-auto px-6">
          {defs.map(f => f.t === "multi"
            ? (f.opts || []).length ? <MultiField key={f.k} label={f.l} value={d[f.k] || ""} onChange={v => set(f.k, v)} options={(f.opts || []).map(([value, label]) => ({ value, label }))} /> : null
            : <div key={f.k} className="flex w-full flex-col gap-1.5"><Label htmlFor={"lf-" + f.k} className="font-medium">{f.l}</Label><Input id={"lf-" + f.k} type={f.t === "date" ? "date" : "text"} placeholder={f.ph || ""} value={d[f.k] || ""} onChange={e => set(f.k, e.target.value)} /></div>)}
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 border-t border-gray-200 px-6 pt-4 dark:border-gray-800">
          <Button type="button" variant="ghost" className="sm:me-auto in-[.bo]:hidden" onClick={() => setD({})}>Reset all</Button>
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button><Button type="button" onClick={() => onApply(d)}>Apply</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

/** a Filter button and pop-up around a page's own filter controls (they apply as they change); count = filters in use */
export function FilterPop({ count, onReset, children }: { count: number; onReset?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <FilterBtn count={count} onClick={() => setOpen(true)} onClear={onReset} />
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent centered className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>Filter</DrawerTitle></DrawerHeader>
        <DrawerBody className="-mx-6 flex flex-col gap-4 overflow-y-auto px-6 [&>*]:w-full"><FilterBoxed.Provider value="pop">{children}</FilterBoxed.Provider></DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 border-t border-gray-200 px-6 pt-4 dark:border-gray-800">
          {onReset && <Button type="button" variant="ghost" className="sm:me-auto in-[.bo]:hidden" onClick={onReset}>Reset all</Button>}
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Close</Button><Button type="button" onClick={() => setOpen(false)}>Apply</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  </>;
}
