// Country flags: the flag image beside a country name or a dialing code (+961), wherever one is picked or shown
import { useMemo, useState, type ReactNode } from "react";
import { RiArrowDownSLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { cx } from "@/components/tremor/utils";
import { WORLD } from "./world";
import { isoOf, isoOfDial } from "./flags-lib";
import { ltr, t as tr } from "@/lib/i18n";

/** a small flag picture (20×15); nothing when the country isn't known */
function Flag({ iso, className }: { iso: string; className?: string }) {
  if (!iso) return null;
  const k = iso.toLowerCase();
  const dir = import.meta.env.BASE_URL + "flags/";   // bundled with the apps (public/flags), no outside site
  return <img src={`${dir}w40/${k}.png`} srcSet={`${dir}w80/${k}.png 2x`} alt="" width={20} height={15} loading="lazy"
    onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
    className={"inline-block h-[15px] w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 " + (className || "")} />;
}
/** a dropdown (country or dialing code) with the picked one's flag drawn inside it, on the left */
export function FlagPick({ iso, className, children }: { iso: string; className?: string; children: ReactNode }) {
  return <span className={"relative block " + (className || "") + (iso ? " [&>select]:!ps-10 [&>[role=combobox]]:!ps-10" : "")}>
    {iso ? <Flag iso={iso} className="pointer-events-none absolute start-3 top-1/2 z-10 -translate-y-1/2" /> : null}{children}</span>;
}

/** a dialing-code picker whose list shows every country with its flag (the usual ones first, then all the others A–Z), with a search box;
 *  put it right after a form label and the label sits inside the box like the other fields */
export function DialPick({ value, onChange, top = [], disabled, className, short }: { value: string; onChange: (dial: string) => void; top?: [string, string][]; disabled?: boolean; className?: string; short?: boolean }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [name, setName] = useState("");
  const rows = useMemo(() => { const seen = new Set<string>(), out: { dial: string; name: string; iso: string }[] = [];
    const add = (dial: string, nm: string, iso: string) => { const k = dial + "|" + nm; if (!dial || seen.has(k)) return; seen.add(k); out.push({ dial, name: nm, iso }); };
    top.forEach(([d, nm]) => add(d, nm, isoOfDial(d))); [...WORLD].sort((a, b) => a[0].localeCompare(b[0])).forEach(r => add(r[1], r[0], isoOf(r[0]))); return out; }, [top]);
  const cur = rows.find(r => r.dial === value && (!name || r.name === name)) || rows.find(r => r.dial === value);
  const l = q.trim().toLowerCase(), shown = l ? rows.filter(r => r.name.toLowerCase().includes(l) || r.dial.includes(l.replace(/^(?!\+)/, "+")) || r.dial.includes(l)) : rows;
  return <Popover open={open} onOpenChange={o => { setOpen(o); setQ(""); }}>
    <PopoverTrigger asChild><Button type="button" variant="secondary" disabled={disabled} className={cx("h-9 w-full justify-start gap-2 px-3 text-left font-normal", className)}>
      {cur ? <Flag iso={cur.iso} /> : null}<span className="min-w-0 flex-1 truncate">{cur ? ltr(cur.dial) + (short ? "" : " " + cur.name) : value || tr("Choose…")}</span>
      <RiArrowDownSLine className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /></Button></PopoverTrigger>
    <PopoverContent align="start" aria-label={tr("Country code")} className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
      <div className="border-b border-gray-200 p-2 dark:border-gray-800"><Input type="search" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={tr("Search country or code")} aria-label={tr("Search country or code")} /></div>
      <div className="max-h-72 overflow-y-auto py-1">{shown.map(r => { const on = !!cur && cur.dial === r.dial && cur.name === r.name;
        return <Button key={r.dial + r.name} type="button" variant="ghost" onClick={() => { setName(r.name); onChange(r.dial); setOpen(false); }}
          className={cx("w-full justify-start gap-2.5 rounded-none px-3 py-2 text-left font-normal", on && "bg-blue-50 font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-400")}>
          <Flag iso={r.iso} /><span className="w-12 shrink-0 tabular-nums">{ltr(r.dial)}</span><span className="min-w-0 truncate">{r.name}</span></Button>; })}
        {!shown.length ? <p className="px-3 py-3 text-sm text-gray-500 dark:text-gray-400">{tr("No country found")}</p> : null}</div>
    </PopoverContent></Popover>;
}
