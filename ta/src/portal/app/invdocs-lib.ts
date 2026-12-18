// Inventory documents: the rules of the old inventory transactions page, unchanged (portal: copied from
// skwyd/pages/InvDocs.tsx): the ten kinds (purchase orders, purchasing, transfer orders, transfers, production, inventory
// count, spot check, quantity and cost adjustments, count sheets), how each is told apart in inventory_docs, references,
// statuses, units, and the landed cost of a purchase. The database calls (skwyd_close_inv_doc, skwyd_doc_action) are in the page.
import { softDelete, useCol, type Row } from "@/lib/db";
import type { Field } from "./ui/EditDrawer";
import { money } from "@/lib/util";

export type S = Record<string, Row[]>;
export type K = { kind: string; title: string; plural: string; intro: string; loc?: 1; flow?: 1; po?: 1; count?: 1 };
export const DOC_KINDS: Record<string, K> = {
  "quantity-adjustments": { kind: "quantity", title: "Quantity Adjustment", plural: "Quantity Adjustment", loc: 1, intro: "Deduct waste, expired or damaged stock, or add stock found. Submitting updates the stock level of each item at the chosen store or warehouse." },
  "cost-adjustments": { kind: "cost", title: "Cost Adjustment", plural: "Cost Adjustment", loc: 1, intro: "Adjust your inventory value here by creating a cost adjustment transaction with the new cost of your inventory items." },
  "inventory-count": { kind: "spot", count: 1, title: "Inventory Count", plural: "Inventory Count", loc: 1, intro: "Count the stock of a store or warehouse. Submitting sets the stock level of each counted item there to the counted quantity." },
  "spot-check": { kind: "spot", title: "Inventory Spot Check", plural: "Inventory Spot Check", loc: 1, intro: "The spot check captures the count of items made by the audit team. It does not change the stock levels and is only used as a reference." },
  "po": { kind: "purchase", po: 1, title: "Purchase Order", plural: "Purchase Orders", loc: 1, flow: 1, intro: "Order stock from a supplier. Submit it for approval; once approved, create the purchasing from it to receive the goods when they arrive." },
  "purchase-orders": { kind: "purchase", title: "Purchasing", plural: "Purchasing", loc: 1, flow: 1, intro: "Order stock from a supplier. Submit it when it's sent, then receive it when the goods arrive: receiving adds the quantities that actually arrived to the store or warehouse and updates item costs." },
  "transfer-orders": { kind: "torder", title: "Transfer Order", plural: "Transfer Orders", loc: 1, flow: 1, intro: "A store asks a warehouse (or another store) for stock. The sender fulfils it by creating a transfer with the same items, which they can adjust before sending." },
  "transfers": { kind: "transfer", title: "Transfer", plural: "Transfers", loc: 1, flow: 1, intro: "Move stock between stores and warehouses. Sending takes it out of the source; receiving adds what actually arrived at the destination." },
  "production": { kind: "production", title: "Production", plural: "Production", loc: 1, intro: "Make produced items (sauces, prepped proteins, noodles…) from their ingredients. Submitting adds the produced quantity to the chosen store or warehouse and takes out the ingredients used, based on each item's ingredient list." },
  "count-sheets": { kind: "sheet", title: "Inventory Count Sheet", plural: "Count Sheet", intro: "A count sheet is a saved list of items. Pick it in Inventory Count, adjustments or spot checks to load just those items." },
};
export const QA_DEF = ["Waste", "Expired", "Other"], GONE = new Set(["Customer changed mind", "Wrong item entered", "Item not available", "Kitchen mistake", "Quality complaint", "Wrong order delivered", "Late delivery", "Damaged", "Theft", "Staff meal", "Sample", "Found stock"]);
// the Quantity Adjustment reasons to pick from (Manage → Lists), without the removed ones
export const qaReasons = (s: S): string[] => { const a: any = s.settings.find(x => x.id === "app") || {}; return a.qtyReasons == null ? QA_DEF : String(a.qtyReasons).split("\n").map((x: string) => x.trim()).filter((x: string) => x && !GONE.has(x)); };
export const docOf = (K: K) => (d: Row) => d.kind === K.kind && (K.kind !== "purchase" || (d.reason === "po") === !!K.po) && (K.kind !== "spot" || (d.reason === "count") === !!K.count);
export const n2 = (v: any) => (+v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
export const fmtCost = (n: number) => money(n).replace(/(\.\d{2})$/, "$1");
export const refOf = (d?: Row) => !d || !d.ref ? d?.ref || "" : d.kind === "purchase" ? String(d.ref).replace(/^P[OR]-/, d.reason === "po" ? "PO-" : "PR-") : String(d.ref);
export const stTxt = (d: Row) => d.status === "closed" ? "Closed" : d.status === "pending" ? "Pending" : d.status === "rejected" ? (d.kind === "transfer" ? "Cancelled" : "Declined") : "Draft";
export const nameUnit = (it: any) => { const m = /\(([^()]*)\)\s*$/.exec(it?.name || ""), u = m && /^\s*[\d.,]*\s*([a-zA-Z]+)\s*$/.exec(m[1]); return u ? u[1] : ""; };
export const storUnit = (it: any) => it?.storageUnit || nameUnit(it) || "unit";
export const ingUnit = (it: any) => it?.ingredientUnit || it?.storageUnit || nameUnit(it) || "unit";
export function landed(lines: any[], extra: number) {
  const val = lines.reduce((a, l) => a + (+l.qty || 0) * (+l.cost || 0), 0), qty = lines.reduce((a, l) => a + (+l.qty || 0), 0);
  if (!(extra > 0) || !(qty > 0)) return lines;
  return lines.map(l => { const q = +l.qty || 0; if (!(q > 0)) return l;
    const share = val > 0 ? extra * (q * (+l.cost || 0)) / val : extra * q / qty, per = +(share / q).toFixed(5);   // nothing priced: by quantity
    return { ...l, baseCost: +l.cost || 0, extra: per, cost: +((+l.cost || 0) + per).toFixed(5) }; });
}
export const who = (staff: any) => staff?.name || staff?.email || "Back office";
export const docDay = (d: Row) => String(d.businessDate || d.createdAt || "").slice(0, 10);

/** the collections the inventory document pages read, once all have loaded */
export function useDocData(): S | null {
  const inv_docs = useCol("inv_docs"), inv_items = useCol("inv_items"), suppliers = useCol("suppliers"), warehouses = useCol("warehouses"), branches = useCol("branches"), brands = useCol("brands"), settings = useCol("settings");
  if (!inv_docs || !inv_items || !suppliers || !warehouses || !branches || !brands || !settings) return null;
  return { inv_docs, inv_items, suppliers, warehouses, branches, brands, settings };
}

/* ---- inventory items and suppliers: the fields of their edit drawers, and deleting an item ---- */
const liveRow = (r: Row) => !r.deleted;
export const invCats = (cats: Row[], items: Row[]) => [...new Set([...cats.filter(liveRow).map(c => String(c.name)), ...items.filter(liveRow).map(i => String(i.category || "")).filter(Boolean)])].sort();
export const invItemFields = (catNames: string[]): Field[] => [
  { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "sku", l: "SKU", req: true }, { k: "barcode", l: "Barcode" },
  { k: "category", l: "Category", t: "select", opts: catNames.map(c => [c, c]) },
  { k: "storageUnit", l: "Storage unit", req: true, ph: "e.g. kg, box, gallon" }, { k: "ingredientUnit", l: "Ingredient unit", req: true, ph: "e.g. gram, ml, piece" },
  { k: "factor", l: "Storage to ingredient", t: "number", req: true, ph: "e.g. 1000", help: "How many ingredient units one storage unit holds." },
  { k: "costingMethod", l: "Costing method", t: "select", req: true, opts: [["transactions", "From transactions"], ["fixed", "Fixed"]],
    help: "From transactions: each purchase received updates the cost to the average of what's in stock and what came in. Fixed: the cost stays as you set it (or a cost adjustment)." },
  { k: "cost", l: "Cost per storage unit", t: "number", ph: "0.00", help: "With From transactions this is the starting cost; purchases change it." },
];
export const SUPPLIER_FIELDS: Field[] = [{ k: "name", l: "Name", req: true }, { k: "contactName", l: "Contact name" }, { k: "phone", l: "Phone" }, { k: "email", l: "Email" }, { k: "code", l: "Supplier code" },
  { k: "address", l: "Address" }, { k: "notes", l: "Notes", t: "textarea" }];
/** deletes an inventory item, after a warning when items or options use it as an ingredient (answers why not, or nothing) */
export async function delInvItem(r: Row, products: Row[], options: Row[]): Promise<string | void> {
  const used = [...products, ...options].filter(x => liveRow(x) && (x.ingredients || []).some((g: any) => g.itemId === r.id)).map(x => x.name);
  if (used.length && !confirm(`${r.name} is an ingredient of: ${used.slice(0, 8).join(", ")}${used.length > 8 ? ` and ${used.length - 8} more` : ""}. Their cost and stock stop counting it.\n\nDelete anyway?`)) return "Not deleted.";
  await softDelete("inv_items", r.id);
}
