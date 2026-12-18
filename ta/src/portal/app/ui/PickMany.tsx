// PickMany: a box that opens a searchable list. Pressing a name adds it (it shows ticked in the list and as a chip in the
// box); pressing a ticked name again removes it. Used wherever a page adds things from a list (modifiers, ingredients,
// combo items, suppliers, kitchen stations…).
import { useState } from "react";
import { RiArrowDownSLine, RiCheckLine } from "@remixicon/react";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Popover, PopoverContent, PopoverTrigger } from "@/portal/dashboard/src/components/Popover";
import { cx, focusInput } from "@/portal/dashboard/src/lib/utils";

export function PickMany({ opts, value, onAdd, onRemove, ph, disabled, className }: {
  opts: [string, string][]; value: string[]; onAdd: (id: string) => unknown; onRemove: (id: string) => unknown; ph: string; disabled?: boolean; className?: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [busy, setBusy] = useState(""), qq = q.trim().toLowerCase();
  const name = (id: string) => opts.find(o => o[0] === id)?.[1] || "—";
  const shown = opts.filter(([, n]) => !qq || n.toLowerCase().includes(qq));
  const chosen = value.filter(v => opts.some(o => o[0] === v));
  async function toggle(id: string) {
    if (busy) return; setBusy(id);
    try { await (value.includes(id) ? onRemove(id) : onAdd(id)); } finally { setBusy(""); }
  }
  return (
    <Popover open={open} onOpenChange={o => { setOpen(o); if (!o) setQ(""); }}>
      <PopoverTrigger asChild disabled={disabled}>
        <button type="button" className={cx("flex min-h-9 w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-left text-sm shadow-xs sm:w-96 dark:border-gray-800 dark:bg-gray-950",
          "disabled:cursor-not-allowed disabled:opacity-60", focusInput, className)}>
          <span className="flex min-w-0 flex-1 flex-wrap gap-1">
            {!chosen.length ? <span className="py-0.5 text-gray-400 dark:text-gray-500">{ph}</span>
              : <>{chosen.slice(0, 3).map(v => <span key={v} className="max-w-40 truncate rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">{name(v)}</span>)}
                {chosen.length > 3 && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500 dark:bg-gray-800">+{chosen.length - 3}</span>}</>}
          </span>
          <RiArrowDownSLine className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <div className="border-b border-gray-200 p-2 dark:border-gray-800"><Input type="search" autoFocus placeholder="Search..." value={q} onChange={e => setQ(e.target.value)} className="[&>input]:py-1.5" /></div>
        <ul className="max-h-72 overflow-y-auto p-1" role="listbox" aria-multiselectable="true">
          {!shown.length ? <li className="px-3 py-6 text-center text-sm text-gray-500">{opts.length ? "Nothing matches." : "Nothing to choose yet."}</li>
            : shown.map(([id, n]) => { const on = value.includes(id); return (
              <li key={id} role="option" aria-selected={on}>
                <button type="button" onClick={() => { void toggle(id); }} disabled={!!busy}
                  className={cx("flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-900", on ? "font-medium text-gray-900 dark:text-gray-50" : "text-gray-700 dark:text-gray-300")}>
                  <span className={cx("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500" : "border-gray-300 dark:border-gray-700")}>{on && <RiCheckLine className="size-3" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1 truncate">{n}</span>{busy === id && <span className="text-xs text-gray-400">…</span>}
                </button></li>); })}
        </ul>
        {chosen.length > 0 && <p className="border-t border-gray-200 px-3 py-2 text-xs text-gray-500 dark:border-gray-800">{chosen.length} chosen · press a ticked one to remove it</p>}
      </PopoverContent>
    </Popover>);
}
