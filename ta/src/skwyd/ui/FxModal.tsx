// A Tremor dialog with a title, the fields, and Close / Save (an optional Delete on the left).
import type { ReactNode } from "react";
import { Button } from "@/components/tremor/Button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { cx } from "@/components/tremor/utils";

export function FxModal({ title, children, onClose, onSave, saveLabel = "Save", onDelete, busy = false, wide = false, err }: {
  title: ReactNode; children: ReactNode; onClose: () => void; onSave?: () => void; saveLabel?: string; onDelete?: () => void; busy?: boolean; wide?: boolean; err?: string;
}) {
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent aria-describedby={undefined} className={cx("flex max-h-[calc(100dvh-2rem)] flex-col", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="-mx-1 mt-4 min-h-0 space-y-4 overflow-y-auto px-1">{children}{err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
        <DialogFooter className="mt-6">
          {onDelete && <Button type="button" variant="destructive" disabled={busy} onClick={onDelete} className="w-full sm:me-auto sm:w-fit">Delete</Button>}
          <DialogClose asChild><Button type="button" variant="secondary" disabled={busy} className="mt-2 w-full sm:mt-0 sm:w-fit">Close</Button></DialogClose>
          {onSave && <Button type="button" isLoading={busy} loadingText="Saving…" onClick={onSave} className="w-full sm:w-fit">{saveLabel}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
