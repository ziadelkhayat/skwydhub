// Business periods for the summary: a day, a week (Monday to Sunday) or a month.
import { addDays, addMonths, endOfMonth, format, startOfMonth } from "date-fns";

export type Unit = "day" | "week" | "month";
const monday = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); };
/** the first and last day of the period that holds d */
export function periodOf(unit: Unit, d: Date): [Date, Date] {
  if (unit === "week") { const m = monday(d); return [m, addDays(m, 6)]; }
  if (unit === "month") return [startOfMonth(d), endOfMonth(d)];
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return [x, x];
}
/** the same period moved n steps (days, weeks or months) */
export const shift = (unit: Unit, d: Date, n: number) => unit === "month" ? addMonths(startOfMonth(d), n) : addDays(d, n * (unit === "week" ? 7 : 1));
export function periodLabel(unit: Unit, d: Date) {
  const [a, b] = periodOf(unit, d);
  if (unit === "day") return format(a, "EEE d MMM yyyy");
  if (unit === "month") return format(a, "MMMM yyyy");
  return a.getMonth() === b.getMonth() ? `${format(a, "d")}–${format(b, "d MMM yyyy")}` : `${format(a, "d MMM")} – ${format(b, "d MMM yyyy")}`;
}

