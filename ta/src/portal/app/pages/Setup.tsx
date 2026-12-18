// Brands, charges and roles (Settings) and suppliers and warehouses (Inventory), on the Tremor Dashboard frame. Same
// fields, checks and saved data as the old generic pages: a brand with stores, a role in use or a charge's delivery zones
// are checked before deleting; codes and references get the next free number (SUP-001, W01).
import { useBrandStore } from "../ui/BrandStore";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { newId, put, softDelete, useCol, type Row } from "@/lib/db";
import { money } from "@/lib/util";
import { PERMS } from "@/skwyd/crud/perms";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { EditDrawer, type Field } from "../ui/EditDrawer";
import { ListTable } from "../ui/ListTable";
import { useDeleted } from "../ui/deleted-lib";
import { SUPPLIER_FIELDS } from "../invdocs-lib";
import { Err } from "../ui/Sections";
import { roleIdsOf } from "../users-lib";
import { Head } from "./Catalog";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const strong = (s?: string | null) => <span className="font-medium text-gray-900 dark:text-gray-50">{s}</span>;
const when = (s?: string) => s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const sameName = (rows: Row[], name: string | number | null | undefined, id: string | null, what: string) =>
  rows.some(r => live(r) && r.id !== id && String(r.name || "").trim().toLowerCase() === String(name || "").trim().toLowerCase()) ? `Another ${what} has this name.` : undefined;

/* ---------------- Brands ---------------- */
export function Brands() {
  const del1 = useDeleted({ col: "brands", what: "brands" });
  const brands = useCol("brands"), stores = useCol("branches") || [], [edit, setEdit] = useState<Row | "new" | null>(null), nav = useNavigate();
  const n = (id: string) => stores.filter(b => live(b) && b.brandId === id).length;
  const rows = brands ? brands.filter(b => !b.deleted) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Brand"), cell: ({ row }) => strong(row.original.name), meta: meta("Brand"), enableHiding: false },
    { id: "ar", accessorFn: r => r.nameAr || "—", header: sortHead("Name localized"), meta: meta("Name localized") },
    { id: "stores", accessorFn: r => n(r.id), header: sortHead("Stores"), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>, meta: meta("Stores", "text-right") },
    { id: "created", accessorFn: r => r.createdAt || "", header: sortHead("Created"), cell: ({ row }) => when(row.original.createdAt), meta: meta("Created") },
  ];
  return (
    <>
      <Head title="Brands" desc="A brand for each concept you run. Every store, menu and ordering page belongs to a brand. Open a brand for its receipt, call center and app settings." onNew={del1.on ? undefined : () => setEdit("new")} label="Add brand" view={del1.button(((brands ? brands.filter(b => b.deleted) : null) || []).length)} />
      <ListTable columns={del1.cols(columns)} data={del1.on ? (brands ? brands.filter(b => b.deleted) : null) : rows} search="name" searchPlaceholder="Search brands..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }]} exportName="Brands" empty={del1.empty("No brands yet.")} onRowClick={del1.on ? del1.open : r => { void nav("/settings/brands/" + r.id); }} />
      <EditDrawer col="brands" row={edit} title="Brand" idPrefix="brd" onClose={() => setEdit(null)} onSaved={(id, isNew) => { if (isNew) void nav("/settings/brands/" + id); }}
        fields={[{ k: "name", l: "Brand name", req: true }, { k: "nameAr", l: "Name localized" }]}
        check={(d, id) => sameName(brands || [], d.name, id, "brand")}
        onDelete={async r => { const k = n(r.id); if (k) return `Delete this brand's ${k} store${k === 1 ? "" : "s"} first (Settings → Stores).`; await softDelete("brands", r.id); }} />
    </>
  );
}

