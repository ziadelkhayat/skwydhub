// Catalog: Items, Categories and Modifiers under the Tremor Dashboard template's Settings tabs, each a Details table
// (search, filters, sortable columns) with a drawer to create or edit.
import type { PanelField } from "../ui/filter-lib";
import { Info } from "../ui/Info";
import { useBrandStore } from "../ui/BrandStore";
import { Thumb } from "../ui/Photo";
import { useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { RiAlertLine, RiApps2Line, RiArchive2Line, RiArchiveLine, RiArrowLeftRightLine, RiBankCardLine, RiBookOpenLine, RiBriefcaseLine, RiBuilding2Line, RiCalendarLine, RiChat3Line, RiCheckboxBlankCircleLine, RiCoupon3Line, RiDashboardLine, RiDeviceLine, RiDiscountPercentLine, RiEqualizerLine, RiExchangeDollarLine, RiFileList3Line, RiFileTextLine, RiFolderLine, RiGift2Line, RiGlobalLine, RiGroupLine, RiHammerLine, RiHeart3Line, RiInboxLine, RiLineChartLine, RiListCheck2, RiMapPinLine, RiMegaphoneLine, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line, RiPriceTagLine, RiQuestionAnswerLine, RiReceiptLine, RiRestaurantLine, RiScales3Line, RiSettings3Line, RiShieldUserLine, RiShoppingBag3Line, RiShoppingCartLine, RiStackLine, RiStore2Line, RiTaskLine, RiTimeLine, RiTruckLine, RiUserLine, RiWallet3Line } from "@remixicon/react";
import { RiTeamLine, RiPieChart2Line } from "@remixicon/react";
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
import { comboFields, defTax, itemFields, modifierFields, nextSku, restoreItem, skuTaken } from "../catalog-lib";
import { useDeleted } from "../ui/deleted-lib";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const name = (r: Row) => <span className="font-medium text-gray-900 dark:text-gray-50">{r.name}</span>;
const nameImg = (r: Row) => <span className="flex items-center gap-3"><Thumb url={r.imageUrl} />{name(r)}</span>;

/** the section's title, its tabs and the page's main button */
/** a section's title and tabs; a tab can also stay selected on other addresses (its third entry) */
// an icon for every section tab, by its name
const TAB_ICON: Record<string, React.ComponentType<{ className?: string }>> = { Items: RiShoppingBag3Line, Categories: RiFolderLine, Modifiers: RiEqualizerLine, Combos: RiStackLine, Allergens: RiAlertLine,
  Stock: RiArchiveLine, Purchasing: RiShoppingCartLine, Transfers: RiArrowLeftRightLine, Production: RiHammerLine, Counts: RiListCheck2, Adjustments: RiScales3Line,
  "Order transactions": RiReceiptLine, Suppliers: RiTruckLine, Warehouses: RiBuilding2Line, General: RiSettings3Line, Brands: RiPriceTag3Line, Stores: RiStore2Line,
  Users: RiUserLine, Roles: RiShieldUserLine, Taxes: RiPercentLine, "Payment methods": RiBankCardLine, Devices: RiDeviceLine, Charges: RiMoneyDollarCircleLine,
  Applications: RiApps2Line, Reasons: RiQuestionAnswerLine, Tags: RiPriceTagLine, Currency: RiExchangeDollarLine, "Kitchen flows": RiRestaurantLine,
  "Delivery zones": RiMapPinLine, "Ordering page": RiGlobalLine, Overview: RiDashboardLine, Promotions: RiMegaphoneLine, Discounts: RiDiscountPercentLine,
  Coupons: RiCoupon3Line, "Gift cards": RiGift2Line, Loyalty: RiHeart3Line, "Time clock": RiTimeLine, Schedule: RiCalendarLine, Payroll: RiWallet3Line,
  Tasks: RiTaskLine, Requests: RiInboxLine, Documents: RiFileTextLine, "Knowledge base": RiBookOpenLine, "Team chat": RiChat3Line,
  Sales: RiLineChartLine, Inventory: RiArchive2Line, Business: RiBriefcaseLine, Employees: RiTeamLine, Analysis: RiPieChart2Line, Orders: RiFileList3Line, Payments: RiBankCardLine, Customers: RiGroupLine };
const tabIcon = (l: string) => { const I = TAB_ICON[l] || RiCheckboxBlankCircleLine; return <I className="size-4 shrink-0" aria-hidden="true" />; };
export function Section({ title, tabs }: { title: string; tabs: ([string, string] | [string, string, string[]])[] }) {
  const { pathname } = useLocation();
  return (
    <>
      <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}</h1>
      <TabNavigation className="mt-4 sm:mt-6 lg:mt-10">
        {tabs.map(([href, l, also]) => <TabNavigationLink key={href} asChild active={pathname === href || !!also?.includes(pathname)}><Link to={href}><span className="flex items-center gap-1.5">{tabIcon(l)}{l}</span></Link></TabNavigationLink>)}
      </TabNavigation>
      <div className="pt-6"><Outlet /></div>
    </>
  );
}
export const CatalogLayout = () => <Section title="Catalog" tabs={[["/catalog/items", "Items"], ["/catalog/categories", "Categories"], ["/catalog/modifiers", "Modifiers"], ["/catalog/combos", "Combos"], ["/catalog/allergens", "Allergens"]]} />;

