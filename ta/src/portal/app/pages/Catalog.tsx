// Catalog: Items, Categories and Modifiers under the Tremor Dashboard template's Settings tabs, each a Details table
// (search, filters, sortable columns) with a drawer to create or edit.
import { useBrandStore } from "../ui/BrandStore";
import { Thumb } from "../ui/Photo";
import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { RiAddLine, RiArrowRightSLine } from "@remixicon/react";
import { cx } from "@/portal/dashboard/src/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { softDelete, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { TabNavigation, TabNavigationLink } from "@/portal/dashboard/src/components/TabNavigation";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { EditDrawer } from "../ui/EditDrawer";
import { ListTable } from "../ui/ListTable";
import { money } from "../lib";
import { comboFields, defTax, itemFields, modifierFields, nextSku, restoreItem, skuTaken, variantSetFields } from "../catalog-lib";
import { useDeleted } from "../ui/deleted-lib";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const name = (r: Row) => <span className="font-medium text-gray-900 dark:text-gray-50">{r.name}</span>;
const nameImg = (r: Row) => <span className="flex items-center gap-3"><Thumb url={r.imageUrl} />{name(r)}</span>;

/** the section's title, its tabs and the page's main button */
/** a section's title and tabs; a tab can also stay selected on other addresses (its third entry) */
export function Section({ title, tabs }: { title: string; tabs: ([string, string] | [string, string, string[]])[] }) {
  const { pathname } = useLocation();
  return (
    <>
      <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}</h1>
      <TabNavigation className="mt-4 sm:mt-6 lg:mt-10">
        {tabs.map(([href, l, also]) => <TabNavigationLink key={href} asChild active={pathname === href || !!also?.includes(pathname)}><Link to={href}>{l}</Link></TabNavigationLink>)}
      </TabNavigation>
      <div className="pt-6"><Outlet /></div>
    </>
  );
}
export const CatalogLayout = () => <Section title="Catalog" tabs={[["/catalog/items", "Items"], ["/catalog/combos", "Combos"], ["/catalog/categories", "Categories"], ["/catalog/modifiers", "Modifiers"], ["/catalog/variants", "Variants"], ["/catalog/allergens", "Allergens"]]} />;

const fixedPrice = (d: Record<string, any>) => d.pricingMethod !== "open" && d.price == null ? "Enter the price, or choose open price." : undefined;

export function Head({ title, desc, onNew, label, extra, view }: { title: string; desc: string; onNew?: () => void; label?: string; extra?: React.ReactNode; view?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h2 className="font-semibold text-gray-900 dark:text-gray-50">{title}</h2><p className="mt-1 text-sm leading-6 text-gray-500">{desc}</p></div>
      <div className="flex flex-wrap gap-2">{extra}{onNew && <Button onClick={onNew} className="gap-2"><RiAddLine className="-ml-1 size-4 shrink-0" aria-hidden="true" />{label || "Add"}</Button>}</div>
      {view && <div className="w-full">{view}</div>}
    </div>
  );
}

