import { Button } from "@/components/tremor/Button";
// Tremor Date Picker / Date Range Picker: shows yyyy-mm-dd in the back office (Foodics), dd-mm-yyyy elsewhere; keeps yyyy-mm-dd as the value
import { MdClose } from "react-icons/md";
import { DatePicker, DateRangePicker } from "@/components/tremor/DatePicker";
import { useCol, type Row } from "@/lib/db";
import { bizToday, cutOf, fxPresets, iso } from "./date-lib";
import { FxDate } from "./FxDate";
import { arPage, t as tr } from "@/lib/i18n";
import { ar } from "date-fns/locale";

const BO = () => document.documentElement.classList.contains("bo");   // back office: the Foodics Console date picker

const toDate = (v: string) => v ? new Date(v + "T12:00:00") : undefined;

export function DateInput({ value, onChange, placeholder = BO() ? "yyyy-mm-dd" : "dd-mm-yyyy", max }: { value: string; onChange: (v: string) => void; placeholder?: string; /** last day that can be picked */ max?: string }) {
  const t = useBizToday();
  if (BO()) return <FxDate from={value} onChange={v => onChange(v)} placeholder={placeholder} today={iso(t)} max={max} className="w-full" />;
  return <DatePicker value={toDate(value)} onChange={d => onChange(d ? iso(d) : "")} placeholder={placeholder} enableYearNavigation align="start" className="w-full" locale={arPage() ? ar : undefined} />;
}

/** the company's business date today (its day end and time zone) */
function useBizToday() { const co: Partial<Row> = (useCol("settings") || []).find((x: Row) => x.id === "company") || {}; return bizToday(cutOf(co.dayEnd), co.timeZone); }

/** business-date quick picks: Today, Yesterday, This Week, Last Week, This Month, Last Month */
function datePresets(today: Date) {
  const noon = (o = 0) => { const d = new Date(today); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + o); return d; };
  const t = noon(), mon = noon(-((t.getDay() + 6) % 7)), m1 = new Date(t.getFullYear(), t.getMonth(), 1, 12);
  return [
    { label: tr("Today"), dateRange: { from: t, to: t } },
    { label: tr("Yesterday"), dateRange: { from: noon(-1), to: noon(-1) } },
    { label: tr("This Week"), dateRange: { from: mon, to: t } },
    { label: tr("Last Week"), dateRange: { from: new Date(+mon - 7 * 86400000), to: new Date(+mon - 86400000) } },
    { label: tr("This Month"), dateRange: { from: m1, to: t } },
    { label: tr("Last Month"), dateRange: { from: new Date(t.getFullYear(), t.getMonth() - 1, 1, 12), to: new Date(t.getFullYear(), t.getMonth(), 0, 12) } },
  ];
}

/** a business-date range (from – to), dd-mm-yyyy, empty = all dates */
export function RangeInput({ from, to, onChange, clearable = true, today, noFuture = false }: { from: string; to: string; onChange: (from: string, to: string) => void; clearable?: boolean;
  /** today's business date for the quick picks (default: the company's) */ today?: Date; /** days after today can't be picked */ noFuture?: boolean }) {
  const co = useBizToday(), t = today || co;
  if (BO()) return <FxDate range from={from} to={to} onChange={onChange} clearable={clearable} placeholder={tr("Business Date")} presets={fxPresets(iso(t))} today={iso(t)} max={noFuture ? iso(t) : undefined} />;
  return (
    <div className="relative">
      <DateRangePicker value={from ? { from: toDate(from), to: toDate(to || from) } : undefined} onChange={r => r?.from ? onChange(iso(r.from), iso(r.to || r.from)) : onChange("", "")}
        placeholder={tr("Business Date")} presets={datePresets(t)} toDate={noFuture ? t : undefined} enableYearNavigation showRange={false} align="start" className="w-full" locale={arPage() ? ar : undefined} />
      {from && clearable && <Button variant="ghost" aria-label={tr("Clear dates")} onClick={() => onChange("", "")} className="absolute end-1.5 top-1/2 -translate-y-1/2 p-0.5"><MdClose className="size-4" /></Button>}
    </div>
  );
}
