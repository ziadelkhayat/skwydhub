// Settings, as the Tremor Dashboard template's Settings: General (the business), Stores, Users, Taxes and Payment methods.
import { useNavigate } from "react-router";
import { useBrandStore } from "../ui/BrandStore";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { put, softDelete, useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Divider } from "@/portal/dashboard/src/components/Divider";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { EditDrawer, type Field } from "../ui/EditDrawer";
import { ListTable } from "../ui/ListTable";
import { useDeleted } from "../ui/deleted-lib";
import { useBiz } from "../lib";
import { Head, Section } from "./Catalog";
import { UserDrawer } from "./UserDrawer";
import { isAdminRow, roleIdsOf } from "../users-lib";

const live = (r: Row) => !r.deleted;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });
const strong = (s?: string | number | null) => <span className="font-medium text-gray-900 dark:text-gray-50">{s || "—"}</span>;
const onOff = (on: boolean, a = "Active", b = "Inactive") => <Badge variant={on ? "success" : "neutral"}>{on ? a : b}</Badge>;

export const SettingsLayout = () => <Section title="Settings" tabs={[["/settings/general", "General"], ["/settings/brands", "Brands"], ["/settings/stores", "Stores"], ["/settings/users", "Users"], ["/settings/roles", "Roles"], ["/settings/devices", "Devices"], ["/settings/charges", "Charges"], ["/settings/taxes", "Taxes"], ["/settings/payments", "Payment methods"], ["/settings/reasons", "Reasons"], ["/settings/tags", "Tags"], ["/settings/currency", "Currency"], ["/settings/kitchen-flows", "Kitchen flows"], ["/settings/applications", "Applications"]]} />;

