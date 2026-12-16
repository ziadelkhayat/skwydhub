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
// a movement's kind, read from its note and reference (an English key used in filters and CSV: shown through tr() where it is shown)
export const moveType = (r: any) => { const n = (r.note || "") + " " + (r.batch || "");
  if (/Consumption from order/i.test(n)) return "Sale"; if (/voided|Return/i.test(n)) return "Return"; if (/Waste/i.test(n)) return "Waste"; if (/Purchase/i.test(n)) return "Purchase"; if (/Transfer loss/i.test(n)) return "Transfer Loss"; if (/Transfer/i.test(n)) return "Transfer"; if (/production/i.test(n)) return "Production"; if (/adjust/i.test(n)) return "Adjustment"; return "Count"; };

/** recipe costs: an ingredient line costs qty ÷ factor × the item's unit cost; a produced item with no cost is valued at its ingredients */
export function costing(items: Row[]) {
  const of = (id: string) => items.find(i => i.id === id);
  const unit = (it: any, depth = 0): number => !it ? 0 : (+it.cost || ((it.ingredients || []).length && depth < 4 ? recipe(it.ingredients, depth + 1) : 0));
  const ing = (it: any, qty: number, depth = 0) => !it ? 0 : (+qty || 0) / (+it.factor || 1) * unit(it, depth);
  const act = (l: any) => l?.action === "remove" || l?.action === "replace" ? l.action : "add";
  const recipe = (list: any[], depth = 0): number => (list || []).reduce((s, l) => s + (act(l) === "remove" ? 0 : ing(of(act(l) === "replace" ? l.withId : l.itemId), l.qty, depth)), 0);
  return { of, recipe };
}

/* ---------- stock levels: minimum, par and maximum per store or warehouse (settings "inv_levels") ---------- */
type Lvl = { min?: number; par?: number; max?: number };
export const levelsDoc = (settings: Row[]): Record<string, Record<string, Lvl>> => ((settings.find(x => x.id === "inv_levels") as any)?.levels) || {};
const num = (v: unknown) => v === "" || v == null || isNaN(+(v as number)) ? undefined : +(v as number);
/** an item's levels at a place; a place with none set uses the item's own (older, for every place) */
export const levelOf = (levels: Record<string, Record<string, Lvl>>, itemId: string, loc: string, item?: Record<string, any> | null): Lvl => {
  const l = levels[itemId]?.[loc]; if (l) return { min: num(l.min), par: num(l.par), max: num(l.max) };
  return { min: num(item?.minLevel), par: num(item?.parLevel), max: num(item?.maxLevel) }; };
/** out: none left; low: under the minimum; par: under par (time to reorder); over: above the maximum; ok; none: no levels set */
export const levelState = (qty: number | undefined, lv: Lvl): "out" | "low" | "par" | "over" | "ok" | "none" => {
  if (lv.min == null && lv.par == null && lv.max == null) return "none";
  const q = qty ?? 0; if (q <= 0) return "out"; if (lv.min != null && q < lv.min) return "low"; if (lv.par != null && q < lv.par) return "par"; if (lv.max != null && q > lv.max) return "over"; return "ok"; };
/** how much to order to get back to par (or the maximum, or the minimum when that's all there is) */
export const toOrder = (qty: number | undefined, lv: Lvl) => { const goal = lv.par ?? lv.max ?? lv.min; return goal == null ? 0 : Math.max(0, +(goal - (qty ?? 0)).toFixed(4)); };
// LVL_TXT labels are English keys (CSV keeps them): show them through tr()
export const LVL_TXT: Record<string, [string, "error" | "warning" | "neutral" | "success" | "default"]> = { out: ["Out of stock", "error"], low: ["Below minimum", "error"], par: ["Below par", "warning"], over: ["Above maximum", "default"], ok: ["OK", "success"], none: ["No levels", "neutral"] };

/* ---------- suppliers' packs (settings "supplier_items": links { supplierId, itemId, packName?, packSize?, packCost? }) ---------- */
export type SupLink = { supplierId: string; itemId: string; packName?: string; packSize?: number; packCost?: number };
export const supLinks = (settings: Row[]): SupLink[] => ((settings.find(x => x.id === "supplier_items") as any)?.links) || [];
export const packOf = (links: SupLink[], supplierId: string | undefined, itemId: string) => { const l = links.find(x => x.itemId === itemId && (!supplierId || x.supplierId === supplierId)); return l && +(l.packSize || 0) > 0 ? l : undefined; };
