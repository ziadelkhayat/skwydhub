// The Import window (Foodics' way): download the template, choose the filled file, see what it will add and update
// or every problem by row number, then import. Nothing is saved while any row has a problem.
import { useState } from "react";
import { RiDownloadLine, RiFileExcel2Line, RiUploadLine } from "@remixicon/react";
import { newId, put } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { MAX_ROWS, plan, readFile, template, type IO, type Plan } from "./io-lib";

export function ImportDialog({ io, onClose }: { io: IO; onClose: () => void }) {
  const [file, setFile] = useState(""), [p, setP] = useState<Plan | null>(null), [busy, setBusy] = useState(false), [done, setDone] = useState(0), [msg, setMsg] = useState("");
  const total = p ? p.adds.length + p.updates.length : 0;
  async function pick(f?: File) {
    setP(null); setMsg(""); setDone(0); if (!f) return; setFile(f.name);
    if (!/\.(xlsx|csv)$/i.test(f.name)) { setP({ adds: [], updates: [], errors: ["Choose an Excel file (.xlsx) or a CSV file."] }); return; }
    let grid: string[][];
    try { grid = await readFile(f); } catch { setP({ adds: [], updates: [], errors: ["This file couldn't be read. Save it again in Excel as .xlsx and choose it again."] }); return; }
    setP(plan(io, grid, () => newId(io.idPrefix || io.col.slice(0, 3))));
  }
  async function run() {
    if (!p) return; setBusy(true); setMsg(""); let n = 0;
    try { for (const r of [...p.updates, ...p.adds]) { await put(io.col, r.id, r.data); setDone(++n); } setMsg(`Imported: ${p.adds.length} added, ${p.updates.length} updated.`); setP(null); }
    catch (e: any) { setMsg(`Stopped after ${n} of ${total} rows: ${e?.message || "couldn't save"}. Rows already saved stay; import the file again to finish.`); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => { if (!o && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Import {io.name.toLowerCase()}</DialogTitle>
          <DialogDescription className="mt-1 text-sm">Rows with a {io.fields.find(f => f.k === io.key)?.l} you already have are updated; the others are added. Blank cells keep the current value. Up to {MAX_ROWS} rows.</DialogDescription></DialogHeader>
        <ol className="mt-5 space-y-4 text-sm text-gray-700 dark:text-gray-300">
          <li className="flex flex-wrap items-center justify-between gap-3"><span><span className="font-medium text-gray-900 dark:text-gray-50">1.</span> Get the template or an export.</span>
            <Button variant="secondary" className="gap-2" onClick={() => { void template(io); }}><RiDownloadLine className="size-4" aria-hidden="true" />Template</Button></li>
          <li className="flex flex-wrap items-center justify-between gap-3"><span><span className="font-medium text-gray-900 dark:text-gray-50">2.</span> Choose the filled file (Excel).</span>
            <Button asChild variant="secondary" className="gap-2" disabled={busy}><label className="cursor-pointer"><RiUploadLine className="size-4" aria-hidden="true" />Choose file
              <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label></Button></li>
        </ol>
        {file && <p className="mt-4 flex items-center gap-2 text-sm text-gray-900 dark:text-gray-50"><RiFileExcel2Line className="size-4 text-emerald-600 dark:text-emerald-500" aria-hidden="true" />{file}</p>}
        {p && (p.errors.length
          ? <div role="alert" className="mt-3 max-h-56 overflow-y-auto rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-500/10 dark:text-red-300">
              <p className="font-medium">Nothing was imported. Fix {p.errors.length === 1 ? "this" : `these ${p.errors.length}`} and choose the file again:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">{p.errors.slice(0, 100).map((e, i) => <li key={i}>{e}</li>)}</ul>{p.errors.length > 100 && <p className="mt-2">…and {p.errors.length - 100} more.</p>}</div>
          : <p className="mt-3 rounded-md bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">{total ? <>Ready: <b>{p.adds.length}</b> to add, <b>{p.updates.length}</b> to update.</> : "Every row matches what you have. Nothing to change."}</p>)}
        {busy && <p className="mt-3 text-sm text-gray-500">Saving {done} of {total}…</p>}
        {msg && <p role="status" className="mt-3 text-sm text-gray-900 dark:text-gray-50">{msg}</p>}
        <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>{msg && !p ? "Done" : "Cancel"}</Button></DialogClose>
          <Button disabled={!p || !!p.errors.length || !total} isLoading={busy} onClick={() => { void run(); }}>Import</Button></DialogFooter>
      </DialogContent>
    </Dialog>);
}
