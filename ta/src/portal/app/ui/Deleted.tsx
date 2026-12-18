// Deleted: a button under every list, "Deleted (n)", that opens the deleted rows in their own list, each with Restore.
// A restored row goes back to the list as it was.
import { useState } from "react";
import { RiArrowGoBackLine, RiDeleteBin2Line } from "@remixicon/react";
import type { Row } from "@/lib/db";
import { softDelete } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";

/** rows: the deleted rows (null while loading); restore: puts one back (default: clears its deleted mark in col); a restore that answers a text shows it */
export function Deleted({ rows, col, what = "items", name = r => String(r.name || "—"), sub, restore }: {
  rows: Row[] | null; col?: string; what?: string; name?: (r: Row) => string; sub?: (r: Row) => string; restore?: (r: Row) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [busy, setBusy] = useState(""), [err, setErr] = useState("");
  if (!rows) return null;
  const list = rows.filter(r => !q.trim() || (name(r) + " " + (sub?.(r) || "")).toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => name(a).localeCompare(name(b)));
  async function back(r: Row) {
    setBusy(r.id); setErr("");
    try { const why = await (restore ? restore(r) : col ? softDelete(col, r.id, false) : Promise.resolve()); if (typeof why === "string") setErr(why); }
    catch { setErr("Couldn't restore it. Only the owner or an admin can."); }
    setBusy("");
  }
  return (
    <>
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" className="gap-1.5" onClick={() => { setQ(""); setErr(""); setOpen(true); }}>
          <RiDeleteBin2Line className="-ml-0.5 size-4" aria-hidden="true" />Deleted ({rows.length})</Button>
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="sm:max-w-xl">
          <DrawerHeader><DrawerTitle>Deleted {what}</DrawerTitle><DrawerDescription className="mt-1 text-sm">Restore one to put it back as it was.</DrawerDescription></DrawerHeader>
          <DrawerBody className="-mx-6 space-y-3 overflow-y-auto px-6">
            {rows.length > 8 && <Searchbar type="search" placeholder={`Search deleted ${what}...`} value={q} onChange={e => setQ(e.target.value)} />}
            {!rows.length ? <p className="py-10 text-center text-sm text-gray-500">No deleted {what}.</p> :
              <TableRoot><Table>
                <TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell>{sub && <TableHeaderCell>Details</TableHeaderCell>}<TableHeaderCell className="text-right"><span className="sr-only">Restore</span></TableHeaderCell></TableRow></TableHead>
                <TableBody>{list.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-gray-900 dark:text-gray-50">{name(r)}</TableCell>
                    {sub && <TableCell>{sub(r) || "—"}</TableCell>}
                    <TableCell className="text-right"><Button variant="secondary" className="gap-1.5 py-1" isLoading={busy === r.id} disabled={!!busy} onClick={() => { void back(r); }}>
                      <RiArrowGoBackLine className="size-4" aria-hidden="true" />Restore</Button></TableCell>
                  </TableRow>))}
                  {!list.length && <TableRow><TableCell colSpan={3} className="text-center">No deleted {what} match.</TableCell></TableRow>}
                </TableBody>
              </Table></TableRoot>}
            {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
          </DrawerBody>
          <DrawerFooter className="-mx-6 -mb-2 px-6"><DrawerClose asChild><Button variant="secondary">Close</Button></DrawerClose></DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
