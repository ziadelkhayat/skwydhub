// Short messages for portal pages (say() in cc-lib.tsx): bottom right, closing by themselves after a few seconds.
import { RiCloseLine } from "@remixicon/react";
import { Card } from "@/portal/dashboard/src/components/Card";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { dropNote, useNotes } from "../cc-lib";

export function Toasts() {
  const list = useNotes();
  return <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">{list.map(n => (
    <Card key={n.id} role={n.kind === "error" ? "alert" : "status"} className={cx("pointer-events-auto flex items-start gap-3 p-3 text-sm shadow-lg", n.kind === "error" ? "border-red-200 dark:border-red-500/40" : "border-gray-200")}>
      <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", n.kind === "error" ? "bg-red-500" : "bg-emerald-500")} />
      <span className="flex-1 text-gray-900 dark:text-gray-50">{n.text}</span>
      <button type="button" aria-label="Close" onClick={() => dropNote(n.id)} className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"><RiCloseLine className="size-4" aria-hidden="true" /></button>
    </Card>))}</div>;
}
