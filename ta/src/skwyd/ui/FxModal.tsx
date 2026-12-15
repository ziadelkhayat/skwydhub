// A Foodics Console pop-up window (console.foodics.com › product › Add Modifiers / Update Modifier / Edit Quantities):
// the title bar with a round ×, the fields, and a footer bar with an optional red "Delete" on the left and Close / Save on the right.
import type { ReactNode } from "react";
import { MdClose } from "react-icons/md";
import { Button } from "@/components/tremor/Button";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { cx } from "@/components/tremor/utils";

export function FxModal({ title, children, onClose, onSave, saveLabel = "Save", onDelete, busy = false, wide = false, err }: {
  title: ReactNode; children: ReactNode; onClose: () => void; onSave?: () => void; saveLabel?: string; onDelete?: () => void; busy?: boolean; wide?: boolean; err?: string;
}) {
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent aria-describedby={undefined} className={cx("grid max-h-[calc(100dvh-2rem)] w-full grid-rows-[auto_1fr_auto] gap-0 overflow-hidden p-0", wide ? "sm:max-w-[920px]" : "sm:max-w-[512px]")}>
        <DialogHeader className="border-b border-gray-200 px-5 py-4 pe-14 dark:border-gray-800"><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="min-h-0 space-y-5 overflow-y-auto px-5 py-6">{children}{err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
        <div className="flex items-center gap-2 border-t border-gray-200 px-5 py-4 dark:border-gray-800">
          {onDelete && <button type="button" disabled={busy} onClick={onDelete} className="me-auto px-2 text-[15px] text-red-600 hover:underline disabled:opacity-50 dark:text-red-500">Delete</button>}
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose} className="ms-auto">Close</Button>
          {onSave && <Button type="button" disabled={busy} onClick={onSave}>{busy ? "Saving…" : saveLabel}</Button>}
        </div>
        <DialogClose asChild><Button type="button" variant="secondary" aria-label="Close" className="absolute top-3.5 right-4 size-9 min-h-0 rounded-full p-0"><MdClose className="size-5" aria-hidden /></Button></DialogClose>
      </DialogContent>
    </Dialog>
  );
}
