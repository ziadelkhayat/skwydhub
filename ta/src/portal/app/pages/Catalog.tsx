// Catalog: Items, Categories and Modifiers under the Tremor Dashboard template's Settings tabs, each a Details table
// (search, filters, sortable columns) with a drawer to create or edit.
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { RiAddLine } from "@remixicon/react";
import type { ColumnDef } from "@tanstack/react-table";
import { useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { TabNavigation, TabNavigationLink } from "@/portal/dashboard/src/components/TabNavigation";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { EditDrawer, type Field } from "../ui/EditDrawer";
import { ListTable } from "../ui/ListTable";
import { money } from "../lib";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const name = (r: Row) => <span className="font-medium text-gray-900 dark:text-gray-50">{r.name}</span>;
const active = (r: Row) => <Badge variant={r.active === false ? "neutral" : "success"}>{r.active === false ? "Inactive" : "Active"}</Badge>;
const STATUS_OPTS = [{ label: "Active", value: "Active" }, { label: "Inactive", value: "Inactive" }];

/** the section's title, its tabs and the page's main button */
export function Section({ title, tabs }: { title: string; tabs: [string, string][] }) {
  const { pathname } = useLocation();
  return (
    <>
      <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}</h1>
      <TabNavigation className="mt-4 sm:mt-6 lg:mt-10">
        {tabs.map(([href, l]) => <TabNavigationLink key={href} asChild active={pathname === href}><Link to={href}>{l}</Link></TabNavigationLink>)}
      </TabNavigation>
      <div className="pt-6"><Outlet /></div>
    </>
  );
}
export const CatalogLayout = () => <Section title="Catalog" tabs={[["/catalog/items", "Items"], ["/catalog/categories", "Categories"], ["/catalog/modifiers", "Modifiers"]]} />;

export function Head({ title, desc, onNew, label }: { title: string; desc: string; onNew?: () => void; label?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h2 className="font-semibold text-gray-900 dark:text-gray-50">{title}</h2><p className="mt-1 text-sm leading-6 text-gray-500">{desc}</p></div>
      {onNew && <Button onClick={onNew} className="gap-2"><RiAddLine className="-ml-1 size-4 shrink-0" aria-hidden="true" />{label || "Add"}</Button>}
    </div>
  );
}

export function Items() {
  const items = useCol("products"), cats = useCol("categories") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const catName = (id: string) => String(cats.find(c => c.id === id)?.name || "—");
  const rows = items ? items.filter(live).filter(p => !p.combo) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.sku || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "category", accessorFn: r => catName(r.categoryId), header: sortHead("Category"), filterFn: "arrIncludesSome", meta: meta("Category") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ getValue }) => <span className="tabular-nums">{money(getValue())}</span>, meta: meta("Price", "text-right") },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
    { id: "status", accessorFn: r => (r.active === false ? "Inactive" : "Active"), header: sortHead("Status"), cell: ({ row }) => active(row.original), meta: meta("Status") },
  ];
  const fields: Field[] = [
    { k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" },
    { k: "categoryId", l: "Category", t: "select", req: true, opts: cats.filter(live).map(c => [c.id, String(c.name)]) },
    { k: "price", l: "Price", t: "number", ph: "0.00" }, { k: "sku", l: "SKU" }, { k: "barcode", l: "Barcode" }, { k: "active", l: "Active", t: "switch" },
  ];
  return (
    <>
      <Head title="Items" desc="The products you sell. Each belongs to one category." onNew={() => setEdit("new")} label="Add item" />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search items..." exportName="Items" onRowClick={setEdit}
        filters={[{ column: "category", title: "Category", type: "checkbox", options: cats.filter(live).map(c => ({ label: String(c.name), value: String(c.name) })) },
          { column: "status", title: "Status", type: "select", options: STATUS_OPTS }]}
        empty="No items yet. Add your first item." />
      <EditDrawer col="products" row={edit} fields={fields} title="Item" onClose={() => setEdit(null)} />
    </>
  );
}

export function Categories() {
  const cats = useCol("categories"), items = useCol("products") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = cats ? cats.filter(live).filter(c => !c.channel) : null;
  const n = (id: string) => items.filter(p => live(p) && !p.combo && p.categoryId === id).length;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "reference", accessorFn: r => r.reference || "", header: sortHead("Reference"), meta: meta("Reference") },
    { id: "items", accessorFn: r => n(r.id), header: sortHead("Items"), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>, meta: meta("Items", "text-right") },
  ];
  return (
    <>
      <Head title="Categories" desc="Group your items into categories for the menu, the POS and reports." onNew={() => setEdit("new")} label="Add category" />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search categories..." exportName="Categories" onRowClick={setEdit} empty="No categories yet." />
      <EditDrawer col="categories" row={edit} title="Category" onClose={() => setEdit(null)}
        fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }]} />
    </>
  );
}

export function Modifiers() {
  const mods = useCol("modifiers"), opts = useCol("modifier_options") || [], items = useCol("products") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = mods ? mods.filter(live) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "options", accessorFn: r => opts.filter(o => live(o) && o.modifierId === r.id).map(o => o.name).join(", "), header: sortHead("Options"),
      cell: ({ getValue }) => <span className="block max-w-md truncate">{getValue() || "—"}</span>, meta: meta("Options") },
    { id: "items", accessorFn: r => items.filter(p => live(p) && (p.modifiers || []).some((l: any) => l.modifierId === r.id)).length, header: sortHead("Linked items"),
      cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>, meta: meta("Linked items", "text-right") },
  ];
  return (
    <>
      <Head title="Modifiers" desc="Extras and choices for items, like sauces or sizes." onNew={() => setEdit("new")} label="Add modifier" />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search modifiers..." exportName="Modifiers" onRowClick={setEdit} empty="No modifiers yet." />
      <EditDrawer col="modifiers" row={edit} title="Modifier" onClose={() => setEdit(null)}
        fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }]} />
    </>
  );
}
