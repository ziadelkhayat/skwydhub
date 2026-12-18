// Catalog helpers shared by the Items, Combos and item pages: the next SKU, a SKU check and the item and combo fields.
import { softDelete, type Row } from "@/lib/db";
import type { Field } from "./ui/EditDrawer";

export const live = (r: Row) => !r.deleted;
export const byName = (a: Row, b: Row) => String(a.name || "").localeCompare(String(b.name || ""));
export const int = (v: string, min = 0) => Math.max(min, parseInt(v) || 0);
/** the next free SKU with this prefix (PR-0001, CB-0001), deleted items included, so a SKU is never given twice */
export const nextSku = (rows: Row[], pre: string) => { let n = 0; const re = new RegExp("^" + pre + "-?(\\d+)$", "i"); rows.forEach(r => { const m = re.exec(r.sku || ""); if (m) n = Math.max(n, +m[1]); }); return pre + "-" + String(n + 1).padStart(4, "0"); };
export const skuTaken = (rows: Row[], sku: string | number | null | undefined, id: string | null) => { const k = String(sku || "").trim().toLowerCase(); return k && rows.some(r => live(r) && r.id !== id && String(r.sku || "").toLowerCase() === k) ? "Another item has this SKU." : undefined; };
const catOpts = (cats: Row[]) => cats.filter(c => live(c) && !c.channel).map(c => [c.id, String(c.name)] as [string, string]);
const tgOpts = (groups: Row[]) => groups.filter(live).map(g => [g.id, String(g.name)] as [string, string]);
export const itemFields = (cats: Row[], groups: Row[]): Field[] => [
  { k: "imageUrl", l: "Image", t: "image" }, { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" },
  { k: "categoryId", l: "Category", t: "select", req: true, opts: catOpts(cats) },
  { k: "pricingMethod", l: "Pricing", t: "select", req: true, opts: [["fixed", "Fixed"], ["open", "Open"]], help: "Open: the cashier enters the price when selling." },
  { k: "price", l: "Price", t: "number", ph: "0.00", showIf: v => v.pricingMethod !== "open" },
  { k: "taxGroup", l: "Tax group", t: "select", opts: tgOpts(groups) },
  { k: "costingMethod", l: "Costing", t: "select", req: true, opts: [["ingredients", "From ingredients"], ["fixed", "Fixed cost"]] },
  { k: "cost", l: "Fixed cost", t: "number", ph: "0.00", showIf: v => v.costingMethod === "fixed" },
  { k: "sku", l: "SKU", req: true }, { k: "barcode", l: "Barcode" },
  { k: "description", l: "Description", t: "textarea" }, { k: "descriptionAr", l: "Description localized", t: "textarea" },
];
export const comboFields = (cats: Row[], groups: Row[]): Field[] => [
  { k: "imageUrl", l: "Image", t: "image" }, { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" },
  { k: "categoryId", l: "Category", t: "select", req: true, opts: catOpts(cats) },
  { k: "price", l: "Price", t: "number", req: true, ph: "0.00", help: "The combo's price; a choice can add an extra." },
  { k: "taxGroup", l: "Tax group", t: "select", opts: tgOpts(groups) },
  { k: "sku", l: "SKU", req: true }, { k: "barcode", l: "Barcode" },
  { k: "description", l: "Description", t: "textarea" }, { k: "descriptionAr", l: "Description localized", t: "textarea" },
];
export const modifierFields: Field[] = [{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }];
export const optionFields = (groups: Row[]): Field[] => [
  { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" },
  { k: "price", l: "Price", t: "number", ph: "0.00", help: "Leave 0 for a free option." },
  { k: "taxGroup", l: "Tax group", t: "select", opts: tgOpts(groups) },
  { k: "costingMethod", l: "Costing", t: "select", req: true, opts: [["ingredients", "From ingredients"], ["fixed", "Fixed cost"]] },
  { k: "cost", l: "Fixed cost", t: "number", ph: "0.00", showIf: v => v.costingMethod === "fixed" },
  { k: "sku", l: "SKU", req: true },
];
export const variantSetFields: Field[] = [{ k: "name", l: "Name", req: true, ph: "e.g. Size" }, { k: "nameAr", l: "Name localized" },
  { k: "options", l: "Options", t: "list", req: true, ph: "Small, Medium, Large", help: "One per row. On an item's page, Add variants turns each option into its own item with its own price." }];
/** the tax group new items and options start with: VAT (tg_vat), as before, when the business has it */
export const defTax = (groups: Row[]) => groups.some(g => g.id === "tg_vat" && live(g)) ? "tg_vat" : undefined;

/** puts a deleted item back, with the variants that were deleted with it */
export async function restoreItem(products: Row[], p: Row) {
  for (const v of p.variants || []) { const k = products.find(x => x.id === v.productId); if (k?.deleted) await softDelete("products", k.id, false); }
  await softDelete("products", p.id, false);
}
