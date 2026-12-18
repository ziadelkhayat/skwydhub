// PeriodPick: one business day, week (Monday to Sunday) or month, with ← → arrows and a calendar that highlights the whole period.
// Tapping any day picks its day, week or month at once.
import { useState } from "react";
import { periodLabel, periodOf, shift, type Unit } from "./period-lib";
import { RiArrowLeftSLine, RiArrowRightSLine, RiCalendar2Line } from "@remixicon/react";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Calendar } from "@/portal/dashboard/src/components/Calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/portal/dashboard/src/components/Popover";

export function PeriodPick({ unit, value, onChange, max, label }: { unit: Unit; value: Date; onChange: (d: Date) => void; max: Date; label?: string }) {
  const [open, setOpen] = useState(false), [month, setMonth] = useState<Date>(value);
  const [a, b] = periodOf(unit, value), atEnd = periodOf(unit, max)[0] <= a;
  return (
    <div className="flex items-center gap-1">
      <Button variant="secondary" aria-label={`${label || ""} previous ${unit}`.trim()} className="p-2" onClick={() => onChange(shift(unit, value, -1))}><RiArrowLeftSLine className="size-4" aria-hidden="true" /></Button>
      <Popover open={open} onOpenChange={o => { setOpen(o); if (o) setMonth(a); }}>
        <PopoverTrigger asChild>
          <Button variant="secondary" className="min-w-0 flex-1 justify-start gap-2 font-normal sm:w-60 sm:flex-none" aria-label={label}>
            <RiCalendar2Line className="size-4 shrink-0 text-gray-400" aria-hidden="true" /><span className="truncate">{periodLabel(unit, value)}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="p-0">
          <Calendar mode="range" selected={{ from: a, to: b }} month={month} onMonthChange={setMonth} weekStartsOn={1} disabled={{ after: max }}
            onSelect={(_r: unknown, day: Date) => { if (!day) return; onChange(day); setOpen(false); }} />
        </PopoverContent>
      </Popover>
      <Button variant="secondary" aria-label={`${label || ""} next ${unit}`.trim()} className="p-2" disabled={atEnd} onClick={() => onChange(shift(unit, value, 1))}><RiArrowRightSLine className="size-4" aria-hidden="true" /></Button>
    </div>);
}
