// The list filters applied to rows already loaded (kept out of ListFilters.tsx so that file only exports components).
import { selList } from "@/components/tremor/data-table/FilterSelect";
import type { FDef, FVals } from "./ListFilters";

export function applyF<R>(rows: R[], defs: FDef<R>[], F: FVals) {
  const on = defs.filter(d => String(F[d.k] || "").trim());
  if (!on.length) return rows;
  return rows.filter(r => on.every(d => {
    const v = String(F[d.k]).trim(), x = d.get(r);
    if (d.t === "multi") { const sel = selList(v), xs = Array.isArray(x) ? x.map(String) : [String((x as string | number | boolean | null | undefined) ?? "")]; return xs.some(y => sel.includes(y)); }
    if (d.t === "date") return !!x && String(x as string | number | boolean | null | undefined).slice(0, 10) >= v;
    return String((x as string | number | boolean | null | undefined) ?? "").toLowerCase().includes(v.toLowerCase());
  }));
}
