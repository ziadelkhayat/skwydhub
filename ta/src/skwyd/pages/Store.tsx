import { RiAddLine, RiArrowLeftSLine, RiCloseLine, RiDeleteBinLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { DateInput } from "../ui/DateInput";
import { Card } from "@/components/tremor/Card";
import { XLink } from "@/components/shared/xlink";
import { FieldCard, Kpis, PageHead } from "../ui/Record";
import { FxModal } from "../ui/FxModal";
import { Head } from "./Details";
import { Section } from "../ui/Section";
import { Label } from "@/components/tremor/Label";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// A store's page (Manage → Stores → a store) and its full form, as in the current portal: details, delivery zones, users, sections & tables,
// devices, charges, inactive payment methods, deleting its orders / inventory transactions, deleting the store. The form has general details,
// location on a map, business day, opening hours by day, tags, receipt texts and taking call center / web orders.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { newId, put, putTags, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { money, isoNow } from "@/lib/util";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askText, askYes } from "../ui/confirm-lib";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { baseMap, LB, loadLeaflet } from "../ui/leaflet";
import { PickDialog } from "../ui/PickDialog";
import { toast } from "../ui/toast-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";

const DAYS: [string, string][] = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];
const TYPE_LBL: Record<string, string> = { dinein: "In Store", fast: "In Store", pickup: "Pickup", takeaway: "Pickup", delivery: "Delivery" };
const times = (maxH = 24) => { const l: string[] = []; for (let q = 0; q < maxH * 4; q++) l.push(`${String(q / 4 | 0).padStart(2, "0")}:${String(q % 4 * 15).padStart(2, "0")}`); return l; };
const t12 = (v?: string) => { if (!v) return "—"; const [h, m] = v.split(":").map(Number); return `${(h % 12) || 12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
const tblLbl = (n: any) => /^\d+$/.test(String(n).trim()) ? "Table " + String(n).trim() : String(n);
const TimeSel = ({ v, set, maxH, label, dis }: { v: string; set: (x: string) => void; maxH?: number; label: string; dis?: boolean }) => {
  const l = times(maxH); if (v && !l.includes(v)) l.unshift(v);
  return <SelectNative aria-label={label} disabled={dis} value={v} onChange={e => set(e.target.value)}>{l.map(t => <option key={t} value={t}>{t12(t)}</option>)}</SelectNative>; };

/* tables: settings "tables" { [storeId]: [{ id, name, section, seats }], [storeId + "__sections"]: [names] } */
const tblOf = (s: S, b: string) => { const d: any = s.settings.find(x => x.id === "tables") || {}, list: any[] = (d[b] || []).slice(), secs: string[] = [...(d[b + "__sections"] || [])];
  list.forEach(t => { if (!secs.includes(t.section || "")) secs.push(t.section || ""); }); return { list, secs: secs.filter((x, i, a) => a.indexOf(x) === i && (x || list.some(t => !t.section))) }; };
const tblSave = async (b: string, list: any[], secs?: string[]) => { await put("settings", "tables", { [b]: list, ...(secs ? { [b + "__sections"]: secs } : {}) }); };
const nextNo = (l: any[]) => l.reduce((m, t) => Math.max(m, /^\d+$/.test(String(t.name)) ? +t.name : 0), 0) + 1;

const Tbl = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => !rows.length ? <p className="text-sm text-gray-500 dark:text-gray-400">No data to display</p> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{head.map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead><TableBody>{rows.map((r, i) => <TableRow key={i} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900">{r.map((c, j) => <TableCell key={j}>{c}</TableCell>)}</TableRow>)}</TableBody></Table></div>;
const Sec = ({ title, act, children }: { title: string; act?: React.ReactNode; children: React.ReactNode }) => <Section title={title} act={act}>{children}</Section>;
// a new store's id: br_ + the time + 4 random letters
const newBranchId = () => "br_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export default function StorePage() {
  const s = useS(["branches", "brands", "tax_groups", "zones", "users", "devices", "charges", "payment_methods", "settings"]), [sp] = useSearchParams(), nav = useNavigate();
  const [edit, setEdit] = useState(false), [sec, setSec] = useState<string | null | undefined>(undefined), [pays, setPays] = useState(false), [zonesDlg, setZonesDlg] = useState(false), [cnt, setCnt] = useState<{ orders: number | null; inv: number | null }>({ orders: null, inv: null }), [busy, setBusy] = useState(false);
  const id = sp.get("id") || "";
  const count = () => { const safe = (q: any) => Promise.resolve(q).then((r: any) => r, (e: any) => ({ error: e }));
    return Promise.all([safe(sb.from("orders").select("id", { count: "exact", head: true }).eq("branch_id", id)), safe(sb.from("inventory_docs").select("id", { count: "exact", head: true }).or(`location_id.eq.${id},dest_id.eq.${id}`)),
      safe(sb.from("order_transactions").select("id", { count: "exact", head: true }).eq("branch_id", id)), safe(sb.from("stock_counts").select("id", { count: "exact", head: true }).eq("branch_id", id))]).then(([o, ...inv]: any[]) => {
    const c = { orders: o.error || o.count == null ? null : o.count, inv: inv.reduce((a: number, r: any) => a + (r.error ? 0 : r.count || 0), 0) }; setCnt(c); return c; }); };
  useEffect(() => { if (id) void count(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const b = s.branches.find(x => x.id === id);
  if (!b) return <><PageBreadcrumb pageTitle="Stores" /><EmptyState text="This store wasn't found."><Button type="button" variant="secondary" onClick={() => nav("/branches")}>Stores</Button></EmptyState></>;
  const st = b.settings || {};
  const zones = s.zones.filter(z => live(z) && z.branchId === b.id), users = s.users.filter(u => live(u) && !isAdminRow(u) && (!(u.branchIds || []).length || (u.branchIds || []).includes(b.id)));
  const devs = s.devices.filter(d => live(d) && d.branchId === b.id), chs = s.charges.filter(c => live(c) && (!(c.branchIds || []).length || c.branchIds.includes(b.id)));
  const { list: tl, secs } = tblOf(s, b.id), pms = s.payment_methods.filter(m => live(m) && m.active !== false), offPay: string[] = st.inactivePayments || [];
  const dch: any = (s.settings.find(x => x.id === "dcharges") as any)?.map || {}, chOf = (z: Row) => s.charges.find(c => c.id === dch[z.id] && live(c));
  const deleted = b.active === false || b.deleted;
  const saveSt = async (patch: any, msg: string) => { try { await put("branches", b.id, { settings: { ...st, ...patch }, updatedAt: isoNow() }); toast(msg); } catch { toast("Couldn't save. You may not have edit access.", "error"); } };
  async function wipe(kind: "orders" | "inv") {
    const c = await count(), what = kind === "orders" ? `all ${c.orders} orders` : `all ${c.inv} inventory transactions`;
    const typed = await askText(`This permanently deletes ${what} of ${b!.name}. It can't be undone.${kind === "orders" ? "\n\nReference numbers keep counting. This store's check numbers start again at 100001 and returns at RET-100001." : ""}\n\nType the store name to confirm.`, "Delete", true, b!.name);
    if (typed == null) return; if (typed.trim().toLowerCase() !== b!.name.trim().toLowerCase()) return toast("The name didn't match · nothing was deleted", "error");
    setBusy(true);
    try { const chk = (r: any) => { if (r.error && !/does not exist|schema cache/i.test(r.error.message || "")) throw r.error; };
      if (kind === "orders") chk(await sb.rpc("skwyd_wipe_branch_orders", { p_branch: String(b!.id) }));
      else { chk(await sb.from("inventory_docs").delete().or(`location_id.eq.${b!.id},dest_id.eq.${b!.id}`)); chk(await sb.from("order_transactions").delete().eq("branch_id", b!.id)); chk(await sb.from("stock_counts").delete().eq("branch_id", b!.id)); }
      const left = await count(), n = kind === "orders" ? left.orders : left.inv;
      toast(n ? `${n} record${n === 1 ? "" : "s"} couldn't be deleted. Only the owner or an admin can delete them.` : kind === "orders" ? `Orders of ${b!.name} deleted` : `Inventory transactions of ${b!.name} deleted`, n ? "error" : undefined);
    } catch { toast("Couldn't delete. Only the owner or an admin can do this.", "error"); } finally { setBusy(false); }
  }
  async function delStore() {
    const c = await count(); if (c.orders == null) return toast("Couldn't check this store's data. Try again.", "error");
    if (c.orders || c.inv) return toast(`Delete this store's ${c.orders ? `${c.orders} order${c.orders === 1 ? "" : "s"}` : ""}${c.orders && c.inv ? " and " : ""}${c.inv ? `${c.inv} inventory transaction${c.inv === 1 ? "" : "s"}` : ""} first.`, "error");
    if (!(await askYes(`This moves ${b!.name} to Deleted. You can restore it from there.`, "Delete", true))) return;
    try { await put("branches", b!.id, { active: false, settings: { ...st, deletedAt: isoNow() } }); toast("Store deleted"); void nav("/branches"); } catch { toast("Couldn't delete the store", "error"); }
  }
  const restore = async () => { const x = { ...st }; delete x.deletedAt; try { await put("branches", b.id, { active: true, deleted: false, settings: x }); toast("Store restored"); } catch { toast("Couldn't restore", "error"); } };
  const sections = <>
    <Sec title="Delivery Zones" act={<Button type="button" variant="secondary" onClick={() => setZonesDlg(true)} className="gap-1.5 px-2.5 py-1.5 in-[.bo]:px-4 in-[.bo]:py-2">{document.documentElement.classList.contains("bo") ? "Edit Delivery Zones" : "Delivery Zones"}</Button>}><Tbl head={["Name", "Delivery charge", "Min. order"]} rows={zones.map(z => { const c = chOf(z); return [z.name, c ? `${c.name} · ${money(+c.value || 0)}` : "—", money(+z.minOrder || 0)]; })} /></Sec>
    <Sec title="Users"><Tbl head={["Name", "Email", "Phone"]} rows={users.map(u => [<XLink key="n" className="text-blue-600 dark:text-blue-500 hover:underline" to={"/employee?id=" + u.id}>{u.name}</XLink>, u.email || "—", u.phone || "—"])} /></Sec>
    <Sec title="Sections" act={<Button type="button" variant="secondary" onClick={() => setSec(null)} className="gap-1.5 px-2.5 py-1.5 in-[.bo]:px-4 in-[.bo]:py-2"><RiAddLine className="size-4 in-[.bo]:hidden" />Add Section</Button>}>
      {!secs.length ? <p className="text-sm text-gray-500 dark:text-gray-400">No data to display</p> : <div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>Tables</TableHeaderCell><TableHeaderCell>Table names</TableHeaderCell></TableRow></TableHead><TableBody>
        {secs.map(sc => { const l = tl.filter(t => (t.section || "") === sc); return <TableRow key={sc || "_"} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => setSec(sc)} {...rowKeys(() => setSec(sc))}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{sc || "No section"}</TableCell><TableCell>{l.length}</TableCell><TableCell>{l.map(t => tblLbl(t.name)).join(", ") || "—"}</TableCell></TableRow>; })}</TableBody></Table></div>}</Sec>
    <Sec title="Assigned Devices"><Tbl head={["Name", "Reference", "Type"]} rows={devs.map(d => [d.name, d.reference || "—", String(d.type || "").toUpperCase()])} /></Sec>
    <Sec title="Assigned Charges"><Tbl head={["Name", "Value", "Applies On"]} rows={chs.map(c => [c.name, c.type === "percent" ? (+c.value || 0) + "%" : money(+c.value || 0), (c.orderTypes || []).length ? [...new Set((c.orderTypes as string[]).map(t => TYPE_LBL[t] || t))].join(", ") : "All order types"])} /></Sec>
    <Sec title="Inactive Payment Methods" act={<Button type="button" variant="secondary" onClick={() => setPays(true)} className="gap-1.5 px-2.5 py-1.5">Payment Methods</Button>}>
      {!offPay.filter(x => pms.some(m => m.id === x)).length ? <p className="text-sm text-gray-500 dark:text-gray-400">All payment methods are available at this store</p> : <div className="flex flex-wrap gap-2">{offPay.map(x => pms.find(m => m.id === x)).filter(Boolean).map(m => <Badge variant="warning" key={m!.id}>{m!.name}</Badge>)}</div>}</Sec>
    <Sec title="Delete Store Orders"><p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{cnt.orders === 0 ? "This store has no orders to delete." : `If you delete this store's orders (${cnt.orders ?? "…"} order${cnt.orders === 1 ? "" : "s"}, with their shifts and end-of-day records), all the data will be permanently deleted.`}</p><Button type="button" variant="destructive" disabled={!cnt.orders || busy} onClick={() => wipe("orders")}>Delete Orders</Button></Sec>
    <Sec title="Delete Store Inventory Transactions"><p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{cnt.inv === 0 ? "This store has no inventory transactions to delete." : `If you delete this store's inventory transactions (${cnt.inv ?? "…"} record${cnt.inv === 1 ? "" : "s"}: purchases, transfers, adjustments, production, counts and consumption), all the data will be permanently deleted.`}</p><Button type="button" variant="destructive" disabled={!cnt.inv || busy} onClick={() => wipe("inv")}>Delete Transactions</Button></Sec>
    {!deleted && <Sec title="Delete Store"><p className="mb-4 text-sm text-gray-500 dark:text-gray-400">If you delete this store, all of its data will be permanently deleted. A store can be deleted once it has no orders and no inventory transactions.</p><Button type="button" variant="destructive" onClick={delStore}>Delete</Button></Sec>}

    {sec !== undefined && <SectionDialog s={s} b={b.id} sc={sec} onClose={() => setSec(undefined)} />}
    {pays && <PickDialog title="Inactive Payment Methods" opts={pms.map(m => [m.id, m.name])} value={offPay} onClose={() => setPays(false)} onSave={async ids => { await saveSt({ inactivePayments: ids }, "Payment methods saved"); setPays(false); }} />}
    {zonesDlg && <PickDialog title="Delivery Zones" opts={s.zones.filter(live).sort((a, z) => String(a.name).localeCompare(String(z.name))).map(z => [z.id, z.name, z.branchId && z.branchId !== b.id ? "now " + (s.branches.find(x => x.id === z.branchId)?.name || "") : ""])} value={zones.map(z => z.id)} onClose={() => setZonesDlg(false)}
      onSave={async ids => { try { for (const z of s.zones.filter(live)) { const on = ids.includes(z.id); if (on && z.branchId !== b.id) await put("zones", z.id, { branchId: b.id }); else if (!on && z.branchId === b.id) await put("zones", z.id, { branchId: null }); } toast("Delivery zones saved"); setZonesDlg(false); } catch { toast("Couldn't save. You may not have edit access.", "error"); return false; } }} />}
  </>;
  const bo = document.documentElement.classList.contains("bo"), hm = (t?: string) => t ? String(t).slice(0, 5) : "—";
  // Foodics branch page (back office): read-only fields in a card, the blue "Edit Store" opens the form in a pop-up
  if (bo) return <>
    <PageBreadcrumb pageTitle="Stores" current={b.name} />
    <Head back="Stores" backTo="/branches" title={b.name}>{deleted && <Badge variant="error">Deleted</Badge>}
      {deleted ? <Button type="button" onClick={restore}>Restore</Button> : <Button type="button" className="bg-[#004fb5]! hover:bg-[#003f91]!" onClick={() => setEdit(true)}>Edit Store</Button>}</Head>
    <FieldCard rows={[["Name", b.name || "—"], ["Name Localized", b.nameAr || "—"], ["Reference", b.code || "—"], ["Brand", s.brands.find(x => x.id === b.brandId)?.name || "—"],
      ["Opening From", hm(b.open)], ["Opening To", hm(b.close)], ["Business Day Starts", hm(st.dayStart)], ["Inventory End of Day", hm(st.invEnd || st.dayStart)],
      ["Tax Group", s.tax_groups.find(x => x.id === st.taxGroup)?.name || "—"], ["Phone", b.phone || "—"], ["Address", [b.address, b.city].filter(Boolean).join(", ") || "—"]]} />
    {sections}
    {edit && <StoreForm s={s} row={b} onClose={() => setEdit(false)} />}
  </>;
  return <>
    <PageBreadcrumb pageTitle="Stores" current={b.name} />
    {/* the store opens on its edit fields (as an item does); zones, users, sections and the rest follow on the same page */}
    <StoreForm key={b.id} s={s} row={b} onClose={() => {}} inline={btns => <PageHead back={<><Button asChild variant="secondary" className="gap-1.5 px-2.5 py-1.5"><Link to="/branches"><RiArrowLeftSLine className="size-4" />Stores</Link></Button></>} title={<>{b.name}</>} badges={<>{b.code && <Badge variant="neutral">{b.code}</Badge>}{deleted && <Badge variant="error">Deleted</Badge>}</>} actions={<>{deleted ? <Button type="button" onClick={restore}>Restore</Button> : btns}</>} />} />
    <div className="mt-6">
    <Kpis items={[["Delivery zones", zones.length], ["Employees", users.length], ["Devices", devs.length], ["Tables", tl.length], ["Charges", chs.length]] as any} />
    </div>
    {sections}
  </>;
}