export function Items() {
  const BS = useBrandStore();
  const del1 = useDeleted({ restore: r => restoreItem(items || [], r), what: "items", details: r => [["Category", catName(r.categoryId)], ["Modifiers", String((r.modifiers || []).length || "—")]] });
  const items = useCol("products"), cats = useCol("categories") || [], groups = useCol("tax_groups") || [], mods = useCol("modifiers") || [], nav = useNavigate();
  const [sp, setSp] = useSearchParams(), catQ = sp.get("cat"), modQ = sp.get("modifier"), modOn = mods.find(m => m.id === modQ);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const catName = (id: string) => String(cats.find(c => c.id === id)?.name || "—");
  // an item's variants are listed under it (open with the arrow), not as items of their own
  const kidIds = new Set((items || []).filter(p => live(p) && !p.combo).flatMap(p => (p.variants || []).map((v: any) => String(v.productId))));
  const kidsOf = (p: Row) => (p.variants || []).map((v: any) => items?.find(x => x.id === v.productId && live(x))).filter(Boolean) as Row[];
  const usesMod = (p: Row) => !modQ || (p.modifiers || []).some((l: any) => l.modifierId === modQ) || kidsOf(p).some(k => (k.modifiers || []).some((l: any) => l.modifierId === modQ));
  const rows = items ? items.filter(live).filter(p => !p.combo && !kidIds.has(p.id) && usesMod(p) && BS.ok({ brandId: cats.find(c => c.id === p.categoryId)?.brandId })) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.sku || ""}`, header: sortHead("Name"), meta: meta("Name"), enableHiding: false,
      cell: ({ row }) => <span className={cx("flex items-center gap-2", row.depth > 0 && "pl-14")}>
        {row.getCanExpand() ? <button type="button" aria-label={row.getIsExpanded() ? "Hide variants" : "Show variants"} aria-expanded={row.getIsExpanded()}
          onClick={e => { e.stopPropagation(); row.toggleExpanded(); }} className="-ml-1 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-50">
          <RiArrowRightSLine className={cx("size-4 transition-transform", row.getIsExpanded() && "rotate-90")} aria-hidden="true" /></button> : row.depth === 0 && !del1.on ? <span className="w-6" /> : null}
        {nameImg(row.original)}{row.getCanExpand() && <Badge variant="neutral">{row.subRows.length} variant{row.subRows.length === 1 ? "" : "s"}</Badge>}</span> },
    { id: "category", accessorFn: r => catName(r.categoryId), header: sortHead("Category"), filterFn: "arrIncludesSome", meta: meta("Category") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ row, getValue }) => <span className="tabular-nums">{row.original.pricingMethod === "open" ? "Open" : money(getValue())}</span>, meta: meta("Price", "text-right") },
    { id: "modifiers", accessorFn: r => (r.modifiers || []).length, header: sortHead("Modifiers"), cell: ({ getValue }) => <span className="tabular-nums">{getValue() || "—"}</span>, meta: meta("Modifiers", "text-right") },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
  ];
  return (
    <>
      <Head title="Items" desc="The products you sell. Open an item for its modifiers and ingredients." onNew={del1.on ? undefined : () => setEdit("new")} label="Add item" view={del1.button(((items ? items.filter(p => p.deleted && !p.combo && !(items.some(x => x.deleted && (x.variants || []).some((v: any) => v.productId === p.id)))) : null) || []).length)} />
      {modQ && <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-gray-600 dark:text-gray-400">Items that use <b className="font-medium text-gray-900 dark:text-gray-50">{String(modOn?.name || "this modifier")}</b></span>
        <Button variant="ghost" className="px-2 py-1 text-blue-600 dark:text-blue-500" onClick={() => setSp({}, { replace: true })}>Show all items</Button></div>}
      <ListTable toolbar={BS.filter} key={(catQ || "") + (modQ || "")} initialFilters={catQ && cats.some(c => c.id === catQ) ? [{ id: "category", value: [String(cats.find(c => c.id === catQ)?.name)] }] : undefined} subRows={del1.on ? undefined : r => { const k = kidsOf(r); return k.length ? k : undefined; }} columns={del1.cols(columns)} data={del1.on ? (items ? items.filter(p => p.deleted && !p.combo && !(items.some(x => x.deleted && (x.variants || []).some((v: any) => v.productId === p.id)))) : null) : rows} search="name" searchPlaceholder="Search items..." exportName="Items" onRowClick={del1.on ? del1.open : r => nav("/catalog/items/" + r.id)}
        filters={[{ column: "category", title: "Category", type: "checkbox", options: cats.filter(live).map(c => ({ label: String(c.name), value: String(c.name) })) }]}
        empty={del1.empty("No items yet. Add your first item.")} />
      <EditDrawer col="products" row={edit} fields={itemFields(cats, groups)} title="Item" idPrefix="pro" onClose={() => setEdit(null)}
        defaults={{ values: { sku: nextSku(items || [], "PR"), pricingMethod: "fixed", costingMethod: "ingredients", taxGroup: defTax(groups) }, data: { sellingMethod: "unit", modifiers: [], ingredients: [] } }}
        check={(d, id) => fixedPrice(d) || skuTaken(items || [], d.sku, id)} onSaved={(id, isNew) => isNew && nav("/catalog/items/" + id)} />
    </>
  );
}

export function Combos() {
  const BS = useBrandStore();
  const del2 = useDeleted({ col: "products", what: "combos" });
  const items = useCol("products"), cats = useCol("categories") || [], groups = useCol("tax_groups") || [], nav = useNavigate();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = items ? items.filter(live).filter(p => !!p.combo && BS.ok({ brandId: (cats || []).find((c: Row) => c.id === p.categoryId)?.brandId })) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.sku || ""}`, header: sortHead("Name"), cell: ({ row }) => nameImg(row.original), meta: meta("Name"), enableHiding: false },
    { id: "choices", accessorFn: r => (r.combo?.groups || []).map((g: any) => g.name || "Group").join(", "), header: sortHead("Choices"),
      cell: ({ getValue }) => getValue() ? <span className="block max-w-md truncate">{getValue()}</span> : <span className="text-amber-600 dark:text-amber-500">No choices yet</span>, meta: meta("Choices") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ getValue }) => <span className="tabular-nums">{money(getValue())}</span>, meta: meta("Price", "text-right") },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
  ];
  return (
    <>
      <Head title="Combos" desc="Sets of items sold together for one price, with choices in each group." onNew={del2.on ? undefined : () => setEdit("new")} label="Add combo" view={del2.button(((items ? items.filter(p => p.deleted && !!p.combo) : null) || []).length)} />
      <ListTable toolbar={BS.filter} columns={del2.cols(columns)} data={del2.on ? (items ? items.filter(p => p.deleted && !!p.combo) : null) : rows} search="name" searchPlaceholder="Search combos..." exportName="Combos" onRowClick={del2.on ? del2.open : r => nav("/catalog/items/" + r.id)}
        empty={del2.empty("No combos yet.")} />
      <EditDrawer col="products" row={edit} fields={comboFields(cats, groups)} title="Combo" idPrefix="pro" onClose={() => setEdit(null)}
        defaults={{ values: { sku: nextSku(items || [], "CB"), taxGroup: defTax(groups) }, data: { combo: { groups: [] }, pricingMethod: "fixed", costingMethod: "ingredients", sellingMethod: "unit" } }}
        check={(d, id) => skuTaken(items || [], d.sku, id)} onSaved={(id, isNew) => isNew && nav("/catalog/items/" + id)} />
    </>
  );
}

