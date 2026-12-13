// Inventory report helpers: unit costs and what kind of stock move a history line is (kept out of InvReports.tsx so it only exports components).
import type { Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
/** every row of a database function that returns a list: Supabase sends at most 1,000 rows a request, so it's read 1,000 at a time
 *  (up to 50,000; `more` says there were more). The function must sort its rows the same way every time. */
export async function rpcAll(fn: string, args?: Record<string, unknown>): Promise<{ data: any[]; error: { message: string } | null; more: boolean }> {
  const out: any[] = [];
  for (let p = 0; p < 50; p++) {
    const { data, error } = await sb.rpc(fn, args).range(p * 1000, p * 1000 + 999);
    if (error) return { data: out, error, more: false };
    out.push(...(data || [])); if ((data || []).length < 1000) return { data: out, error: null, more: false };
  }
  return { data: out, error: null, more: true };
}
/** the latest stock of every item at every store and warehouse */
export const stockAll = () => rpcAll("skwyd_stock_all");
export const unitCost = (items: Row[]) => { const of = (id: string) => items.find(i => i.id === id);
  const unit = (it: any, d = 0): number => !it ? 0 : (+it.cost || ((it.ingredients || []).length && d < 4 ? rec(it.ingredients, d + 1) : 0));
  const rec = (l: any[], d = 0): number => (l || []).reduce((s, x) => { const a = x?.action === "remove" ? "remove" : x?.action === "replace" ? "replace" : "add"; const it = of(a === "replace" ? x.withId : x.itemId); return s + (a === "remove" || !it ? 0 : (+x.qty || 0) / (+it.factor || 1) * unit(it, d)); }, 0);
  return unit; };
// a movement's kind, read from its note and reference
export const moveType = (r: any) => { const n = (r.note || "") + " " + (r.batch || "");
  if (/Consumption from order/i.test(n)) return "Sale"; if (/voided|Return/i.test(n)) return "Return"; if (/Waste/i.test(n)) return "Waste"; if (/Purchase/i.test(n)) return "Purchase"; if (/Transfer loss/i.test(n)) return "Transfer Loss"; if (/Transfer/i.test(n)) return "Transfer"; if (/production/i.test(n)) return "Production"; if (/adjust/i.test(n)) return "Adjustment"; return "Count"; };