/* Add Section (name and number of tables) / Edit Section (rename, tables with seats, delete) */
function SectionDialog({ s, b, sc, onClose }: { s: S; b: string; sc: string | null; onClose: () => void }) {
  const { list, secs } = tblOf(s, b), isNew = sc === null;
  const [name, setName] = useState(sc || ""), [n, setN] = useState("4"), [rows, setRows] = useState<any[]>(() => isNew ? [] : list.filter(t => (t.section || "") === sc).map(t => ({ ...t }))), [err, setErr] = useState("");
  async function save() {
    setErr(""); const nm = name.trim(), others = secs.filter(Boolean);
    try {
      if (isNew) { const k = Math.floor(+n || 0); if (!nm) return setErr("Enter the section name."); if (others.some(x => x.toLowerCase() === nm.toLowerCase())) return setErr("That section already exists."); if (!(k >= 1 && k <= 100)) return setErr("Enter 1 to 100 tables.");
        let no = nextNo(list); const add = Array.from({ length: k }, () => ({ id: newId("tb"), name: String(no++), section: nm })); await tblSave(b, [...list, ...add], [...others, nm]); toast("Section added"); return onClose(); }
      if (sc && !nm) return setErr("Enter the section name."); if (nm && nm !== sc && others.some(x => x.toLowerCase() === nm.toLowerCase())) return setErr("That section already exists.");
      if (rows.some(r => !String(r.name).trim())) return setErr("Every table needs a name or number.");
      const names = rows.map(r => String(r.name).trim().toLowerCase()), rest = list.filter(t => (t.section || "") !== sc);
      if (new Set(names).size !== names.length || rest.some(t => names.includes(String(t.name).toLowerCase()))) return setErr("Two tables have the same name.");
      const sec2 = sc ? nm : ""; await tblSave(b, [...rest, ...rows.map(r => ({ ...r, name: String(r.name).trim(), section: sec2 }))], others.map(x => x === sc ? nm : x)); toast("Section saved"); onClose();
    } catch { setErr("Couldn't save. Only the owner or an admin can change tables."); }
  }
  async function del() { if (!(await askYes(rows.length ? `Delete the section ${sc} and its ${rows.length} tables?` : `Delete the section ${sc}?`, "Delete", true))) return;
    try { await tblSave(b, list.filter(t => (t.section || "") !== sc), secs.filter(x => x && x !== sc)); toast("Section deleted"); onClose(); } catch { setErr("Couldn't save."); } }
  return <Dialog open onOpenChange={v => !v && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-xl" aria-describedby={undefined}><DialogHeader className="pr-8"><DialogTitle>{isNew ? "Add Section" : "Edit Section"}</DialogTitle></DialogHeader>
    <div className="mt-4 space-y-4">
      <F l="Name" req={isNew || !!sc}><Input value={name} placeholder={sc === "" ? "No section" : "e.g. Family section, Terrace"} onChange={e => setName(e.target.value)} autoFocus /></F>
      {isNew ? <F l="Number of Tables" req><Input type="number" min="1" max="100" value={n} onChange={e => setN(e.target.value)} /></F> : <div>
        <div className="mb-2 flex items-center"><b className="text-sm font-medium text-gray-900 dark:text-gray-50">Tables</b><Button type="button" variant="secondary" className="gap-1.5 px-2.5 py-1.5 ms-auto" onClick={() => setRows(r => [...r, { id: newId("tb"), name: String(nextNo([...list, ...r])), section: sc, seats: null }])}><RiAddLine className="size-4" />Add Table</Button></div>
        {!rows.length ? <p className="text-sm text-gray-500 dark:text-gray-400">No tables yet.</p> : <Table><TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>Seats</TableHeaderCell><TableHeaderCell /></TableRow></TableHead><TableBody>{rows.map((r, i) => <TableRow key={r.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900">
          <TableCell><Input aria-label="Table name" value={r.name} onChange={e => setRows(o => o.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></TableCell>
          <TableCell><Input type="number" min="0" aria-label="Seats" placeholder="—" value={r.seats ?? ""} onChange={e => setRows(o => o.map((x, j) => j === i ? { ...x, seats: e.target.value === "" ? null : Math.max(0, +e.target.value) } : x))} className="w-24" /></TableCell>
          <TableCell className="text-end"><Button type="button" variant="ghost" aria-label="Remove table" onClick={() => setRows(o => o.filter((_, j) => j !== i))} className="aspect-square p-1.5"><RiDeleteBinLine className="size-5 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>)}</TableBody></Table>}</div>}
      {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
    <div className="mt-6 flex gap-3">{!isNew && sc && <Button type="button" variant="destructive" onClick={del}>Delete</Button>}<Button type="button" className="ms-auto" onClick={save}>Save</Button></div><DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}

/* pin the store on a map: tap the map or drag the pin (OpenStreetMap, like the portal without a Google key) */
function MapPick({ lat, lng, set }: { lat: string; lng: string; set: (a: string, b: string) => void }) {
  const el = useRef<HTMLDivElement>(null), mk = useRef<any>(null), mp = useRef<any>(null), [err, setErr] = useState("");
  useEffect(() => { let m: any; loadLeaflet().then(L => { if (!el.current) return; m = baseMap(L, el.current); mp.current = m; const p = lat && lng ? [+lat, +lng] : null; m.setView(p || LB, p ? 16 : 11);
    const pin = (a: number, b: number) => { if (!mk.current) { mk.current = L.marker([a, b], { draggable: true }).addTo(m); mk.current.on("dragend", (e: any) => { const ll = e.target.getLatLng(); set(ll.lat.toFixed(6), ll.lng.toFixed(6)); }); } else mk.current.setLatLng([a, b]); };
    if (p) pin(p[0], p[1]); m.on("click", (e: any) => { pin(e.latlng.lat, e.latlng.lng); set(e.latlng.lat.toFixed(6), e.latlng.lng.toFixed(6)); }); setTimeout(() => m.invalidateSize(), 150); }).catch(e => setErr(e.message));
    return () => { try { m?.remove(); } catch { /* gone */ } mk.current = null; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div>{err ? <p className="text-sm text-gray-500 dark:text-gray-400">{err}</p> : <div ref={el} className="h-56 w-full overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800" />}
    <div className="mt-2 grid grid-cols-2 gap-3"><Input placeholder="Latitude" value={lat} onChange={e => set(e.target.value, lng)} /><Input placeholder="Longitude" value={lng} onChange={e => set(lat, e.target.value)} /></div>
    <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Tap the map to drop the pin, or paste the coordinates (e.g. 33.89 and 35.50).</p></div>;
}

/** the full store form (add or edit), the same fields and checks as the portal's branch form */
const H = ({ t }: { t: string }) => <h4 className="col-span-full mt-2 border-b border-gray-200 pb-2 text-sm font-semibold text-gray-800 dark:border-gray-800 dark:text-gray-50">{t}</h4>;
// inline: the form laid out as the store's page (head draws the page title with the Save button), as an item's page
export function StoreForm({ s, row, onClose, inline }: { s: S; row: Row | null; onClose: () => void; inline?: (btns: React.ReactNode) => React.ReactNode }) {
  const st = row?.settings || {}, co: any = s.settings.find(x => x.id === "company") || {}, brands = s.brands.filter(live);
  const tagDoc: any = s.settings.find(x => x.id === "tags") || {}, tagList = (tagDoc.list || []).filter((t: any) => t.type === "branch" && !t.deleted);
  const nextCode = () => "B" + String(Math.max(0, ...s.branches.map(b => +((/^B(\d+)$/i.exec(b.code || "") || [])[1] ?? 0))) + 1).padStart(2, "0");
  const o0 = row?.open || "11:00", c0 = row?.close || "23:30";
  const [v, setV] = useState<Record<string, any>>({ brandId: row?.brandId || (brands.length === 1 ? brands[0].id : ""), name: row?.name || "", nameAr: row?.nameAr || "", code: row ? row.code || nextCode() : nextCode(), taxGroup: st.taxGroup || "", taxName: st.taxName || "", taxNumber: row?.taxNumber || "",
    phone: row?.phone || "", address: row?.address || "", city: row?.city || "", lat: row?.lat != null ? String(row.lat) : "", lng: row?.lng != null ? String(row.lng) : "", dayStart: st.dayStart || co.dayEnd || "00:00", invEnd: st.invEnd || st.dayStart || co.dayEnd || "00:00",
    autoDayEnd: st.autoDayEnd !== false, receiptHeader: st.receiptHeader || "", receiptFooter: st.receiptFooter || "", callCenter: row ? !!row.callCenter : true,
    tags: row ? ((tagDoc.on || {}).branch || {})[row.id] || [] : [] });
  const [hours, setHours] = useState<Record<string, any>>(() => Object.fromEntries(DAYS.map(([k]) => [k, { open: o0, close: c0, closed: false, ...(st.hours?.[k] || {}) }])));
  // holidays and special days: on such a date they replace the weekly hours (the ordering page, the call center and the order check read them)
  const [special, setSpecial] = useState<{ date: string; name: string; closed: boolean; open: string; close: string }[]>(() => (Array.isArray(st.special) ? st.special : [])
    .map((x: any) => ({ date: String(x?.date || ""), name: String(x?.name || ""), closed: !!x?.closed, open: x?.open || o0, close: x?.close || c0 })));
  const setSp = (i: number, x: Partial<(typeof special)[number]>) => setSpecial(l => l.map((y, j) => (j === i ? { ...y, ...x } : y)));
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(o => ({ ...o, [k]: x }));
  async function save() {
    setErr(""); const name = v.name.trim(), code = v.code.trim().toUpperCase();
    if (!code) return setErr("Reference code is required."); if (!name) return setErr("Store name is required.");
    if (brands.length && !v.brandId) return setErr("Choose the brand this store belongs to.");
    if (s.branches.some(b => b.id !== row?.id && b.brandId === v.brandId && b.active !== false && String(b.name).toLowerCase() === name.toLowerCase())) return setErr("This brand already has a store with this name.");
    if (s.branches.some(b => b.id !== row?.id && String(b.code || "").toUpperCase() === code)) return setErr("That reference code is already used.");
    if ((v.lat && isNaN(+v.lat)) || (v.lng && isNaN(+v.lng))) return setErr("Location must be numbers, e.g. 33.89 and 35.50.");
    if (+String(v.dayStart).split(":")[0] >= 12) return setErr("The business day must start between 12:00 AM and 11:59 AM.");
    if (special.some(x => !/^\d{4}-\d{2}-\d{2}$/.test(x.date))) return setErr("Choose a date for each special day.");
    if (new Set(special.map(x => x.date)).size < special.length) return setErr("Two special days have the same date.");
    const spec = [...special].sort((a, b) => a.date.localeCompare(b.date)).map(x => ({ date: x.date, ...(x.name.trim() ? { name: x.name.trim() } : {}), ...(x.closed ? { closed: true } : { open: x.open, close: x.close }) }));
    const mon = hours.mon || {};
    const data: any = { name, code, brandId: v.brandId, address: v.address.trim(), city: v.city.trim(), phone: v.phone.trim(), nameAr: v.nameAr.trim(), taxNumber: v.taxNumber.trim(), lat: v.lat ? +v.lat : null, lng: v.lng ? +v.lng : null,
      settings: { ...st, hours, special: spec.length ? spec : null, orderTypes: null, receiptHeader: v.receiptHeader.trim(), receiptFooter: v.receiptFooter.trim(), dayStart: v.dayStart, autoDayEnd: v.autoDayEnd, taxName: v.taxName.trim(), invEnd: v.invEnd || "", taxGroup: v.taxGroup || null },
      open: mon.closed ? o0 : mon.open || o0, close: mon.closed ? c0 : mon.close || c0, active: true, callCenter: v.callCenter, production: false, updatedAt: isoNow() };
    setBusy(true);
    try { const id = row?.id || newBranchId(); if (!row) data.createdAt = isoNow();
      await put("branches", id, data);
      if (JSON.stringify(v.tags || []) !== JSON.stringify(((tagDoc.on || {}).branch || {})[id] || [])) await putTags("branch", id, v.tags || []);
      toast(row ? "Store updated" : `${name} added`); if (!inline) onClose(); }
    catch { setErr("Couldn't save. You may not have edit access to this page."); } finally { setBusy(false); }
  }
  const body = <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 in-[.bo]:mt-0 in-[.bo]:gap-6 in-[.bo]:sm:grid-cols-1">
      <H t="General" />
      <F l="Brand" req><SelectNative value={v.brandId} onChange={e => set("brandId", e.target.value)}><option value="">Choose brand…</option>{brands.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</SelectNative></F>
      <F l="Name" req><Input maxLength={60} placeholder="e.g. Hamra" value={v.name} onChange={e => set("name", e.target.value)} /></F>
      <F l="Name Localized"><Input dir="auto" maxLength={60} value={v.nameAr} onChange={e => set("nameAr", e.target.value)} /></F>
      <F l="Reference" req><Input maxLength={20} placeholder="e.g. B01" value={v.code} onChange={e => set("code", e.target.value)} /></F>
      <F l="Tax Group" help="Used for items that have no tax group of their own."><SelectNative value={v.taxGroup} onChange={e => set("taxGroup", e.target.value)}><option value="">None</option>{s.tax_groups.filter(live).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</SelectNative></F>
      <F l="Store Tax Registration Name"><Input maxLength={80} placeholder="Leave empty to use the company's" value={v.taxName} onChange={e => set("taxName", e.target.value)} /></F>
      <F l="Store Tax Number"><Input maxLength={40} placeholder="Leave empty to use the company's" value={v.taxNumber} onChange={e => set("taxNumber", e.target.value)} /></F>
      <F l="Phone"><Input maxLength={30} value={v.phone} onChange={e => set("phone", e.target.value)} /></F>
      <F l="Address" full><Input maxLength={160} value={v.address} onChange={e => set("address", e.target.value)} /></F>
      <F l="Area / City"><Input maxLength={60} placeholder="e.g. Beirut" value={v.city} onChange={e => set("city", e.target.value)} /></F>
      <div className="col-span-full"><F l="Location"><MapPick lat={v.lat} lng={v.lng} set={(a, b) => setV(o => ({ ...o, lat: a, lng: b }))} /></F></div>
      <H t="Business day" />
      <F l="Business Day Starts" help="Sales before this time count on the previous business day. Set it after your closing time, e.g. 03:00 if you close at 2 AM. Must be between 12:00 AM and 11:59 AM."><TimeSel label="Business day starts" maxH={12} v={v.dayStart} set={x => set("dayStart", x)} /></F>
      <F l="Inventory End of Day" help="Inventory transactions after this time are added to the next business day."><TimeSel label="Inventory end of day" v={v.invEnd} set={x => set("invEnd", x)} /></F>
      <Label className="col-span-full flex cursor-pointer items-start gap-3 text-sm text-gray-700 dark:text-gray-300"><Checkbox className="mt-0.5" checked={v.autoDayEnd} onCheckedChange={(chk) => set("autoDayEnd", chk)} />
        <span>Automatic end of day<span className="block text-xs text-gray-500 dark:text-gray-400">At the start time, if the previous day wasn't ended manually and all its orders are closed, the store's POS ends it automatically.</span></span></Label>
      <H t="Opening hours" />
      <div className="col-span-full space-y-2">{DAYS.map(([k, t], i) => { const d = hours[k]; return <div key={k} className="flex flex-wrap items-center gap-2 sm:flex-nowrap"><b className="w-24 text-sm font-medium text-gray-700 dark:text-gray-300">{t}</b>
        <div className="w-36"><TimeSel label={t + " opens"} dis={d.closed} v={d.open} set={x => setHours(o => ({ ...o, [k]: { ...o[k], open: x } }))} /></div><span className="text-sm text-gray-500 dark:text-gray-400">to</span>
        <div className="w-36"><TimeSel label={t + " closes"} dis={d.closed} v={d.close} set={x => setHours(o => ({ ...o, [k]: { ...o[k], close: x } }))} /></div>
        <Label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={!!d.closed} onCheckedChange={(chk) => setHours(o => ({ ...o, [k]: { ...o[k], closed: chk } }))} />Closed</Label>
        {i === 0 && <Button variant="ghost" type="button" className="border-0 p-0 font-normal text-blue-600 shadow-none hover:bg-transparent hover:underline dark:text-blue-500 sm:ms-auto" onClick={() => setHours(o => Object.fromEntries(DAYS.map(([x]) => [x, { ...o.mon }])))}>Apply to all days</Button>}</div>; })}</div>
      <H t="Holidays & special days" />
      <div className="col-span-full space-y-2">
        <p className="text-xs text-gray-500 dark:text-gray-400">On these dates the store is closed or keeps these hours instead of its weekly hours, for web and call center orders. Hours past midnight run into the next day.</p>
        {special.map((x, i) => <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="w-40"><DateInput value={x.date} onChange={d => setSp(i, { date: d })} /></div>
          <div className="w-40"><Input maxLength={40} aria-label="Name" placeholder="e.g. Christmas" value={x.name} onChange={e => setSp(i, { name: e.target.value })} /></div>
          <div className="w-32"><TimeSel label="Opens" dis={x.closed} v={x.open} set={y => setSp(i, { open: y })} /></div><span className="text-sm text-gray-500 dark:text-gray-400">to</span>
          <div className="w-32"><TimeSel label="Closes" dis={x.closed} v={x.close} set={y => setSp(i, { close: y })} /></div>
          <Label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={x.closed} onCheckedChange={chk => setSp(i, { closed: !!chk })} />Closed</Label>
          <Button variant="ghost" type="button" aria-label="Remove special day" className="size-8 p-0 sm:ms-auto" onClick={() => setSpecial(l => l.filter((_, j) => j !== i))}><RiDeleteBinLine className="size-4 shrink-0" aria-hidden="true" /></Button></div>)}
        <Button variant="secondary" type="button" className="gap-1" onClick={() => setSpecial(l => [...l, { date: "", name: "", closed: true, open: o0, close: c0 }])}><RiAddLine className="-ml-1 size-4 shrink-0" aria-hidden="true" />Add Special Day</Button>
      </div>
      <H t="Tags" />
      <div className="col-span-full">{!tagList.length ? <p className="text-sm text-gray-500 dark:text-gray-400">Store tags are created in Manage → Tags.</p> : <div className="flex flex-wrap gap-x-5 gap-y-2">{tagList.map((t: any) => <Label key={t.id} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={v.tags.includes(t.id)} onCheckedChange={(chk) => set("tags", chk ? [...v.tags, t.id] : v.tags.filter((x: string) => x !== t.id))} />{t.name}</Label>)}</div>}</div>
      <H t="Receipt" />
      <F l="Receipt Header" full><Textarea rows={2} maxLength={300} placeholder="e.g. Welcome to The Wok Hamra" value={v.receiptHeader} onChange={e => set("receiptHeader", e.target.value)} /></F>
      <F l="Receipt Footer" full><Textarea rows={2} maxLength={300} placeholder="e.g. Thank you! Follow us @thewok" value={v.receiptFooter} onChange={e => set("receiptFooter", e.target.value)} /></F>
      <H t="Options" />
      <Label className="col-span-full flex cursor-pointer items-center gap-3 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={v.callCenter} onCheckedChange={(chk) => set("callCenter", chk)} />Receive Call Center, Web &amp; API Orders</Label>
      {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
    </div>;
  if (inline) return <>{inline(<Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button>)}<Card>{body}</Card></>;
  // back office: the Foodics pop-up, one field per line
  if (document.documentElement.classList.contains("bo")) return <FxModal title={row ? "Edit Store" : "Create Store"} onClose={onClose} onSave={() => void save()} busy={busy}>{body}</FxModal>;
  return <Dialog open onOpenChange={x => !x && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-3xl" aria-describedby={undefined}><DialogHeader className="pr-8"><DialogTitle>{row ? "Edit Store" : "Add Store"}</DialogTitle></DialogHeader>
    {body}
    <div className="mt-6 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={onClose}>Close</Button><Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></div><DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}