const ZONES: string[] = (() => { try { return (Intl as any).supportedValuesOf("timeZone"); } catch { return ["Asia/Beirut", "Asia/Dubai", "Asia/Riyadh", "Europe/London", "UTC"]; } })();
const HOURS = Array.from({ length: 13 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

export function General() {
  const { co, ready } = useBiz();
  const [v, setV] = useState<Record<string, string> | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const cur = v || { name: String(co.name || ""), timeZone: String(co.timeZone || "Asia/Beirut"), currencySymbol: String(co.currencySymbol || ""), dayEnd: String(co.dayEnd || "00:00").slice(0, 5) };
  const set = (k: string, x: string) => setV({ ...cur, [k]: x });
  async function save() {
    setBusy(true); setMsg("");
    try { await put("settings", "company", cur); setV(null); setMsg("Saved."); } catch { setMsg("Couldn't save. Only the owner or an admin can change this."); }
    setBusy(false);
  }
  if (!ready) return <p className="text-sm text-gray-500">Loading…</p>;
  const sec = (id: string, title: string, desc: string, body: React.ReactNode) => (
    <section aria-labelledby={id}>
      <div className="grid grid-cols-1 gap-x-14 gap-y-8 md:grid-cols-3">
        <div><h2 id={id} className="scroll-mt-10 font-semibold text-gray-900 dark:text-gray-50">{title}</h2><p className="mt-1 text-sm leading-6 text-gray-500">{desc}</p></div>
        <div className="md:col-span-2"><div className="grid grid-cols-1 gap-4 sm:grid-cols-6">{body}</div></div>
      </div>
    </section>
  );
  return (
    <form noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="space-y-10">
      {sec("business", "Business", "Your business as staff and customers see it.", <>
        <div className="col-span-full sm:col-span-3"><Label htmlFor="g-name" className="font-medium">Business name</Label><Input id="g-name" className="mt-2" value={cur.name} onChange={e => set("name", e.target.value)} /></div>
        <div className="col-span-full sm:col-span-3"><Label htmlFor="g-acct" className="font-medium">Account number</Label><Input id="g-acct" className="mt-2" value={String(co.accountNo || "—")} disabled /></div>
      </>)}
      <Divider />
      {sec("time", "Time", "Reports and the Summary count by business day: from when the day ends to the next.", <>
        <div className="col-span-full sm:col-span-3"><Label htmlFor="g-tz" className="font-medium">Time zone</Label>
          <Select value={cur.timeZone} onValueChange={x => set("timeZone", x)}><SelectTrigger id="g-tz" className="mt-2"><SelectValue /></SelectTrigger>
            <SelectContent>{ZONES.map(z => <SelectItem key={z} value={z}>{z.replace(/_/g, " ")}</SelectItem>)}</SelectContent></Select></div>
        <div className="col-span-full sm:col-span-3"><Label htmlFor="g-day" className="font-medium">Business day ends at</Label>
          <Select value={cur.dayEnd} onValueChange={x => set("dayEnd", x)}><SelectTrigger id="g-day" className="mt-2"><SelectValue /></SelectTrigger>
            <SelectContent>{[...new Set([cur.dayEnd, ...HOURS])].sort().map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent></Select></div>
      </>)}
      <Divider />
      {sec("money", "Currency", "The main currency is set when the business starts and can't change.", <>
        <div className="col-span-full sm:col-span-3"><Label htmlFor="g-cur" className="font-medium">Currency</Label><Input id="g-cur" className="mt-2" value={String(co.currency || "USD")} disabled /></div>
        <div className="col-span-full sm:col-span-3"><Label htmlFor="g-sym" className="font-medium">Symbol</Label><Input id="g-sym" className="mt-2" placeholder="$" value={cur.currencySymbol} onChange={e => set("currencySymbol", e.target.value)} /></div>
      </>)}
      <Divider />
      <div className="flex items-center justify-end gap-4">
        {msg && <p className="text-sm text-gray-500" role="status">{msg}</p>}
        <Button type="submit" isLoading={busy} disabled={!v}>Save settings</Button>
      </div>
    </form>
  );
}

export function Stores() {
  const BS = useBrandStore();
  const stores = useCol("branches"), brands = useCol("brands") || [], nav = useNavigate();
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = stores ? stores.filter(s => live(s) && !s.settings?.deletedAt && (BS.store ? s.id === BS.store : BS.ok({ brandId: s.brandId }))) : null;
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.code || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "brand", accessorFn: r => String(brands.find(b => b.id === r.brandId)?.name || "—"), header: sortHead("Brand"), meta: meta("Brand") },
    { id: "code", accessorFn: r => r.code || "", header: sortHead("Reference"), meta: meta("Reference") },
    { id: "city", accessorFn: r => r.city || "", header: sortHead("City"), meta: meta("City") },
    { id: "phone", accessorFn: r => r.phone || "", header: sortHead("Phone"), meta: meta("Phone") },
    { id: "status", accessorFn: r => (r.active === false ? "Inactive" : "Active"), header: sortHead("Status"), cell: ({ row }) => onOff(row.original.active !== false), meta: meta("Status") },
  ];
  const fields: Field[] = [{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "brandId", l: "Brand", t: "select", req: true, opts: brands.filter(live).map(b => [b.id, String(b.name)]) },
    { k: "code", l: "Reference" }, { k: "phone", l: "Phone" }, { k: "city", l: "City" }, { k: "address", l: "Address" }];
  return (
    <>
      <Head title="Stores" desc="Your stores. New stores are added with a new subscription seat." />
      <ListTable bs={BS} bsScope="brand" columns={columns} data={rows} search="name" searchPlaceholder="Search stores..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "code", label: "Reference", type: "text" as const, get: (r: any) => r.code }, { id: "city", label: "City", type: "text" as const, get: (r: any) => r.city }, { id: "phone", label: "Phone", type: "text" as const, get: (r: any) => r.phone }]} exportName="Stores" onRowClick={r => { void nav("/settings/stores/" + r.id); }} empty="No stores yet." />
      <EditDrawer col="branches" row={edit} fields={fields} title="Store" onClose={() => setEdit(null)} />
    </>
  );
}

export function Users() {
  const BS = useBrandStore();
  const del1 = useDeleted({ col: "users", what: "users" });
  const users = useCol("users"), roles = useCol("roles") || [], stores = useCol("branches") || [];
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const rows = users ? users.filter(live).filter(u => u.role !== "owner").filter(BS.ok) : null;   // the account owner is not listed
  const roleName = (u: Row) => isAdminRow(u) ? (u.role === "owner" ? "Owner" : "Admin") : roleIdsOf(u).map(id => roles.find(r => r.id === id)?.name).filter(Boolean).join(", ") || "—";
  const storeNames = (u: Row) => { const ids: string[] = u.branchIds || []; if (isAdminRow(u) || !ids.length) return "All stores"; const n = ids.map(id => stores.find(s => s.id === id)?.name).filter(Boolean); return n.length ? n.join(", ") : "No stores"; };
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.email || ""} ${r.phone || ""} ${r.employeeNo || ""}`, header: sortHead("Name"),
      cell: ({ row }) => <>{strong(row.original.name)}{row.original.jobTitle && <span className="ml-2 text-xs text-gray-500">{row.original.jobTitle}</span>}</>, meta: meta("Name"), enableHiding: false },
    { id: "phone", accessorFn: r => r.phone || "", header: sortHead("Phone"), meta: meta("Phone") },
    { id: "role", accessorFn: r => roleName(r), header: sortHead("Roles"), filterFn: "arrIncludesSome", meta: meta("Roles") },
    { id: "stores", accessorFn: r => storeNames(r), header: sortHead("Stores"), cell: ({ getValue }) => <span className="block max-w-xs truncate">{getValue()}</span>, meta: meta("Stores") },
    { id: "portal", accessorFn: r => (r.userId ? "Active" : r.email ? "Invited" : "No"), header: sortHead("Portal"), cell: ({ getValue }) => <Badge variant={getValue() === "Active" ? "success" : "neutral"}>{getValue()}</Badge>, meta: meta("Portal") },
    { id: "pos", accessorFn: r => (r.hasPin || r.pinHash ? "PIN set" : "No PIN"), header: sortHead("POS"), cell: ({ getValue }) => onOff(getValue() === "PIN set", "PIN set", "No PIN"), meta: meta("POS") },
  ];
  return (
    <>
      <Head title="Users" desc="The people who sign in to the portal and the POS, with their roles and stores." onNew={del1.on ? undefined : () => setEdit("new")} label="Add user" view={del1.button(((users ? users.filter(u => u.deleted && !isAdminRow(u)) : null) || []).length)} />
      <ListTable bs={BS} columns={del1.cols(columns)} data={del1.on ? (users ? users.filter(u => u.deleted && !isAdminRow(u)) : null) : rows} search="name" searchPlaceholder="Search users..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => r.name }, { id: "email", label: "Email", type: "text" as const, get: (r: any) => r.email }, { id: "phone", label: "Phone", type: "text" as const, get: (r: any) => r.phone }, { id: "empno", label: "Employee number", type: "text" as const, get: (r: any) => r.employeeNo }]} exportName="Users" empty={del1.empty("No users yet.")} onRowClick={del1.on ? del1.open : setEdit}
        filters={[{ column: "role", title: "Roles", type: "checkbox", options: [...new Set((rows || []).map(roleName))].sort().map(n => ({ label: n, value: n })) }]} />
      <UserDrawer row={edit} users={users || []} roles={roles} stores={stores} onClose={() => setEdit(null)} />
    </>
  );
}

export function Taxes() {
  const del3 = useDeleted({ col: "tax_groups", what: "tax groups" });
  const del2 = useDeleted({ col: "taxes", what: "taxes" });
  const taxes = useCol("taxes"), groups = useCol("tax_groups"), products = useCol("products");
  const [edit, setEdit] = useState<Row | "new" | null>(null), [editG, setEditG] = useState<Row | "new" | null>(null);
  const tCols: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "rate", accessorFn: r => +r.rate || 0, header: sortHead("Rate"), cell: ({ getValue }) => <span className="tabular-nums">{getValue()}%</span>, meta: meta("Rate", "text-right") },
    { id: "inclusive", accessorFn: r => (r.inclusive ? "Inclusive" : "Exclusive"), header: sortHead("Pricing"), meta: meta("Pricing") },
  ];
  const gCols: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "taxes", accessorFn: r => (r.taxIds || []).map((id: string) => (taxes || []).find(t => t.id === id)?.name).filter(Boolean).join(", ") || "—", header: sortHead("Taxes"), meta: meta("Taxes") },
    { id: "reference", accessorFn: r => r.reference || "", header: sortHead("Reference"), meta: meta("Reference") },
  ];
  return (
    <div className="space-y-12">
      <section>
        <Head title="Taxes" desc="The tax rates you charge." onNew={del2.on ? undefined : () => setEdit("new")} label="Add tax" view={del2.button(((taxes ? taxes.filter(t => t.deleted) : null) || []).length)} />
        <ListTable columns={del2.cols(tCols)} data={del2.on ? (taxes ? taxes.filter(t => t.deleted) : null) : taxes ? taxes.filter(live) : null} search="name" searchPlaceholder="Search taxes..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "incl", label: "Included in prices", type: "choice" as const, options: [["yes", "Yes"], ["no", "No"]] as [string, string][], get: (r: any) => r.inclusive ? "yes" : "no" }]} io={del2.on ? undefined : { col: "taxes", name: "Taxes", fields: [{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "rate", l: "Rate (%)", t: "number", req: true }, { k: "inclusive", l: "Included in prices", t: "switch" }], all: taxes, key: "name" }} onRowClick={del2.on ? del2.open : setEdit} empty={del2.empty("No taxes yet.")} />
        <EditDrawer col="taxes" row={edit} title="Tax" onClose={() => setEdit(null)}
          fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "rate", l: "Rate (%)", t: "number", req: true }, { k: "inclusive", l: "Included in prices", t: "switch" }]}
          onDelete={async r => { const g = (groups || []).filter(x => live(x) && (x.taxIds || []).includes(r.id)).map(x => x.name); if (g.length && !confirm(`${r.name} is in: ${g.join(", ")}. Those groups stop charging it.\n\nDelete anyway?`)) return "Not deleted."; await softDelete("taxes", r.id); }} />
      </section>
      <section>
        <Head title="Tax groups" desc="Items and stores use a tax group: one or more taxes together." view={del3.button(((groups ? groups.filter(g => g.deleted) : null) || []).length)} />
        <ListTable columns={del3.cols(gCols)} data={del3.on ? (groups ? groups.filter(g => g.deleted) : null) : groups ? groups.filter(live) : null} search="name" searchPlaceholder="Search tax groups..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "ref", label: "Reference", type: "text" as const, get: (r: any) => r.reference }]} onRowClick={del3.on ? del3.open : setEditG} empty={del3.empty("No tax groups yet.")} />
        <EditDrawer col="tax_groups" row={editG} title="Tax group" onClose={() => setEditG(null)} fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "reference", l: "Reference" }]}
          onDelete={async r => { const n = (products || []).filter(p => live(p) && p.taxGroup === r.id).length; if (n && !confirm(`${n} ${n === 1 ? "item uses" : "items use"} this tax group. They are charged no tax from it until you pick another.\n\nDelete anyway?`)) return "Not deleted."; await softDelete("tax_groups", r.id); }} />
      </section>
    </div>
  );
}

const PM_TYPES: [string, string][] = [["cash", "Cash"], ["card", "Card"], ["other", "Other"]];
export function Payments() {
  const del4 = useDeleted({ col: "payment_methods", what: "payment methods" });
  const pms = useCol("payment_methods");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const columns: ColumnDef<Row, any>[] = [
    { id: "name", accessorFn: r => `${r.name || ""} ${r.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => strong(row.original.name), meta: meta("Name"), enableHiding: false },
    { id: "type", accessorFn: r => PM_TYPES.find(t => t[0] === r.type)?.[1] || r.type || "—", header: sortHead("Type"), meta: meta("Type") },
    { id: "code", accessorFn: r => r.code || "", header: sortHead("Code"), meta: meta("Code") },
    { id: "status", accessorFn: r => (r.active === false ? "Inactive" : "Active"), header: sortHead("Status"), cell: ({ row }) => onOff(row.original.active !== false), meta: meta("Status") },
  ];
  return (
    <>
      <Head title="Payment methods" desc="How customers can pay at the POS and online." onNew={del4.on ? undefined : () => setEdit("new")} label="Add payment method" view={del4.button(((pms ? pms.filter(x => x.deleted) : null) || []).length)} />
      <ListTable columns={del4.cols(columns)} data={del4.on ? (pms ? pms.filter(x => x.deleted) : null) : pms ? pms.filter(live) : null} search="name" searchPlaceholder="Search payment methods..." panel={[{ id: "name", label: "Name", type: "text" as const, get: (r: any) => [r.name, r.nameAr] }, { id: "code", label: "Code", type: "text" as const, get: (r: any) => r.code }, { id: "active", label: "Active", type: "choice" as const, options: [["yes", "Yes"], ["no", "No"]] as [string, string][], get: (r: any) => r.active === false ? "no" : "yes" }]} io={del4.on ? undefined : { col: "payment_methods", name: "Payment methods", fields: [{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "type", l: "Type", t: "select", req: true, opts: PM_TYPES }, { k: "code", l: "Code" }, { k: "active", l: "Active", t: "switch" }], all: pms, key: "name", defaults: { active: true } }} onRowClick={del4.on ? del4.open : setEdit} empty={del4.empty("No payment methods yet.")} />
      <EditDrawer col="payment_methods" row={edit} title="Payment method" onClose={() => setEdit(null)}
        fields={[{ k: "name", l: "Name", req: true }, { k: "nameAr", l: "Name localized" }, { k: "type", l: "Type", t: "select", req: true, opts: PM_TYPES }, { k: "code", l: "Code" }, { k: "active", l: "Active", t: "switch" }]}
        onDelete={async r => { await softDelete("payment_methods", r.id); }} />
    </>
  );
}
