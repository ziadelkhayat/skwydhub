// Helpers shared by the list pages (kept out of CrudPage.tsx so that file only exports components).
import { useCol, type Row } from "@/lib/db";
import type { S } from "./CrudPage";

export const live = (r: Row) => !r.deleted;

/** load several collections at once (each stays live) */
export function useS(names: string[]): S | null {
  const out: S = {}; let ready = true;
  for (const n of names) { const rows = useCol(n); if (!rows) ready = false; out[n] = rows || []; } // eslint-disable-line react-hooks/rules-of-hooks
  return ready ? out : null;
}

/** CSV text to rows (quotes, commas and new lines inside quotes) */
export function parseCsv(t: string): string[][] {
  const out: string[][] = []; let row: string[] = [], cur = "", q = false; t = t.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some(x => x.trim())) out.push(row); row = []; }
    else cur += c; }
  row.push(cur); if (row.some(x => x.trim())) out.push(row); return out;
}
