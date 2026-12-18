// Inventory documents on the Tremor Dashboard frame: purchase orders and purchasing, transfer orders and transfers,
// production, inventory counts, spot checks, count sheets, quantity and cost adjustments. One list page per kind
// (/inventory/<kind>) and one document page (/inventory/<kind>/<id>, "new" for a new draft). The steps, checks and database
// calls are the old page's (skwyd_close_inv_doc closes a count, adjustment or production; skwyd_doc_action submits,
// sends, receives, approves, declines, cancels and fulfils), with the rules in invdocs-lib.
import { RestoreButton } from "../ui/Deleted";
import { useDeleted } from "../ui/deleted-lib";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { RiAddLine, RiArrowLeftLine, RiCloseLine, RiUpload2Line } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { newId, put, refresh, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { money, sym } from "@/lib/util";
import { costing, packOf, stockAll, supLinks, type SupLink } from "@/skwyd/pages/inv-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableFoot, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { bizToday } from "../marketing-lib";
import { DateField, Fld } from "../ui/Form";
import { Err, None } from "../ui/Sections";
import { DOC_KINDS, docOf, fmtCost, ingUnit, landed, n2, qaReasons, refOf, storUnit, stTxt, useDocData, who, type K, type S } from "../invdocs-lib";

const live = (r: Row) => !r.deleted;
const isoNow = () => new Date().toISOString();
const day = (s?: string) => s ? new Date(s.length === 10 ? s + "T00:00:00" : s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
const when = (s?: string) => s ? new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }) : "—";
const stVariant = (d: Row) => (d.status === "closed" ? "success" : d.status === "pending" ? "warning" : d.status === "rejected" ? "error" : "neutral") as "success" | "warning" | "error" | "neutral";
const St = ({ d }: { d: Row }) => <Badge variant={stVariant(d)}>{stTxt(d)}</Badge>;
const csv = (name: string, rows: any[][]) => {
  const e = (x: any) => { const t = String(x ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map(r => r.map(e).join(",")).join("\n")], { type: "text/csv" })); a.download = name; a.click();
};
// each group shows its kinds side by side
const SUB: Record<string, [string, string][]> = {
  po: [["purchase-orders", "Purchasing"], ["po", "Purchase orders"]], "purchase-orders": [["purchase-orders", "Purchasing"], ["po", "Purchase orders"]],
  transfers: [["transfers", "Transfers"], ["transfer-orders", "Transfer orders"]], "transfer-orders": [["transfers", "Transfers"], ["transfer-orders", "Transfer orders"]],
  "inventory-count": [["inventory-count", "Inventory counts"], ["spot-check", "Spot checks"], ["count-sheets", "Count sheets"]], "spot-check": [["inventory-count", "Inventory counts"], ["spot-check", "Spot checks"], ["count-sheets", "Count sheets"]],
  "count-sheets": [["inventory-count", "Inventory counts"], ["spot-check", "Spot checks"], ["count-sheets", "Count sheets"]],
  "quantity-adjustments": [["quantity-adjustments", "Quantity"], ["cost-adjustments", "Cost"]], "cost-adjustments": [["quantity-adjustments", "Quantity"], ["cost-adjustments", "Cost"]],
};

function locOf(s: S) {
  const locs: [string, string][] = [...s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, String(b.name)] as [string, string]), ...s.warehouses.filter(live).map(w => [w.id, w.name + (w.reference ? ` (${w.reference})` : "")] as [string, string])];
  const locName = (id?: string) => String(s.branches.find(b => b.id === id)?.name || s.warehouses.find(w => w.id === id)?.name || "—");
  const locBrand = (id: string) => String(s.branches.find(b => b.id === id)?.brandId || s.warehouses.find(w => w.id === id)?.brandId || "");
  return { locs, locName, locBrand };
}
const kindOf = (pathname: string) => { const route = pathname.split("/")[2] || ""; return { route, K: DOC_KINDS[route] as K | undefined }; };

/* ---------------- lists ---------------- */
export function DocList() {
  const { pathname } = useLocation(), { route, K } = kindOf(pathname), s = useDocData();
  if (!K) return null;
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  return <List key={route} route={route} K={K} s={s} />;
}

