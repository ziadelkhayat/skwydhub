import { MdKeyboardArrowDown } from "react-icons/md";
import { Label } from "@/components/tremor/Label";
import { Input as TInput } from "@/components/tremor/Input";
import { Checkbox } from "@/components/tremor/Checkbox";
// An "Add …" box with search inside and ticks for several at once (Add Ingredient, Add Modifier).
import { Button } from "@/components/tremor/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { cx } from "@/components/tremor/utils";
import { useState } from "react";
import { FxPick } from "@/components/tremor/FxPick";
import { FxModal } from "./FxModal";
import { t as tr } from "@/lib/i18n";

export function PickMany(p: { label: string; opts: { id: string; name: string; sub?: string }[]; onAdd: (ids: string[]) => void; className?: string }) {
  // back office: Foodics' outlined "Add …" button opening a pop-up with the chip dropdown, then Save
  return document.documentElement.classList.contains("bo") ? <FxAdd {...p} /> : <PickList {...p} />;
}
const title = (l: string) => l.replace(/\b\w/g, c => c.toUpperCase());
function FxAdd({ label, opts, onAdd }: { label: string; opts: { id: string; name: string; sub?: string }[]; onAdd: (ids: string[]) => void }) {
  const [open, setOpen] = useState(false), [v, setV] = useState<string[]>([]);
  const close = () => { setOpen(false); setV([]); };
  return <>
    <Button type="button" variant="secondary" onClick={() => setOpen(true)}>{title(label)}</Button>
    {open && <FxModal title={title(label)} onClose={close} onSave={() => { if (v.length) onAdd(v); close(); }}>
      <div className="space-y-1"><Label className="text-[14px] leading-6 font-normal">{title(label.replace(/^add\s+/i, ""))}</Label>
        <FxPick multiple placeholder="Choose..." value={v} onChange={setV} options={opts.map(o => ({ value: o.id, label: o.name + (o.sub ? ` (${o.sub})` : "") }))} /></div>
    </FxModal>}
  </>;
}

function PickList({ label, opts, onAdd, className }: { label: string; opts: { id: string; name: string; sub?: string }[]; onAdd: (ids: string[]) => void; className?: string }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [on, setOn] = useState<string[]>([]);
  const s = q.trim().toLowerCase(), list = opts.filter(o => !s || (o.name + " " + (o.sub || "")).toLowerCase().includes(s));
  const set = (v: boolean) => { setOpen(v); if (!v) { setQ(""); setOn([]); } };
  const tick = (id: string) => setOn(o => o.includes(id) ? o.filter(x => x !== id) : [...o, id]);
  const add = () => { if (on.length) onAdd(on); set(false); };
  return (
    <Popover open={open} onOpenChange={set}>
      <PopoverTrigger asChild><Button type="button" variant="secondary" aria-label={label} className={cx("w-48 justify-between gap-2 px-3 text-start font-normal sm:w-56", className)}>
        <span className="truncate text-gray-500 dark:text-gray-400">{label}…</span><MdKeyboardArrowDown className="size-4 shrink-0 text-gray-500 dark:text-gray-400" />
      </Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b border-gray-200 p-2 dark:border-gray-800">
          <TInput type="search" autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && list.length === 1 && !on.length) { onAdd([list[0].id]); set(false); } }}
            placeholder={tr("Search…")} aria-label={tr("Search")} />
        </div>
        <div className="custom-scrollbar max-h-72 overflow-y-auto p-1">
          {list.length ? list.map(o => { const sel = on.includes(o.id); return (
            <Label key={o.id} className={cx("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-900", sel && "bg-blue-50 dark:bg-blue-500/10")}>
              <Checkbox checked={sel} onCheckedChange={() => tick(o.id)} />
              <span className="flex-1 text-gray-900 dark:text-gray-50">{o.name}{o.sub ? <span className="text-gray-500 dark:text-gray-400"> ({o.sub})</span> : null}</span>
            </Label>); }) : <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">{tr(opts.length ? "Nothing matches." : "Nothing left to add.")}</p>}
        </div>
        <div className="flex items-center gap-2 border-t border-gray-200 p-2 dark:border-gray-800">
          <span className="flex-1 ps-1 text-sm text-gray-500 dark:text-gray-400">{on.length ? tr("{n} selected", { n: on.length }) : tr("Tick one or more")}</span>
          <Button type="button" variant="secondary" onClick={() => set(false)} className="gap-1.5 px-2.5 py-1.5">{tr(document.documentElement.classList.contains("bo") ? "Close" : "Cancel")}</Button>
          <Button type="button" disabled={!on.length} onClick={add} className="gap-1.5 px-2.5 py-1.5">{tr("Add")}{on.length ? ` (${on.length})` : ""}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
