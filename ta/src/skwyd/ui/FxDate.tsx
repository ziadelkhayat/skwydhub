// The Foodics Console date picker, measured from console.foodics.com (Orders › Business Date):
// a read-only 40px box (calendar icon on the left, value as yyyy-mm-dd or "yyyy-mm-dd - yyyy-mm-dd"),
// a popup with the quick picks on the left and one month on the right (weeks start on Sunday, six rows, 30×27 days at 13px).
// Range: the first click marks the start and a gray band follows the mouse; the second click sets the range and closes.
// Clicking "Dec 2026" shows the twelve months of that year. Today is always dark purple.
import { useState } from "react";
import { MdCalendarToday, MdClose } from "react-icons/md";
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
    <div className={"relative " + (className || "")}>
      <Popover open={open} onOpenChange={openIt}>
        <PopoverTrigger asChild>
          <button type="button" className="relative flex h-10 w-full min-w-[224px] items-center rounded-lg border border-gray-400 bg-white py-2 ps-8 pe-2 text-left text-[14px] leading-5 text-gray-900 outline-none focus:border-gray-600 data-[state=open]:border-gray-600 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-50">
            <MdCalendarToday aria-hidden className="absolute inset-y-0 start-2 my-auto size-5 text-gray-500" />
            <span className={"truncate " + (show ? "" : "text-gray-500")}>{show || placeholder}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={4} className="w-auto overflow-hidden rounded-[6px]! border border-gray-200! p-0! shadow-(--shadow-fx)! dark:border-gray-800!">
          <div className="flex flex-col text-gray-900 sm:flex-row dark:text-gray-50">
            {presets?.length && !months ? (
              <div className="grid grid-cols-3 gap-x-2 border-b border-gray-200 p-3 sm:flex sm:w-[155px] sm:flex-col sm:justify-around sm:gap-x-0 sm:border-e sm:border-b-0 dark:border-gray-800">
                {presets.map(p => <button key={p.label} type="button" onClick={() => done(p.from, p.to)} className="my-1 touch-manipulation rounded-lg border border-gray-200 px-2 py-1 text-center text-[14px] leading-6 pointer-coarse:py-2 hover:bg-gray-100 dark:border-gray-800 dark:hover:bg-gray-900">{p.label}</button>)}
              </div>
            ) : null}
            <div className="w-[min(360px,calc(100vw-2rem))] p-3 sm:w-[212px] pointer-coarse:sm:w-[300px]">
              <div className="flex items-center justify-between pb-2 text-base font-semibold">
                <button type="button" aria-label="Previous" onClick={() => move(-1)} className="px-2 py-[3px] leading-6 pointer-coarse:px-4 pointer-coarse:py-2">&lt;</button>
                {months
                  ? <span className="px-0.5 py-0.5 leading-6">{view.y}</span>
                    : <button type="button" onClick={() => setMonths(true)} className="rounded-[6px] border border-blue-500 p-0.5 leading-6">{MON[view.m]} {view.y}</button>}
                <button type="button" aria-label="Next" onClick={() => move(1)} className="px-2 py-[3px] leading-6 pointer-coarse:px-4 pointer-coarse:py-2">&gt;</button>
              </div>
              {months ? (
                <div className="grid grid-cols-3 gap-y-1 text-[13px]">
                  {MON.map((l, i) => <button key={l} type="button" onClick={() => { setView(v => ({ y: v.y, m: i })); setMonths(false); }}
                    className={"h-[22px] rounded pointer-coarse:h-11 " + (i === view.m ? "bg-blue-500 text-white" : "hover:bg-gray-200 dark:hover:bg-gray-800")}>{l}</button>)}
                </div>
              ) : (
                <table className="date-picker w-full table-fixed border-collapse text-[13px]" role="grid" onMouseLeave={() => setHover("")}>
                  <thead><tr>{WK.map(w => <th key={w} className="px-px pt-px pb-4 text-center text-[14px] font-normal leading-[25px] text-gray-500">{w}</th>)}</tr></thead>
                  <tbody>
                    {Array.from({ length: 6 }, (_, r) => (
                      <tr key={r}>{cells.slice(r * 7, r * 7 + 7).map(c => {
                        const off = !!max && c.d > max, isT = c.d === today, inR = !!lo && c.d >= lo && c.d <= hi;
                        const bg = isT ? "bg-blue-900 text-white rounded" + (c.d === start ? " ring-2 ring-blue-500 ring-inset" : "") : c.d === start ? "bg-gray-300 ring-2 ring-blue-500 ring-inset rounded dark:bg-gray-700" : c.d === hover && start ? "bg-gray-200" : inR ? "bg-gray-300 dark:bg-gray-700" : "hover:bg-gray-200 dark:hover:bg-gray-800";
                        return <td key={c.d} className="p-0">
                          <button type="button" disabled={off} onClick={() => pick(c.d)} onMouseEnter={() => start && setHover(c.d)}
                            className={"h-[27px] w-full touch-manipulation select-none text-center leading-[27px] max-sm:h-10 max-sm:leading-10 max-sm:text-[15px] pointer-coarse:h-10 pointer-coarse:leading-10 " + bg + (c.out || off ? (isT ? "" : " text-gray-400") : "") + (off ? " cursor-default" : " cursor-pointer")}>{c.n}</button>
                        </td>;
                      })}</tr>
                    ))}
                  </tbody>
                </table>
              )}
              {range && start && !months && <p className="mt-2 text-center text-[13px] text-gray-500 sm:hidden pointer-coarse:block dark:text-gray-400">{start} – tap the last day{" "}
                <button type="button" onClick={() => done(start, start)} className="text-blue-600 underline dark:text-blue-500">or just this day</button></p>}
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {from && clearable ? <button type="button" aria-label="Clear dates" onClick={() => onChange("", "")} className="absolute inset-y-0 end-1 my-auto flex size-8 items-center justify-center rounded-full text-gray-500 hover:text-gray-900"><MdClose className="size-4" /></button> : null}
    </div>
  );
}

