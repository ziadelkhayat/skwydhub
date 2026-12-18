// Deleted: "All" and "Deleted (n)" side by side under a list's title. "All" is the list itself; pressing "Deleted" opens a side
// panel from the right with the deleted rows, searchable and grouped where the page groups them, each with Restore.
// The hook (deleted-lib.tsx) gives list pages this section; pages with their own lists (customers, reasons…) use DelSection.
import { useState } from "react";
import { RiArrowGoBackLine } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";

export type DelRow = { key: string; name: string; sub?: string; group?: string };

export function DelSection({ rows, what, busy, err, onRestore }: { rows: DelRow[] | null; what: string; busy?: string; err?: string; onRestore: (r: DelRow) => void }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), n = rows?.length || 0, qq = q.trim().toLowerCase();
  const shown = (rows || []).filter(r => !qq || (r.name + " " + (r.sub || "") + " " + (r.group || "")).toLowerCase().includes(qq));
  const groups = [...new Set(shown.map(r => r.group || ""))];
  return (
    <div className="w-full">
      <Tabs value={open ? "deleted" : "all"} onValueChange={v => setOpen(v === "deleted")}>
        <TabsList variant="line"><TabsTrigger value="all">All</TabsTrigger><TabsTrigger value="deleted">Deleted ({n})</TabsTrigger></TabsList>
      </Tabs>
      <Drawer open={open} onOpenChange={v => { setOpen(v); if (!v) setQ(""); }}>
        <DrawerContent className="sm:max-w-lg">
          <DrawerHeader><DrawerTitle>Deleted {what}</DrawerTitle>
            <DrawerDescription className="mt-1 text-sm">Restore puts it back in the list, as it was.</DrawerDescription></DrawerHeader>
          <DrawerBody className="-mx-6 space-y-4 overflow-y-auto px-6">
            {n > 6 && <Input type="search" placeholder={`Search deleted ${what}...`} value={q} onChange={e => setQ(e.target.value)} />}
            {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
            {!shown.length ? <p className="rounded-md border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-gray-700">{n ? "Nothing matches." : `No deleted ${what}.`}</p>
              : groups.map(g => <div key={g}>
                {g && <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">{g}</p>}
                <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
                  {shown.filter(r => (r.group || "") === g).map(r => <li key={r.key} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-gray-900 dark:text-gray-50">{r.name || "—"}</p>{r.sub && <p className="truncate text-xs text-gray-500">{r.sub}</p>}</div>
                    <RestoreButton busy={busy === r.key} onClick={() => onRestore(r)} /></li>)}
                </ul></div>)}
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </div>);
}

export function RestoreButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return <Button variant="secondary" className="shrink-0 gap-1.5 py-1" isLoading={busy} onClick={e => { e.stopPropagation(); onClick(); }}><RiArrowGoBackLine className="size-4" aria-hidden="true" />Restore</Button>;
}
