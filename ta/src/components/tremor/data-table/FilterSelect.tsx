// The Tremor dashboard template's filter button (dashed until set, "+" turns into "×" to clear), as a standalone
// filter for any page. Picking an option applies it at once (no Apply button).
import { RiAddLine, RiArrowDownSLine, RiCheckLine } from "@remixicon/react";
import * as React from "react"
import { FxPick } from "../FxPick";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";
import { Checkbox } from "../Checkbox";
import { Label } from "../Label";
import { Badge } from "../Badge";
import { Button } from "../Button";
import { Input } from "../Input";
import { selectNativeStyles } from "../SelectNative";
import { cx, focusRing } from "../utils";
import { t as tr } from "@/lib/i18n";

type Opt = { value: string; label: string };

/** a search box for a long list of choices (shown from `min` items): returns the box, the matching items and a "No matches" line */
export function useListSearch<T>(items: T[], text: (x: T) => string, { min = 8, focus = true }: { min?: number; focus?: boolean } = {}) {
  const [q, setQ] = React.useState("");
  const on = items.length >= min, s = q.trim().toLowerCase();
  const shown = on && s ? items.filter(x => text(x).toLowerCase().includes(s)) : items;
  const box = on ? <Input type="search" autoFocus={focus} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
    placeholder={document.documentElement.classList.contains("bo") ? tr("Type something to start searching") : tr("Search…")} aria-label={tr("Search")} className="mb-1.5 in-[.bo]:[&_input]:text-base" /> : null;
  const none = on && s && !shown.length ? <p className="px-2 py-1.5 text-sm text-gray-500 dark:text-gray-400">{tr("No matches")}</p> : null;
  return { box, shown, none, searching: !!(on && s), reset: () => setQ("") };
}

/** several choices kept as one comma-joined string ("a,b"); "" = all */
export const inSel = (sel: string, v: unknown) => !sel || sel.split(",").includes(String(v ?? ""));
export const selList = (sel: string) => (sel ? sel.split(",") : []);

/** local change (Foodics Console look): where filters sit decides how they draw — "pop": a label over a 40px dropdown box (the Filter pop-up),
 *  "bar": the box alone with its "All …" text (beside the page title, like Foodics' "All Branches"); "" = the template's dashed button */
