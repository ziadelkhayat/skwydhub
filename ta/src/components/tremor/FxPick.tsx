// The Foodics Console dropdown (back office), measured on console.foodics.com (Add Items / Create Product):
//  box: 40px, 1px #aeaeb2, 8px corners, 14px text, "Choose..." in grey, a solid ▼ on the right;
//  list: 4px under the box, 1px #e5e5ea, 6px corners, shadow, 8px top/bottom; a square search box "Type something to start searching";
//        40px rows (16px text, 12px sides), grey on hover; 256px tall at most, then it scrolls.
//  several choices: each pick becomes a chip in the box (14px, 4px 8px, 1px #1877f2, 8px corners, 4px apart) and leaves the list;
//        the list stays open; a chip turns red under the mouse and a click on it takes it out.
//  one choice: picking closes the list and shows the name in the box.
import { RiCheckLine, RiCloseLine, RiExpandUpDownLine } from "@remixicon/react";
import * as React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "./Popover";
import { cx, focusInput, hasErrorInput } from "./utils";

export type FxOpt = { value: string; label: string; disabled?: boolean };

type Props = {
  options: FxOpt[]; placeholder?: string; disabled?: boolean; id?: string; className?: string; "aria-label"?: string; hasError?: boolean;
} & ({ multiple: true; value: string[]; onChange: (v: string[]) => void } | { multiple?: false; value: string; onChange: (v: string) => void });

export function FxPick(p: Props) {
  const [open, setOpen] = React.useState(false), [q, setQ] = React.useState(""), [hi, setHi] = React.useState(0), box = React.useRef<HTMLDivElement>(null);
  const multi = p.multiple === true, cur: string[] = multi ? (p.value as string[]) : p.value ? [p.value as string] : [];
  const s = q.trim().toLowerCase();
  const list = p.options.filter(o => !(multi && cur.includes(o.value)) && (!s || o.label.toLowerCase().includes(s)));
  const picked = cur.map(v => p.options.find(o => o.value === v)).filter(Boolean) as FxOpt[];
  const one = !multi ? p.options.find(o => o.value === p.value) : undefined;
  const set = (o: boolean) => { setOpen(o); if (!o) { setQ(""); setHi(0); } };
  const pick = (o: FxOpt) => {
    if (o.disabled) return;
    if (multi) (p.onChange as (v: string[]) => void)([...cur, o.value]);
    else { (p.onChange as (v: string) => void)(o.value); set(false); }
  };
  const drop = (v: string) => { if (multi) { (p.onChange as (v: string[]) => void)(cur.filter(x => x !== v)); setOpen(true); } };   // Foodics: the list opens with the item back in it
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi(i => Math.min(list.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi(i => Math.max(0, i - 1)); }
    else if (e.key === "Enter" && list[hi]) { e.preventDefault(); pick(list[hi]); }
  };
  return (
    <Popover open={open} onOpenChange={set}>
      <PopoverTrigger asChild disabled={p.disabled}>
        <div ref={box} role="combobox" aria-expanded={open} aria-label={p["aria-label"]} id={p.id} tabIndex={p.disabled ? -1 : 0}
          onKeyDown={e => { if (!open && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) { e.preventDefault(); set(true); } }}
          className={cx("flex w-full cursor-pointer select-none items-center gap-2 rounded-md border bg-white px-3 shadow-xs outline-hidden transition sm:text-sm dark:bg-gray-950",
            "border-gray-300 text-gray-900 dark:border-gray-800 dark:text-gray-50", focusInput,
            multi && picked.length ? "py-1.5" : "py-2",
            p.hasError && hasErrorInput,
            p.disabled && "pointer-events-none bg-gray-100 text-gray-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-500", p.className)}>
          {multi && picked.length ? <span className="flex min-w-0 flex-1 flex-wrap gap-1">
            {picked.map(o => <span key={o.value} role="button" tabIndex={0} title="Remove" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); drop(o.value); }}
              onKeyDown={e => { if (e.key === "Enter" || e.key === "Backspace" || e.key === "Delete") { e.stopPropagation(); drop(o.value); } }}
              className="inline-flex cursor-pointer items-center gap-x-1 whitespace-nowrap rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-900 ring-1 ring-blue-500/30 ring-inset dark:bg-blue-400/10 dark:text-blue-400 dark:ring-blue-400/30">{o.label}<RiCloseLine className="size-3" aria-hidden="true" /></span>)}
          </span>
            : <span className={cx("min-w-0 flex-1 truncate", !one?.label && "text-gray-500")}>{one?.label || p.placeholder || "Choose..."}</span>}
          <RiExpandUpDownLine aria-hidden className="size-4 shrink-0 text-gray-400 dark:text-gray-600" />
        </div>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={4} onOpenAutoFocus={e => e.preventDefault()} onInteractOutside={e => { if (box.current?.contains(e.target as Node)) e.preventDefault(); }}
        className="z-[120] w-[var(--radix-popover-trigger-width)] min-w-56 rounded-md! border border-gray-200 bg-white p-1! text-gray-900 shadow-xl shadow-black/[2.5%] dark:border-gray-800 dark:bg-gray-950 dark:text-gray-50">
        <div className="p-1"><input autoFocus value={q} onChange={e => { setQ(e.target.value); setHi(0); }} onKeyDown={key} placeholder="Search..." aria-label="Search"
          className={cx("mb-1 block w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-gray-900 shadow-xs placeholder-gray-400 outline-hidden sm:text-sm dark:border-gray-800 dark:bg-gray-950 dark:text-gray-50 dark:placeholder-gray-500", focusInput)} /></div>
        <div role="listbox" className="max-h-64 overflow-auto">
          {list.length ? list.map((o, i) => <div key={o.value} role="option" aria-selected={!multi && o.value === p.value} onMouseEnter={() => setHi(i)} onClick={() => pick(o)}
            className={cx("flex cursor-pointer select-none items-center justify-between gap-2 rounded-sm px-3 py-2 transition-colors sm:text-sm", i === hi && "bg-gray-100 dark:bg-gray-900", o.disabled && "cursor-default text-gray-400 dark:text-gray-600")}>
            <span className="truncate">{o.label}</span>{(multi ? (p.value as string[]).includes(o.value) : o.value === p.value) && <RiCheckLine className="size-5 shrink-0 text-gray-800 dark:text-gray-200" aria-hidden="true" />}</div>)
            : <p className="px-3 py-2 text-gray-500 sm:text-sm">{s ? "No results" : "No options"}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** the <option> / <optgroup> children of a native select as a flat list */
export function optsOf(children: React.ReactNode): FxOpt[] {
  const out: FxOpt[] = [];
  const text = (n: React.ReactNode): string => n == null || typeof n === "boolean" ? "" : typeof n === "string" || typeof n === "number" ? String(n)
    : Array.isArray(n) ? n.map(text).join("") : React.isValidElement(n) ? text((n.props as { children?: React.ReactNode }).children) : "";
  React.Children.forEach(children, c => {
    if (!React.isValidElement(c)) return;
    const pr = c.props as { value?: unknown; children?: React.ReactNode; disabled?: boolean; hidden?: boolean };
    if (c.type === "optgroup" || c.type === React.Fragment) { out.push(...optsOf(pr.children)); return; }
    if (c.type === "option" && !pr.hidden) out.push({ value: pr.value != null ? String(pr.value) : text(pr.children), label: text(pr.children), disabled: pr.disabled });
  });
  return out;
}
