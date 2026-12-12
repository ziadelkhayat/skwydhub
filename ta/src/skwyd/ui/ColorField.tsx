// The tile colour of a discount, charge or order tag: shown as a light faint tint of it on the tile in the POS and the Call Center
import { cx } from "@/components/tremor/utils";

const TILE_COLORS = ["#185FA5", "#2563EB", "#0284C7", "#0D9488", "#16A34A", "#65A30D", "#D97706", "#EA580C", "#DC2626", "#DB2777", "#475569", "#92400E"];

export function ColorField({ value, onChange }: { value?: string | null; onChange: (v: string) => void }) {
  const cur = value || "";
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <button type="button" onClick={() => onChange("")} aria-pressed={!cur} aria-label="No colour"
        className={cx("flex size-9 items-center justify-center rounded-full border-2 border-dashed border-gray-300 text-xs text-gray-500 dark:border-gray-700", !cur && "ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-950")}>—</button>
      {TILE_COLORS.map(c => <button key={c} type="button" onClick={() => onChange(c)} aria-pressed={cur === c} aria-label={"Colour " + c}
        className={cx("size-9 rounded-full", cur === c && "ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-gray-950")} style={{ background: c + "1f", boxShadow: `inset 0 0 0 2px ${c}55` }} />)}
    </div>);
}

// the chosen tile colour in a list or details: a dot, or "Default" when none was picked
export function Swatch({ value }: { value?: string | null }) {
  return value ? <span className="inline-flex items-center gap-2"><span className="size-5 shrink-0 rounded-full" style={{ background: value + "1f", boxShadow: `inset 0 0 0 2px ${value}55` }} /></span>
    : <span className="text-gray-400">Default</span>;
}