export function Categories() {
  const BS = useBrandStore();
  const del3 = useDeleted({ col: "categories", what: "categories" });
  const cats = useCol("categories"), items = useCol("products") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = cats ? cats.filter(live).filter(c => !c.channel && BS.ok({ brandId: c.brandId })) : null;
  const n = (id: string) => items.filter(p => live(p) && !p.combo && p.categoryId === id).length;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "reference", accessorFn: r => r.reference || "", header: sortHead("Reference"), meta: meta("Reference") },
    { id: "items", accessorFn: r => n(r.id), header: sortHead("Items"), meta: meta("Items", "text-right"),
      cell: ({ row, getValue }) => <Link to={"/catalog/items?cat=" + row.original.id} onClick={e => e.stopPropagation()} className="whitespace-nowrap text-blue-600 hover:underline dark:text-blue-500">{getValue()} {getValue() === 1 ? "Item" : "Items"}</Link> },
  ];
  return (
    <>
      <Head title="Categories" desc="Group your items into categories for the menu, the POS and reports." onNew={del3.on ? undefined : () => setEdit("new")} label="Add category" view={del3.button(((cats ? cats.filter(c => c.deleted && !c.channel) : null) || []).length)} />
      <ListTable toolbar={BS.filter} columns={del3.cols(columns)} data={del3.on ? (cats ? cats.filter(c => c.deleted && !c.channel) : null) : rows} search="name" searchPlaceholder="Search categories..." exportName="Categories" onRowClick={del3.on ? del3.open : setEdit} empty={del3.empty("No categories yet.")} />
      <EditDrawer col="categories" row={edit} title="Category" onClose={() => setEdit(null)}
        fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }]}
        onDelete={async r => { const k = n(r.id); if (k && !confirm(`${k} ${k === 1 ? "item is" : "items are"} in this category. ${k === 1 ? "It keeps" : "They keep"} it until moved, and ${k === 1 ? "shows" : "show"} without a category on the menu meanwhile.\n\nDelete anyway?`)) return "Not deleted."; await softDelete("categories", r.id); }} />
    </>
  );
}

