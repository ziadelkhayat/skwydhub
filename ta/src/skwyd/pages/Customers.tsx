import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { F } from "@/skwyd/ui/kit";
import { Label } from "@/components/tremor/Label";
import { TabRow } from "../ui/Section";
import { Card } from "@/components/tremor/Card";
import { Callout } from "@/components/tremor/Callout";
import { MdAdd, MdClose, MdCloudUpload, MdFilterAlt } from "react-icons/md";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/tremor/Dropdown";
import { parseCsv } from "../crud/crud-lib";
import { DataTable, type DTColumn } from "@/components/tremor/data-table/DataTable";
import { downloadCsv } from "@/components/tremor/data-table/textOf";
import { SelectNative } from "@/components/tremor/SelectNative";
// Customers: the same tabs, columns and add/edit form as the current portal (rpc skwyd_customers), in the Tremor layout.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageActions } from "@/components/shared/page-title";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { Textarea } from "@/components/tremor/Textarea";
import { Drawer, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/tremor/Drawer";
import { MultiField } from "@/components/tremor/data-table/FilterSelect";
import { sb } from "@/lib/supabase";
import { fmtDate, openWin } from "@/lib/util";
import { useEffect, useState } from "react";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { toast } from "../ui/toast-lib";
import { FxModal } from "../ui/FxModal";
import { FlagPick } from "@/lib/flags";
import { isoOfDial, splitDial } from "@/lib/flags-lib";
import { phoneCheck } from "@/lib/phone";
import { TabNavigationLink } from "@/components/tremor/TabNavigation";

const TABS: [string, string][] = [["all", "All"], ["orders", "Has Orders"], ["negative", "Has Negative Balance"], ["blacklisted", "Blacklisted"], ["deleted", "Deleted"]];
const PER = 50;
const ago = (t?: string) => { if (!t) return "—"; const d = Math.floor((Date.now() - +new Date(t)) / 86400000); return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 31 ? d + " days ago" : fmtDate(t); };
const tel = (p: string) => String(p || "").replace(/^\+961(\d{1,2})(\d{3})(\d{3})$/, "+961 $1 $2 $3");
const CF_LBL: Record<string, string> = { name: "Name", phone: "Phone", email: "Email", tag: "Tag", orders: "Has orders", black: "Blacklisted", loyalty: "Loyalty", house: "House account" };
const YN: Record<string, string> = { yes: "Yes", no: "No" };
const H = ({ t }: { t: string }) => <h3 className="in-[.bo]:hidden text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{t}</h3>;
// Customers Filters: a Tremor side panel (Updated after is also outside it, except in the back office)
function CustFilters({ open, F, onApply, onClose }: { open: boolean; F: Record<string, string>; onApply: (f: Record<string, string>) => void; onClose: () => void }) {
  const [d, setD] = useState<Record<string, string>>({ ...F }), [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setD({ ...F }); }   // opening the panel starts from the filters in use
  const set = (k: string, v: string) => setD(x => { const n = { ...x }; if (v) n[k] = v; else delete n[k]; return n; });
  const yn = (k: string) => <MultiField key={k} label={CF_LBL[k]} value={d[k] || ""} onChange={v => set(k, v)} options={Object.entries(YN).map(([value, label]) => ({ value, label }))} />;
  const txt = (k: string, ph?: string) => <div key={k} className="flex w-full flex-col gap-1.5"><Label htmlFor={"cu-" + k} className="font-medium">{CF_LBL[k]}</Label><Input id={"cu-" + k} placeholder={ph || ""} value={d[k] || ""} onChange={e => set(k, e.target.value)} /></div>;
  return (
    <Drawer open={open} onOpenChange={o => !o && onClose()}>
      <DrawerContent centered className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>Filter</DrawerTitle></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-7 overflow-y-auto px-6">
          <section className="space-y-3"><H t="Find" /><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{txt("name")}{txt("phone", "e.g. 70123456")}{txt("email")}{txt("tag", "e.g. VIP")}<div className="flex w-full flex-col gap-1.5"><Label className="font-medium">Updated after</Label><DateInput placeholder="Updated after" value={d.updated || ""} onChange={v => set("updated", v)} /></div></div></section>
          <section className="space-y-3"><H t="Customer" /><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{yn("orders")}{yn("black")}{yn("loyalty")}{yn("house")}</div></section>
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 border-t border-gray-200 px-6 pt-4 dark:border-gray-800">
          <Button type="button" variant="ghost" className="sm:me-auto" onClick={() => setD({})}>Reset all</Button>
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button><Button type="button" onClick={() => onApply(d)}>Apply</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
const CCS = ["+961", "+971", "+966", "+974", "+965", "+973", "+968", "+962", "+20", "+90", "+33", "+44", "+1"];

export default function CustomersPage() {
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [page, setPage] = useState(1);
  const [rows, setRows] = useState<any[]>([]), [count, setCount] = useState(0), [loading, setLoading] = useState(true), [err, setErr] = useState(""), [tick, setTick] = useState(0);
  const [edit, setEdit] = useState<any>(undefined), [imp, setImp] = useState(false);
  const [F, setF] = useState<Record<string, string>>({}), [fOpen, setFOpen] = useState(false);
  const chips = Object.entries(F).filter(([k, v]) => k !== "updated" && String(v || "").trim()).map(([k, v]) => ({ k, l: CF_LBL[k] || k, v: v.split(",").map(x => YN[x] || x).join(", ") }));
  const nF = chips.length;
  const listKey = JSON.stringify([tab, q, page, tick, F]), [listSeen, setListSeen] = useState<string | null>(null);
  if (listKey !== listSeen) { setListSeen(listKey); setLoading(true); }
  useEffect(() => { let off = false;
    const t = setTimeout(async () => {
      const { data, error } = await sb.rpc("skwyd_customers", { p_q: q.trim(), p_filter: tab, p_sort: "last", p_limit: PER, p_offset: (page - 1) * PER, p_f: Object.fromEntries(Object.entries(F).filter(([k, v]) => !(["orders", "black", "loyalty", "house"].includes(k) && v.includes(","))) ) });
      if (off) return; setLoading(false);
      if (error) setErr(error.message); else { setErr(""); setRows((data as any)?.rows || []); setCount((data as any)?.count || 0); } }, q ? 250 : 0);
    return () => { off = true; clearTimeout(t); }; }, [tab, q, page, tick, F]);
  const cols: DTColumn<any>[] = [
    { id: "name", title: "Name", value: c => c.name || "", hideable: false, cell: c => <><span className="font-medium text-gray-900 in-[.bo]:font-normal dark:text-gray-50">{c.name || "Unnamed"}</span>{c.blacklisted && <Badge variant="error" className="ms-2">Blacklisted</Badge>}
      {(c.tags || []).length > 0 && <span className="mt-1 flex gap-1">{c.tags.map((t: string) => <Badge key={t}>{t}</Badge>)}</span>}</> },
    { id: "phone", title: "Phone", value: c => c.phone || "", cell: c => tel(c.phone) },
    { id: "email", title: "Email", value: c => c.email || "", cell: c => c.email || "—" },
    { id: "n", title: "Total Orders", num: true, value: c => +c.n || 0 },
    { id: "last", title: "Last Order", value: c => c.last_at || "", cell: c => ago(c.last_at) },
  ];
  return (
    <>
      <PageBreadcrumb pageTitle="Customers" />
      {/* Foodics: Import / Export and Add Customer beside the title; tabs, date and Filter on top of the table card */}
      <PageActions><DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="secondary" className="gap-2"><MdCloudUpload className="size-4" aria-hidden="true" />Import / Export</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48"><DropdownMenuItem onSelect={() => setImp(true)}>Import customers</DropdownMenuItem><DropdownMenuItem onSelect={() => exportCustomers()}>Export customers</DropdownMenuItem></DropdownMenuContent></DropdownMenu><Button type="button" className="gap-2" onClick={() => setEdit(null)}><MdAdd className="size-4" />Add Customer</Button></PageActions>
      {chips.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-1.5 in-[.bo]:hidden">
        {chips.map(c => <span key={c.k} className="flex items-center gap-1 rounded-md bg-gray-100 py-1 ps-2.5 pe-1 text-xs text-gray-700 dark:bg-gray-900 dark:text-gray-300">{c.l}: <b className="font-semibold">{c.v}</b>
          <Button type="button" variant="ghost" aria-label={"Remove " + c.l + " filter"} className="rounded border-0 px-1 py-0 text-xs font-normal text-gray-500 hover:bg-gray-200 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800" onClick={() => { setF(f => { const n = { ...f }; delete n[c.k]; return n; }); setPage(1); }}>×</Button></span>)}
        <Button type="button" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { setF(f => (f.updated ? { updated: f.updated } : {}) as Record<string, string>); setPage(1); }}>Clear all</Button>
      </div>}
      <CustFilters open={fOpen} F={F} onApply={f => { setF(f); setPage(1); setFOpen(false); }} onClose={() => setFOpen(false)} />
      {err ? <p className="py-6 text-sm text-red-600">Couldn't load customers: {err}</p> : (
        <DataTable<any>
          data={rows} columns={cols} getRowId={c => c.id}
          server={{ page, total: Math.max(count, (page - 1) * PER + rows.length), onPage: setPage, search: q, onSearch: v => { setQ(v); setPage(1); } }}
          searchPlaceholder={false}
          toolbar={<TabRow className="self-start">{TABS.map(([k, l]) => <TabNavigationLink key={k} asChild active={tab === k}><button type="button" onClick={() => { setTab(k as any); setPage(1); }}>{l}</button></TabNavigationLink>)}</TabRow>}
          tools={<><div className="w-44 in-[.bo]:hidden"><DateInput placeholder="Updated after" value={F.updated || ""} onChange={v => { setF(f => { const n = { ...f }; if (v) n.updated = v; else delete n.updated; return n; }); setPage(1); }} /></div><Button type="button" variant="secondary" className="gap-2" onClick={() => setFOpen(true)}><MdFilterAlt className="size-5" />Filter{nF ? <Badge className="ms-1">{nF}</Badge> : null}</Button></>}
          onRowClick={c => openWin("/customer?id=" + c.id)}
          rowActions={[{ label: "Open", onSelect: c => openWin("/customer?id=" + c.id) }, { label: "Edit", onSelect: async c => { const { data, error } = await sb.from("customers").select("*").eq("id", c.id).maybeSingle(); if (error || !data) return toast("Couldn't load this customer.", "error"); setEdit(data); } }]}
          searchEnd
          hideView
          empty={<EmptyState text={loading ? "Loading customers…" : q || tab !== "all" ? "No customers match." : "No customers yet"} />}
          pageSize={PER}
        />
      )}
      {imp && <CustImport onClose={() => setImp(false)} onDone={() => setTick(t => t + 1)} />}
      {edit !== undefined && <CustomerDialog c={edit} onClose={() => setEdit(undefined)} onSaved={() => setTick(t => t + 1)} />}
    </>
  );
}

/* ---------- Import / Export (CSV) ---------- */
const CUST_HEAD = ["Name", "Phone", "Email", "Birth Date", "Gender", "Notes", "Tags", "Blacklisted", "Loyalty", "House Account", "House Limit"];
const yn = (v: string) => !/^(no|false|0|n|)$/i.test(v.trim());
/** +961 70 123 456, 0096170123456, 70123456 (Lebanon by default) → +96170123456 */
function normPhone(v: string) {
  const t = v.trim(); if (!t) return "";
  if (t.startsWith("+")) return "+" + t.slice(1).replace(/\D/g, "");
  const d = t.replace(/\D/g, ""); if (d.startsWith("00")) return "+" + d.slice(2);
  if (d.startsWith("961") && d.length >= 10) return "+" + d;
  return "+961" + d.replace(/^0+/, "");
}
function normDate(v: string): string | null | false {
  const t = v.trim(); if (!t) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t); if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return false;
}
async function exportCustomers() {
  const all: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("customers").select("name,phone,email,birthday,gender,notes,tags,blacklisted,loyalty,house_account,house_limit").is("deleted_at", null).order("created_at").range(from, from + 999);
    if (error) return toast("Couldn't export: " + error.message, "error");
    all.push(...(data || [])); if (!data || data.length < 1000) break;
  }
  downloadCsv("Customers", CUST_HEAD, all.map(c => [c.name || "", c.phone || "", c.email || "", c.birthday || "", c.gender || "", c.notes || "", (c.tags || []).join("; "),
    c.blacklisted ? "Yes" : "No", c.loyalty ? "Yes" : "No", c.house_account ? "Yes" : "No", c.house_limit ?? ""]));
}
function CustImport({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [plan, setPlan] = useState<{ rows: any[]; errs: string[]; nNew: number } | null>(null), [busy, setBusy] = useState(false), [file, setFile] = useState(""), [done, setDone] = useState(0);
  async function pick(f?: File) {
    if (!f) return; setFile(f.name);
    const t = parseCsv(await f.text()); if (t.length < 2) return setPlan({ rows: [], errs: ["The file has no rows under the header."], nNew: 0 });
    const head = t[0].map(h => h.trim().toLowerCase()), has = (h: string) => head.includes(h);
    if (!has("phone")) return setPlan({ rows: [], errs: ["The file needs a Phone column."], nNew: 0 });
    const have = new Set<string>();
    for (let from = 0; ; from += 1000) { const { data, error } = await sb.from("customers").select("phone").range(from, from + 999); if (error) return setPlan({ rows: [], errs: ["Couldn't check existing customers: " + error.message], nNew: 0 }); (data || []).forEach((r: any) => have.add(r.phone)); if (!data || data.length < 1000) break; }
    const rows: any[] = [], errs: string[] = [], seen = new Set<string>(); let nNew = 0;
    t.slice(1).forEach((r, i) => {
      const v: Record<string, string> = Object.fromEntries(head.map((h, j) => [h, String(r[j] ?? "").trim()])), at = `Row ${i + 2}: `;
      const phone = normPhone(v.phone || ""); if (phone.replace(/\D/g, "").length < 7) return errs.push(at + `Phone "${v.phone}" isn't valid.`);
      if (seen.has(phone)) return errs.push(at + `${phone} is already earlier in the file.`); seen.add(phone);
      const isNew = !have.has(phone); if (isNew && !v.name) return errs.push(at + "Name is missing for a new customer.");
      const row: any = { phone, updated_at: new Date().toISOString() };
      if (has("name") && (v.name || !isNew)) row.name = v.name || null;
      if (has("email")) row.email = v.email || null;
      if (has("birth date")) { const d = normDate(v["birth date"]); if (d === false) return errs.push(at + `Birth date "${v["birth date"]}" isn't a date (use 2026-01-31 or 31/01/2026).`); row.birthday = d; }
      if (has("gender")) { const g = v.gender.toLowerCase(); row.gender = g.startsWith("m") ? "male" : g.startsWith("f") ? "female" : null; }
      if (has("notes")) row.notes = v.notes || null;
      if (has("tags")) row.tags = v.tags ? v.tags.split(/[;|]/).map(x => x.trim()).filter(Boolean) : [];
      if (has("blacklisted")) row.blacklisted = yn(v.blacklisted);
      if (has("loyalty")) row.loyalty = yn(v.loyalty);
      if (has("house account")) row.house_account = yn(v["house account"]);
      if (has("house limit")) { if (v["house limit"] && isNaN(+v["house limit"])) return errs.push(at + `House limit "${v["house limit"]}" isn't a number.`); row.house_limit = v["house limit"] ? +v["house limit"] : null; }
      if (isNew) nNew++; rows.push({ row, isNew });
    });
    setPlan({ rows, errs, nNew });
  }
  async function run() {
    if (!plan) return; setBusy(true); let k = 0;
    try {
      // new customers in batches; existing ones one by one, so only the columns in the file change
      const add = plan.rows.filter(x => x.isNew).map(x => ({ tags: [], addresses: [], ...x.row }));
      for (let i = 0; i < add.length; i += 500) { const { error } = await sb.from("customers").insert(add.slice(i, i + 500)); if (error) throw error; k += Math.min(500, add.length - i); setDone(k); }
      for (const x of plan.rows.filter(x => !x.isNew)) { const { phone, ...upd } = x.row; const { error } = await sb.from("customers").update(upd).eq("phone", phone); if (error) throw error; setDone(++k); }
      toast(`${k} customer${k === 1 ? "" : "s"} imported`); onDone(); onClose();
    } catch (e: any) { toast((e?.message || "Couldn't import") + ` (stopped after ${k})`, "error"); } finally { setBusy(false); }
  }
  const n = plan?.rows.length || 0;
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full sm:max-w-xl" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>Import customers</DialogTitle></DialogHeader>
        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">A CSV file with these columns: {CUST_HEAD.join(", ")}. Only Phone is required. A phone that's already a customer updates that customer (only the columns in the file); new phones are added. Tags are separated by ";".</p>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button asChild variant="secondary" className="cursor-pointer gap-2"><Label>
            <MdCloudUpload className="size-4" aria-hidden="true" />{file || "Choose a CSV file"}<input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => pick(e.target.files?.[0])} /></Label></Button>
          <Button variant="ghost" type="button" onClick={() => downloadCsv("Customers template", CUST_HEAD, [])}>Download template</Button>
        </div>
        {plan && <div className="mt-5 space-y-3 text-sm">
          <p className="text-gray-900 dark:text-gray-50"><b>{plan.nNew}</b> to add · <b>{n - plan.nNew}</b> to change{plan.errs.length ? <> · <b className="text-red-600 dark:text-red-500">{plan.errs.length}</b> with problems (skipped)</> : null}</p>
          {plan.errs.length > 0 && <Callout variant="error" title={`${plan.errs.length} row${plan.errs.length > 1 ? "s" : ""} with problems`}><ul className="max-h-48 space-y-1">
            {plan.errs.slice(0, 100).map((e, i) => <li key={i}>{e}</li>)}{plan.errs.length > 100 && <li>…and {plan.errs.length - 100} more</li>}</ul></Callout>}
        </div>}
        <div className="flex flex-col-reverse gap-3 pt-6 sm:flex-row sm:justify-end">
          <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>Close</Button>
          <Button type="button" disabled={busy || !n} onClick={run}>{busy ? `Importing ${done}/${n}…` : `Import ${n || ""} customers`}</Button>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><MdClose className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

// inline: the form laid out on the customer's page (head draws the page title with the Save button)
export function CustomerDialog({ c, onClose, onSaved, inline, onDelete }: { c: any; onClose: () => void; onSaved: () => void; inline?: (btns: React.ReactNode) => React.ReactNode; onDelete?: () => void }) {
  const sp = splitDial(c?.phone);
  const [name, setName] = useState(c?.name || ""), [cc, setCc] = useState(sp.cc), [num, setNum] = useState(sp.num), [email, setEmail] = useState(c?.email || "");
  const [bday, setBday] = useState(c?.birthday || ""), [gender, setGender] = useState(c?.gender || ""), [notes, setNotes] = useState(c?.notes || ""), [black, setBlack] = useState(!!c?.blacklisted);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function save() {
    const phone = cc + num.replace(/\D/g, "").replace(/^0+/, "");
    if (!name.trim()) return setErr("Customer name is required."); if (phoneCheck(phone)) return setErr(phoneCheck(phone) + ".");
    const row: any = { name: name.trim(), phone, email: email.trim() || null, birthday: bday || null, gender: gender || null, blacklisted: black, notes: notes.trim() || null, updated_at: new Date().toISOString() };
    if (!c?.id) { row.tags = []; row.addresses = []; }
    setBusy(true);
    const res = c?.id ? await sb.from("customers").update(row).eq("id", c.id) : await sb.from("customers").insert(row);
    setBusy(false);
    if (res.error) return setErr(/duplicate|unique/i.test(res.error.message) ? "A customer with this phone already exists (check the Deleted tab)." : res.error.message);
    toast(c?.id ? "Customer saved" : "Customer added"); onSaved(); if (!inline) onClose();
  }
  const sel = "w-full", grid = "grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 in-[.bo]:gap-y-6 in-[.bo]:sm:grid-cols-1", submit = (e: React.FormEvent) => { e.preventDefault(); void save(); };
  const fields = <>
          <F l="Name" req full><Input value={name} onChange={e => setName(e.target.value)} /></F>
          {/* the country code and the number, each in its own box */}
          <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3">
            <div className="flex w-full flex-col gap-1.5"><Label className="font-medium mb-1.5 block">Code</Label><FlagPick iso={isoOfDial(cc)}><SelectNative aria-label="Country code" className={sel} value={cc} onChange={e => setCc(e.target.value)}>{(CCS.includes(cc) ? CCS : [cc, ...CCS]).map(x => <option key={x}>{x}</option>)}</SelectNative></FlagPick></div>
            <F l="Phone Number" req><Input type="tel" inputMode="tel" value={num} onChange={e => setNum(e.target.value)} /></F></div>
          <F l="Email"><Input type="email" value={email} onChange={e => setEmail(e.target.value)} /></F>
          <F l="Birth Date"><DateInput value={bday || ""} onChange={setBday} /></F>
          <div className="flex w-full flex-col gap-1.5"><Label className="font-medium mb-1.5 block">Gender</Label><SelectNative aria-label="Gender" className={sel} value={gender} onChange={e => setGender(e.target.value)}><option value="">None</option><option value="male">Male</option><option value="female">Female</option></SelectNative></div>
          <div className="flex w-full flex-col gap-1.5 col-span-full"><Label htmlFor="cu-2" className="font-medium mb-1.5 block">Customer Notes</Label><Textarea id="cu-2" rows={3} placeholder="Allergies, preferences, gate code…" value={notes} onChange={e => setNotes(e.target.value)} />
            <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Shown to the cashier and call center when this customer orders.</p></div>
          <div className="flex w-full flex-row items-center gap-3 col-span-full"><Switch aria-label="Blacklist" checked={black} onCheckedChange={v => setBlack(!!v)} /><Label className="text-sm font-normal text-gray-700 dark:text-gray-400">Blacklist</Label></div>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}</>;
  if (inline) return <>{inline(<Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button>)}<Card asChild><form noValidate className={grid} onSubmit={submit}>{fields}</form></Card></>;
  // back office: the Foodics pop-up (title bar, one field per line, Delete on the left of the footer)
  if (document.documentElement.classList.contains("bo")) return (
    <FxModal title={c?.id ? "Edit Customer" : "Add Customer"} onClose={onClose} onSave={() => void save()} busy={busy} onDelete={onDelete}>
      <form noValidate className={grid} onSubmit={submit}>{fields}</form>
    </FxModal>);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>{c?.id ? "Edit Customer" : "Add Customer"}</DialogTitle></DialogHeader>
        <form className={"mt-6 " + grid} onSubmit={submit}>
          {fields}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            <Button variant="secondary" type="button" onClick={onClose}>Close</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><MdClose className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>
  );
}
