// Customers: the business's customers (rpc skwyd_customers, 50 a page) in the Tremor Dashboard table look,
// with a drawer that shows the customer's figures and edits their details.
import { DelButton, RestoreButton } from "../ui/Deleted";
import { useEffect, useState } from "react";
import { FilterPanel } from "../ui/FilterPanel";
import type { PanelField, PanelValues } from "../ui/filter-lib";
import { RiAddLine, RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { sb } from "@/lib/supabase";
import { splitDial } from "@/lib/flags-lib";
import { phoneCheck } from "@/lib/phone";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/dashboard/src/components/Table";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { tel } from "@/skwyd/pages/orders-lib";
import { count, money } from "../lib";
import { HouseAccount, Loyalty } from "./customer-accounts";

const PER = 50;
const TABS: [string, string][] = [["all", "All customers"], ["orders", "Has orders"], ["negative", "Negative balance"], ["blacklisted", "Blacklisted"]];
const CCS = ["+961", "+971", "+966", "+974", "+965", "+973", "+968", "+962", "+20", "+90", "+33", "+44", "+1"];
const day = (t?: string) => t ? new Date(t).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

// Foodics' customer filters, worked out by the customer search on the server
const YN: [string, string][] = [["yes", "Yes"], ["no", "No"]];
const CUST_FILTERS: PanelField<any>[] = [
  { id: "name", label: "Name", type: "text", get: () => "" }, { id: "phone", label: "Phone", type: "text", get: () => "" }, { id: "email", label: "Email", type: "text", get: () => "" },
  { id: "orders", label: "Has orders", type: "choice", options: YN, get: () => "" }, { id: "black", label: "Blacklisted", type: "choice", options: YN, get: () => "" },
  { id: "loyalty", label: "Loyalty", type: "choice", options: YN, get: () => "" }, { id: "house", label: "House account", type: "choice", options: YN, get: () => "" },
  { id: "updated", label: "Updated after", type: "after", get: () => "" }];
const pf = (v: PanelValues) => { const o: Record<string, string> = {};
  for (const k of ["name", "phone", "email", "updated"]) if (String(v[k] || "").trim()) o[k] = String(v[k]).trim();
  for (const k of ["orders", "black", "loyalty", "house"]) { const l = (v[k] as string[]) || []; if (l.length === 1) o[k] = l[0]; }
  return o; };

export default function Customers() {
  const [tab, setTab] = useState("all"), [pv, setPv] = useState<PanelValues>({}), [q, setQ] = useState(""), [page, setPage] = useState(1), [tick, setTick] = useState(0);
  const [rows, setRows] = useState<any[] | null>(null), [total, setTotal] = useState(0), [err, setErr] = useState("");
  const [open, setOpen] = useState<any>(null);
  const key = JSON.stringify([tab, q, pv, page, tick]), [seen, setSeen] = useState("");
  if (key !== seen) { setSeen(key); setRows(null); }
  useEffect(() => {
    let off = false;
    const t = setTimeout(async () => {
      const { data, error } = await sb.rpc("skwyd_customers", { p_q: q.trim(), p_filter: tab, p_sort: "last", p_limit: PER, p_offset: (page - 1) * PER, p_f: pf(pv) });
      if (off) return;
      if (error) { setErr(error.message); setRows([]); } else { setErr(""); setRows((data as any)?.rows || []); setTotal((data as any)?.count || 0); }
    }, q ? 250 : 0);
    return () => { off = true; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = Math.max(1, Math.ceil(total / PER));
  // the deleted customers, always shown under the list with Restore
  const [gone, setGone] = useState<any[] | null>(null);
  useEffect(() => { let off = false;
    void sb.rpc("skwyd_customers", { p_q: "", p_filter: "deleted", p_sort: "last", p_limit: 500, p_offset: 0, p_f: {} }).then(({ data }) => { if (!off) setGone((data as any)?.rows || []); });
    return () => { off = true; }; }, [tick]);
  const [rBusy, setRBusy] = useState(""), [rErr, setRErr] = useState("");
  const restoreCust = async (c: any) => { const { error } = await sb.from("customers").update({ deleted_at: null }).eq("id", c.id); if (error) throw error; setTick(t => t + 1); };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Customers</h1>
        <div className="flex flex-wrap gap-2">{tab !== "deleted" && <Button onClick={() => setOpen("new")} className="gap-2"><RiAddLine className="-ml-1 size-4 shrink-0" aria-hidden="true" />Add customer</Button>}</div>
        <DelButton on={tab === "deleted"} n={gone?.length || 0} err={rErr} set={v => { setTab(v ? "deleted" : "all"); setPage(1); }} />
      </div>
      <div className="mt-4 space-y-3 sm:mt-6 lg:mt-10">
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
          {tab !== "deleted" && <Select value={tab} onValueChange={v => { setTab(v); setPage(1); }}><SelectTrigger className="w-full py-1.5 sm:w-48"><SelectValue /></SelectTrigger>
            <SelectContent>{TABS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>}
          {tab !== "deleted" && <FilterPanel values={pv} onApply={v => { setPv(v); setPage(1); }} fields={CUST_FILTERS} />}
          <Searchbar type="search" placeholder="Search name, phone, email..." value={q} onChange={e => { setQ(e.target.value); setPage(1); }} className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px]" />
        </div>
        {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
        <div className="relative overflow-hidden overflow-x-auto">
          <Table>
            <TableHead><TableRow className="border-y border-gray-200 dark:border-gray-800">
              {["Name", "Phone", "Email", "Orders", "Last order", "Account balance", ...(tab === "deleted" ? [""] : [])].map((h, i) => <TableHeaderCell key={h} className={cx("whitespace-nowrap py-1 text-sm sm:text-xs", (i === 3 || i === 5) && "text-right")}>{h}</TableHeaderCell>)}
            </TableRow></TableHead>
            <TableBody>
              {rows === null ? <TableRow><TableCell colSpan={6} className="h-24 text-center text-gray-500">Loading…</TableCell></TableRow>
                : !rows.length ? <TableRow><TableCell colSpan={6} className="h-24 text-center">{tab === "deleted" && !q ? "No deleted customers." : q || tab !== "all" ? "No customers match." : "No customers yet. Add your customers to use loyalty and house accounts."}</TableCell></TableRow>
                : rows.map(c => (
                  <TableRow key={c.id} onClick={() => { if (tab !== "deleted") setOpen(c); }} className="group cursor-pointer select-none hover:bg-gray-50 dark:hover:bg-gray-900">
                    <TableCell className="whitespace-nowrap py-2"><span className="font-medium text-gray-900 dark:text-gray-50">{c.name || "Unnamed"}</span>{c.blacklisted && <Badge variant="error" className="ml-2">Blacklisted</Badge>}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-600 dark:text-gray-400">{c.phone ? tel(c.phone) : "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-600 dark:text-gray-400">{c.email || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-right tabular-nums text-gray-600 dark:text-gray-400">{count(c.n)}</TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-gray-600 dark:text-gray-400">{day(c.last_at)}</TableCell>
                    <TableCell className={cx("whitespace-nowrap py-2 text-right tabular-nums", +c.bal < 0 ? "text-red-600 dark:text-red-500" : "text-gray-600 dark:text-gray-400")}>{money(+c.bal || 0)}</TableCell>
                    {tab === "deleted" && <TableCell className="py-2 text-right"><RestoreButton busy={rBusy === c.id} onClick={() => { setRBusy(c.id); setRErr(""); void restoreCust(c).catch(() => setRErr("Couldn't restore them. Only the owner or an admin can.")).finally(() => setRBusy("")); }} /></TableCell>}
                  </TableRow>))}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-sm tabular-nums text-gray-500">{total ? `${((page - 1) * PER + 1).toLocaleString()}-${Math.min(page * PER, total).toLocaleString()} of ${total.toLocaleString()}` : ""}</p>
          <div className="flex gap-x-1.5">
            <Button variant="secondary" className="p-1.5" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><RiArrowLeftSLine className="size-4 shrink-0" aria-hidden="true" /></Button>
            <Button variant="secondary" className="p-1.5" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(p => p + 1)}><RiArrowRightSLine className="size-4 shrink-0" aria-hidden="true" /></Button>
          </div>
        </div>
      </div>
      <CustomerDrawer c={open} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); setTick(t => t + 1); }} />
    </>
  );
}