/** Catalog → Modifiers: two tabs, the modifiers and every modifier option */
export function Modifiers() {
  const [sp, setSp] = useSearchParams(), tab = sp.get("view") === "options" ? "options" : "modifiers";
  return (
    <>
      <Tabs value={tab} onValueChange={v => setSp(v === "options" ? { view: "options" } : {}, { replace: true })} className="mb-6">
        <TabsList variant="solid"><TabsTrigger value="modifiers">Modifiers</TabsTrigger><TabsTrigger value="options">Modifier options</TabsTrigger></TabsList>
      </Tabs>
      {tab === "options" ? <ModOptions /> : <ModList />}
    </>);
}

function ModOptions() {
  const del6 = useDeleted({ col: "modifier_options", what: "modifier options" });
  const opts = useCol("modifier_options"), mods = useCol("modifiers") || [], groups = useCol("tax_groups") || [], nav = useNavigate();
  const modName = (id: string) => String(mods.find(m => m.id === id)?.name || "—");
  const rows = opts ? opts.filter(o => live(o) && mods.some(m => m.id === o.modifierId && live(m))) : null;
  const tg = (gid: string) => String(groups.find(g => g.id === gid)?.name || "—");
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.sku || ""}`, header: sortHead("Name"), cell: ({ row }) => nameImg(row.original), meta: meta("Name"), enableHiding: false },
    { id: "modifier", accessorFn: r => modName(r.modifierId), header: sortHead("Modifier"), filterFn: "arrIncludesSome", meta: meta("Modifier") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ getValue }) => getValue() ? <span className="tabular-nums">{money(getValue())}</span> : <Badge variant="neutral">Free</Badge>, meta: meta("Price", "text-right") },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
    { id: "tax", accessorFn: r => tg(r.taxGroup), header: sortHead("Tax group"), meta: meta("Tax group") },
  ];
  return (
    <>
      <Head title="Modifier options" desc="Every option of every modifier. Open one for its price, ingredients, allergens and tags; add options from a modifier's page." view={del6.button(((opts ? opts.filter(o => o.deleted) : null) || []).length)} />
      <ListTable columns={del6.cols(columns)} data={del6.on ? (opts ? opts.filter(o => o.deleted) : null) : rows} search="name" searchPlaceholder="Search options..." exportName="Modifier options"
        filters={[{ column: "modifier", title: "Modifier", type: "checkbox", options: mods.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(m => ({ label: String(m.name), value: String(m.name) })) }]}
        onRowClick={del6.on ? del6.open : r => nav("/catalog/options/" + r.id)} empty={del6.empty("No modifier options yet.")} />
    </>);
}

function ModList() {
  const del4 = useDeleted({ col: "modifiers", what: "modifiers" });
  const mods = useCol("modifiers"), opts = useCol("modifier_options") || [], items = useCol("products") || [], nav = useNavigate();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = mods ? mods.filter(live) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "options", accessorFn: r => opts.filter(o => live(o) && o.modifierId === r.id).map(o => o.name).join(", "), header: sortHead("Options"),
      cell: ({ getValue }) => <span className="block max-w-md truncate">{getValue() || "—"}</span>, meta: meta("Options") },
    { id: "items", accessorFn: r => items.filter(p => live(p) && (p.modifiers || []).some((l: any) => l.modifierId === r.id)).length, header: sortHead("Linked items"), meta: meta("Linked items", "text-right"),
      cell: ({ row, getValue }) => <Link to={"/catalog/items?modifier=" + row.original.id} onClick={e => e.stopPropagation()} className="whitespace-nowrap text-blue-600 hover:underline dark:text-blue-500">{getValue()} {getValue() === 1 ? "Item" : "Items"}</Link> },
  ];
  return (
    <>
      <Head title="Modifiers" desc="Extras and choices for items, like sauces or sizes. Open a modifier for its options." onNew={del4.on ? undefined : () => setEdit("new")} label="Add modifier" view={del4.button(((mods ? mods.filter(m => m.deleted) : null) || []).length)} />
      <ListTable columns={del4.cols(columns)} data={del4.on ? (mods ? mods.filter(m => m.deleted) : null) : rows} search="name" searchPlaceholder="Search modifiers..." exportName="Modifiers" onRowClick={del4.on ? del4.open : r => nav("/catalog/modifiers/" + r.id)} empty={del4.empty("No modifiers yet.")} />
      <EditDrawer col="modifiers" row={edit} title="Modifier" fields={modifierFields} onClose={() => setEdit(null)} onSaved={(id, isNew) => isNew && nav("/catalog/modifiers/" + id)}
        check={d => (mods || []).some(x => live(x) && String(x.name).toLowerCase() === String(d.name).trim().toLowerCase()) ? "Another modifier has this name." : undefined} />
    </>
  );
}

export function Variants() {
  const del5 = useDeleted({ col: "variant_sets", what: "variant sets" });
  const sets = useCol("variant_sets"), items = useCol("products") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = sets ? sets.filter(live) : null;
  const used = (id: string) => items.filter(p => live(p) && p.variantSetId === id).length;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "options", accessorFn: r => (r.options || []).join(", "), header: sortHead("Options"),
      cell: ({ row }) => <span className="flex flex-wrap gap-1.5">{(row.original.options || []).map((o: string) => <Badge key={o} variant="neutral">{o}</Badge>)}</span>, meta: meta("Options") },
    { id: "items", accessorFn: r => used(r.id), header: sortHead("Items"), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>, meta: meta("Items", "text-right") },
  ];
  return (
    <>
      <Head title="Variants" desc="Sets of versions an item can come in, like Size: Small, Medium, Large. Use them from an item's page." onNew={del5.on ? undefined : () => setEdit("new")} label="Add variant set" view={del5.button(((sets ? sets.filter(x => x.deleted) : null) || []).length)} />
      <ListTable columns={del5.cols(columns)} data={del5.on ? (sets ? sets.filter(x => x.deleted) : null) : rows} search="name" searchPlaceholder="Search variants..." exportName="Variants" onRowClick={del5.on ? del5.open : setEdit} empty={del5.empty("No variant sets yet.")} />
      <EditDrawer col="variant_sets" row={edit} title="Variant set" idPrefix="vs" fields={variantSetFields} onClose={() => setEdit(null)}
        check={(d, id) => (sets || []).some(x => live(x) && x.id !== id && String(x.name).toLowerCase() === String(d.name).trim().toLowerCase()) ? "Another variant set has this name." : undefined}
        onDelete={async r => { const n = used(r.id); if (n) return `${n} ${n === 1 ? "item uses" : "items use"} this variant set. Its items keep their variants, so it can't be deleted.`; await softDelete("variant_sets", r.id); }} />
    </>
  );
}