/* ---------------- Charges ---------------- */
const OT3: [string, string][] = [["dinein", "In Store"], ["pickup", "Pickup"], ["delivery", "Delivery"]];
export function Charges() {
  const BS = useBrandStore();
  const del2 = useDeleted({ col: "charges", what: "charges" });
  const charges = useCol("charges"), groups = useCol("tax_groups") || [], brands = useCol("brands") || [], stores = useCol("branches") || [], zones = useCol("zones") || [], sets = useCol("settings") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const dmap: Record<string, string> = (sets.find(x => x.id === "dcharges") as any)?.map || {};
  // a zone's delivery fee follows its delivery charge: deleting the charge or making it a percentage or open makes those zones' delivery free
  const zonesFree = (r: Row) => { const z = zones.filter(x => live(x) && dmap[x.id] === r.id); return z.length ? `${z.length === 1 ? "1 delivery zone uses" : z.length + " delivery zones use"} this charge (${z.map(x => x.name).join(", ")}). ${z.length === 1 ? "Its" : "Their"} delivery becomes free.` : ""; };
  const typeTxt = (t?: string) => t === "percent" ? "Percentage" : t === "open" ? "Open" : "Amount";
  const rows = charges ? charges.filter(c => !c.deleted && BS.ok(c)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.name).localeCompare(String(b.name))) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "type", accessorFn: r => typeTxt(r.type), header: sortHead("Type"), meta: meta("Type") },
    { id: "value", accessorFn: r => +r.value || 0, header: sortHead("Value"), cell: ({ row }) => <span className="tabular-nums">{row.original.type === "percent" ? (+row.original.value || 0) + "%" : row.original.type === "open" ? "Open" : money(row.original.value)}</span>, meta: meta("Value", "text-right") },
    { id: "ot", accessorFn: r => { const l: string[] = r.orderTypes || []; return l.length ? [...new Set(l.map(t => t === "fast" ? "dinein" : t))].map(t => OT3.find(o => o[0] === t)?.[1] || t).join(", ") : "All"; }, header: sortHead("Order types"), meta: meta("Order types") },
    { id: "zones", accessorFn: r => zones.filter(z => live(z) && dmap[z.id] === r.id).length, header: sortHead("Delivery zones"), cell: ({ getValue }) => getValue() ? <Badge variant="neutral">{getValue()}</Badge> : "—", meta: meta("Delivery zones") },
  ];
  const fields: Field[] = [
    { k: "name", l: "Name", req: true, ph: "e.g. Delivery charge, Service charge" }, { k: "nameAr", l: "Name localized" },
    { k: "type", l: "Type", t: "select", req: true, opts: [["fixed", "Amount"], ["percent", "Percentage"], ["open", "Open (entered at the POS)"]] },
    { k: "value", l: "Value", t: "number", ph: "e.g. 2 or 10", help: "An amount, or a percentage of the order. Not used for open charges." },
    { k: "taxGroup", l: "Tax group", t: "select", opts: groups.filter(live).map(g => [g.id, String(g.name)]) },
    { k: "orderTypes", l: "Order types", t: "multi", opts: OT3, help: "A delivery charge applies to Delivery only, to be used as a zone's delivery fee." },
    { k: "brandIds", l: "Brands", t: "multi", req: true, opts: brands.filter(live).map(b => [b.id, String(b.name)]) },
    { k: "branchIds", l: "Stores", t: "multi", req: true, opts: stores.filter(b => live(b) && b.active !== false).map(b => [b.id, String(b.name)]) },
    { k: "active", l: "Active", t: "switch" },
  ];
  return (
    <>
      <Head title="Charges" desc="Fees added to orders, like service or delivery charges. A delivery zone's fee comes from its delivery charge." onNew={del2.on ? undefined : () => setEdit("new")} label="Add charge" view={del2.button(((charges ? charges.filter(c => c.deleted) : null) || []).length)} />
      <ListTable bs={BS} columns={del2.cols(columns)} data={del2.on ? (charges ? charges.filter(c => c.deleted) : null) : rows} search="name" searchPlaceholder="Search charges..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "ctype", label: "Type", type: "choice" as const, options: [["fixed", "Amount"], ["percent", "Percentage"]] as [string, string][], get: (r: any) => r.type }]} exportName="Charges" empty={del2.empty("No charges yet.")} onRowClick={del2.on ? del2.open : setEdit} />
      <EditDrawer col="charges" row={edit} title="Charge" idPrefix="chg" fields={fields} onClose={() => setEdit(null)}
        defaults={{ values: { type: "fixed", orderTypes: ["delivery"], brandIds: brands.filter(live).map(b => b.id), branchIds: stores.filter(b => live(b) && b.active !== false).map(b => b.id), active: true } }}
        check={(d, id) => {
          if (d.type !== "open" && (d.value == null || !(+d.value >= 0))) return "Enter the value.";
          if (d.type === "percent" && +d.value > 100) return "A percentage can't be more than 100.";
          const old = id && (charges || []).find(c => c.id === id), w = old && (old.type || "fixed") === "fixed" && d.type !== "fixed" ? zonesFree(old) : "";
          if (w && !confirm(w + "\n\nSave anyway?")) return "Not saved. The delivery zones keep their fee.";
          if (d.type === "open") d.value = 0;
          return sameName(charges || [], d.name, id, "charge");
        }}
        onDelete={async r => { const w = zonesFree(r); if (w && !confirm(w + "\n\nDelete anyway?")) return "Not deleted."; await softDelete("charges", r.id); }} />
    </>
  );
}