function CustomerDrawer({ c, onClose, onSaved }: { c: any; onClose: () => void; onSaved: () => void }) {
  const isNew = c === "new", r = c && c !== "new" ? c : null;
  const [full, setFull] = useState<any>(null), [v, setV] = useState<any>({}), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const id = r?.id || (isNew ? "new" : ""), [seen, setSeen] = useState("");
  if (id !== seen) { setSeen(id); setFull(null); setErr(""); const sp = splitDial(r?.phone); setV({ name: r?.name || "", cc: sp.cc || "+961", num: sp.num || "", email: r?.email || "", notes: "", black: !!r?.blacklisted, loy: true, house: false, limit: "" }); }
  useEffect(() => {   // the full record: notes and the fields the list doesn't carry
    if (!r?.id) return;
    let off = false;
    void sb.from("customers").select("*").eq("id", r.id).maybeSingle().then(({ data }) => { if (!off && data) { const d = data as any; setFull(d); setV((o: any) => ({ ...o, notes: d.notes || "", loy: d.loyalty !== false, house: !!d.house_account, limit: d.house_limit == null ? "" : String(d.house_limit) })); } });
    return () => { off = true; };
  }, [r?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, x: any) => setV((o: any) => ({ ...o, [k]: x }));
  async function save() {
    const phone = v.cc + String(v.num).replace(/\D/g, "").replace(/^0+/, "");
    if (!v.name.trim()) return setErr("Customer name is required.");
    if (phoneCheck(phone)) return setErr(phoneCheck(phone) + ".");
    if (v.house && String(v.limit).trim() !== "" && !(+v.limit >= 0)) return setErr("The credit limit must be 0 or more (empty for no limit).");
    const row: any = { name: v.name.trim(), phone, email: v.email.trim() || null, blacklisted: v.black, notes: v.notes.trim() || null, updated_at: new Date().toISOString(),
      loyalty: !!v.loy, house_account: !!v.house, house_limit: v.house && String(v.limit).trim() !== "" ? +v.limit : null };
    if (isNew) { row.tags = []; row.addresses = []; }
    setBusy(true); setErr("");
    const res = r ? await sb.from("customers").update(row).eq("id", r.id) : await sb.from("customers").insert(row);
    setBusy(false);
    if (res.error) return setErr(/duplicate|unique/i.test(res.error.message) ? "A customer with this phone already exists (check Deleted customers under the list)." : res.error.message);
    onSaved();
  }
  async function del() {
    if (!r || !confirm(`Delete ${r.name || "this customer"}? Their past orders are kept. You can restore them from Deleted customers.`)) return;
    setBusy(true); setErr("");
    const { error } = await sb.from("customers").update({ deleted_at: new Date().toISOString() }).eq("id", r.id);
    setBusy(false); if (error) return setErr("Couldn't delete them. Only the owner or an admin can."); onSaved();
  }
  const stat = (l: string, x: string) => <div><dt className="text-sm text-gray-500 dark:text-gray-500">{l}</dt><dd className="mt-1 text-sm font-semibold text-gray-900 tabular-nums dark:text-gray-50">{x}</dd></div>;
  return (
    <Drawer open={!!c} onOpenChange={o => !o && !busy && onClose()}>
      {c ? (
        <DrawerContent className="sm:max-w-lg">
          <DrawerHeader>
            <DrawerTitle>{isNew ? "New customer" : r.name || "Customer"}</DrawerTitle>
            <DrawerDescription className="mt-1 text-sm">{isNew ? "Name and phone number are needed." : r.phone ? tel(r.phone) : ""}</DrawerDescription>
          </DrawerHeader>
          <DrawerBody>
            {r && <dl className="mb-6 grid grid-cols-2 gap-4 rounded-md border border-gray-200 p-4 dark:border-gray-800">
              {stat("Orders", count(r.n))}{stat("Total spent", money(r.spent || r.total || 0))}{stat("Last order", day(r.last_at))}{stat("Account balance", money(+r.bal || 0))}
              
            </dl>}
            <form id="cust-form" noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-col gap-y-5">
              <div className="flex flex-col space-y-2"><Label htmlFor="c-name" className="font-medium">Name<span className="text-red-600 dark:text-red-500"> *</span></Label>
                <Input id="c-name" value={v.name || ""} onChange={e => set("name", e.target.value)} /></div>
              <div className="flex flex-col space-y-2"><Label htmlFor="c-phone" className="font-medium">Phone<span className="text-red-600 dark:text-red-500"> *</span></Label>
                <div className="flex gap-2">
                  <Select value={v.cc || "+961"} onValueChange={x => set("cc", x)}><SelectTrigger className="w-28 shrink-0" aria-label="Country code"><SelectValue /></SelectTrigger>
                    <SelectContent>{[...new Set([v.cc || "+961", ...CCS])].map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select>
                  <Input id="c-phone" type="tel" inputMode="tel" value={v.num || ""} onChange={e => set("num", e.target.value)} />
                </div></div>
              <div className="flex flex-col space-y-2"><Label htmlFor="c-email" className="font-medium">Email</Label><Input id="c-email" type="email" value={v.email || ""} onChange={e => set("email", e.target.value)} /></div>
              <div className="flex flex-col space-y-2"><Label htmlFor="c-notes" className="font-medium">Notes</Label><Input id="c-notes" value={v.notes || ""} onChange={e => set("notes", e.target.value)} /></div>
              <div className="flex items-center justify-between gap-4"><Label htmlFor="c-black" className="font-medium">Blacklisted</Label><Switch id="c-black" checked={!!v.black} onCheckedChange={x => set("black", x)} /></div>
              <div className="flex items-center justify-between gap-4"><Label htmlFor="c-loy" className="font-medium">Loyalty<span className="block text-sm font-normal text-gray-500">Earns points or punches on their orders.</span></Label><Switch id="c-loy" checked={!!v.loy} onCheckedChange={x => set("loy", x)} /></div>
              <div className="flex items-center justify-between gap-4"><Label htmlFor="c-house" className="font-medium">House account<span className="block text-sm font-normal text-gray-500">Can pay with House Account on the POS and settle later.</span></Label><Switch id="c-house" checked={!!v.house} onCheckedChange={x => set("house", x)} /></div>
              {v.house && <div className="flex flex-col space-y-2"><Label htmlFor="c-limit" className="font-medium">Credit limit</Label>
                <Input id="c-limit" type="number" inputMode="decimal" min={0} placeholder="No limit" value={v.limit ?? ""} onChange={e => set("limit", e.target.value)} /></div>}
              {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
            </form>
            {r && full && full.house_account && <HouseAccount key={r.id} id={r.id} limit={full.house_limit == null ? null : +full.house_limit} />}
            {r && full && <Loyalty key={r.id} id={r.id} />}
          </DrawerBody>
          <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">
            <div className="flex gap-2"><DrawerClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DrawerClose>
              {r && <Button variant="destructive" disabled={busy} onClick={() => { void del(); }}>Delete</Button>}</div>
            <Button type="submit" form="cust-form" isLoading={busy}>{isNew ? "Create" : "Save changes"}</Button>
          </DrawerFooter>
        </DrawerContent>
      ) : null}
    </Drawer>
  );
}
