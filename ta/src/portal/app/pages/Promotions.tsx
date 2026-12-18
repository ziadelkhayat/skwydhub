// Marketing → Promotions: offers that apply by themselves (free delivery, order discount, buy X get Y, free item, item
// discount, meal bundle) on a schedule. Same types, rules and "promotions" document as the old page: a two-step form
// (Offer, then Schedule) with a preview; the form holds the whole promotion, so saving replaces it.
import { useState } from "react";
import { RiBox3Line, RiGiftLine, RiMoneyDollarCircleLine, RiPriceTag3Line, RiStarLine, RiTruckLine } from "@remixicon/react";
import type { ColumnDef } from "@tanstack/react-table";
import { newId, putListEntries, useCol, type Row } from "@/lib/db";
import { money, sym } from "@/lib/util";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { DataTableColumnHeader } from "@/portal/dashboard/src/components/ui/data-table/DataTableColumnHeader";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { ListTable } from "../ui/ListTable";
import { Err } from "../ui/Sections";
import { Head } from "./Catalog";
import { bizToday, DAYS, docOf, fmtDay, OT } from "../marketing-lib";
import { CheckList, Checks, DateField, Fld } from "../ui/Form";

const live = (r: Row) => !r.deleted;
const TYPES: [string, string, React.ComponentType<{ className?: string }>][] = [["freedel", "Free delivery", RiTruckLine], ["disc", "Order discount", RiMoneyDollarCircleLine], ["bxgy", "Buy X get Y", RiStarLine],
  ["freeitem", "Free item", RiGiftLine], ["itemdisc", "Item discount", RiPriceTag3Line], ["bundle", "Meal bundle", RiBox3Line]];
const typeLbl = (k: string) => (TYPES.find(x => x[0] === k) || TYPES[1])[1];
const join = (a: string[], n = 3) => (a.length > n ? a.slice(0, n).join(", ") + " +" + (a.length - n) : a.join(", "));
const off = (p: any) => (p.valueType === "fixed" ? money(+p.value || 0) + " off" : (+p.value || 0) + "% off");
function summary(p: any, prods: Row[]) {
  const names = (ids: string[]) => (ids || []).map(id => prods.find(x => x.id === id)?.name).filter(Boolean) as string[];
  const min = +p.minOrder ? " on orders over " + money(+p.minOrder) : "";
  if (p.type === "freedel") return "Free delivery" + min;
  if (p.type === "disc") return off(p) + " the order" + min;
  if (p.type === "bxgy") { const g = +p.getPct >= 100 || p.getPct == null ? "free" : "at " + (+p.getPct || 0) + "% off"; return `Buy ${+p.buyQty || 1} ${join(names(p.buyIds), 2) || "item"}, get ${+p.getQty || 1} ${join(names(p.getIds), 2) || "item"} ${g}`; }
  if (p.type === "freeitem") return `Free ${(+p.freeQty || 1) > 1 ? +p.freeQty + " × " : ""}${join(names(p.freeIds), 2) || "item"}` + min;
  if (p.type === "itemdisc") { const n = (p.itemIds || []).length, c = (p.categoryIds || []).length; return off(p) + " " + (n ? join(names(p.itemIds), 2) : c ? c + (c === 1 ? " category" : " categories") : "selected items"); }
  if (p.type === "bundle") return (join(names(p.bundleIds), 3).replace(/, /g, " + ") || "Bundle") + " for " + money(+p.bundlePrice || 0);
  return "";
}
function status(p: any, t: string): [string, "error" | "neutral" | "warning" | "success"] {
  if (p.deleted) return ["Deleted", "error"]; if (p.active === false) return ["Inactive", "neutral"];
  if (p.start && p.start > t) return ["Scheduled", "warning"]; if (p.end && p.end < t) return ["Expired", "error"]; return ["Active", "success"];
}
const period = (p: any) => (p.start || p.end ? (p.start ? fmtDay(p.start) : "Now") + " – " + (p.end ? fmtDay(p.end) : "No end") : "Always");
const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex justify-between gap-3 py-2 text-sm"><span className="text-gray-500">{k}</span><span className="text-right font-medium text-gray-900 dark:text-gray-50">{children}</span></div>;
const sortHead = (title: string) => ({ column }: any) => <DataTableColumnHeader column={column} title={title} />;
const meta = (displayName: string, className = "text-left") => ({ displayName, className });

