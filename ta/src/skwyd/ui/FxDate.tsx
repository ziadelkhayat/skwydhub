// The Foodics Console date picker, measured from console.foodics.com (Orders › Business Date):
// a read-only 40px box (calendar icon on the left, value as yyyy-mm-dd or "yyyy-mm-dd - yyyy-mm-dd"),
// a popup with the quick picks on the left and one month on the right (weeks start on Sunday, six rows, 32px days at 14px).
// Range: the first click marks the start and a gray band follows the mouse; the second click sets the range and closes.
// Clicking "Dec 2026" shows the twelve months of that year.
// Look (Foodics purple): the chosen day, or the first and last day of a range, filled #440099 with white text,
// the days between on a light purple band, today outlined; the quick pick that matches the dates is marked.
import { RiArrowLeftSLine, RiArrowRightSLine, RiCalendarLine, RiCloseLine } from "@remixicon/react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { iso } from "./date-lib";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WK = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
import type { Preset } from "./date-lib";

type Props = {
  range?: boolean; from: string; to?: string; onChange: (from: string, to: string) => void;
  placeholder?: string; presets?: Preset[]; today: string; max?: string; clearable?: boolean; className?: string;
};

export function FxDate({ range = false, from, to = "", onChange, placeholder = "yyyy-mm-dd", presets, today, max, clearable = true, className }: Props) {
  const [open, setOpen] = useState(false);
  const base = from || today;
  const [view, setView] = useState({ y: +base.slice(0, 4), m: +base.slice(5, 7) - 1 });
  const [months, setMonths] = useState(false);
  const [start, setStart] = useState("");          // range: the first click, waiting for the second
  const [hover, setHover] = useState("");
  const show = from ? (range ? `${from} - ${to || from}` : from) : "";

  const openIt = (o: boolean) => {
    if (o) { const b = from || today; setView({ y: +b.slice(0, 4), m: +b.slice(5, 7) - 1 }); setMonths(false); setStart(""); setHover(""); }
    setOpen(o);
  };
  const done = (a: string, b: string) => { onChange(a, b); setOpen(false); setStart(""); };
  const pick = (d: string) => {
    if (max && d > max) return;
    if (!range) return done(d, d);
    if (!start) { setStart(d); return; }
    done(start < d ? start : d, start < d ? d : start);
  };

  // six weeks from the Sunday on or before the 1st
  const first = new Date(view.y, view.m, 1, 12), lead = first.getDay();
  const cells = Array.from({ length: 42 }, (_, i) => { const dt = new Date(view.y, view.m, 1 - lead + i, 12); return { d: iso(dt), n: dt.getDate(), out: dt.getMonth() !== view.m }; });
  const [lo, hi] = start ? [start < (hover || start) ? start : hover, start < (hover || start) ? (hover || start) : start] : [from, to || from];
  const move = (k: number) => setView(v => months ? { y: v.y + k, m: v.m } : { y: v.y + Math.floor((v.m + k) / 12), m: (v.m + k + 12) % 12 });

  return (
    <div className={"relative shrink-0 " + (className || (range ? "w-[248px] max-w-full" : "w-[224px] max-w-full"))}>
      <Popover open={open} onOpenChange={openIt}>
        <PopoverTrigger asChild>
          <button type="button" className={"relative flex h-10 w-full items-center rounded-lg border border-gray-400 bg-white py-2 ps-8 text-left text-[14px] leading-5 transition-colors hover:border-gray-500 " + (from && clearable ? "pe-8" : "pe-2") + " text-gray-900 outline-none focus:border-gray-600 data-[state=open]:border-gray-600 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-50"}>
            <RiCalendarLine aria-hidden className="absolute inset-y-0 start-2 my-auto size-5 text-gray-500" />
            <span className={"truncate " + (show ? "" : "text-gray-400")}>{show || placeholder}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={4} className="w-auto overflow-hidden rounded-[6px]! border border-gray-200! p-0! shadow-(--shadow-fx)! dark:border-gray-800!">
          <div className="flex text-gray-900 dark:text-gray-50">
            {presets?.length && !months ? (
              <div className="flex w-[112px] shrink-0 flex-col justify-around sm:w-[155px] border-e border-gray-200 p-3 dark:border-gray-800">
                {presets.map(p => { const on = p.from === from && p.to === (to || from);
                  return <button key={p.label} type="button" aria-pressed={on} onClick={() => done(p.from, p.to)} className={"my-1 touch-manipulation whitespace-nowrap rounded-lg border px-1 py-1 text-center text-[13px] leading-6 transition-colors sm:px-2 sm:text-[14px] " + (on ? "border-blue-600 bg-blue-50 font-semibold text-blue-600 dark:bg-blue-950 dark:text-blue-300" : "border-gray-200 hover:bg-gray-100 dark:border-gray-800 dark:hover:bg-gray-900")}>{p.label}</button>; })}
              </div>
            ) : null}
            <div className="w-[240px] p-3 sm:w-[248px]">
              <div className="flex items-center justify-between pb-2 text-[15px] font-semibold">
                <button type="button" aria-label={months ? "Previous year" : "Previous month"} onClick={() => move(-1)} className="flex size-8 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"><RiArrowLeftSLine className="size-6" /></button>
                {months
                  ? <span className="px-2 leading-8">{view.y}</span>
                  : <button type="button" onClick={() => setMonths(true)} className="rounded-md px-2 leading-8 transition-colors hover:bg-gray-100 dark:hover:bg-gray-800">{MON[view.m]} {view.y}</button>}
                <button type="button" aria-label={months ? "Next year" : "Next month"} onClick={() => move(1)} className="flex size-8 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"><RiArrowRightSLine className="size-6" /></button>
              </div>
              {months ? (
                <div className="grid grid-cols-3 gap-1 text-[14px]">
                  {MON.map((l, i) => <button key={l} type="button" onClick={() => { setView(v => ({ y: v.y, m: i })); setMonths(false); }}
                    className={"h-10 rounded-md transition-colors " + (i === view.m ? "bg-blue-600 font-semibold text-white" : "hover:bg-gray-100 dark:hover:bg-gray-800")}>{l}</button>)}
                </div>
              ) : (
                <table className="date-picker w-full table-fixed border-collapse text-[14px]" role="grid" onMouseLeave={() => setHover("")}>
                  <thead><tr>{WK.map(w => <th key={w} className="px-px pb-1 text-center text-[13px] font-normal leading-6 text-gray-500">{w}</th>)}</tr></thead>
                  <tbody>
                    {Array.from({ length: 6 }, (_, r) => (
                      <tr key={r}>{cells.slice(r * 7, r * 7 + 7).map(c => {
                        const off = !!max && c.d > max, isT = c.d === today, inR = !!lo && c.d >= lo && c.d <= hi, end = !!lo && (c.d === lo || c.d === hi);
                        const wait = c.d === start;   // range: the first day is picked, waiting for the second
                        const band = inR && lo !== hi ? (c.d === lo ? " rounded-s-md" : c.d === hi ? " rounded-e-md" : "") + " bg-blue-50 dark:bg-blue-950" : "";
                        const dot = end || wait ? "bg-blue-600 font-semibold text-white" + (wait ? " pointer-coarse:ring-2 pointer-coarse:ring-blue-300" : "")
                          : c.d === hover && start ? "bg-gray-200 dark:bg-gray-700"
                          : (isT ? "font-semibold text-blue-600 ring-1 ring-blue-500 ring-inset dark:text-blue-300 " : "") + (off ? "" : "hover:bg-gray-100 dark:hover:bg-gray-800");
                        return <td key={c.d} className={"p-0" + band}>
                          <button type="button" disabled={off} aria-pressed={end} aria-label={c.d} onClick={() => pick(c.d)} onMouseEnter={() => start && setHover(c.d)}
                            className={"h-8 w-full touch-manipulation select-none rounded-md text-center leading-8 transition-colors " + dot + ((c.out || off) && !end && !wait ? " text-gray-400 dark:text-gray-600" : "") + (off ? " cursor-default" : " cursor-pointer")}>{c.n}</button>
                        </td>;
                      })}</tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {from && clearable ? <button type="button" aria-label="Clear dates" onClick={() => onChange("", "")} className="absolute inset-y-0 end-1 my-auto flex size-8 items-center justify-center rounded-full text-gray-500 hover:text-gray-900"><RiCloseLine className="size-4" /></button> : null}
    </div>
  );
}