const fixedPrice = (d: Record<string, any>) => d.pricingMethod !== "open" && d.price == null ? "Enter the price, or choose open price." : undefined;

export function Head({ title, desc, onNew, label, extra, view }: { title: string; desc: string; onNew?: () => void; label?: string; extra?: React.ReactNode; view?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h2 className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-50">{title}<Info text={desc} /></h2></div>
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
  // the Filter panel, as Foodics' products filter
  const sets = useCol("settings") || [], tdoc: any = sets.find(x => x.id === "tags") || {}, ptags: any[] = (tdoc.list || []).filter((t: any) => t.type === "product" && !t.deleted), ptOn: Record<string, string[]> = (tdoc.on || {}).product || {};
  const allg: any = sets.find(x => x.id === "allergens") || {}, YN: [string, string][] = [["yes", "Yes"], ["no", "No"]];
  const itemPanel: PanelField<Row>[] = [
    { id: "name", label: "Name", type: "text", get: r => [r.name, r.nameAr] },
    { id: "sku", label: "SKU", type: "text", get: r => [r.sku, ...kidsOf(r).map(k => k.sku)] },
    { id: "barcode", label: "Barcode", type: "text", get: r => r.barcode },
    { id: "col:category", label: "Categories", type: "choice", options: cats.filter(c => live(c) && !c.channel).map(c => [String(c.name), String(c.name)] as [string, string]), get: r => catName(r.categoryId) },
    { id: "mods", label: "Modifiers", type: "choice", options: mods.filter(live).map(m => [m.id, String(m.name)] as [string, string]), get: r => (r.modifiers || []).map((l: any) => l.modifierId) },
    { id: "ingr", label: "Have ingredients", type: "choice", options: YN, get: r => (r.ingredients || []).length ? "yes" : "no" },
    { id: "hastags", label: "Has tags", type: "choice", options: YN, get: r => (ptOn[r.id] || []).length ? "yes" : "no" },
    ...(ptags.length ? [{ id: "tags", label: "Tags", type: "choice" as const, options: ptags.map(t => [t.id, String(t.name)] as [string, string]), get: (r: Row) => ptOn[r.id] || [] }] : []),
    { id: "tax", label: "Tax groups", type: "choice", options: groups.filter(live).map(g => [g.id, String(g.name)] as [string, string]), get: r => r.taxGroup || "" },
    { id: "costing", label: "Costing method", type: "choice", options: [["ingredients", "From ingredients"], ["fixed", "Fixed cost"]], get: r => r.costingMethod || "ingredients" },
    { id: "pricing", label: "Pricing method", type: "choice", options: [["fixed", "Fixed"], ["open", "Open"]], get: r => r.pricingMethod || "fixed" },
    { id: "allergens", label: "Allergens", type: "choice", options: ((Array.isArray(allg.list) ? allg.list : []) as string[]).map(a => [a, a] as [string, string]), get: r => r.allergens || [] },
    { id: "created", label: "Created after", type: "after", get: r => r.createdAt || "" },
  ];
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.sku || ""}`, header: sortHead("Name"), meta: meta("Name"), enableHiding: false,
      cell: ({ row }) => <span className={cx("flex items-center gap-2", row.depth > 0 && "pl-14")}>
        {row.getCanExpand() ? <button type="button" aria-label={row.getIsExpanded() ? "Hide variants" : "Show variants"} aria-expanded={row.getIsExpanded()}
          onClick={e => { e.stopPropagation(); row.toggleExpanded(); }} className="-ml-1 rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:hover:text-gray-50">
          <RiArrowRightSLine className={cx("size-4 transition-transform", row.getIsExpanded() && "rotate-90")} aria-hidden="true" /></button> : row.depth === 0 && !del1.on ? <span className="w-6" /> : null}
        {nameImg(row.original)}{row.getCanExpand() && <Badge variant="neutral">{row.subRows.length} variant{row.subRows.length === 1 ? "" : "s"}</Badge>}</span> },
    { id: "category", accessorFn: r => catName(r.categoryId), header: sortHead("Category"), filterFn: "arrIncludesSome", meta: meta("Category") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ row, getValue }) => { const ks = kidsOf(row.original), pr = ks.map(k => +k.price || 0);
        return <span className="tabular-nums">{ks.length ? (Math.min(...pr) === Math.max(...pr) ? money(pr[0]) : `${money(Math.min(...pr))} – ${money(Math.max(...pr))}`) : row.original.pricingMethod === "open" ? "Open" : money(getValue())}</span>; }, meta: meta("Price", "text-right") },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
  ];
  return (
    <>
      <Head title="Items" desc="The products you sell. Open an item for its modifiers and ingredients." onNew={del1.on ? undefined : () => setEdit("new")} label="Add item" view={del1.button(((items ? items.filter(p => p.deleted && !p.combo && !(items.some(x => x.deleted && (x.variants || []).some((v: any) => v.productId === p.id)))) : null) || []).length)} />
      {modQ && <div className="mb-3 flex flex-wrap items-center gap-2 text-sm"><span className="text-gray-600 dark:text-gray-400">Items that use <b className="font-medium text-gray-900 dark:text-gray-50">{String(modOn?.name || "this modifier")}</b></span>
        <Button variant="ghost" className="px-2 py-1 text-blue-600 dark:text-blue-500" onClick={() => setSp({}, { replace: true })}>Show all items</Button></div>}
      <ListTable bs={BS} bsScope="brand" key={(catQ || "") + (modQ || "")} initialFilters={catQ && cats.some(c => c.id === catQ) ? [{ id: "category", value: [String(cats.find(c => c.id === catQ)?.name)] }] : undefined} subRows={del1.on ? undefined : r => { const k = kidsOf(r); return k.length ? k : undefined; }} columns={del1.cols(columns)} data={del1.on ? (items ? items.filter(p => p.deleted && !p.combo && !(items.some(x => x.deleted && (x.variants || []).some((v: any) => v.productId === p.id)))) : null) : rows} search="name" searchPlaceholder="Search items..." io={del1.on ? undefined : { col: "products", name: "Items", fields: itemFields(cats, groups), all: items, key: "sku", idPrefix: "pro", check: d => fixedPrice(d),
          defaults: { pricingMethod: "fixed", costingMethod: "ingredients", taxGroup: defTax(groups), sellingMethod: "unit", modifiers: [], ingredients: [] } }} onRowClick={del1.on ? del1.open : r => nav("/catalog/items/" + r.id)}
        panel={itemPanel}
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
    { id: "category", accessorFn: r => String(cats.find(c => c.id === r.categoryId)?.name || "—"), header: sortHead("Category"), filterFn: "arrIncludesSome", meta: meta("Category") },
    { id: "price", accessorFn: r => +r.price || 0, header: sortHead("Price"), cell: ({ getValue }) => <span className="tabular-nums">{money(getValue())}</span>, meta: meta("Price", "text-right") },
    { id: "sku", accessorFn: r => r.sku || "", header: sortHead("SKU"), meta: meta("SKU") },
  ];
  return (
    <>
      <Head title="Combos" desc="Sets of items sold together for one price, with choices in each group." onNew={del2.on ? undefined : () => setEdit("new")} label="Add combo" view={del2.button(((items ? items.filter(p => p.deleted && !!p.combo) : null) || []).length)} />
      <ListTable bs={BS} bsScope="brand" columns={del2.cols(columns)} data={del2.on ? (items ? items.filter(p => p.deleted && !!p.combo) : null) : rows} search="name" searchPlaceholder="Search combos..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "sku", label: "SKU", type: "text" as const, get: (r: any) => r.sku }, { id: "barcode", label: "Barcode", type: "text" as const, get: (r: any) => r.barcode }, { id: "ref", label: "Reference", type: "text" as const, get: (r: any) => r.reference }]} io={del2.on ? undefined : { col: "products", name: "Combos", fields: comboFields(cats, groups), all: items, key: "sku", exportOnly: true }} onRowClick={del2.on ? del2.open : r => nav("/catalog/items/" + r.id)}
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
      <ListTable bs={BS} bsScope="brand" columns={del3.cols(columns)} data={del3.on ? (cats ? cats.filter(c => c.deleted && !c.channel) : null) : rows} search="name" searchPlaceholder="Search categories..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "ref", label: "Reference", type: "text" as const, get: (r: any) => r.reference }]} io={del3.on ? undefined : { col: "categories", name: "Categories", fields: [{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }], all: cats ? cats.filter(c => !c.channel) : null, key: "name" }} onRowClick={del3.on ? del3.open : setEdit} empty={del3.empty("No categories yet.")} />
      <EditDrawer col="categories" row={edit} title="Category" onClose={() => setEdit(null)}
        fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }]}
        onDelete={async r => { const k = n(r.id); if (k && !confirm(`${k} ${k === 1 ? "item is" : "items are"} in this category. ${k === 1 ? "It keeps" : "They keep"} it until moved, and ${k === 1 ? "shows" : "show"} without a category on the menu meanwhile.\n\nDelete anyway?`)) return "Not deleted."; await softDelete("categories", r.id); }} />
    </>
  );
}

export function Modifiers() {
  const del4 = useDeleted({ col: "modifiers", what: "modifiers" });
  const mods = useCol("modifiers"), opts = useCol("modifier_options") || [], items = useCol("products") || [], nav = useNavigate();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = mods ? mods.filter(live) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""} ${r.reference || ""}`, header: sortHead("Name"), cell: ({ row }) => name(row.original), meta: meta("Name"), enableHiding: false },
    { id: "reference", accessorFn: r => String(r.reference || ""), header: sortHead("Reference"), cell: ({ getValue }) => getValue() || <span className="text-gray-400">—</span>, meta: meta("Reference") },
    { id: "options", accessorFn: r => opts.filter(o => live(o) && o.modifierId === r.id).length, header: sortHead("Options"), meta: meta("Options", "text-right"),
      cell: ({ row, getValue }) => <Link to={"/catalog/modifiers/" + row.original.id} onClick={e => e.stopPropagation()} className="whitespace-nowrap text-blue-600 hover:underline dark:text-blue-500">{getValue()} {getValue() === 1 ? "Option" : "Options"}</Link> },
    { id: "items", accessorFn: r => items.filter(p => live(p) && (p.modifiers || []).some((l: any) => l.modifierId === r.id)).length, header: sortHead("Linked items"), meta: meta("Linked items", "text-right"),
      cell: ({ row, getValue }) => <Link to={"/catalog/items?modifier=" + row.original.id} onClick={e => e.stopPropagation()} className="whitespace-nowrap text-blue-600 hover:underline dark:text-blue-500">{getValue()} {getValue() === 1 ? "Item" : "Items"}</Link> },
  ];
  return (
    <>
      <Head title="Modifiers" desc="Extras and choices for items, like sauces or sizes. Open a modifier for its options." onNew={del4.on ? undefined : () => setEdit("new")} label="Add modifier" view={del4.button(((mods ? mods.filter(m => m.deleted) : null) || []).length)} />
      <ListTable columns={del4.cols(columns)} data={del4.on ? (mods ? mods.filter(m => m.deleted) : null) : rows} search="name" searchPlaceholder="Search modifiers..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "ref", label: "Reference", type: "text" as const, get: (r: any) => r.reference }]} io={del4.on ? undefined : { col: "modifiers", name: "Modifiers", fields: modifierFields, all: mods, key: "name" }} onRowClick={del4.on ? del4.open : r => nav("/catalog/modifiers/" + r.id)} empty={del4.empty("No modifiers yet.")} />
      <EditDrawer col="modifiers" row={edit} title="Modifier" fields={modifierFields} onClose={() => setEdit(null)} onSaved={(id, isNew) => isNew && nav("/catalog/modifiers/" + id)}
        check={d => (mods || []).some(x => live(x) && String(x.name).toLowerCase() === String(d.name).trim().toLowerCase()) ? "Another modifier has this name." : undefined} />
    </>
  );
}