export default function Promotions() {
  const sets = useCol("settings"), prods = useCol("products") || [], cats = useCol("categories") || [], stores = useCol("branches") || [];
  const [form, setForm] = useState<any>(undefined), [del, setDel] = useState(false), [err, setErr] = useState("");
  const list: any[] = docOf(sets, "promotions").list || [], day = bizToday(sets);
  const save = async (l: any[], whole = false) => { setErr(""); try { await putListEntries("promotions", l, whole); return true; } catch { setErr("Couldn't save. Only the owner or an admin can change promotions."); return false; } };
  const rows = sets ? list.filter(p => !!p.deleted === del).sort((a, b) => String(a.name).localeCompare(String(b.name))) : null;
  const columns: ColumnDef<any, any>[] = [
    { id: "name", accessorFn: p => `${p.name || ""} ${p.nameAr || ""}`, header: sortHead("Name"), cell: ({ row }) => <span className="font-medium text-gray-900 dark:text-gray-50">{row.original.name}</span>, meta: meta("Name"), enableHiding: false },
    { id: "type", accessorFn: p => typeLbl(p.type), header: sortHead("Type"), filterFn: "arrIncludesSome", meta: meta("Type") },
    { id: "offer", accessorFn: p => summary(p, prods), header: sortHead("Offer"), cell: ({ getValue }) => <span className="block max-w-sm truncate">{getValue()}</span>, meta: meta("Offer") },
    { id: "period", accessorFn: p => p.start || "", header: sortHead("Period"), cell: ({ row }) => <span className="whitespace-nowrap">{period(row.original)}</span>, meta: meta("Period") },
    { id: "status", accessorFn: p => status(p, day)[0], header: sortHead("Status"), cell: ({ row }) => { const st = status(row.original, day); return <Badge variant={st[1]}>{st[0]}</Badge>; }, meta: meta("Status") },
    ...(del ? [{ id: "restore", header: "", cell: ({ row }: any) => <Button variant="secondary" className="py-1" onClick={(e: React.MouseEvent) => { e.stopPropagation(); void save([{ id: row.original.id, deleted: false }]); }}>Restore</Button>, meta: meta("", "text-right") }] : []),
  ];
  return (
    <>
      <Head title="Promotions" desc="Offers that apply by themselves when an order qualifies: free delivery, discounts, free items and bundles." onNew={del ? undefined : () => setForm(null)} label="Add promotion"
        extra={<Button variant="secondary" onClick={() => setDel(!del)}>{del ? "Back to the list" : `Deleted (${list.filter(p => p.deleted).length})`}</Button>} />
      <Err t={err} />
      <ListTable columns={columns} data={rows} search="name" searchPlaceholder="Search promotions..." exportName="Promotions" empty={del ? "No deleted promotions." : "No promotions yet."}
        onRowClick={del ? undefined : p => setForm(p)}
        filters={[{ column: "type", title: "Type", type: "checkbox", options: TYPES.map(([, l]) => ({ label: l, value: l })) },
          { column: "status", title: "Status", type: "checkbox", options: ["Active", "Scheduled", "Expired", "Inactive"].map(x => ({ label: x, value: x })) }]} />
      {form !== undefined && <PromoForm p0={form} list={list} prods={prods} cats={cats} stores={stores} day={day} save={save} onClose={() => setForm(undefined)} />}
    </>
  );
}

