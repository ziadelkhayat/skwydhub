// Info: a small "i" icon that shows a page or field's explanation in a Tremor tooltip on hover (and on tap, for phones).
import { useState } from "react";
import { RiInformationLine } from "@remixicon/react";
import { Tooltip } from "@/portal/dashboard/src/components/Tooltip";

export function Info({ text, className }: { text?: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <Tooltip content={text} open={open} onOpenChange={setOpen} triggerAsChild className="max-w-xs text-xs leading-5" side="top">
      <button type="button" aria-label="More information" onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); }}
        className={"inline-flex size-5 shrink-0 items-center justify-center rounded-full align-middle text-gray-400 hover:text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-500 dark:hover:text-gray-300 " + (className || "")}>
        <RiInformationLine className="size-4" aria-hidden="true" />
      </button>
    </Tooltip>);
}
