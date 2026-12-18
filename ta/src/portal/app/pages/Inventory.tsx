// Inventory: Items (the inventory products) and Stock (what each store or warehouse has, against its minimum and par
// levels), as Dashboard template Details tables under the Settings-style tabs.
import { useEffect, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { LVL_TXT, levelOf, levelState, levelsDoc, stockAll, unitCost } from "@/skwyd/pages/inv-lib";
import { useNavigate } from "react-router";
import { EditDrawer } from "../ui/EditDrawer";
import { delInvItem, invCats, invItemFields } from "../invdocs-lib";
import { ListTable } from "../ui/ListTable";
import { useDeleted } from "../ui/deleted-lib";
import { money } from "../lib";
import { Head, Section } from "./Catalog";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const q = (v: unknown) => v == null || v === "" ? "—" : (+v || 0).toLocaleString("en-US", { maximumFractionDigits: 3 });

export const InventoryLayout = () => <Section title="Inventory" tabs={[["/inventory/items", "Items"], ["/inventory/stock", "Stock"],
  ["/inventory/purchase-orders", "Purchasing", ["/inventory/po"]], ["/inventory/transfers", "Transfers", ["/inventory/transfer-orders"]], ["/inventory/production", "Production"],
  ["/inventory/inventory-count", "Counts", ["/inventory/spot-check", "/inventory/count-sheets"]], ["/inventory/quantity-adjustments", "Adjustments", ["/inventory/cost-adjustments"]], ["/inventory/order-transactions", "Order transactions"], ["/inventory/suppliers", "Suppliers"], ["/inventory/warehouses", "Warehouses"]]} />;

export function InvItems() {
  const del1 = useDeleted({ col: "inv_items", what: "inventory items" });
  const items = useCol("inv_items"), cats = useCol("inv_categories") || [], products = useCol("products"), options = useCol("modifier_options");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = items ? items.filter(live) : null;
  const catNames = invCats(cats, items || []), nav = useNavigate();
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.sku || ""} ${r.barcode || ""}`, header: sortHead("Name"), cell: ({ row }) => <span className="font-medium text-gray-900 dark:text-gray-50">{row.original.name}</span>, meta: meta("Name"), enableHiding: false },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
    { id: "category", accessorFn: r => r.category || "—", header: sortHead("Category"), filterFn: "arrIncludesSome", meta: meta("Category") },
    { id: "unit", accessorFn: r => r.storageUnit || "", header: sortHead("Storage unit"), meta: meta("Storage unit") },
    { id: "cost", accessorFn: r => +r.cost || 0, header: sortHead("Cost"), cell: ({ getValue }) => <span className="tabular-nums">{money(getValue())}</span>, meta: meta("Cost", "text-right") },
  ];
  return (
    <>
      <Head title="Items" desc="The products you keep in stock and use as ingredients." onNew={del1.on ? undefined : () => setEdit("new")} label="Add item" view={del1.button(((items ? items.filter(i => i.deleted) : null) || []).length)} />
      <ListTable columns={del1.cols(columns)} data={del1.on ? (items ? items.filter(i => i.deleted) : null) : rows} search="name" searchPlaceholder="Search name, SKU, barcode..." exportName="Inventory items" onRowClick={del1.on ? del1.open : r => { void nav("/inventory/items/" + r.id); }}
        filters={[{ column: "category", title: "Category", type: "checkbox", options: catNames.map(c => ({ label: c, value: c })) }]} empty={del1.empty("No inventory items yet.")} />
      <EditDrawer col="inv_items" row={edit} fields={invItemFields(catNames)} title="Inventory item" idPrefix="inv" defaults={{ values: { costingMethod: "transactions" } }} onClose={() => setEdit(null)} onSaved={(id, isNew) => { if (isNew) void nav("/inventory/items/" + id); }}
        onDelete={r => delInvItem(r, products || [], options || [])} />
    </>
  );
}

type StockRow = { it: Row; qty: number | undefined; state: string; value: number; min?: number; par?: number };
export function Stock() {
  const items = useCol("inv_items"), stores = useCol("branches") || [], whs = useCol("warehouses") || [], sets = useCol("settings") || [];
  const locs: [string, string][] = [...stores.filter(s => live(s) && s.active !== false).map(s => [String(s.id), String(s.name)] as [string, string]), ...whs.filter(live).map(w => [String(w.id), String(w.name) + " (warehouse)"] as [string, string])];
  const [loc0, setLoc] = useState(""), loc = locs.some(l => l[0] === loc0) ? loc0 : locs[0]?.[0] || "";
  const [stock, setStock] = useState<Record<string, Record<string, number>> | null>(null), [err, setErr] = useState("");
  useEffect(() => {
    let off = false;
    void stockAll().then(({ data, error }) => { if (off) return; if (error) setErr(error.message); const m: Record<string, Record<string, number>> = {}; (data || []).forEach((r: any) => { (m[r.location_id] ||= {})[r.item_id] = +r.qty; }); setStock(m); });
    return () => { off = true; };
  }, []);
  const levels = levelsDoc(sets), uc = items ? unitCost(items) : () => 0;
  const rows: StockRow[] | null = items && stock ? items.filter(live).map(it => {
    const qty = stock[loc]?.[it.id], lv = levelOf(levels, it.id, loc, it);
    return { it, qty, state: levelState(qty, lv), value: (qty || 0) * (+uc(it) || 0), min: lv.min, par: lv.par };
  }) : null;
  const STATES = Object.values(LVL_TXT).map(([l]) => ({ label: l, value: l }));
  const columns: ColumnDef<StockRow, any>[] = [
    { id: "name", accessorFn: r => `${r.it.name || ""} ${r.it.sku || ""}`, header: sortHead("Item"), cell: ({ row }) => <span className="font-medium text-gray-900 dark:text-gray-50">{row.original.it.name}</span>, meta: meta("Item"), enableHiding: false },
    { id: "sku", accessorFn: r => r.it.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
    { id: "qty", accessorFn: r => r.qty ?? 0, header: sortHead("On hand"), cell: ({ row }) => <span className="tabular-nums">{q(row.original.qty)} <span className="text-gray-400">{row.original.it.storageUnit || ""}</span></span>, meta: meta("On hand", "text-right") },
    { id: "min", accessorFn: r => r.min ?? -1, header: sortHead("Minimum"), cell: ({ row }) => <span className="tabular-nums">{q(row.original.min)}</span>, meta: meta("Minimum", "text-right") },
    { id: "par", accessorFn: r => r.par ?? -1, header: sortHead("Par"), cell: ({ row }) => <span className="tabular-nums">{q(row.original.par)}</span>, meta: meta("Par", "text-right") },
    { id: "state", accessorFn: r => LVL_TXT[r.state]?.[0] || "—", header: sortHead("Status"), filterFn: "arrIncludesSome",
      cell: ({ row }) => { const t = LVL_TXT[row.original.state]; return t ? <Badge variant={t[1] === "default" ? "default" : t[1]}>{t[0]}</Badge> : <span className="text-gray-400">No levels</span>; }, meta: meta("Status") },
    { id: "value", accessorFn: r => r.value, header: sortHead("Value"), cell: ({ getValue }) => <span className="tabular-nums">{money(getValue())}</span>, meta: meta("Value", "text-right") },
  ];
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="font-semibold text-gray-900 dark:text-gray-50">Stock</h2><p className="mt-1 text-sm leading-6 text-gray-500">What each place has now, against its minimum and par levels.</p></div>
        {locs.length > 0 && <Select value={loc} onValueChange={setLoc}><SelectTrigger className="w-full sm:w-56" aria-label="Store or warehouse"><SelectValue /></SelectTrigger>
          <SelectContent>{locs.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent></Select>}
      </div>
      {err && <p className="mb-4 text-sm text-red-600 dark:text-red-500">Couldn't load stock: {err}</p>}
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search items..." exportName="Stock" filters={[{ column: "state", title: "Status", type: "checkbox", options: STATES }]}
        empty={locs.length ? "No inventory items." : "Add a store or a warehouse first."} />
    </>
  );
}
