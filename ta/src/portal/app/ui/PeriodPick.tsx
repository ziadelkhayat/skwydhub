// PeriodPick: one business day (from a calendar), week (Monday to Sunday) or month (from a list), picked at once.
import { useState } from "react";
import { periodLabel, periodOf, shift, type Unit } from "./period-lib";
import { RiCalendar2Line } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Calendar } from "@/portal/dashboard/src/components/Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/portal/dashboard/src/components/Popover";

export function PeriodPick({ unit, value, onChange, max, label }: { unit: Unit; value: Date; onChange: (d: Date) => void; max: Date; label?: string }) {
  const [open, setOpen] = useState(false), [month, setMonth] = useState<Date>(value);
  const [a] = periodOf(unit, value);
  // weeks and months are picked from a list (newest first); days from a calendar
  const list = unit === "day" ? [] : Array.from({ length: unit === "week" ? 52 : 24 }, (_, i) => shift(unit, periodOf(unit, max)[0], -i));
  return (
    <Popover open={open} onOpenChange={o => { setOpen(o); if (o) setMonth(a); }}>
      <PopoverTrigger asChild>
        <Button variant="secondary" className="w-full justify-start gap-2 font-normal sm:w-60" aria-label={label}>
          <RiCalendar2Line className="size-4 shrink-0 text-gray-400" aria-hidden="true" /><span className="truncate">{periodLabel(unit, value)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="p-0">
        {unit === "day" ? <Calendar mode="single" selected={a} month={month} onMonthChange={setMonth} weekStartsOn={1} disabled={{ after: max }}
            onSelect={(d?: Date) => { if (!d) return; onChange(d); setOpen(false); }} />
          : <ul className="max-h-80 w-64 overflow-y-auto p-1" role="listbox" aria-label={label}>{list.map(d => { const on = periodOf(unit, d)[0].getTime() === a.getTime(); return (
            <li key={d.getTime()} role="option" aria-selected={on}><button type="button" onClick={() => { onChange(d); setOpen(false); }}
              className={"w-full rounded px-3 py-2 text-left text-sm " + (on ? "bg-blue-50 font-medium text-blue-700 dark:bg-blue-500/10 dark:text-blue-400" : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900")}>{periodLabel(unit, d)}</button></li>); })}</ul>}
      </PopoverContent>
    </Popover>);
}