function PromoForm({ p0, list, prods, cats, stores, day, save, onClose }: { p0: any; list: any[]; prods: Row[]; cats: Row[]; stores: Row[]; day: string; save: (l: any[], whole?: boolean) => Promise<boolean>; onClose: () => void }) {
  const ed = !!p0;
  const [P, setP] = useState<any>(() => JSON.parse(JSON.stringify(p0 || { type: "disc", valueType: "pct", orderTypes: OT.map(x => x[0]), days: [], branchIds: [], active: true, buyQty: 1, getQty: 1, getPct: 100, freeQty: 1 })));
  const [step, setStep] = useState(1), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setP((o: any) => ({ ...o, [k]: v }));
  const pOpts: [string, string][] = prods.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(p => [p.id, String(p.name)]);
  const cOpts: [string, string][] = cats.filter(c => live(c) && !c.channel).map(c => [c.id, String(c.name)]);
  const sOpts: [string, string][] = stores.filter(b => live(b) && b.active !== false).map(b => [b.id, String(b.name)]);
  const num = (k: string, l: string, req?: boolean) => <Fld id={"p-" + k} l={l} req={req}><Input id={"p-" + k} type="number" min={0} step="any" value={P[k] ?? ""} onChange={e => set(k, e.target.value === "" ? null : +e.target.value)} /></Fld>;
  const pick = (k: string, l: string, opts: [string, string][], req?: boolean) => <Fld l={l} req={req} full><CheckList opts={opts} value={P[k] || []} onChange={v => set(k, v)} /></Fld>;
  const vt = <><Fld id="p-vt" l="Discount type" req><Select value={P.valueType === "fixed" ? "fixed" : "pct"} onValueChange={v => set("valueType", v)}><SelectTrigger id="p-vt"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pct">Percentage</SelectItem><SelectItem value="fixed">Amount</SelectItem></SelectContent></Select></Fld>
    {num("value", `Discount (${P.valueType === "fixed" ? sym() : "%"})`, true)}</>;
  const minO = num("minOrder", `Minimum order (${sym()})`);
  const fields = P.type === "freedel" ? minO
    : P.type === "disc" ? <>{vt}{P.valueType !== "fixed" && num("maxDiscount", `Maximum discount (${sym()})`)}{minO}</>
    : P.type === "bxgy" ? <>{pick("buyIds", "Items to buy", pOpts, true)}{num("buyQty", "Buy quantity", true)}{num("getQty", "Get quantity", true)}{pick("getIds", "Items they get", pOpts, true)}{num("getPct", "Discount on the items they get (%)", true)}</>
    : P.type === "freeitem" ? <>{pick("freeIds", "Free items", pOpts, true)}{num("freeQty", "Quantity", true)}{minO}</>
    : P.type === "itemdisc" ? <>{pick("itemIds", "Items", pOpts)}{pick("categoryIds", "Categories", cOpts)}{vt}</>
    : <>{pick("bundleIds", "Items in the bundle", pOpts, true)}{num("bundlePrice", `Bundle price (${sym()})`, true)}</>;
  const check1 = () => {
    if (!String(P.name || "").trim()) return "Enter a name.";
    if (list.some(o => !o.deleted && o.id !== P.id && String(o.name).toLowerCase() === String(P.name).trim().toLowerCase())) return "A promotion with this name already exists.";
    if (["disc", "itemdisc"].includes(P.type)) { if (!(+P.value > 0)) return "Enter the discount."; if (P.valueType !== "fixed" && +P.value > 100) return "A percentage can't be more than 100."; }
    if (P.type === "bxgy") { if (!(P.buyIds || []).length) return "Choose the items to buy."; if (!(P.getIds || []).length) return "Choose the items they get."; if (!(+P.buyQty >= 1) || !(+P.getQty >= 1)) return "Quantities must be at least 1."; if (!(+P.getPct > 0) || +P.getPct > 100) return "The discount must be between 1 and 100."; }
    if (P.type === "freeitem") { if (!(P.freeIds || []).length) return "Choose the free items."; if (!(+P.freeQty >= 1)) return "The quantity must be at least 1."; }
    if (P.type === "itemdisc" && !(P.itemIds || []).length && !(P.categoryIds || []).length) return "Choose items or categories.";
    if (P.type === "bundle") { if ((P.bundleIds || []).length < 2) return "Choose at least two items."; if (!(+P.bundlePrice > 0)) return "Enter the bundle price."; }
    return "";
  };
  const check2 = () => !(P.orderTypes || []).length ? "Choose at least one order type." : P.start && P.end && P.end < P.start ? "The end date is before the start date." : P.type === "freedel" && !P.orderTypes.includes("delivery") ? "Free delivery needs the Delivery order type." : "";
  async function next() {
    if (step === 1) { const e = check1(); setErr(e); if (!e) setStep(2); return; }
    const e = check1() || check2(); if (e) return setErr(e);
    const data = { ...P, name: String(P.name).trim(), nameAr: String(P.nameAr || "").trim() };
    setBusy(true);
    const ok = await save([ed ? { ...data, id: P.id } : { ...data, id: newId("prm"), createdAt: new Date().toISOString() }], true); setBusy(false);
    if (ok) onClose(); else setErr("Couldn't save. Only the owner or an admin can change promotions.");
  }
  const st = status({ ...P, deleted: false }, day), dy = (P.days || []).map((k: string) => DAYS.find(x => x[0] === k)?.[1]).filter(Boolean), br = (P.branchIds || []).map((id: string) => stores.find(b => b.id === id)?.name).filter(Boolean) as string[];
  const step_ = (n: number, t: string) => <button key={n} type="button" onClick={() => { if (n === 1) setStep(1); else if (step === 1) void next(); }} className={cx("flex items-center gap-2 text-sm font-medium", step === n ? "text-blue-600 dark:text-blue-500" : "text-gray-500")}>
    <span className={cx("flex size-6 items-center justify-center rounded-full text-xs", step === n ? "bg-blue-600 text-white" : "bg-gray-100 dark:bg-gray-800")}>{n}</span>{t}</button>;
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle>{ed ? "Edit promotion" : "Add promotion"}</DialogTitle></DialogHeader>
        <nav className="mt-4 flex items-center gap-3" aria-label="Steps">{step_(1, "Offer")}<span className="text-gray-300 dark:text-gray-700">›</span>{step_(2, "Schedule")}</nav>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
          <div className="grid grid-cols-1 content-start gap-x-6 gap-y-5 sm:grid-cols-2">
            {step === 1 ? <>
              <Fld id="p-name" l="Name" req><Input id="p-name" value={P.name || ""} onChange={e => set("name", e.target.value)} /></Fld>
              <Fld id="p-ar" l="Name localized"><Input id="p-ar" dir="auto" value={P.nameAr || ""} onChange={e => set("nameAr", e.target.value)} /></Fld>
              <Fld l="Type" req full><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{TYPES.map(([k, t, Ic]) => (
                <button key={k} type="button" aria-pressed={P.type === k} onClick={() => set("type", k)}
                  className={cx("flex flex-col items-center gap-2 rounded-md border p-3 text-sm font-medium transition", P.type === k ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-400" : "border-gray-300 text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-900")}>
                  <Ic className="size-5" aria-hidden="true" />{t}</button>))}</div></Fld>
              {fields}
            </> : <>
              <Fld l="Start date" help="Empty: from now."><DateField value={P.start || ""} onChange={v => set("start", v)} /></Fld>
              <Fld l="End date" help="Empty: no end."><DateField value={P.end || ""} onChange={v => set("end", v)} /></Fld>
              <Fld id="p-from" l="From time"><Input id="p-from" type="time" value={P.from || ""} onChange={e => set("from", e.target.value)} /></Fld>
              <Fld id="p-to" l="To time"><Input id="p-to" type="time" value={P.to || ""} onChange={e => set("to", e.target.value)} /></Fld>
              <Fld l="Days" full help="None picked: every day."><Checks opts={DAYS} value={P.days || []} onChange={v => set("days", v)} /></Fld>
              <Fld l="Order types" req full><Checks opts={OT} value={P.orderTypes || []} onChange={v => set("orderTypes", v)} /></Fld>
              <Fld l="Stores" full help="None picked: all stores."><CheckList opts={sOpts} value={P.branchIds || []} onChange={v => set("branchIds", v)} /></Fld>
              <Label className="flex items-center gap-3 sm:col-span-2"><Switch checked={P.active !== false} onCheckedChange={v => set("active", v)} /><span className="font-medium">Active</span></Label>
            </>}
          </div>
          <Card className="h-fit p-4 lg:sticky lg:top-0">
            <p className="text-sm font-medium text-gray-900 dark:text-gray-50">Preview</p>
            <div className="mt-3 rounded-md bg-blue-50 p-3 dark:bg-blue-500/10"><p className="font-semibold text-blue-900 dark:text-blue-300">{P.name || "Promotion name"}</p><Badge className="mt-1">{typeLbl(P.type)}</Badge><p className="mt-2 text-sm text-blue-900 dark:text-blue-300">{summary(P, prods)}</p></div>
            <div className="mt-3 divide-y divide-gray-200 dark:divide-gray-800">
              <KV k="Status"><Badge variant={st[1]}>{st[0]}</Badge></KV><KV k="Period">{period(P)}</KV>
              {(P.from || P.to) && <KV k="Hours">{(P.from || "00:00") + " – " + (P.to || "23:59")}</KV>}
              <KV k="Days">{dy.length && dy.length < 7 ? dy.join(", ") : "Every day"}</KV>
              <KV k="Order types">{(P.orderTypes || []).map((k: string) => OT.find(x => x[0] === k)?.[1]).filter(Boolean).join(", ") || "—"}</KV>
              <KV k="Stores">{br.length ? join(br, 3) : "All stores"}</KV>
            </div>
          </Card>
        </div>
        <Err t={err} />
        <DialogFooter className="mt-6 sm:justify-between">
          <div>{ed && <Button variant="destructive" disabled={busy} onClick={() => { if (confirm("Delete this promotion?")) void save([{ id: P.id, deleted: true }]).then(ok => ok && onClose()); }}>Delete</Button>}</div>
          <div className="flex gap-2">
            {step === 2 ? <Button variant="secondary" onClick={() => setStep(1)}>Back</Button> : <DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>}
            <Button isLoading={busy} onClick={() => { void next(); }}>{step === 1 ? "Continue" : "Save"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
