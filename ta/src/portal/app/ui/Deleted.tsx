// Deleted: "All" and "Deleted (n)" sections side by side under a list's title switch the same list between what still exists
// and the deleted rows. Pressing a deleted row opens a side panel from the right with its details and Restore (DelPanel). The page keeps its table; the hook (deleted-lib.tsx) gives it the rows,
// the extra Restore column and this switch.
import { RiArrowGoBackLine } from "@remixicon/react";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";

export function DelButton({ on, n, set, err }: { on: boolean; n: number; set: (v: boolean) => void; err?: string }) {
  return (
    <div className="w-full">
      <Tabs value={on ? "deleted" : "all"} onValueChange={v => set(v === "deleted")}>
        <TabsList variant="line"><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="deleted">Deleted ({n})</TabsTrigger></TabsList>
      </Tabs>
      {err && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
    </div>);
}

export function RestoreButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return <Button variant="secondary" className="gap-1.5 py-1" isLoading={busy} onClick={e => { e.stopPropagation(); onClick(); }}><RiArrowGoBackLine className="size-4" aria-hidden="true" />Restore</Button>;
}

/** a deleted row's side panel: what it was, and Restore */
export function DelPanel({ title, sub, image, details, busy, err, onRestore, onClose }: { title: string; sub?: string; image?: string; details: [string, React.ReactNode][]; busy: boolean; err?: string; onRestore: () => void; onClose: () => void }) {
  return (
    <Drawer open onOpenChange={v => !v && onClose()}>
      <DrawerContent className="sm:max-w-lg">
        <DrawerHeader><DrawerTitle className="flex flex-wrap items-center gap-2">{title || "—"}<Badge variant="error">Deleted</Badge></DrawerTitle>
          {sub && <p className="mt-1 text-sm text-gray-500">{sub}</p>}</DrawerHeader>
        <DrawerBody className="-mx-6 overflow-y-auto px-6">
          {image && <img src={image} alt="" className="mb-5 aspect-video w-full rounded-lg object-cover ring-1 ring-gray-200 dark:ring-gray-800" />}
          {details.length ? <dl className="divide-y divide-gray-200 border-y border-gray-200 dark:divide-gray-800 dark:border-gray-800">
            {details.map(([k, v]) => <div key={k} className="flex items-start justify-between gap-4 py-3 text-sm"><dt className="shrink-0 text-gray-500">{k}</dt><dd className="text-right font-medium text-gray-900 dark:text-gray-50">{v}</dd></div>)}</dl>
            : <p className="text-sm text-gray-500">No other details.</p>}
          <p className="mt-4 text-sm text-gray-500">Restore puts it back in the list, as it was.</p>
          {err && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-500">{err}</p>}
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6"><DrawerClose asChild><Button variant="secondary" className="w-full sm:w-fit">Close</Button></DrawerClose>
          <Button className="w-full gap-1.5 sm:w-fit" isLoading={busy} onClick={onRestore}><RiArrowGoBackLine className="-ml-0.5 size-4" aria-hidden="true" />Restore</Button></DrawerFooter>
      </DrawerContent>
    </Drawer>);
}
