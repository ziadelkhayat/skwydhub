// The Deleted section shown under every list: what was deleted from it, each with Restore. Nothing is ever removed for good
// from here; a restored row goes back to the list as it was.
import { useState } from "react";
import { RiArrowGoBackLine, RiDeleteBin2Line } from "@remixicon/react";
import type { Row } from "@/lib/db";
import { softDelete } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";

const PAGE = 10;

/** rows: the deleted rows (null while loading); restore: puts one back (default: clears its deleted mark in col) */
export function Deleted({ rows, col, what = "items", name = r => String(r.name || "—"), sub, restore }: {
  rows: Row[] | null; col?: string; what?: string; name?: (r: Row) => string; sub?: (r: Row) => string; restore?: (r: Row) => Promise<unknown>;   // a restore that answers a text shows it (why it can't be restored)
}) {
  const [q, setQ] = useState(""), [busy, setBusy] = useState(""), [err, setErr] = useState(""), [n, setN] = useState(PAGE);
  if (!rows) return null;
  const list = rows.filter(r => !q.trim() || (name(r) + " " + (sub?.(r) || "")).toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => name(a).localeCompare(name(b)));
  async function back(r: Row) {
    setBusy(r.id); setErr("");
    try { const why = await (restore ? restore(r) : col ? softDelete(col, r.id, false) : Promise.resolve()); if (typeof why === "string") setErr(why); }
    catch { setErr("Couldn't restore it. Only the owner or an admin can."); }
    setBusy("");
  }
  return (
    <section className="mt-10" aria-labelledby={"deleted-" + what.replace(/\W+/g, "-")}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-6 dark:border-gray-800">
        <div className="flex items-center gap-2">
          <RiDeleteBin2Line className="size-4 text-gray-500" aria-hidden="true" />
          <h2 id={"deleted-" + what.replace(/\W+/g, "-")} className="text-sm font-semibold text-gray-900 dark:text-gray-50">Deleted {what}</h2>
          <Badge variant="neutral">{rows.length}</Badge>
        </div>
        {rows.length > PAGE && <Searchbar type="search" placeholder={`Search deleted ${what}...`} value={q} onChange={e => { setQ(e.target.value); setN(PAGE); }} className="w-full sm:w-64" />}
      </div>
      {!rows.length ? <p className="mt-3 text-sm text-gray-500">Nothing deleted. {what[0].toUpperCase() + what.slice(1)} you delete show here, so you can restore them.</p> : <>
        <TableRoot className="mt-3"><Table>
          <TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell>{sub && <TableHeaderCell>Details</TableHeaderCell>}<TableHeaderCell className="text-right"><span className="sr-only">Restore</span></TableHeaderCell></TableRow></TableHead>
          <TableBody>{list.slice(0, n).map(r => (
            <TableRow key={r.id}>
              <TableCell className="text-gray-500 line-through decoration-gray-300 dark:decoration-gray-700">{name(r)}</TableCell>
              {sub && <TableCell className="text-gray-500">{sub(r) || "—"}</TableCell>}
              <TableCell className="text-right"><Button variant="secondary" className="gap-1.5 py-1" isLoading={busy === r.id} disabled={!!busy} onClick={() => { void back(r); }}>
                <RiArrowGoBackLine className="size-4" aria-hidden="true" />Restore</Button></TableCell>
            </TableRow>))}
            {!list.length && <TableRow><TableCell colSpan={3} className="text-center text-gray-500">No deleted {what} match.</TableCell></TableRow>}
          </TableBody>
        </Table></TableRoot>
        {list.length > n && <Button variant="ghost" className="mt-2" onClick={() => setN(n + PAGE * 3)}>Show more ({list.length - n})</Button>}
      </>}
      {err && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
    </section>
  );
}
