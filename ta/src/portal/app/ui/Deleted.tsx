// Deleted: a "Deleted (n)" button at the top of a list switches the same list to the deleted rows, each with Restore
// ("Back to the list" switches back). The page keeps its table; the hook (deleted-lib.tsx) gives it the rows, the extra
// Restore column and this button.
import { RiArrowGoBackLine, RiArrowLeftLine, RiDeleteBin2Line } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";

export function DelButton({ on, n, set, err }: { on: boolean; n: number; set: (v: boolean) => void; err?: string }) {
  return (
    <span className="inline-flex items-center gap-3">
      {err && <span role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</span>}
      <Button variant="secondary" className="gap-1.5" onClick={() => set(!on)}>
        {on ? <><RiArrowLeftLine className="-ml-0.5 size-4" aria-hidden="true" />Back to the list</> : <><RiDeleteBin2Line className="-ml-0.5 size-4" aria-hidden="true" />Deleted ({n})</>}
      </Button>
    </span>);
}

export function RestoreButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return <Button variant="secondary" className="gap-1.5 py-1" isLoading={busy} onClick={e => { e.stopPropagation(); onClick(); }}><RiArrowGoBackLine className="size-4" aria-hidden="true" />Restore</Button>;
}
