// Deleted: "All" and "Deleted (n)" sections side by side under a list's title switch the same list between what still exists
// and the deleted rows, each with Restore. The page keeps its table; the hook (deleted-lib.tsx) gives it the rows,
// the extra Restore column and this switch.
import { RiArrowGoBackLine } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";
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