export const FilterBoxed = React.createContext<"" | "pop" | "bar">("");
export function FilterSelect({ title, options, value, onChange, all, required, multiple }: { title: string; options: Opt[]; value: string; onChange: (v: string) => void; all?: string; required?: boolean; multiple?: boolean }) {
  const boxed = React.useContext(FilterBoxed);
  if (boxed && multiple) return <MultiField label={boxed === "pop" ? title : ""} options={options} value={value} onChange={onChange} placeholder={boxed === "bar" ? all || "All " + title + "s" : "Any"} />;
  if (multiple) return <FilterMulti title={title} options={options} value={selList(value)} onChange={l => onChange(l.join(","))} />;
  return <FilterOne title={title} options={options} value={value} onChange={onChange} all={all} required={required} boxed={boxed} />;
}
// one choice (its own component, so the hooks below always run in the same order)
function FilterOne({ title, options, value, onChange, all, required, boxed = "" }: { title: string; options: Opt[]; value: string; onChange: (v: string) => void; all?: string; required?: boolean; boxed?: "" | "pop" | "bar" }) {
  const [open, setOpen] = React.useState(false);
  const cur = options.find(o => o.value === value), f = useListSearch(options, o => o.label);
  const box = <button type="button" className={cx(selectNativeStyles(), "flex items-center gap-2 bg-none text-left", boxed === "bar" && "min-w-44 sm:w-auto")}>
    <span className={cx("flex-1 truncate", cur ? "text-gray-900 dark:text-gray-50" : "text-gray-500 dark:text-gray-400")}>{cur ? cur.label : boxed === "bar" ? all || title : all || "Any"}</span>
    <RiArrowDownSLine className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /></button>;
  return (
    <Popover open={open} onOpenChange={o => { setOpen(o); if (!o) f.reset(); }}>
      {boxed === "pop" && <Label className="-mb-2.5 block font-medium">{title}</Label>}
      <PopoverTrigger asChild>
        {boxed ? box : <button type="button" className={cx("flex w-full items-center gap-x-1.5 whitespace-nowrap rounded-md border border-gray-300 px-2 py-1.5 font-medium text-gray-600 hover:bg-gray-50 sm:w-fit sm:text-xs dark:border-gray-700 dark:text-gray-400 hover:dark:bg-gray-900", cur ? "" : "border-dashed", focusRing)}>
          <span aria-hidden="true" onClick={e => { if (cur && !required) { e.stopPropagation(); e.preventDefault(); onChange(""); } }}>
            <RiAddLine className={cx("-ms-px size-5 shrink-0 transition sm:size-4", cur && !required && "rotate-45 hover:text-red-500")} aria-hidden="true" />
          </span>
          <span className={cur ? "" : "w-full text-start sm:w-fit"}>{title}</span>
          {cur && <><span className="h-4 w-px bg-gray-300 dark:bg-gray-700" aria-hidden="true" /><span className="max-w-40 truncate font-semibold text-blue-600 dark:text-blue-500">{cur.label}</span></>}
          <RiArrowDownSLine className="size-5 shrink-0 text-gray-500 dark:text-gray-400 sm:size-4" aria-hidden="true" />
        </button>}
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={7} className="z-[110] w-56 p-2">
        <Label className="block px-2 pb-1 pt-1 text-xs font-medium text-gray-500 dark:text-gray-400">{tr("Filter by {x}", { x: title })}</Label>
        {f.box}{f.none}
        <ul role="listbox" className="max-h-64 overflow-y-auto">
          {(required || f.searching ? f.shown : [{ value: "", label: all || tr("All") }, ...f.shown]).map(o => (
            <li key={o.value || "_all"}>
              <button type="button" role="option" aria-selected={o.value === value} onClick={() => { onChange(o.value); setOpen(false); }}
                className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-start text-sm text-gray-900 hover:bg-gray-100 dark:text-gray-50 hover:dark:bg-gray-900">
                <span className="truncate">{o.label}</span>{o.value === value && <RiCheckLine className="size-4 shrink-0 text-blue-600" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** the same filter button with several choices (checkboxes), applied as they are ticked */
export function FilterMulti({ title, options, value, onChange }: { title: string; options: Opt[]; value: string[]; onChange: (v: string[]) => void }) {
  const labels = options.filter(o => value.includes(o.value)).map(o => o.label), f = useListSearch(options, o => o.label);
  return (
    <Popover onOpenChange={o => { if (!o) f.reset(); }}>
      <PopoverTrigger asChild>
        <button type="button" className={cx("flex w-full items-center gap-x-1.5 whitespace-nowrap rounded-md border border-gray-300 px-2 py-1.5 font-medium text-gray-600 hover:bg-gray-50 sm:w-fit sm:text-xs dark:border-gray-700 dark:text-gray-400 hover:dark:bg-gray-900", labels.length ? "" : "border-dashed", focusRing)}>
          <span aria-hidden="true" onClick={e => { if (labels.length) { e.stopPropagation(); e.preventDefault(); onChange([]); } }}>
            <RiAddLine className={cx("-ms-px size-5 shrink-0 transition sm:size-4", labels.length && "rotate-45 hover:text-red-500")} aria-hidden="true" />
          </span>
          <span>{title}</span>
          {labels.length > 0 && <><span className="h-4 w-px bg-gray-300 dark:bg-gray-700" aria-hidden="true" /><span className="max-w-40 truncate font-semibold text-blue-600 dark:text-blue-500">{labels.length < 3 ? labels.join(", ") : labels[0] + " and " + (labels.length - 1) + " more"}</span></>}
          <RiArrowDownSLine className="size-5 shrink-0 text-gray-500 dark:text-gray-400 sm:size-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={7} className="z-[110] w-56">
        <Label className="text-sm font-medium">{tr("Filter by {x}", { x: title })}</Label>
        <div className="mt-2">{f.box}{f.none}</div>
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {f.shown.map(o => (
            <div key={o.value} className="flex items-center gap-2">
              <Checkbox id={"f-" + title + o.value} checked={value.includes(o.value)} onCheckedChange={c => onChange(c ? [...value, o.value] : value.filter(x => x !== o.value))} />
              <Label htmlFor={"f-" + title + o.value} className="text-sm">{o.label}</Label>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** a dropdown field with several choices (checkboxes) for filter panels; value is comma-joined, "" = any */
export function MultiField({ label, options, value, onChange, placeholder = tr("Any") }: { label: string; options: Opt[]; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const sel = selList(value), labels = options.filter(o => sel.includes(o.value)).map(o => o.label);
  const id = React.useId(), f = useListSearch(options, o => o.label);
  // back office: the Foodics dropdown (chips in the box, search, picked ones leave the list)
  if (document.documentElement.classList.contains("bo")) return (
    <div className="space-y-1">
      {label && <Label className="text-[14px] leading-6 font-normal">{label}</Label>}
      <FxPick multiple placeholder={placeholder} value={sel} onChange={v => onChange(v.join(","))} options={options.map(o => ({ value: o.value, label: o.label }))} />
    </div>);
  return (
    <div className="space-y-1.5">
      {label && <Label className="font-medium">{label}</Label>}
      <Popover onOpenChange={o => { if (!o) f.reset(); }}>
        <PopoverTrigger asChild>
          <button type="button" className={cx(selectNativeStyles(), "flex items-center gap-2 bg-none text-start")}>
            <span className={cx("flex-1 truncate", labels.length ? "text-gray-900 dark:text-gray-50" : "text-gray-500 dark:text-gray-400")}>{labels.length ? labels.join(", ") : placeholder}</span>
            {labels.length > 1 && <Badge>{labels.length}</Badge>}
            <RiArrowDownSLine className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} className="z-[110] w-[var(--radix-popover-trigger-width)] min-w-48 p-2">
          {f.box}{f.none}
          <div className="max-h-60 space-y-0.5 overflow-y-auto">
            {f.shown.map(o => (
              <label key={o.value} htmlFor={id + o.value} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-gray-900 hover:bg-gray-100 in-[.bo]:py-2 in-[.bo]:text-base dark:text-gray-50 dark:hover:bg-gray-900">
                <Checkbox id={id + o.value} checked={sel.includes(o.value)} onCheckedChange={c => onChange((c ? [...sel, o.value] : sel.filter(x => x !== o.value)).join(","))} />{o.label}
              </label>
            ))}
          </div>
          {sel.length > 0 && <Button variant="ghost" onClick={() => onChange("")} className="mt-1 w-full">{tr("Clear")}</Button>}
        </PopoverContent>
      </Popover>
    </div>
  );
}
