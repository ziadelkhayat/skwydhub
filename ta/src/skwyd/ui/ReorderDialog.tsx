// Sort window: drag a row or use the arrows, then Save (gets the ids in the new order).
import { RiCloseLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { useState } from "react";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";

export function ReorderDialog({ title, note, items, onSave, onClose }: { title: string; note?: string; items: { id: string; name: string }[]; onSave: (ids: string[]) => Promise<boolean | void>; onClose: () => void }) {
  const [l, setL] = useState(items), [busy, setBusy] = useState(false), [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => setL(x => { if (to < 0 || to >= x.length || from === to) return x; const n = [...x]; const [r] = n.splice(from, 1); n.splice(to, 0, r); return n; });
  const save = async () => { setBusy(true); let ok: boolean | void; try { ok = await onSave(l.map(x => x.id)); } finally { setBusy(false); } if (ok !== false) onClose(); };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full p-0 sm:max-w-lg" aria-describedby={undefined}>
        <div className="p-6 sm:p-8">
          <DialogHeader className="pr-8 gap-1 sm:gap-2">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">{note || "Drag a row, or use the arrows. The POS shows them in this order."}</DialogDescription>
          </DialogHeader>
          <ul className="mt-6 max-h-[60vh] space-y-2 overflow-y-auto">
            {l.map((r, i) => (
              <li key={r.id} draggable onDragStart={() => setDrag(i)} onDragOver={e => { e.preventDefault(); if (drag !== null && drag !== i) { move(drag, i); setDrag(i); } }} onDragEnd={() => setDrag(null)}
                className={cx("flex cursor-grab items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-950", drag === i && "opacity-50")}>
                <span className="w-6 text-center text-sm text-gray-500 dark:text-gray-400">{i + 1}</span>
                <span aria-hidden="true" className="text-gray-500 dark:text-gray-400">⋮⋮</span>
                <span className="flex-1 truncate text-sm font-medium text-gray-900 dark:text-gray-50">{r.name}</span>
                <Button type="button" variant="ghost" aria-label={`Move ${r.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)} className="aspect-square p-1.5">↑</Button>
                <Button type="button" variant="ghost" aria-label={`Move ${r.name} down`} disabled={i === l.length - 1} onClick={() => move(i, i + 1)} className="aspect-square p-1.5">↓</Button>
              </li>))}
          </ul>
          {!l.length && <p className="mt-6 text-sm text-gray-500 dark:text-gray-400">Nothing to sort yet.</p>}
          <div className="flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
            <Button type="button" disabled={busy || !l.length} onClick={save}>{busy ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>
  );
}