function List({ route, K, s }: { route: string; K: K; s: S }) {
  const del = useDeleted({ col: "inv_docs", what: K.kind === "sheet" ? "count sheets" : K.po ? "purchase orders" : K.plural.toLowerCase() });
  const nav = useNavigate(), { locName } = locOf(s), [tab, setTab] = useState("all"), [q, setQ] = useState(""), [loc, setLoc] = useState("all"), [nw, setNw] = useState(false);
  const all0 = s.inv_docs.filter(d => docOf(K)(d) && (del.on ? !!d.deleted : live(d))), qq = q.trim().toLowerCase();
  const supName = (id: string) => String(s.suppliers.find(x => x.id === id)?.name || "—");
  const match = (d: Row) => (!qq || `${refOf(d)} ${d.name || ""} ${locName(d.locationId)} ${locName(d.destId)} ${s.suppliers.find(x => x.id === d.supplierId)?.name || ""}`.toLowerCase().includes(qq))
    && (loc === "all" || d.locationId === loc || d.destId === loc);
  type R = { d: Row; v?: string; cells: React.ReactNode[] };
  let tabs: [string, string][], head: string[] = [], rows: R[];
  if (K.kind === "production") {
    tabs = [["all", "All"], ["production", "Production"], ["consumption", "Consumption"], ["waste", "Waste"]]; head = ["Reference", "Destination", "Type", "Status", "Business date", "Created"];
    const rf = (d: Row, p: string) => d.status === "draft" || !d.ref ? "—" : String(d.ref).replace(/^[A-Z]+-/, p + "-"), out: (R & { at: string; o: number })[] = [];
    all0.filter(match).forEach(d => { const c = d.status === "closed", bd = c ? day(d.businessDate) : "—";
      if (tab === "all" || tab === "production") out.push({ d, at: d.createdAt, o: 1, cells: [rf(d, "PRD"), locName(d.locationId), "Production", <St key="s" d={d} />, bd, when(d.createdAt)] });
      if (c && (tab === "all" || tab === "consumption")) out.push({ d, v: "pc", at: d.submittedAt || d.createdAt, o: 0, cells: [rf(d, "PC"), locName(d.locationId), "Consumption from production", <St key="s" d={d} />, bd, when(d.submittedAt || d.createdAt)] });
      if (c && (+d.waste > 0 || (d.items || []).some((l: any) => +l.waste > 0)) && (tab === "all" || tab === "waste")) out.push({ d, v: "pw", at: d.submittedAt || d.createdAt, o: -1, cells: [rf(d, "PW"), locName(d.locationId), "Waste from production", <St key="s" d={d} />, bd, when(d.submittedAt || d.createdAt)] }); });
    rows = out.sort((a, b) => String(b.at).localeCompare(String(a.at)) || a.o - b.o);
  } else if (K.kind === "transfer") {
    tabs = [["all", "All"], ["sending", "Sending"], ["receiving", "Receiving"], ["return", "Transfer returns"]]; head = ["Reference", "Source", "Destination", "Order", "Type", "Status", "Business date", "Due", "Created"];
    const rf = (d: Row, p: string) => d.status === "draft" || !d.ref ? "—" : String(d.ref).replace(/^TRS?R?-/, p + "-"), out: (R & { at: string; r: number })[] = [];
    const toRef = (d: Row) => { const t = d.linkedId && s.inv_docs.find(x => x.id === d.linkedId && x.kind === "torder"); return t ? t.ref || "—" : "—"; };
    const stB = (t: string) => <Badge key="s" variant={t === "Closed" ? "success" : t === "Pending" ? "warning" : t === "Declined" ? "error" : "neutral"}>{t}</Badge>;
    all0.filter(match).forEach(d => { const ret = d.reason === "return", due = d.deliveryAt ? day(String(d.deliveryAt).slice(0, 10)) : "—";
      if (tab === "all" || (tab === "sending" && !ret) || (tab === "return" && ret)) out.push({ d, at: d.submittedAt || d.createdAt, r: 1, cells: [rf(d, ret ? "TRT" : "TRS"), locName(d.locationId), locName(d.destId), toRef(d), ret ? "Transfer return" : "Sending",
        stB(d.status === "draft" ? "Draft" : !ret || d.status === "closed" ? "Closed" : d.status === "rejected" ? "Declined" : "Pending"), d.status === "draft" ? "—" : day(d.submittedAt || d.businessDate), due, when(d.createdAt)] });
      if (d.status !== "draft" && !ret && (tab === "all" || tab === "receiving")) out.push({ d, at: d.submittedAt || d.createdAt, r: 0, cells: [rf(d, "TRR"), locName(d.locationId), locName(d.destId), toRef(d), "Receiving",
        stB(d.status === "closed" ? "Closed" : d.status === "rejected" ? "Declined" : "Pending"), d.status === "closed" ? day(d.receivedAt || d.businessDate) : "—", due, when(d.createdAt)] }); });
    rows = out.sort((a, b) => String(b.at).localeCompare(String(a.at)) || a.r - b.r);
  } else {
    tabs = K.kind === "sheet" ? [] : K.flow ? [["all", "All"], ["draft", "Draft"], ["pending", "Pending"], ["closed", "Closed"], ["rejected", "Declined"]] : [["all", "All"], ["draft", "Draft"], ["closed", "Closed"]];
    const poRef = (d: Row) => { const p = d.linkedId && s.inv_docs.find(x => x.id === d.linkedId && x.reason === "po"); return p ? refOf(p) : "—"; };
    const cols: [string, (d: Row) => React.ReactNode][] = K.kind === "sheet" ? [["Reference", d => d.ref || "…"], ["Name", d => <span className="font-medium text-gray-900 dark:text-gray-50">{d.name || "—"}</span>], ["Items", d => (d.items || []).length], ["Created", d => when(d.createdAt)]]
      : K.flow ? [["Reference", d => d.status === "draft" || !d.ref ? "—" : refOf(d)],
        ...(K.kind === "purchase" ? [["Supplier", (d: Row) => supName(d.supplierId)], ["Destination", (d: Row) => locName(d.locationId)], ...(K.po ? [] : [["PO", poRef]])] as any
          : K.kind === "torder" ? [["Source", (d: Row) => locName(d.destId)], ["Destination", (d: Row) => locName(d.locationId)]] : [["Source", (d: Row) => locName(d.locationId)], ["Destination", (d: Row) => locName(d.destId)]]),
        ["Status", d => <St d={d} />], ...(K.kind === "purchase" ? [["Total", (d: Row) => money((d.items || []).reduce((t: number, l: any) => t + (+l.qty || 0) * (+l.cost || 0), 0))]] as any : []),
        ["Business date", d => d.status === "draft" ? "—" : day(d.businessDate)], ["Created", d => when(d.createdAt)]]
      : [["Reference", d => d.status === "draft" || !d.ref ? "—" : d.ref], ...(K.loc ? [["Location", (d: Row) => locName(d.locationId)]] as any : []),
        ...(K.kind === "quantity" ? [["Reason", (d: Row) => (d.reason || "—") + (d.direction === "add" ? " (added)" : "")]] as any : []),
        ...(K.kind === "cost" ? [["Items", (d: Row) => { const n = (d.items || []).map((l: any) => s.inv_items.find(i => i.id === l.itemId)?.name).filter(Boolean); return n.length ? n.slice(0, 2).join(", ") + (n.length > 2 ? ` +${n.length - 2} more` : "") : "—"; }]] as any : []),
        ["Status", d => <St d={d} />], ["Business date", d => d.status === "draft" ? "—" : day(d.businessDate)], ["Created", d => when(d.createdAt)]];
    head = cols.map(c => c[0]);
    rows = all0.filter(d => (tab === "all" || d.status === tab) && match(d)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(d => ({ d, cells: cols.map(c => c[1](d)) }));
  }
  const open = (r: R) => { void nav(`/inventory/${route}/${r.d.id}${r.v ? "?view=" + r.v : ""}`); };
  const exportDocs = () => csv(route + ".csv", [["Reference", "Name", "Location", "Destination", "Supplier", "Reason", "Status", "Business date", "Items", "Creator", "Submitter", "Created"],
    ...all0.filter(match).map(d => [d.status === "draft" ? "" : refOf(d), d.name, locName(d.locationId), d.destId ? locName(d.destId) : "", d.supplierId ? supName(d.supplierId) : "", d.reason, stTxt(d), d.status === "draft" ? "" : d.businessDate, (d.items || []).length, d.createdBy, d.submittedBy, d.createdAt])]);
  const sub = SUB[route];
  return (
    <>
      {sub && <div className="mb-6 inline-flex rounded-md border border-gray-200 p-0.5 dark:border-gray-800" role="tablist">{sub.map(([r, l]) => (
        <Link key={r} to={"/inventory/" + r} role="tab" aria-selected={r === route} className={cx("rounded px-3 py-1.5 text-sm font-medium", r === route ? "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-50" : "text-gray-500 hover:text-gray-900 dark:hover:text-gray-50")}>{l}</Link>))}</div>}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl"><h2 className="font-semibold text-gray-900 dark:text-gray-50">{K.kind === "production" || K.kind === "purchase" && !K.po ? K.plural : K.plural === K.title ? K.title + "s" : K.plural}</h2><p className="mt-1 text-sm leading-6 text-gray-500">{K.intro}</p></div>
        <div className="flex gap-2"><Button variant="secondary" onClick={exportDocs} disabled={!all0.length}>Export</Button>
          <Button className="gap-2" onClick={() => { if (K.kind === "cost") void nav(`/inventory/${route}/new`); else setNw(true); }}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />New {K.kind === "purchase" && !K.po ? "purchase" : K.title.toLowerCase()}</Button></div>
        <div className="w-full">{del.button(s.inv_docs.filter(d => docOf(K)(d) && !!d.deleted).length)}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Searchbar type="search" placeholder="Search reference, place, supplier..." className="w-full sm:w-72" value={q} onChange={e => setQ(e.target.value)} />
        {tabs.length > 0 && <Select value={tab} onValueChange={setTab}><SelectTrigger className="w-full sm:w-44" aria-label="Show"><SelectValue /></SelectTrigger><SelectContent>{tabs.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>}
        {K.loc && <Select value={loc} onValueChange={setLoc}><SelectTrigger className="w-full sm:w-52" aria-label="Location"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All locations</SelectItem>{locOf(s).locs.map(([id, n]) => <SelectItem key={id} value={id}>{n}</SelectItem>)}</SelectContent></Select>}
      </div>
      <TableRoot className="mt-4"><Table>
        <TableHead><TableRow>{head.map(h => <TableHeaderCell key={h} className={h === "Total" || h === "Items" ? "text-right" : ""}>{h}</TableHeaderCell>)}{del.on && <TableHeaderCell />}</TableRow></TableHead>
        <TableBody>{!rows.length ? <TableRow><TableCell colSpan={head.length} className="h-24 text-center">{all0.length ? "Nothing matches." : del.on ? del.empty("") : `No ${K.kind === "sheet" ? "count sheets" : K.title.toLowerCase() + "s"} yet.`}</TableCell></TableRow>
          : rows.map((r, i) => (
            <TableRow key={r.d.id + (r.v || "") + i} tabIndex={0} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => open(r)} onKeyDown={e => { if (e.key === "Enter") open(r); }}>
              {r.cells.map((c, j) => <TableCell key={j} className={cx(j === 0 && "font-medium text-gray-900 dark:text-gray-50", (head[j] === "Total" || head[j] === "Items") && "text-right tabular-nums")}>{c}</TableCell>)}
              {del.on && <TableCell className="text-right"><RestoreButton busy={del.busy === r.d.id} onClick={() => { void del.back(r.d); }} /></TableCell>}</TableRow>))}</TableBody>
      </Table></TableRoot>
      {nw && <NewDialog route={route} K={K} s={s} onClose={() => setNw(false)} />}
    </>
  );
}

/** a new document: a small dialog asks the essentials, then the draft opens (saved with Save draft) */
function NewDialog({ route, K, s, onClose }: { route: string; K: K; s: S; onClose: () => void }) {
  const nav = useNavigate(), { locs, locBrand } = locOf(s);
  const bl = s.brands.filter(b => live(b) && b.active !== false), PUR = K.kind === "purchase" && !K.po;
  const [v, setV] = useState<Record<string, string>>({ brand: bl.length === 1 ? bl[0].id : "", sup: "", loc: "", dest: "", ttype: "", due: "", name: "", notes: "", reason: "", del: bizToday(s.settings) }), [err, setErr] = useState("");
  const set = (k: string, x: string) => setV(p => ({ ...p, [k]: x })), qa = qaReasons(s);
  // a store passes the brand; warehouses with no brand serve every brand; a warehouse only serves the stores of its brand
  const okLoc = (id: string, other: string) => (!v.brand || !locBrand(id) || locBrand(id) === v.brand) && id !== other && (!other || !locBrand(other) || !locBrand(id) || locBrand(other) === locBrand(id));
  const sel = (k: string, l: string, opts: [string, string][], other = "") => (
    <Fld key={k} id={"nd-" + k} l={l} req><Select value={v[k]} onValueChange={x => set(k, x)}><SelectTrigger id={"nd-" + k}><SelectValue placeholder="Choose…" /></SelectTrigger>
      <SelectContent>{opts.filter(([id]) => k === "sup" || okLoc(id, other)).map(([id, t]) => <SelectItem key={id} value={id}>{t}</SelectItem>)}</SelectContent></Select></Fld>);
  const sups: [string, string][] = s.suppliers.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => [x.id, String(x.name)]);
  const fields: React.ReactNode[] = [];
  if (K.loc && !PUR && bl.length > 1) fields.push(<Fld key="b" id="nd-b" l="Brand"><Select value={v.brand || "__all"} onValueChange={x => setV(p => ({ ...p, brand: x === "__all" ? "" : x, loc: "", dest: "" }))}><SelectTrigger id="nd-b"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="__all">All brands</SelectItem>{bl.map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>);
  if (K.kind === "purchase") fields.push(...(K.po ? [sel("loc", "Delivered to", locs), sel("sup", "Supplier", sups)] : [sel("sup", "Supplier", sups), sel("loc", "Delivered to", locs)]));
  else if (K.kind === "transfer") fields.push(<Fld key="t" id="nd-t" l="Type" req><Select value={v.ttype || "send"} onValueChange={x => set("ttype", x === "send" ? "" : x)}><SelectTrigger id="nd-t"><SelectValue /></SelectTrigger>
    <SelectContent><SelectItem value="send">Transfer</SelectItem><SelectItem value="return">Transfer return</SelectItem></SelectContent></Select></Fld>, sel("loc", "From", locs, v.dest), sel("dest", "To", locs, v.loc),
    <Fld key="due" l="Receiving due date"><DateField value={v.due} onChange={x => set("due", x)} /></Fld>);
  else if (K.kind === "torder") fields.push(sel("dest", "Requested from", locs, v.loc), sel("loc", "Delivered to", locs, v.dest));
  else if (K.kind === "sheet") fields.push(<Fld key="n" id="nd-n" l="Name" req><Input id="nd-n" placeholder="e.g. Weekly kitchen count" value={v.name} onChange={e => set("name", e.target.value)} /></Fld>);
  else if (K.loc) fields.push(sel("loc", "Store or warehouse", locs));
  if (K.po) fields.push(<Fld key="dd" l="Delivery date"><DateField value={v.del} onChange={x => set("del", x)} /></Fld>);
  if (K.po || (K.kind === "spot" && !K.count)) fields.push(<Fld key="no" id="nd-no" l="Notes"><Input id="nd-no" value={v.notes} onChange={e => set("notes", e.target.value)} /></Fld>);
  if (K.kind === "quantity") fields.push(<Fld key="r" id="nd-r" l="Reason" req><Select value={v.reason} onValueChange={x => set("reason", x)}><SelectTrigger id="nd-r"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{qa.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></Fld>);
  function go() {
    const need = [K.kind === "purchase" && "sup", K.loc && "loc", (K.kind === "transfer" || K.kind === "torder") && "dest", K.kind === "sheet" && "name", K.kind === "quantity" && "reason"].filter(Boolean) as string[];
    if (need.some(k => !v[k].trim())) return setErr("Fill in every field marked *.");
    if (v.dest && v.dest === v.loc) return setErr("The two places must be different.");
    sessionStorage.setItem("skwyd-newdoc", JSON.stringify({ route, supplierId: v.sup || undefined, locationId: v.loc || undefined, destId: v.dest || undefined, name: v.name.trim() || undefined, reason: K.kind === "transfer" ? v.ttype : v.reason || undefined,
      notes: v.notes.trim() || undefined, deliveryAt: K.po && v.del ? new Date(v.del + "T00:00:00").toISOString() : K.kind === "transfer" && v.due ? v.due + "T12:00:00" : undefined }));
    onClose(); void nav(`/inventory/${route}/new`);
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); go(); }}>
          <DialogHeader><DialogTitle>New {PUR ? "purchase" : K.title.toLowerCase()}</DialogTitle><DialogDescription className="mt-1 text-sm">Then add its items.</DialogDescription></DialogHeader>
          <div className="mt-6 flex flex-col gap-5">{fields}</div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Continue</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- a document ---------------- */
// a new document keeps its page when its first save moves the address to its id: BORN maps the new id to the key the page had
const BORN: Record<string, string> = {}; let NEW = 0;
const born = (route: string, id: string) => { BORN[id] = route + "new" + NEW++; };
export function Doc() {
  const { pathname, search } = useLocation(), { id = "" } = useParams(), { route, K } = kindOf(pathname), s = useDocData();
  if (!K) return null;
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  return <DocPage key={id === "new" ? route + "new" + NEW : BORN[id] || route + id} route={route} K={K} s={s} id={id} view={new URLSearchParams(search).get("view") || ""} />;
}

function DocPage({ route, K, s, id, view }: { route: string; K: K; s: S; id: string; view: string }) {
  const nav = useNavigate(), { staff } = useAuth(), { locs, locName } = locOf(s), C = costing(s.inv_items);
  const by = who(staff), itemOf = (i: string) => s.inv_items.find(x => x.id === i);
  const [d, setD] = useState<any>(() => {
    if (id !== "new") { const x = s.inv_docs.find(y => y.id === id); return x ? JSON.parse(JSON.stringify({ ...x, items: Array.isArray(x.items) ? x.items : [] })) : null; }
    const pre = (() => { try { const p = JSON.parse(sessionStorage.getItem("skwyd-newdoc") || "{}"); return p.route === route ? p : {}; } catch { return {}; } })(); sessionStorage.removeItem("skwyd-newdoc");
    const { route: _r, ...rest } = pre; const clean = Object.fromEntries(Object.entries(rest).filter(([, x]) => x !== undefined));
    return { id: null, kind: K.kind, status: "draft", items: [], businessDate: bizToday(s.settings), direction: "deduct", reason: K.kind === "quantity" ? "Waste" : K.po ? "po" : K.count ? "count" : "", locationId: "", name: "", notes: "", createdBy: by, createdAt: isoNow(),
      destId: K.kind === "torder" ? s.warehouses.filter(live)[0]?.id || "" : undefined, ...clean, ...(K.kind === "transfer" && pre.reason === "" ? { reason: "" } : {}) };
  });
  const [stock, setStock] = useState<Record<string, Record<string, number>> | null>(null), [recv, setRecv] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [msg, setMsg] = useState(""), [dlg, setDlg] = useState<any>(null);
  const loadStock = () => stockAll().then(({ data, error }) => { if (error) { setStock({}); return; } const m: any = {}; (data || []).forEach((r: any) => { (m[r.location_id] ||= {})[r.item_id] = +r.qty; }); setStock(m); });
  useEffect(() => { if (K.loc || K.kind === "cost") void loadStock(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the saved row brings the server's reference and, once submitted, the consumption
  const saved = d?.id && s.inv_docs.find(x => x.id === d.id), savedKey = saved ? saved.ref + "|" + (saved.consumed?.length ?? "") : "", [seenSaved, setSeenSaved] = useState<string | null>(null);
  if (savedKey !== seenSaved) { setSeenSaved(savedKey); if (saved && d && !busy && ((saved.ref && !d.ref) || (Array.isArray(saved.consumed) && saved.consumed.length && !(d.consumed || []).length))) setD((o: any) => ({ ...o, ref: o.ref || saved.ref, consumed: saved.consumed?.length ? saved.consumed : o.consumed })); }
  if (!d) return <div className="py-10"><None t="This document isn't there any more." /><div className="mt-4 text-center"><Button variant="secondary" onClick={() => { void nav("/inventory/" + route); }}>Back</Button></div></div>;
  const ro = d.status !== "draft", loc = d.locationId, stockOf = (l: string, item: string) => stock?.[l]?.[item];
  const isRecv = !!K.flow && d.status === "pending" && K.kind !== "torder";
  const rv = recv || (isRecv ? d.items.map((l: any) => ({ qty: l.qty ?? "", cost: l.cost ?? itemOf(l.itemId)?.cost ?? "" })) : null);
  const up = (p: any) => setD((o: any) => ({ ...o, ...p })), setLine = (ix: number, p: any) => setD((o: any) => ({ ...o, items: o.items.map((l: any, j: number) => j === ix ? { ...l, ...p } : l) }));
  const supName = (sid: string) => String(s.suppliers.find(x => x.id === sid)?.name || "—");
  const pv = K.kind === "production" && ro ? view : "";
  const done = (t: string) => { setErr(""); setMsg(t); };

  async function saveDoc(silent = false) {
    if (K.kind === "sheet" && !d.name) { setErr("Give the count sheet a name."); return null; }
    const items = d.items.map((l: any) => { const it = itemOf(l.itemId) || {} as any, o: any = { itemId: l.itemId };
      if (K.kind === "quantity") { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; o.cost = +it.cost || 0; }
      if (K.kind === "cost") { o.cost = l.cost === "" || l.cost == null ? null : +l.cost; o.old = it.cost ?? null; }
      if (K.kind === "production") { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; o.cost = +C.recipe(it.ingredients).toFixed(5); }
      if (K.kind === "spot") { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; const st = stockOf(d.locationId, l.itemId); o.sys = st === undefined ? null : st; if (K.count) o.cost = +it.cost || 0; }
      if (K.flow) { o.qty = l.qty === "" || l.qty == null ? null : +l.qty; if (K.kind === "purchase") o.cost = l.cost === "" || l.cost == null ? (+it.cost || 0) : +l.cost; }
      return o; });
    const data: any = { kind: d.kind, name: d.name || null, ...(K.kind === "purchase" ? { additionalCost: +d.additionalCost || 0 } : {}), ...(K.po || K.kind === "transfer" ? { deliveryAt: d.deliveryAt || null } : {}),
      locationId: d.locationId || null, reason: d.reason || null, direction: d.direction || "deduct", businessDate: d.businessDate || null, items, notes: d.notes || null };
    if (K.flow) { data.supplierId = d.supplierId || null; data.destId = d.destId || null; }
    const did = d.id || newId("idoc"); if (!d.id) { data.status = "draft"; data.createdBy = by; }
    try {
      await put("inv_docs", did, data); setD((o: any) => ({ ...o, ...data, id: did, items }));
      if (!d.id) { born(route, did); void nav(`/inventory/${route}/${did}`, { replace: true }); }
      if (!silent) done(K.kind === "sheet" ? "Count sheet saved." : "Draft saved."); return did;
    } catch (e: any) { setErr("Couldn't save: " + (e.message || e)); return null; }
  }
  async function submit() {
    if (K.loc && !d.locationId) return setErr("Choose a store or warehouse.");
    const bad = d.items.filter((l: any) => K.kind === "cost" ? (l.cost === "" || l.cost == null) : (l.qty === "" || l.qty == null || (K.kind !== "spot" && !(+l.qty > 0))));
    if (bad.length) return setErr(K.kind === "cost" ? `Enter a new cost for every item (${bad.length} missing), or remove those rows.` : `Every quantity must be more than 0 (${bad.length} item${bad.length === 1 ? "" : "s"}). Enter it or remove the row.`);
    if (K.kind === "production") { const none = d.items.filter((l: any) => !(itemOf(l.itemId)?.ingredients || []).length).map((l: any) => itemOf(l.itemId)?.name); if (none.length) return setErr(`Add ingredients first for: ${none.join(", ")}.`); }
    if (!confirm("Submit this? It changes your stock and can't be edited after.")) return;
    const did = await saveDoc(true); if (!did) return;
    setBusy(true); setErr("");
    const { data, error } = await sb.rpc("skwyd_close_inv_doc", { p_id: did, p_by: by }); setBusy(false);
    if (error) return setErr("Couldn't submit: " + error.message);
    up({ status: "closed", submittedAt: isoNow(), submittedBy: by, ref: (data as any)?.ref || d.ref }); done(`${(data as any)?.ref || "Document"} submitted.`); refresh("inv_docs"); refresh("inv_items"); void loadStock();
  }
  async function flow(action: string) {
    setErr(""); setMsg(""); let docId = d.id;
    if (action === "recvnow") { // Purchasing: a draft is received in one step at the quantities and costs entered
      if (!d.locationId || !d.supplierId) return setErr("Choose the supplier and the store (Edit).");
      if (d.items.some((l: any) => !(+l.qty > 0))) return setErr("Every quantity must be more than 0. Enter it or remove the row.");
      if (!confirm("Receive these items? They're added to stock at these costs.")) return;
      const did = await saveDoc(true); if (!did) return; setBusy(true);
      const lines = landed(d.items.map((l: any) => ({ itemId: l.itemId, qty: +l.qty || 0, cost: +(l.cost ?? itemOf(l.itemId)?.cost ?? 0) || 0, ordered: +l.qty || 0 })), +d.additionalCost || 0);
      let r = await sb.rpc("skwyd_doc_action", { p_id: did, p_action: "submit", p_by: by, p_lines: null });
      if (!r.error) r = await sb.rpc("skwyd_doc_action", { p_id: did, p_action: "receive", p_by: by, p_lines: lines });
      setBusy(false); if (r.error) return setErr("Couldn't receive: " + r.error.message);
      up({ status: "closed", items: lines, submittedAt: isoNow(), submittedBy: by, receivedAt: isoNow(), receivedBy: by }); setRecv(null); done("Items received."); refresh("inv_docs"); refresh("inv_items"); return loadStock();
    }
    if (action === "submit") {
      if (!d.locationId || (K.kind === "purchase" && !d.supplierId) || (K.kind !== "purchase" && !d.destId)) return setErr(K.kind === "purchase" ? "Choose the supplier and where it's delivered." : "Choose where it comes from and where it goes.");
      if (d.items.some((l: any) => !(+l.qty > 0))) return setErr("Every quantity must be more than 0. Enter it or remove the row.");
      if (!confirm(K.kind === "transfer" ? "Send these items? They leave the source's stock now." : "Submit this for review?")) return;
      docId = await saveDoc(true); if (!docId) return;
    }
    if (action === "reject" && !confirm("Decline this?")) return;
    if (action === "cancel" && !confirm(`Cancel this transfer? Nothing was received yet, so the items go back to ${locName(d.locationId)}.`)) return;
    if (action === "fulfil" && !confirm("Accept this? A transfer is created as a draft for you to check and send.")) return;
    if (action === "approve" && !confirm("Approve this? A purchasing draft is created with the same supplier, place and items.")) return;
    let lines: any = null;
    if (action === "receive") {
      lines = d.items.map((l: any, ix: number) => ({ itemId: l.itemId, qty: +rv![ix].qty || 0, ...(K.kind === "purchase" ? { cost: +rv![ix].cost || 0 } : {}), ordered: +l.qty || 0 }));
      if (K.kind === "purchase") lines = landed(lines, +d.additionalCost || 0);
      // a transfer receives at most what was sent; anything short is kept as a transfer loss
      if (K.kind === "transfer") {
        const over = lines.find((l: any) => l.qty > l.ordered || l.qty < 0); if (over) return setErr(`${itemOf(over.itemId)?.name || "An item"}: received can't be more than sent (${n2(over.ordered)}) or below 0.`);
        const short = lines.filter((l: any) => l.qty < l.ordered);
        if (!confirm(short.length ? `Receive these items?\n\n${short.length} item${short.length > 1 ? "s are" : " is"} short of what was sent (${short.map((l: any) => itemOf(l.itemId)?.name || "?").join(", ")}). The difference is recorded as a transfer loss.` : "Receive these items?")) return;
      } else if (!confirm("Receive these items?")) return;
    }
    setBusy(true);
    const { data, error } = await sb.rpc("skwyd_doc_action", { p_id: docId, p_action: action, p_by: by, p_lines: lines }); setBusy(false);
    if (error) return setErr("Couldn't do that: " + error.message);
    const now = isoNow();
    if (action === "submit") { up({ status: "pending", submittedAt: now, submittedBy: by }); done(K.kind === "transfer" ? "Transfer sent." : "Submitted."); }
    if (action === "receive") { up({ status: "closed", items: (data as any)?.items || lines, receivedAt: now, receivedBy: by }); setRecv(null); done("Received."); }
    if (action === "reject") { up({ status: "rejected" }); done("Declined."); }
    if (action === "cancel") { up({ status: "rejected", receivedAt: now, receivedBy: by }); done(`Transfer cancelled. The items are back at ${locName(d.locationId)}.`); }
    if (action === "approve") { up({ status: "closed", linkedId: (data as any)?.purchase, receivedBy: by, receivedAt: now }); done("Approved. The purchasing is created as a draft."); }
    if (action === "fulfil") { up({ status: "closed", linkedId: (data as any)?.transfer, receivedBy: by, receivedAt: now }); done("Transfer created as a draft. Check it and press Send."); }
    refresh("inv_docs"); refresh("inv_items"); void loadStock();
  }
  async function del() { if (!d.id || !confirm(`Delete ${d.ref || "this draft"}? You can restore it from the Deleted section under the list.`)) return; try { await put("inv_docs", d.id, { deleted: true }); void nav("/inventory/" + route); } catch { setErr("Couldn't delete it."); } }
  function addItems(ids: string[]) {
    const have = new Set(d.items.map((l: any) => l.itemId)), add: any[] = [];
    ids.forEach(i => { const it = itemOf(i); if (!have.has(i) && it && (K.kind !== "production" || (it.ingredients || []).length)) {
      const pk = K.kind === "purchase" ? packOf(supLinks(s.settings), d.supplierId, i) : undefined;   // a supplier's pack price sets the unit cost
      add.push({ itemId: i, qty: K.kind === "sheet" ? 0 : "", cost: K.kind === "cost" ? (it.cost ?? "") : pk?.packCost != null ? +(+pk.packCost / +pk.packSize!).toFixed(5) : undefined }); have.add(i); } });
    up({ items: [...d.items, ...add] }); return add.length;
  }
  function importCsv() {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".csv,text/csv";
    inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; const lines = (await f.text()).split(/\r?\n/).filter(Boolean); if (!lines.length) return;
      const split = (l: string) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map(x => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim()).slice(0, -1);
      const hd = split(lines[0]).map(h => h.toLowerCase().replace(/[^a-z]/g, "")), col = (...ks: string[]) => hd.findIndex(h => ks.includes(h));
      const cSku = col("inventoryitemsku", "sku"), cName = col("inventoryitemname", "name", "item"), cQty = col("storagequantity", "quantity", "qty", "countedquantity", "counted"), cCost = col("cost", "unitcost", "newcost", "totalcost");
      const items = [...d.items], miss: string[] = []; let n = 0; const lv = s.inv_items.filter(live);
      for (const l of lines.slice(1)) { const r = split(l), sku = cSku >= 0 ? r[cSku] : "", nm = cName >= 0 ? r[cName] : "";
        const it = (sku && lv.find(i => String(i.sku || "").toLowerCase() === sku.toLowerCase())) || (nm && lv.find(i => String(i.name || "").toLowerCase() === nm.toLowerCase()));
        if (!it || (K.kind === "production" && !(it.ingredients || []).length)) { miss.push(sku || nm || "?"); continue; }
        let x = items.find(y => y.itemId === it.id); if (!x) { x = { itemId: it.id, qty: K.kind === "sheet" ? 0 : "" }; if (K.kind === "cost") x.cost = it.cost ?? ""; items.push(x); }
        const q = cQty >= 0 ? r[cQty] : "", c = cCost >= 0 ? r[cCost] : ""; if (q !== "" && !isNaN(+q)) x.qty = +q; if (c !== "" && !isNaN(+c) && (K.kind === "cost" || K.kind === "purchase")) x.cost = +c; n++; }
      up({ items });
      if (miss.length) setErr(`Not found or not allowed here: ${miss.slice(0, 5).join(", ")}${miss.length > 5 ? ` and ${miss.length - 5} more` : ""}`);
      else if (!n) setErr("No items found in the file. Use the columns SKU (or Name) and Quantity."); else done(`${n} item${n === 1 ? "" : "s"} imported.`); };
    inp.click();
  }
  function print() {
    const w = window.open("", "_blank", "width=820,height=900"); if (!w) return setErr("Allow pop-ups to print.");
    const e = (x: any) => String(x ?? "").replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
    const rows = d.items.map((l: any) => { const it = itemOf(l.itemId) || {} as any; return `<tr><td>${e(it.name)}</td><td>${e(it.sku)}</td><td>${e(storUnit(it))}</td>${K.kind === "sheet" ? `<td>____ ${e(ingUnit(it))}</td>` : K.kind === "cost" ? `<td>${e(l.cost)}</td>` : `<td>${e(l.qty)}</td>`}</tr>`; }).join("");
    w.document.write(`<!doctype html><title>${e(d.ref || d.name || K.title)}</title><style>body{font:13px/1.4 Inter,Arial,sans-serif;padding:24px;color:#111827}table{width:100%;border-collapse:collapse}th,td{border:1px solid #d1d5db;padding:8px;text-align:left}th{background:#f3f4f6}</style>
      <h2>${e(K.title)} ${e(refOf(d))}${d.name ? " — " + e(d.name) : ""}</h2><p>${K.loc ? "Location: " + e(locName(d.locationId)) + " · " : ""}${d.reason && d.reason !== "po" && d.reason !== "count" ? "Reason: " + e(d.reason) + " · " : ""}${d.businessDate ? "Date: " + e(day(d.businessDate)) : ""}</p>
      <table><thead><tr><th>Name</th><th>SKU</th><th>Unit</th><th>${K.kind === "sheet" || K.kind === "spot" ? "Counted" : K.kind === "cost" ? "New cost" : "Quantity"}</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=()=>window.print()</script>`);
    w.document.close();
  }

  const title = (() => { const r = refOf(d), px = ({ pc: "PC", pw: "PW" } as any)[pv] || (K.kind === "production" ? "PRD" : ""); return r ? (px ? r.replace(/^[A-Z]+-/, px + "-") : r) : pv === "pc" ? "Consumption from production" : pv === "pw" ? "Waste from production" : d.name || "New " + (K.kind === "purchase" && !K.po ? "purchase" : K.title.toLowerCase()); })();
  const prodCost = () => ro && (d.consumed || []).length ? d.consumed.reduce((t: number, c: any) => t + (+c.qty || 0) * (+c.cost || 0), 0) : d.items.reduce((t: number, l: any) => t + (+l.qty || 0) * (ro && l.cost != null ? +l.cost : C.recipe(itemOf(l.itemId)?.ingredients)), 0);
  const B = busy, can = !!d.items.length;
  const flowBtns = !K.flow ? null : d.status === "draft" ? (K.kind === "purchase" && !K.po ? <Button isLoading={B} disabled={!can} onClick={() => { void flow("recvnow"); }}>Receive items</Button> : <Button isLoading={B} disabled={!can} onClick={() => { void flow("submit"); }}>{K.kind === "transfer" ? "Send items" : "Submit for review"}</Button>)
    : d.status !== "pending" ? null : K.po ? <><Button variant="destructive" disabled={B} onClick={() => { void flow("reject"); }}>Decline</Button><Button isLoading={B} onClick={() => { void flow("approve"); }}>Approve</Button></>
    : K.kind === "torder" ? <><Button variant="destructive" disabled={B} onClick={() => { void flow("reject"); }}>Decline</Button><Button isLoading={B} onClick={() => { void flow("fulfil"); }}>Accept</Button></>
    : <>{K.kind === "purchase" && <Button variant="destructive" disabled={B} onClick={() => { void flow("reject"); }}>Decline</Button>}{K.kind === "transfer" && <Button variant="destructive" disabled={B} onClick={() => { void flow("cancel"); }}>Cancel transfer</Button>}<Button isLoading={B} onClick={() => { void flow("receive"); }}>Receive items</Button></>;
  const lnk = (r: string, lid: string) => <Link className="text-blue-600 hover:underline dark:text-blue-500" to={`/inventory/${r}/${lid}`}>{refOf(s.inv_docs.find(x => x.id === lid)) || "Open"}</Link>;
  const info: [string, React.ReactNode][] = K.flow ? [
    ...(K.kind === "purchase" ? [["Supplier", supName(d.supplierId)]] as any : []),
    ...(K.kind === "torder" ? [["Requested from", locName(d.destId)], ["Delivered to", locName(d.locationId)]] : [[K.kind === "purchase" ? "Delivered to" : "From", locName(d.locationId)], ...(K.kind !== "purchase" ? [["To", locName(d.destId)]] : [])]),
    ["Business date", d.status === "draft" ? "—" : day(d.businessDate)], ["Created by", d.createdBy || "—"], ["Created", when(d.createdAt)],
    ...(K.po ? [["Delivery date", d.deliveryAt ? day(d.deliveryAt) : "—"]] as any : []),
    ...(K.kind === "transfer" ? [["Type", d.reason === "return" ? "Transfer return" : "Transfer"], ["Receiving due", d.deliveryAt ? day(String(d.deliveryAt).slice(0, 10)) : "—"]] as any : []),
    ...(K.kind === "purchase" && +d.additionalCost ? [["Additional cost", money(+d.additionalCost)]] as any : []),
    ...(K.kind === "purchase" ? [["Total cost", money(d.items.reduce((a: number, l: any) => a + (+l.qty || 0) * (+(l.cost ?? itemOf(l.itemId)?.cost) || 0), 0) + (d.items.some((l: any) => l.extra != null) ? 0 : +d.additionalCost || 0))]] as any : []),
    [K.kind === "transfer" ? "Sent by" : "Submitted by", d.submittedBy || "—"], [K.kind === "transfer" ? "Sent" : "Submitted", when(d.submittedAt)],
    [K.kind === "torder" ? "Fulfilled by" : "Received by", d.receivedBy || "—"], [K.kind === "torder" ? "Fulfilled" : "Received", when(d.receivedAt)], ["Items", d.items.length],
    ...(d.linkedId ? [[K.kind === "purchase" ? (K.po ? "Purchasing" : "Purchase order") : K.kind === "torder" ? "Transfer" : "Transfer order", lnk(K.kind === "purchase" ? (K.po ? "purchase-orders" : "po") : K.kind === "torder" ? "transfers" : "transfer-orders", d.linkedId)]] as any : []),
    ...(d.notes ? [["Notes", d.notes]] as any : [])]
    : [...(K.kind === "sheet" ? [["Name", d.name || "—"], ["Reference", d.ref || "—"]] as any : []), ...(K.loc ? [["Location", locName(loc)]] as any : []),
      ...(K.kind === "quantity" ? [["Reason", (d.reason || "—") + (d.direction === "add" ? " (added)" : " (deducted)")]] as any : []),
      ...(K.kind !== "sheet" ? [["Business date", ro ? day(d.businessDate) : "—"], ["Created by", d.createdBy || "—"], ...(ro ? [["Submitted by", d.submittedBy || "—"], ["Submitted", when(d.submittedAt)]] : [])] as any : []),
      ["Created", when(d.createdAt)], ...(K.kind === "production" && pv !== "pw" ? [["Total cost", fmtCost(prodCost())]] as any : []),
      ["Items", pv === "pc" ? (d.consumed || []).length : pv === "pw" ? d.items.filter((l: any) => +l.waste > 0).length : d.items.length], ...(d.notes ? [["Notes", d.notes]] as any : [])];
  // where a flow document is: draft → submitted → done
  const steps = K.flow ? (() => { const st = d.status || "draft", bad = ["declined", "rejected", "void"].includes(st), at = bad ? 1 : st === "draft" ? 0 : st === "pending" ? 1 : 2;
    return [["Draft", "Being prepared"], [K.kind === "purchase" ? "Submitted" : "Sent", bad ? "Declined" : "Waiting"], [K.kind === "purchase" ? "Received" : "Done", "In stock"]].map(([t, sub], i) => ({ t, sub: i === at ? sub : i < at ? "Done" : "", st: i < at || (i === at && st === "closed") ? "done" : i === at ? (bad ? "bad" : "now") : "" })); })() : null;

  const sCell = (lid: string, item: string) => stock === null ? "…" : stockOf(lid, item) === undefined ? <span className="text-gray-500">Not counted</span> : n2(stockOf(lid, item));
  const qv = (v: any, it?: any) => v === "" || v == null ? <span className="text-gray-500">—</span> : n2(v) + (it ? " " + storUnit(it) : "");
  const head: string[] = K.flow ? (K.kind === "purchase" && d.status === "draft" ? ["Name", "SKU", "In stock", "Unit cost", "Quantity", "Total cost"]
      : ["Name", "SKU", ...(d.status === "draft" ? ["In stock"] : []), d.status === "draft" ? "Quantity" : K.kind === "purchase" ? "Ordered" : K.kind === "torder" ? "Requested" : "Sent", ...(isRecv || (d.status === "closed" && K.kind !== "torder") ? ["Received"] : []), ...(K.kind === "transfer" && d.status === "closed" ? ["Transfer loss"] : []), ...(K.kind === "purchase" ? ["Unit cost", "Total cost"] : [])])
    : K.kind === "production" ? ["Name", "SKU", "Quantity", "Unit cost", "Total cost"] : K.kind === "quantity" ? ["Name", "SKU", ...(ro ? [] : ["Now"]), d.direction === "add" ? "Added" : "Deducted", ...(ro ? [] : ["After"]), "Unit cost", "Total cost"]
    : K.kind === "cost" ? ["Name", "SKU", ro ? "Old cost" : "Current cost", "New cost"] : K.count && ro ? ["Name", "SKU", "Counted", "Expected", "Variance", "Variance %", "Variance cost"]
    : K.kind === "spot" && !K.count ? ["Name", "SKU", "Quantity"] : K.kind === "spot" ? ["Name", "SKU", "Expected", "Counted", "Variance"] : ["Name", "SKU", "Storage unit", "Ingredient unit"];
  const cells = (l: any, ix: number): React.ReactNode[] => { const it = itemOf(l.itemId) || { name: "(deleted item)", sku: "" } as any, cur = K.loc ? stockOf(loc, l.itemId) : undefined;
    if (K.flow) { const draft = d.status === "draft", c = isRecv ? rv![ix].cost : (l.cost ?? it.cost), q = isRecv ? rv![ix].qty : l.qty;
      const src = draft ? [sCell(K.kind === "torder" ? d.destId : d.locationId, l.itemId)] : [];
      const pkh = (() => { const p = K.kind === "purchase" ? packOf(supLinks(s.settings), d.supplierId, l.itemId) : undefined, z = +(p?.packSize || 0); return z > 0 && +l.qty > 0 ? <span className="ml-1 text-xs text-gray-500">({n2(+l.qty / z)} {(p!.packName || "pack").toLowerCase()})</span> : null; })();
      if (K.kind === "purchase" && draft) return [...src, money(+(l.cost ?? it.cost ?? 0)), <>{qv(l.qty, it)}{pkh}</>, money((+l.qty || 0) * (+(l.cost ?? it.cost ?? 0)))];
      const lost = K.kind === "transfer" && d.status === "closed" && l.ordered != null ? +l.ordered - (+l.qty || 0) : 0;
      return [...src, qv(K.kind === "transfer" && d.status === "closed" && l.ordered != null ? l.ordered : l.qty, it), ...(isRecv ? [qv(rv![ix].qty, it)] : d.status === "closed" && K.kind !== "torder" ? [n2(l.qty)] : []),
        ...(K.kind === "transfer" && d.status === "closed" ? [lost > 0 ? <span key="loss" className="font-semibold text-red-600 dark:text-red-500">−{n2(lost)} {storUnit(it)}</span> : "—"] : []),
        ...(K.kind === "purchase" ? [<>{money(+c || 0)}{!isRecv && l.extra != null && <span className="block text-xs text-gray-500">{money(+l.baseCost || 0)} + {money(+l.extra)} landed</span>}</>, money((+q || 0) * (+c || 0))] : [])]; }
    if (K.kind === "quantity") { const cost = ro && l.cost != null ? +l.cost : +it.cost || 0, q = +l.qty || 0; return [...(ro ? [] : [sCell(loc, l.itemId)]), qv(l.qty, it), ...(ro ? [] : [stock === null ? "…" : n2(Math.max(0, (cur || 0) + (d.direction === "add" ? q : -q)))]), cost ? money(cost) : "—", cost ? money(cost * q) : "—"]; }
    if (K.kind === "production") { const uc = ro && l.cost != null ? +l.cost : C.recipe(it.ingredients); return [<>{!ro && !(it.ingredients || []).length && <Badge variant="error" className="mr-2">No ingredients</Badge>}{qv(l.qty, it)}</>, fmtCost(uc), fmtCost(uc * (+l.qty || 0))]; }
    if (K.kind === "cost") return [ro ? (l.old != null ? money(l.old) : "—") : (+it.cost ? money(it.cost) : "—"), l.cost === "" || l.cost == null ? <span key="c" className="text-gray-500">—</span> : money(l.cost)];
    if (K.count && ro) { const sys = l.sys, c = +l.qty || 0, v = sys == null ? null : c - +sys, uc = l.cost != null ? +l.cost : +it.cost || 0;
      return [n2(c), sys == null ? "—" : n2(sys), <span key="v" className={cx(v != null && v < 0 && "font-semibold text-red-600 dark:text-red-500")}>{v == null ? "—" : (v > 0 ? "+" : "") + n2(v)}</span>, v == null || !+sys ? "—" : (v > 0 ? "+" : "") + (v / +sys * 100).toFixed(1) + "%", v == null || !uc ? "—" : money(v * uc)]; }
    if (K.kind === "spot" && !K.count) return [qv(l.qty, it)];
    if (K.kind === "spot") { const sys = ro ? l.sys : cur, c = l.qty, v = c === "" || c == null || sys == null ? null : +c - +sys;
      return [!ro && stock === null ? "…" : sys == null ? <span key="s" className="text-gray-500">Not counted</span> : n2(sys), qv(l.qty, it), <span key="v" className={cx(v != null && v < 0 && "font-semibold text-red-600 dark:text-red-500")}>{v == null ? "—" : (v > 0 ? "+" : "") + n2(v)}</span>]; }
    return [storUnit(it), ingUnit(it)]; };
  const editable = !ro || isRecv, openRow = (ix: number) => { if (editable && K.kind !== "sheet") setDlg({ kind: "qty", ix }); };
  // what a production batch takes out of stock (a preview while drafting, the actual once submitted)
  const usage = (() => { if (K.kind !== "production") return [];
    if (ro) return (d.consumed || []).map((c: any) => ({ itemId: c.itemId, qty: +c.qty, cost: +c.cost }));
    const m: Record<string, number> = {}; d.items.forEach((l: any) => (itemOf(l.itemId)?.ingredients || []).forEach((g: any) => { const sub = itemOf(g.itemId); if (sub) m[sub.id] = (m[sub.id] || 0) + (+g.qty || 0) * (+l.qty || 0) / (+sub.factor || 1); }));
    return Object.entries(m).map(([i, q]) => ({ itemId: i, qty: q, cost: +(itemOf(i)?.cost || 0) })); })();
  const usageTable = (page?: boolean) => (
    <section className={cx(!page && "mt-10")}>
      <h2 className="font-semibold text-gray-900 dark:text-gray-50">{page ? "Items" : ro ? "Consumption from production" : "Ingredients this will use"}</h2>
      <p className="mt-1 text-sm text-gray-500">{page ? `${usage.length} items` : ro ? "Taken out of stock when this was submitted." : "Updates as you change quantities."}</p>
      {!usage.length ? <div className="mt-4"><None t={ro ? "Nothing was consumed." : "Enter quantities, and make sure each produced item has ingredients."} /></div> : (
        <TableRoot className="mt-4"><Table>
          <TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>SKU</TableHeaderCell><TableHeaderCell className="text-right">Quantity</TableHeaderCell>{!ro && <TableHeaderCell className="text-right">In stock</TableHeaderCell>}<TableHeaderCell className="text-right">Unit cost</TableHeaderCell><TableHeaderCell className="text-right">Total cost</TableHeaderCell></TableRow></TableHead>
          <TableBody>{[...usage].sort((a: any, b: any) => String(itemOf(a.itemId)?.name || "").localeCompare(String(itemOf(b.itemId)?.name || ""))).map((x: any) => { const it = itemOf(x.itemId) || {} as any, cur = stockOf(loc, x.itemId), short = !ro && cur !== undefined && cur < x.qty; return (
            <TableRow key={x.itemId}><TableCell className="font-medium text-gray-900 dark:text-gray-50">{it.name || "(deleted item)"}</TableCell><TableCell>{it.sku || ""}</TableCell><TableCell className="text-right">{n2(x.qty)} {it.storageUnit || ""}</TableCell>
              {!ro && <TableCell className={cx("text-right", short && "font-semibold text-red-600 dark:text-red-500")}>{cur === undefined ? <span className="text-gray-500">Not counted</span> : n2(cur)}</TableCell>}
              <TableCell className="text-right">{fmtCost(x.cost)}</TableCell><TableCell className="text-right">{fmtCost(x.qty * x.cost)}</TableCell></TableRow>); })}</TableBody>
          <TableFoot><TableRow><TableCell colSpan={ro ? 4 : 5}>Total</TableCell><TableCell className="text-right">{fmtCost(usage.reduce((t: number, x: any) => t + x.qty * x.cost, 0))}</TableCell></TableRow></TableFoot>
        </Table></TableRoot>)}
    </section>);
  const avail = s.inv_items.filter(i => live(i) && !d.items.some((l: any) => l.itemId === i.id) && (K.kind !== "production" || (i.ingredients || []).length)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const sheets = s.inv_docs.filter(x => x.kind === "sheet" && live(x) && x.id !== d.id);
  const total = K.kind === "quantity" ? d.items.reduce((t: number, l: any) => t + (+l.qty || 0) * (ro && l.cost != null ? +l.cost : +(itemOf(l.itemId)?.cost || 0)), 0) : null;
  const num = (h: string) => !["Name", "SKU", "Storage unit", "Ingredient unit"].includes(h);
  return (
    <>
      <Link to={"/inventory/" + route} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />{K.kind === "sheet" ? "Count sheets" : K.kind === "purchase" && !K.po ? "Purchasing" : K.title + "s"}</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{title}</h1>{K.kind !== "sheet" && <St d={d} />}</div>
          <p className="mt-1 text-sm text-gray-500">{K.kind === "purchase" && !K.po ? "Purchasing" : K.title}</p>
        </div>
        {(can || d.id) && <div className="flex flex-wrap gap-2">
          {d.id && <Button variant="secondary" onClick={print}>Print</Button>}
          {d.id && !ro && <Button variant="secondary" className="text-red-600 dark:text-red-500" onClick={() => { void del(); }}>Delete</Button>}
          {!ro && K.kind !== "cost" && <Button variant="secondary" onClick={() => setDlg({ kind: "head" })}>Edit</Button>}
          {!ro && <Button variant={K.kind === "sheet" ? "primary" : "secondary"} disabled={B} onClick={() => { void saveDoc(); }}>{K.kind === "sheet" ? "Save" : "Save draft"}</Button>}
          {!ro && K.kind !== "sheet" && !K.flow && <Button isLoading={B} disabled={!can} onClick={() => { void submit(); }}>{K.count || K.kind === "spot" ? "Submit count" : K.kind === "production" ? "Produce items" : "Submit"}</Button>}
          {flowBtns}
        </div>}
      </div>
      {msg && <p className="mt-4 text-sm text-emerald-700 dark:text-emerald-500">{msg}</p>}<Err t={err} />
      {steps && <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">{steps.map((x, i) => (
        <div key={i} className="flex items-center gap-3"><span className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold", x.st === "done" ? "bg-emerald-600 text-white" : x.st === "now" ? "bg-blue-600 text-white" : x.st === "bad" ? "bg-red-600 text-white" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400")}>{x.st === "done" ? "✓" : i + 1}</span>
          <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{x.t}</span><span className="text-xs text-gray-500">{x.sub}</span></span></div>))}</div>}
      <Card className="mt-6"><dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">{info.map(([l, v]) => <div key={l}><dt className="text-sm text-gray-500">{l}</dt><dd className="mt-1 text-sm font-medium text-gray-900 dark:text-gray-50">{v}</dd></div>)}</dl></Card>
      {pv === "pc" ? <div className="mt-10">{usageTable(true)}</div> : pv === "pw" ? (
        <section className="mt-10"><h2 className="font-semibold text-gray-900 dark:text-gray-50">Items</h2>
          {(() => { const w = d.items.filter((l: any) => +l.waste > 0); return !w.length ? <div className="mt-4"><None t="Nothing was wasted." /></div> : (
            <TableRoot className="mt-4"><Table><TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>SKU</TableHeaderCell><TableHeaderCell className="text-right">Deducted</TableHeaderCell></TableRow></TableHead>
              <TableBody>{w.map((l: any) => { const it = itemOf(l.itemId) || {} as any; return <TableRow key={l.itemId}><TableCell>{it.name || "(deleted item)"}</TableCell><TableCell>{it.sku || ""}</TableCell><TableCell className="text-right">{n2(+l.waste)} {storUnit(it)}</TableCell></TableRow>; })}</TableBody></Table></TableRoot>); })()}
        </section>) : <>
        <section className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="font-semibold text-gray-900 dark:text-gray-50">Items <span className="font-normal text-gray-500">{d.items.length}</span></h2>
              {editable && K.kind !== "sheet" && d.items.length > 0 && <p className="mt-1 text-sm text-gray-500">Click a row to change it.</p>}</div>
            {(!ro || isRecv) && <div className="flex flex-wrap gap-2">
              {K.kind !== "sheet" && d.items.length > 0 && <Button variant="secondary" onClick={() => setDlg({ kind: "all" })}>{isRecv ? "Edit received" : K.kind === "purchase" ? "Edit quantities and costs" : K.kind === "cost" ? "Edit costs" : "Edit quantities"}</Button>}
              {!ro && K.kind === "spot" && sheets.length > 0 && <Select value="" onValueChange={x => { const sh = sheets.find(y => y.id === x); if (sh) { const n = addItems((sh.items || []).map((l: any) => l.itemId)); done(`${n} item${n === 1 ? "" : "s"} added from ${sh.name || "the count sheet"}.`); } }}>
                <SelectTrigger className="w-48" aria-label="Load a count sheet"><SelectValue placeholder="Load a count sheet…" /></SelectTrigger><SelectContent>{sheets.map(x => <SelectItem key={x.id} value={x.id}>{String(x.name || x.ref)}</SelectItem>)}</SelectContent></Select>}
              {!ro && K.kind !== "sheet" && <Button variant="secondary" className="gap-1.5" onClick={importCsv}><RiUpload2Line className="-ml-0.5 size-4" aria-hidden="true" />Import CSV</Button>}
              {!ro && <Button className="gap-1.5" onClick={() => setDlg({ kind: "add" })}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />Add items</Button>}
            </div>}
          </div>
          {!d.items.length ? <div className="mt-4"><None t="No items yet. Add items above." /></div> : (
            <TableRoot className="mt-4"><Table>
              <TableHead><TableRow>{head.map(h => <TableHeaderCell key={h} className={cx(num(h) && "text-right")}>{h}</TableHeaderCell>)}{!ro && <TableHeaderCell />}</TableRow></TableHead>
              <TableBody>{d.items.map((l: any, ix: number) => { const it = itemOf(l.itemId) || { name: "(deleted item)", sku: "" } as any, click = editable && K.kind !== "sheet"; return (
                <TableRow key={l.itemId + ix} tabIndex={click ? 0 : undefined} onClick={() => openRow(ix)} onKeyDown={e => { if (click && e.key === "Enter") openRow(ix); }} className={cx(click && "cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900")}>
                  <TableCell className="font-medium text-gray-900 dark:text-gray-50">{it.name}</TableCell><TableCell>{it.sku || ""}</TableCell>
                  {cells(l, ix).map((c, j) => <TableCell key={j} className={cx(K.kind !== "sheet" && "text-right tabular-nums")}>{c}</TableCell>)}
                  {!ro && <TableCell className="text-right"><Button variant="ghost" aria-label={"Remove " + it.name} className="p-1.5" onClick={e => { e.stopPropagation(); up({ items: d.items.filter((_: any, j: number) => j !== ix) }); }}><RiCloseLine className="size-4" aria-hidden="true" /></Button></TableCell>}
                </TableRow>); })}</TableBody>
              {total != null && <TableFoot><TableRow><TableCell colSpan={head.length - 1}>Total</TableCell><TableCell className="text-right">{money(total)}</TableCell>{!ro && <TableCell />}</TableRow></TableFoot>}
            </Table></TableRoot>)}
        </section>
        {K.kind === "production" && d.items.length > 0 && !ro && usageTable()}
      </>}
      {dlg?.kind === "add" && <AddItemsDialog opts={avail.map(i => [i.id, String(i.name), i.sku || ""])} production={K.kind === "production"} onClose={() => setDlg(null)} onSave={ids => { const n = addItems(ids); if (n) done(`${n} item${n === 1 ? "" : "s"} added.`); setDlg(null); }} />}
      {dlg?.kind === "head" && <HeadDialog d={d} K={K} s={s} locs={locs} onClose={() => setDlg(null)} onSave={p => { up(p); setDlg(null); }} />}
      {(dlg?.kind === "qty" || dlg?.kind === "all") && <QtyDialog K={K} rows={dlg.kind === "all" ? d.items.map((_: any, i: number) => i) : [dlg.ix]} d={d} rv={isRecv ? rv : null} itemOf={itemOf} links={supLinks(s.settings)} onClose={() => setDlg(null)}
        onDelete={dlg.kind === "qty" && !ro ? () => { up({ items: d.items.filter((_: any, j: number) => j !== dlg.ix) }); setDlg(null); } : undefined}
        onSave={vals => { if (isRecv) setRecv(rv!.map((r: any, i: number) => vals[i] ? { ...r, ...vals[i] } : r)); else Object.entries(vals).forEach(([i, p]) => setLine(+i, p)); setDlg(null); }} />}
    </>
  );
}

