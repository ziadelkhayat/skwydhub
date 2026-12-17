// Catalog helpers shared by the Items, Combos and item pages: the next SKU, a SKU check and the item and combo fields.
import type { Row } from "@/lib/db";
import type { Field } from "./ui/EditDrawer";

const live = (r: Row) => !r.deleted;
/** the next free SKU with this prefix (PR-0001, CB-0001), deleted items included, so a SKU is never given twice */
export const nextSku = (rows: Row[], pre: string) => { let n = 0; const re = new RegExp("^" + pre + "-?(\\d+)$", "i"); rows.forEach(r => { const m = re.exec(r.sku || ""); if (m) n = Math.max(n, +m[1]); }); return pre + "-" + String(n + 1).padStart(4, "0"); };
export const skuTaken = (rows: Row[], sku: string | number | null | undefined, id: string | null) => { const k = String(sku || "").trim().toLowerCase(); return k && rows.some(r => live(r) && r.id !== id && String(r.sku || "").toLowerCase() === k) ? "Another item has this SKU." : undefined; };
const catOpts = (cats: Row[]) => cats.filter(c => live(c) && !c.channel).map(c => [c.id, String(c.name)] as [string, string]);
const tgOpts = (groups: Row[]) => groups.filter(live).map(g => [g.id, String(g.name)] as [string, string]);
export const itemFields = (cats: Row[], groups: Row[]): Field[] => [
  { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" },
  { k: "categoryId", l: "Category", t: "select", req: true, opts: catOpts(cats) },
  { k: "pricingMethod", l: "Pricing", t: "select", req: true, opts: [["fixed", "Fixed price"], ["open", "Open price (the cashier enters it)"]] },
  { k: "price", l: "Price", t: "number", ph: "0.00" },
  { k: "taxGroup", l: "Tax group", t: "select", opts: tgOpts(groups) },
  { k: "costingMethod", l: "Costing", t: "select", req: true, opts: [["ingredients", "From ingredients"], ["fixed", "Fixed cost"]] },
  { k: "cost", l: "Fixed cost", t: "number", ph: "0.00", help: "Used only when costing is a fixed cost." },
  { k: "sku", l: "SKU", req: true }, { k: "barcode", l: "Barcode" }, { k: "active", l: "Active", t: "switch" },
];
export const comboFields = (cats: Row[], groups: Row[]): Field[] => [
  { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" },
  { k: "categoryId", l: "Category", t: "select", req: true, opts: catOpts(cats) },
  { k: "price", l: "Price", t: "number", req: true, ph: "0.00", help: "The combo's price; a choice can add an extra." },
  { k: "taxGroup", l: "Tax group", t: "select", opts: tgOpts(groups) },
  { k: "sku", l: "SKU", req: true }, { k: "barcode", l: "Barcode" }, { k: "active", l: "Active", t: "switch" },
];
