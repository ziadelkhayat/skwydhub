// PickMany: a dropdown with a box of what's chosen at the top and a searchable list under it. Pressing a name in the list
// adds it to the box; pressing it in the box removes it (it outlines red). Closed, the dropdown shows only how many are chosen. Used wherever a page adds things from a list (modifiers, ingredients,
// combo items, suppliers, kitchen stations…).
import { useState } from "react";
import { RiArrowDownSLine } from "@remixicon/react";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Popover, PopoverContent, PopoverTrigger } from "@/portal/dashboard/src/components/Popover";
import { cx, focusInput } from "@/portal/dashboard/src/lib/utils";

export function PickMany({ opts, value, onAdd, onRemove, ph, disabled, className, showChosen }: { /** the trigger lists what is chosen (filters) instead of the placeholder */ showChosen?: boolean;
  opts: [string, string][]; value: string[]; onAdd: (id: string) => unknown; onRemove: (id: string) => unknown; ph: string; disabled?: boolean; className?: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [busy, setBusy] = useState(""), qq = q.trim().toLowerCase();
  const name = (id: string) => opts.find(o => o[0] === id)?.[1] || "—";
  const shown = opts.filter(([, n]) => !qq || n.toLowerCase().includes(qq));
  const chosen = value.filter(v => opts.some(o => o[0] === v));
  async function toggle(id: string) {
    if (busy) return; setBusy(id);
    try { await (value.includes(id) ? onRemove(id) : onAdd(id)); } finally { setBusy(""); }
  }
  const left = shown.filter(([id]) => !value.includes(id)), inBox = value.filter(v => !qq || name(v).toLowerCase().includes(qq));
  return (
    <Popover open={open} onOpenChange={o => { setOpen(o); if (!o) setQ(""); }}>
      <PopoverTrigger asChild disabled={disabled}>
        <button type="button" className={cx("flex w-full items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-left text-base shadow-xs sm:w-96 sm:text-sm dark:border-gray-800 dark:bg-gray-950",
          "disabled:cursor-not-allowed disabled:opacity-60", focusInput, className)}>
          {showChosen && chosen.length ? <span className="min-w-0 flex-1 truncate text-gray-900 dark:text-gray-50">{chosen.map(name).join(", ")}</span>
            : <span className="min-w-0 flex-1 truncate text-gray-500 dark:text-gray-400">{ph}</span>}
          {chosen.length > 0 && <span className="rounded bg-gray-100 px-1.5 text-xs tabular-nums text-gray-600 dark:bg-gray-800 dark:text-gray-300">{chosen.length}</span>}
          <RiArrowDownSLine className="size-4 shrink-0 text-gray-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <div className="space-y-2 border-b border-gray-200 p-2 dark:border-gray-800">
          <div className="min-h-11 rounded-md border border-gray-200 bg-gray-50 p-1.5 dark:border-gray-800 dark:bg-gray-900" aria-label="Chosen">
            {!chosen.length ? <p className="px-1.5 py-1 text-xs text-gray-400">Nothing chosen yet. Press a name below to add it here.</p>
              : <div className="flex flex-wrap gap-1.5">{(qq ? inBox : chosen).map(v => (
                <button key={v} type="button" disabled={!!busy} onClick={() => { void toggle(v); }} title="Press to remove"
                  className={cx("max-w-full truncate rounded-md border bg-white px-2 py-1 text-xs font-medium text-gray-800 transition dark:bg-gray-950 dark:text-gray-200",
                    busy === v ? "border-red-500 text-red-600 ring-2 ring-red-500/30 dark:border-red-500 dark:text-red-500"
                      : "border-gray-300 hover:border-red-500 hover:text-red-600 active:border-red-500 active:ring-2 active:ring-red-500/30 dark:border-gray-700 dark:hover:border-red-500 dark:hover:text-red-500")}>{name(v)}</button>))}</div>}
          </div>
          <Input type="search" autoFocus placeholder="Search..." value={q} onChange={e => setQ(e.target.value)} className="[&>input]:py-1.5" />
        </div>
        <ul className="max-h-64 overflow-y-auto p-1" role="listbox">
          {!left.length ? <li className="px-3 py-6 text-center text-sm text-gray-500">{!opts.length ? "Nothing to choose yet." : qq ? "Nothing matches." : "Everything is chosen."}</li>
            : left.map(([id, n]) => (
              <li key={id} role="option" aria-selected={false}>
                <button type="button" onClick={() => { void toggle(id); }} disabled={!!busy}
                  className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900">
                  <span className="min-w-0 flex-1 truncate">{n}</span>{busy === id && <span className="text-xs text-gray-400">…</span>}
                </button></li>))}
        </ul>
      </PopoverContent>
    </Popover>);
}