/* ---------------- Roles ---------------- */
type Grp = { title: string; perms: [string, string, string][] };
const GROUPS: Grp[] = PERMS.reduce((a: Grp[], p) => { if (p[0].startsWith("@")) a.push({ title: p[0].slice(1).replace(/ Authorities$/, ""), perms: [] }); else a[a.length - 1]?.perms.push([p[0], p[1], p[2] || ""]); return a; }, []);
export function Roles() {
  const del3 = useDeleted({ col: "roles", what: "roles" });
  const roles = useCol("roles"), users = useCol("users") || [], [edit, setEdit] = useState<Row | "new" | null>(null);
  const used = (id: string) => users.filter(u => !u.deleted && roleIdsOf(u).includes(id)).length;
  const rows = roles ? roles.filter(live) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.description || ""}`, header: sortHead("Role"), meta: meta("Role"), enableHiding: false,
      cell: ({ row }) => <>{strong(row.original.name)}{row.original.description && <span className="block text-xs text-gray-500">{row.original.description}</span>}</> },
    { id: "bo", accessorFn: r => (r.permissions || []).filter((p: string) => !p.startsWith("pos_")).length, header: sortHead("Portal and apps"), meta: meta("Portal and apps"),
      cell: ({ row }) => { const p: string[] = row.original.permissions || [], k = p.filter(x => !x.startsWith("pos_")).length; return p.includes("bo_manage") ? <Badge variant="success">Manages settings</Badge> : k ? `${k} permissions` : <span className="text-gray-500">None</span>; } },
    { id: "pos", accessorFn: r => (r.permissions || []).filter((p: string) => p.startsWith("pos_")).length, header: sortHead("POS"), meta: meta("POS"), cell: ({ getValue }) => getValue() ? `${getValue()} permissions` : <span className="text-gray-500">No access</span> },
    { id: "users", accessorFn: r => used(r.id), header: sortHead("Users"), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}</span>, meta: meta("Users", "text-right") },
  ];
  return (
    <>
      <Head title="Roles" desc="What users can see and do in the portal, the POS and the Skwyd apps. Give roles to users in Users." onNew={del3.on ? undefined : () => setEdit("new")} label="Add role" view={del3.button(((roles ? roles.filter(r => r.deleted) : null) || []).length)} />
      <ListTable columns={del3.cols(columns)} data={del3.on ? (roles ? roles.filter(r => r.deleted) : null) : rows} search="name" searchPlaceholder="Search roles..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => r.name }]} exportName="Roles" empty={del3.empty("No roles yet.")} onRowClick={del3.on ? del3.open : setEdit} />
      <RoleDrawer row={edit} roles={roles || []} used={used} onClose={() => setEdit(null)} />
    </>
  );
}

function RoleDrawer({ row, roles, used, onClose }: { row: Row | "new" | null; roles: Row[]; used: (id: string) => number; onClose: () => void }) {
  const r = row && row !== "new" ? row : null, key = r?.id || (row ? "new" : ""), [seen, setSeen] = useState(key);
  const init = () => ({ name: String(r?.name || ""), nameAr: String(r?.nameAr || ""), perms: [...(r?.permissions || [])] as string[] });
  const [v, setV] = useState(init), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  if (key !== seen) { setSeen(key); setV(init()); setErr(""); }
  const tick = (ids: string[], on: boolean) => setV(o => ({ ...o, perms: on ? [...new Set([...o.perms, ...ids])] : o.perms.filter(p => !ids.includes(p)) }));
  async function save() {
    if (!v.name.trim()) return setErr("Enter a name.");
    const dup = sameName(roles, v.name, r?.id || null, "role"); if (dup) return setErr(dup);
    setBusy(true); setErr("");
    try { await put("roles", r?.id || newId("rol"), { name: v.name.trim(), nameAr: v.nameAr.trim() || null, permissions: v.perms, ...(r ? {} : { deleted: false }) }); onClose(); }
    catch { setErr("Couldn't save. Only the owner or an admin can change roles."); }
    setBusy(false);
  }
  async function remove() {
    if (!r) return; const n = used(r.id);
    if (n) return setErr(`${n} user${n === 1 ? " has" : "s have"} this role. Take it off ${n === 1 ? "them" : "those users"} first.`);
    if (!confirm(`Delete the ${r.name} role?`)) return;
    setBusy(true); try { await softDelete("roles", r.id); onClose(); } catch { setErr("Couldn't delete it."); } setBusy(false);
  }
  return (
    <Drawer open={!!row} onOpenChange={o => !o && !busy && onClose()}>
      {row ? (
        <DrawerContent className="sm:max-w-2xl">
          <DrawerHeader><DrawerTitle>{r ? String(r.name) : "New role"}</DrawerTitle><DrawerDescription className="mt-1 text-sm">{v.perms.length} permissions picked.</DrawerDescription></DrawerHeader>
          <DrawerBody>
            <form id="role-form" noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-col gap-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col space-y-2"><Label htmlFor="ro-n" className="font-medium">Name<span className="text-red-600 dark:text-red-500"> *</span></Label><Input id="ro-n" placeholder="e.g. Cashier" value={v.name} onChange={e => setV(o => ({ ...o, name: e.target.value }))} /></div>
                <div className="flex flex-col space-y-2"><Label htmlFor="ro-a" className="font-medium">Name localized</Label><Input id="ro-a" dir="auto" value={v.nameAr} onChange={e => setV(o => ({ ...o, nameAr: e.target.value }))} /></div>
              </div>
              {GROUPS.map(g => { const ids = g.perms.map(p => p[0]), all = ids.every(i => v.perms.includes(i)); return (
                <fieldset key={g.title} className="rounded-md border border-gray-200 p-4 dark:border-gray-800">
                  <div className="flex items-center justify-between gap-3"><legend className="text-sm font-semibold text-gray-900 dark:text-gray-50">{g.title}</legend>
                    <button type="button" className="text-sm text-blue-600 hover:underline dark:text-blue-500" onClick={() => tick(ids, !all)}>{all ? "Clear" : "Select all"}</button></div>
                  <div className="mt-3 space-y-3">{g.perms.map(([id, l, help]) => (
                    <Label key={id} className="flex items-start gap-2.5"><Checkbox className="mt-0.5" checked={v.perms.includes(id)} onCheckedChange={c => tick([id], c === true)} />
                      <span><span className="block font-medium">{l}</span>{help && <span className="text-xs text-gray-500">{help}</span>}</span></Label>))}</div>
                </fieldset>); })}
              <Err t={err} />
            </form>
          </DrawerBody>
          <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">
            <div className="flex gap-2"><DrawerClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DrawerClose>{r && <Button variant="destructive" disabled={busy} onClick={() => { void remove(); }}>Delete</Button>}</div>
            <Button type="submit" form="role-form" isLoading={busy}>{r ? "Save changes" : "Create"}</Button>
          </DrawerFooter>
        </DrawerContent>
      ) : null}
    </Drawer>
  );
}

/* ---------------- Suppliers ---------------- */
export function Suppliers() {
  const del4 = useDeleted({ col: "suppliers", what: "suppliers" });
  const sups = useCol("suppliers"), [edit, setEdit] = useState<Row | "new" | null>(null), nav = useNavigate();
  const next = () => "SUP-" + String((sups || []).reduce((mx, r) => { const m = /^SUP-?(\d+)$/i.exec(r.code || ""); return m ? Math.max(mx, +m[1]) : mx; }, 0) + 1).padStart(3, "0");
  const rows = sups ? sups.filter(x => !x.deleted) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => [r.name, r.code, r.contactName, r.phone, r.email].join(" "), header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "code", accessorFn: r => r.code || "—", header: sortHead("Code"), meta: meta("Code") },
    { id: "contact", accessorFn: r => r.contactName || "—", header: sortHead("Contact"), meta: meta("Contact") },
    { id: "phone", accessorFn: r => r.phone || "—", header: sortHead("Phone"), meta: meta("Phone") },
    { id: "email", accessorFn: r => r.email || "—", header: sortHead("Email"), meta: meta("Email") },
  ];
  return (
    <>
      <Head title="Suppliers" desc="Who you buy from. Pick them on purchase orders and purchasing." onNew={del4.on ? undefined : () => setEdit("new")} label="Add supplier" view={del4.button(((sups ? sups.filter(x => x.deleted) : null) || []).length)} />
      <ListTable columns={del4.cols(columns)} data={del4.on ? (sups ? sups.filter(x => x.deleted) : null) : rows} search="name" searchPlaceholder="Search name, code, contact..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => r.name }, { id: "code", label: "Supplier code", type: "text" as const, get: (r: any) => r.code }, { id: "contact", label: "Contact name", type: "text" as const, get: (r: any) => r.contactName }, { id: "phone", label: "Phone", type: "text" as const, get: (r: any) => r.phone }, { id: "email", label: "Email", type: "text" as const, get: (r: any) => r.email }]} io={del4.on ? undefined : { col: "suppliers", name: "Suppliers", fields: SUPPLIER_FIELDS, all: sups, key: "name", idPrefix: "sup" }} empty={del4.empty("No suppliers yet.")} onRowClick={del4.on ? del4.open : r => { void nav("/inventory/suppliers/" + r.id); }} />
      <EditDrawer col="suppliers" row={edit} title="Supplier" idPrefix="sup" onClose={() => setEdit(null)} defaults={{ values: { code: next() } }}
        fields={SUPPLIER_FIELDS} onSaved={(id, isNew) => { if (isNew) void nav("/inventory/suppliers/" + id); }}
        check={(d, id) => sameName(sups || [], d.name, id, "supplier")} onDelete={async r => { await softDelete("suppliers", r.id); }} />
    </>
  );
}

/* ---------------- Warehouses ---------------- */
export function Warehouses() {
  const del5 = useDeleted({ col: "warehouses", what: "warehouses" });
  const whs = useCol("warehouses"), brands = useCol("brands") || [], [edit, setEdit] = useState<Row | "new" | null>(null);
  const next = () => "W" + String(Math.max(0, ...(whs || []).map(w => +((/^W(\d+)$/i.exec(w.reference || "") || [])[1] || 0))) + 1).padStart(2, "0");
  const rows = whs ? whs.filter(x => !x.deleted).sort((a, b) => String(a.reference || "").localeCompare(String(b.reference || ""), undefined, { numeric: true }) || String(a.name).localeCompare(String(b.name))) : null;
  const lb = brands.filter(live), columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.reference || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "ref", accessorFn: r => r.reference || "—", header: sortHead("Reference"), meta: meta("Reference") },
    { id: "brand", accessorFn: r => String(brands.find(b => b.id === r.brandId)?.name || "—"), header: sortHead("Brand"), meta: meta("Brand") },
    { id: "address", accessorFn: r => r.address || "—", header: sortHead("Address"), cell: ({ getValue }) => <span className="block max-w-xs truncate">{getValue()}</span>, meta: meta("Address") },
  ];
  return (
    <>
      <Head title="Warehouses" desc="Places that keep stock outside your stores and send it to them with transfers." onNew={del5.on ? undefined : () => setEdit("new")} label="Add warehouse" view={del5.button(((whs ? whs.filter(x => x.deleted) : null) || []).length)} />
      <ListTable columns={del5.cols(columns)} data={del5.on ? (whs ? whs.filter(x => x.deleted) : null) : rows} search="name" searchPlaceholder="Search warehouses..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => r.name }, { id: "ref", label: "Reference", type: "text" as const, get: (r: any) => r.reference }]} io={del5.on ? undefined : { col: "warehouses", name: "Warehouses", fields: [{ k: "name", l: "Name", req: true }, { k: "brandId", l: "Brand", t: "select", req: true, opts: lb.map(b => [b.id, String(b.name)]) }, { k: "reference", l: "Reference", req: true }, { k: "address", l: "Address", t: "textarea" }], all: whs, key: "reference", idPrefix: "wh", check: (d, id) => (whs || []).some((x: Row) => !x.deleted && x.id !== id && String(x.name).trim().toLowerCase() === String(d.name).trim().toLowerCase()) ? `Another record is named "${d.name}"` : undefined }} empty={del5.empty("No warehouses yet.")} onRowClick={del5.on ? del5.open : setEdit} />
      <EditDrawer col="warehouses" row={edit} title="Warehouse" idPrefix="wh" onClose={() => setEdit(null)} defaults={{ values: { reference: next(), brandId: lb.length === 1 ? lb[0].id : "" } }}
        fields={[{ k: "name", l: "Name", req: true }, { k: "brandId", l: "Brand", t: "select", req: true, opts: lb.map(b => [b.id, String(b.name)]) }, { k: "reference", l: "Reference", req: true }, { k: "address", l: "Address", t: "textarea" }]}
        check={(d, id) => sameName(whs || [], d.name, id, "warehouse")} onDelete={async r => { await softDelete("warehouses", r.id); }} />
    </>
  );
}
