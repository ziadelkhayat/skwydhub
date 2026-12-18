// One modifier (Catalog → Modifiers → a row): its options (price, SKU, tax group, costing), each added or changed in the
// drawer, and the items that use it. Options are modifier_options rows with modifierId, as the old back office saved them.
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiArrowLeftLine } from "@remixicon/react";
import type { ColumnDef } from "@tanstack/react-table";
import { softDelete, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { EditDrawer } from "../ui/EditDrawer";
import { ListTable } from "../ui/ListTable";
import { useDeleted } from "../ui/deleted-lib";
import { money } from "../lib";
import { defTax, modifierFields, nextSku, optionFields, skuTaken } from "../catalog-lib";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });

export default function Modifier() {
  const del1 = useDeleted({ col: "modifier_options", what: "options" });
  const { id = "" } = useParams(), nav = useNavigate();
  const mods = useCol("modifiers"), options = useCol("modifier_options"), products = useCol("products") || [], groups = useCol("tax_groups") || [];
  const [edit, setEdit] = useState(false), [opt, setOpt] = useState<"new" | null>(null);
  if (!mods) return <p className="text-sm text-gray-500">Loading…</p>;
  const m = mods.find(x => x.id === id);
  if (!m) return <div className="py-10 text-center"><p className="text-sm text-gray-500">This modifier wasn't found.</p><Button variant="secondary" className="mt-4" onClick={() => nav("/catalog/modifiers")}>Back to modifiers</Button></div>;
  const rows = options ? options.filter(o => live(o) && o.modifierId === m.id) : null;
  const linked = products.filter(p => live(p) && (p.modifiers || []).some((l: any) => l.modifierId === m.id));
  const tg = (gid: string) => String(groups.find(g => g.id === gid)?.name || "—");
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.sku || ""}`, header: sortHead("Name"), cell: ({ row }) => <span className="font-medium text-gray-900 dark:text-gray-50">{row.original.name}</span>, meta: meta("Name"), enableHiding: false },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ getValue }) => getValue() ? <span className="tabular-nums">{money(getValue())}</span> : <Badge variant="neutral">Free</Badge>, meta: meta("Price", "text-right") },
    { id: "tax", accessorFn: r => tg(r.taxGroup), header: sortHead("Tax group"), meta: meta("Tax group") },
  ];
  const all = options || [];
  return (
    <>
      <Link to="/catalog/modifiers" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Modifiers</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{m.name}</h1>
          <p className="mt-1 text-sm text-gray-500">{[m.nameAr, m.reference].filter(Boolean).join(" · ") || "Modifier"}</p>
        </div>
        <div className="flex gap-2"><Button variant="secondary" onClick={() => setEdit(true)}>Edit details</Button><Button onClick={() => setOpt("new")}>Add option</Button></div>
      </div>

      <h2 className="mt-10 font-semibold text-gray-900 dark:text-gray-50">Options</h2>
      <p className="mt-1 mb-4 text-sm text-gray-500">What the cashier can pick. An option with no price is free.</p>
      <div className="mb-3 flex justify-end">{del1.button(((options ? options.filter(o => o.deleted && o.modifierId === m.id) : null) || []).length)}</div>
      <ListTable columns={del1.cols(columns)} data={del1.on ? (options ? options.filter(o => o.deleted && o.modifierId === m.id) : null) : rows} search="name" searchPlaceholder="Search options..." exportName={`${m.name} options`} onRowClick={del1.on ? undefined : r => { void nav("/catalog/options/" + r.id); }} empty={del1.empty("No options yet. Add the first one.")} />

      <h2 className="mt-12 font-semibold text-gray-900 dark:text-gray-50">Used by {linked.length} {linked.length === 1 ? "item" : "items"}</h2>
      <p className="mt-1 text-sm text-gray-500">Add this modifier to an item from the item's page.</p>
      {linked.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{linked.map(p => (
        <Link key={p.id} to={"/catalog/items/" + p.id} className="rounded-md border border-gray-200 px-2.5 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-900">{p.name}</Link>))}</div>}

      <EditDrawer col="modifiers" row={edit ? m : null} title="Modifier" fields={modifierFields} onClose={() => setEdit(false)}
        check={(d, mid) => mods.some(x => live(x) && x.id !== mid && String(x.name).toLowerCase() === String(d.name).trim().toLowerCase()) ? "Another modifier has this name." : undefined}
        onDelete={async r => { if (linked.length) return `${linked.length} ${linked.length === 1 ? "item uses" : "items use"} this modifier. Remove it from ${linked.length === 1 ? "that item" : "those items"} first.`;
          await softDelete("modifiers", r.id); void nav("/catalog/modifiers"); }} />
      <EditDrawer col="modifier_options" row={opt} title="Option" idPrefix="mod" fields={optionFields(groups)} onClose={() => setOpt(null)}
        defaults={{ values: { sku: nextSku(all, "MD"), price: 0, costingMethod: "ingredients", taxGroup: defTax(groups) }, data: { modifierId: m.id } }}
        check={(d, oid) => {
          if (d.costingMethod === "fixed" && d.cost == null) return "Enter the fixed cost.";
          if ((rows || []).some(x => x.id !== oid && String(x.name).toLowerCase() === String(d.name).trim().toLowerCase())) return "This modifier already has an option with this name.";
          return skuTaken(all, d.sku, oid);
        }}
        onSaved={(oid, isNew) => { if (isNew) void nav("/catalog/options/" + oid); }} />
    </>
  );
}
