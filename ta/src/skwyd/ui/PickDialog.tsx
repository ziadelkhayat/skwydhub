import { RiCloseLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { Label } from "@/components/tremor/Label";
import { Input } from "@/components/tremor/Input";
// A searchable checklist in a Tremor dialog (pick stores, categories, items, tags…), with Select All
import { Button } from "@/components/tremor/Button";
import { Checkbox } from "@/components/tremor/Checkbox";
import { useState } from "react";
import { t as tr } from "@/lib/i18n";

export type PickOpt = [id: string, name: string, sub?: string];
export function PickDialog({ title, opts, value, onSave, onClose }: { title: string; opts: PickOpt[]; value: string[]; onSave: (ids: string[]) => Promise<boolean | void> | boolean | void; onClose: () => void }) {
  const [sel, setSel] = useState(new Set(value)), [q, setQ] = useState(""), [busy, setBusy] = useState(false);
  const vis = opts.filter(([, t, s]) => !q.trim() || (t + " " + (s || "")).toLowerCase().includes(q.trim().toLowerCase()));
  const toggleAll = () => { const on = vis.some(o => !sel.has(o[0])); const n = new Set(sel); vis.forEach(o => on ? n.add(o[0]) : n.delete(o[0])); setSel(n); };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="mt-5 flex gap-3">
          <Input type="search" className="flex-1" placeholder={tr("Search")} value={q} onChange={e => setQ(e.target.value)} />
          <Button type="button" variant="secondary" className="h-9" onClick={toggleAll}>{tr("Select All")}</Button>
        </div>
        <div className="mt-4 max-h-[50dvh] space-y-0.5 overflow-y-auto rounded-md border border-gray-200 p-2 dark:border-gray-800">
          {!vis.length ? <p className="p-3 text-sm text-gray-500 dark:text-gray-400">{tr("Nothing to choose yet.")}</p> : vis.map(([id, t, s]) => (
            <Label key={id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-900">
              <Checkbox checked={sel.has(id)} onCheckedChange={c => { const n = new Set(sel); if (c) n.add(id); else n.delete(id); setSel(n); }} />
              <span className="text-gray-900 dark:text-gray-50">{t}</span>{s && <span className="text-gray-500 dark:text-gray-400">{s}</span>}</Label>))}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          <span className="text-sm text-gray-500 dark:text-gray-400 sm:me-auto">{tr("{n} selected", { n: sel.size })}</span>
          <Button type="button" variant="secondary" onClick={onClose}>{tr("Close")}</Button>
          <Button type="button" disabled={busy} onClick={async () => { setBusy(true); let r: boolean | void; try { r = await onSave([...sel]); } finally { setBusy(false); } if (r !== false) onClose(); }}>{tr("Save")}</Button>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