function AddItemsDialog({ opts, production, onSave, onClose }: { opts: [string, string, string][]; production: boolean; onSave: (ids: string[]) => void; onClose: () => void }) {
  const [v, setV] = useState<string[]>([]), [q, setQ] = useState(""), vis = opts.filter(o => !q || `${o[1]} ${o[2]}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Add items</DialogTitle><DialogDescription className="mt-1 text-sm">{production ? "Only items with ingredients can be produced." : `${v.length} picked.`}</DialogDescription></DialogHeader>
        <Input type="search" className="mt-4" placeholder="Search name or SKU" value={q} onChange={e => setQ(e.target.value)} />
        <div className="mt-3 max-h-[50vh] space-y-1 overflow-y-auto">{!opts.length ? <p className="text-sm text-gray-500">Every item is already on this document.</p> : vis.map(([id, l, sku]) => (
          <Label key={id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-900"><Checkbox checked={v.includes(id)} onCheckedChange={c => setV(o => c === true ? [...o, id] : o.filter(x => x !== id))} />{l}{sku && <span className="text-xs text-gray-500">{sku}</span>}</Label>))}</div>
        <DialogFooter className="mt-6 sm:justify-between">
          <Button variant="ghost" disabled={!vis.length} onClick={() => setV(o => [...new Set([...o, ...vis.map(x => x[0])])])}>Select all shown</Button>
          <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button disabled={!v.length} onClick={() => onSave(v)}>Add {v.length || ""}</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** the header fields of a draft (Edit) */
function HeadDialog({ d, K, s, locs, onClose, onSave }: { d: any; K: K; s: S; locs: [string, string][]; onClose: () => void; onSave: (p: any) => void }) {
  const [v, setV] = useState<any>({ name: d.name || "", supplierId: d.supplierId || "", locationId: d.locationId || "", destId: d.destId || "", reason: d.reason || "", direction: d.direction || "deduct", businessDate: d.businessDate || "", additionalCost: +d.additionalCost ? String(d.additionalCost) : "", notes: d.notes || "", del: d.deliveryAt ? String(d.deliveryAt).slice(0, 10) : "" });
  const set = (k: string, x: any) => setV((p: any) => ({ ...p, [k]: x })), [err, setErr] = useState(""), qa = qaReasons(s);
  const selL = (k: string, l: string, opts: [string, string][]) => <Fld id={"hd-" + k} l={l} req><Select value={v[k]} onValueChange={x => set(k, x)}><SelectTrigger id={"hd-" + k}><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{opts.map(([id, t]) => <SelectItem key={id} value={id}>{t}</SelectItem>)}</SelectContent></Select></Fld>;
  const go = () => { if (K.kind === "sheet" && !v.name.trim()) return setErr("Give the count sheet a name."); if (v.destId && v.destId === v.locationId) return setErr("The two places must be different.");
    const { del, ...p } = v; onSave({ ...p, name: p.name.trim(), reason: K.kind === "quantity" ? p.reason.trim() : d.reason, notes: p.notes.trim(), additionalCost: +p.additionalCost || 0, ...(K.po ? { deliveryAt: del ? new Date(del + "T00:00:00").toISOString() : null } : {}) }); };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); go(); }}>
          <DialogHeader><DialogTitle>Edit {K.title.toLowerCase()}</DialogTitle><DialogDescription className="mt-1 text-sm">Changes are kept when you save the draft.</DialogDescription></DialogHeader>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            {K.kind === "sheet" && <Fld id="hd-n" l="Name" req><Input id="hd-n" value={v.name} onChange={e => set("name", e.target.value)} /></Fld>}
            {K.kind === "purchase" && selL("supplierId", "Supplier", s.suppliers.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => [x.id, String(x.name)]))}
            {K.loc && selL("locationId", K.kind === "transfer" ? "From" : K.flow ? "Delivered to" : "Store or warehouse", locs)}
            {(K.kind === "transfer" || K.kind === "torder") && selL("destId", K.kind === "torder" ? "Requested from" : "To", locs.filter(([x]) => x !== v.locationId))}
            {K.kind === "quantity" && <>
              <Fld id="hd-r" l="Reason"><Select value={v.reason} onValueChange={x => set("reason", x)}><SelectTrigger id="hd-r"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{[...new Set([...qa, ...(v.reason ? [v.reason] : [])])].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></Fld>
              <Fld id="hd-dir" l="Type"><Select value={v.direction} onValueChange={x => set("direction", x)}><SelectTrigger id="hd-dir"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="deduct">Take out of stock</SelectItem><SelectItem value="add">Add to stock</SelectItem></SelectContent></Select></Fld></>}
            {K.kind !== "sheet" && <Fld l="Business date"><DateField value={v.businessDate} onChange={x => set("businessDate", x)} /></Fld>}
            {K.kind === "purchase" && <Fld id="hd-ac" l={`Additional cost (${sym()})`} help="Delivery, customs… spread over the items by value when received."><Input id="hd-ac" type="number" min={0} step="any" value={v.additionalCost} onChange={e => set("additionalCost", e.target.value)} /></Fld>}
            {K.po && <Fld l="Delivery date"><DateField value={v.del} onChange={x => set("del", x)} /></Fld>}
            <Fld id="hd-no" l="Notes" full><Input id="hd-no" value={v.notes} onChange={e => set("notes", e.target.value)} /></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** quantities (in the storage unit, plus the ingredient unit when the item has one) and costs of one or all lines */
function QtyDialog({ K, rows, d, rv, itemOf, links, onClose, onSave, onDelete }: { K: K; rows: number[]; d: any; rv: any[] | null; itemOf: (i: string) => Row | undefined; links: SupLink[]; onClose: () => void; onSave: (v: Record<number, any>) => void; onDelete?: () => void }) {
  // a purchase from a supplier who sells it in packs: packs can be typed instead, and set the quantity and the unit cost
  const pk = (ix: number) => K.kind === "purchase" ? packOf(links, d.supplierId, d.items[ix].itemId) : undefined;
  const q = K.kind !== "cost", c = K.kind === "cost" || K.kind === "purchase", src = (ix: number) => rv ? rv[ix] : d.items[ix];
  const two = (it: any) => K.kind !== "purchase" && !((+it?.factor || 1) === 1 && storUnit(it) === ingUnit(it));
  const [v, setV] = useState<Record<number, { s: string; i: string; c: string }>>(() => Object.fromEntries(rows.map(ix => { const l = src(ix), it = itemOf(d.items[ix].itemId), n = +l.qty || 0, fac = +(it as any)?.factor || 1, t = two(it);
    return [ix, { s: l.qty === "" || l.qty == null ? "" : String(t ? Math.floor(n + 1e-9) : n), i: t && n ? String(+((n - Math.floor(n + 1e-9)) * fac).toFixed(4) || "") : "", c: String(l.cost ?? (it as any)?.cost ?? "") }]; })));
  const [err, setErr] = useState(""), zeroOk = !!rv || K.kind === "spot";
  function save() {
    const out: Record<number, any> = {};
    for (const ix of rows) { const it = itemOf(d.items[ix].itemId), x = v[ix], fac = two(it) ? +(it as any)?.factor || 1 : 1;
      if (q) { if (x.s.trim() === "" && x.i.trim() === "") return setErr("Enter the quantity."); if ([x.s, x.i].some(y => y.trim() !== "" && (isNaN(+y) || +y < 0))) return setErr("Quantities can't be negative.");
        const qty = +((+x.s || 0) + (+x.i || 0) / fac).toFixed(6); if (!(qty > 0) && !zeroOk) return setErr("The quantity must be more than 0."); out[ix] = { qty: String(qty) }; }
      if (c) { if (x.c.trim() === "" || isNaN(+x.c) || +x.c < 0) return setErr("Fill in every field marked *."); out[ix] = { ...(out[ix] || {}), cost: x.c }; } }
    onSave(out);
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <form noValidate onSubmit={e => { e.preventDefault(); save(); }}>
          <DialogHeader><DialogTitle>{rv ? "Received" : K.kind === "cost" ? "New costs" : "Quantities"}</DialogTitle><DialogDescription className="mt-1 text-sm">{rows.length === 1 ? "One item." : `${rows.length} items.`}</DialogDescription></DialogHeader>
          <div className="mt-6 space-y-4">{rows.map(ix => { const it: any = itemOf(d.items[ix].itemId) || {}, t = two(it), x = v[ix], setX = (p: any) => setV(o => ({ ...o, [ix]: { ...o[ix], ...p } })); return (
            <div key={ix} className="rounded-md border border-gray-200 p-4 dark:border-gray-800">
              <p className="mb-3 text-sm font-medium text-gray-900 dark:text-gray-50">{it.name || "Item"}{it.sku && <span className="ml-1 text-gray-500">({it.sku})</span>}</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {q && <Fld id={`q-s-${ix}`} l={`Quantity (${storUnit(it)})`} req><Input id={`q-s-${ix}`} type="number" min={0} step="any" inputMode="decimal" value={x.s} onChange={e => setX({ s: e.target.value })} /></Fld>}
                {q && pk(ix) && (() => { const p = pk(ix)!, z = +p.packSize!; return (
                  <Fld id={`q-p-${ix}`} l={`${p.packName || "Packs"} (${n2(z)} ${storUnit(it)} each)`} help={p.packCost != null ? `${money(+p.packCost)} a ${(p.packName || "pack").toLowerCase()}` : undefined}>
                    <Input id={`q-p-${ix}`} type="number" min={0} step={1} inputMode="numeric" value={x.s === "" ? "" : String(+((+x.s || 0) / z).toFixed(4))} onChange={e => setX({ s: e.target.value === "" ? "" : String(+((+e.target.value || 0) * z).toFixed(4)), ...(p.packCost != null ? { c: String(+(+p.packCost / z).toFixed(5)) } : {}) })} /></Fld>); })()}
                {q && t && <Fld id={`q-i-${ix}`} l={`Quantity (${ingUnit(it)})`} help={`1 ${storUnit(it)} = ${n2(+it.factor || 1)} ${ingUnit(it)}`}><Input id={`q-i-${ix}`} type="number" min={0} step="any" inputMode="decimal" value={x.i} onChange={e => setX({ i: e.target.value })} /></Fld>}
                {c && <Fld id={`q-c-${ix}`} l={K.kind === "cost" ? "New cost" : "Unit cost"} req><Input id={`q-c-${ix}`} type="number" min={0} step="any" inputMode="decimal" value={x.c} onChange={e => setX({ c: e.target.value })} /></Fld>}
              </div>
            </div>); })}</div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{onDelete && <Button type="button" variant="destructive" onClick={onDelete}>Remove item</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
