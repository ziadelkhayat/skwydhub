import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiBox3Line, RiCloseLine, RiMoneyDollarCircleLine, RiPriceTag3Line, RiStarLine, RiTruckLine } from "@remixicon/react";
import { Card as TCard } from "@/components/tremor/Card";
import { Callout } from "@/components/tremor/Callout";
import { DataTable } from "@/components/tremor/data-table/DataTable";
import { Label } from "@/components/tremor/Label";
import { Toggle } from "@/components/tremor/Toggle";
import { SelectNative } from "@/components/tremor/SelectNative";
// Marketing → Promotions: list (All / Active / Inactive / Deleted, search) and the two-step form (Offer, then Schedule) with a live preview,
// same types, rules and "promotions" settings document as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { newId, putListEntries, type Row } from "@/lib/db";
import { fmtDate, money, sym } from "@/lib/util";
import { useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput } from "../ui/DateInput";
import { todayOf, tzOf } from "../ui/date-lib";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { dLoc, ltr, nm, t as tr } from "@/lib/i18n";

const TYPES: [string, string, React.ReactNode][] = [["freedel", "Free Delivery", <RiTruckLine key="freedel" className="size-6" />], ["disc", "Discount", <RiMoneyDollarCircleLine key="disc" className="size-6" />], ["bxgy", "Buy X Get Y", <RiStarLine key="bxgy" className="size-6" />],
  ["freeitem", "Free Item", <RiStarLine key="freeitem" className="size-6" />], ["itemdisc", "Items Discount", <RiPriceTag3Line key="itemdisc" className="size-6" />], ["bundle", "Meal Bundle", <RiBox3Line key="bundle" className="size-6" />]];
const OT: [string, string][] = [["dinein", "In Store"], ["pickup", "Pick Up"], ["delivery", "Delivery"]];
const DAYS: [string, string][] = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]];
const typeLbl = (k: string) => tr((TYPES.find(x => x[0] === k) || TYPES[1])[1]);
const join = (a: string[], n = 3) => a.length > n ? a.slice(0, n).join(", ") + " +" + (a.length - n) : a.join(", ");
const pctOf = (v: any) => ltr((+v || 0) + "%");
const off = (p: any) => p.valueType === "fixed" ? money(+p.value || 0) : pctOf(p.value);
// the offer in one line, in the page's language (shown in the list and the preview; not saved)
function summary(p: any, prods: Row[]) {
  const names = (ids: string[]) => (ids || []).map(id => nm(prods.find(x => x.id === id))).filter(Boolean) as string[];
  const withMin = (offer: string) => +p.minOrder ? tr("{offer} on orders over {min}", { offer, min: money(+p.minOrder) }) : offer;
  if (p.type === "freedel") return withMin(tr("Free delivery"));
  if (p.type === "disc") return withMin(tr("{x} off the order", { x: off(p) }));
  if (p.type === "bxgy") { const v = { buyQty: +p.buyQty || 1, buy: join(names(p.buyIds), 2) || tr("item"), getQty: +p.getQty || 1, get: join(names(p.getIds), 2) || tr("item"), pct: +p.getPct || 0 };
    return +p.getPct >= 100 || p.getPct == null ? tr("Buy {buyQty} {buy}, get {getQty} {get} free", v) : tr("Buy {buyQty} {buy}, get {getQty} {get} at {pct}% off", v); }
  if (p.type === "freeitem") { const items = join(names(p.freeIds), 2) || tr("item"); return withMin((+p.freeQty || 1) > 1 ? tr("Free {qty} × {items}", { qty: +p.freeQty, items }) : tr("Free {items}", { items })); }
  if (p.type === "itemdisc") { const n = (p.itemIds || []).length, c = (p.categoryIds || []).length;
    return tr("{x} off {what}", { x: off(p), what: n ? join(names(p.itemIds), 2) : c ? (c === 1 ? tr("1 category") : tr("{n} categories", { n: c })) : tr("selected items") }); }
  if (p.type === "bundle") return tr("{items} for {price}", { items: join(names(p.bundleIds), 3).replace(/, /g, " + ") || tr("Bundle"), price: money(+p.bundlePrice || 0) });
  return "";
}
// today in the business's time zone (not the browser's), so a promotion starts and ends on the store's day
const todayIn = (s: S) => todayOf(tzOf(s.settings.find(x => x.id === "company") || {}));
function status(p: any, t: string): [string, string] {
  if (p.deleted) return ["Deleted", "error"]; if (p.active === false) return ["Inactive", "neutral"];
  if (p.start && p.start > t) return ["Scheduled", "warning"]; if (p.end && p.end < t) return ["Expired", "error"]; return ["Active", "success"];
}
// a time of day (HH:MM) in 12-hour form, AM/PM in the page's language
const hm = (t: string) => { const [h, m] = t.split(":").map(Number); return new Date(2000, 0, 1, h || 0, m || 0).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }); };
const period = (p: any) => p.start || p.end ? (p.start ? ltr(fmtDate(p.start + "T00:00")) : tr("Now")) + " – " + (p.end ? ltr(fmtDate(p.end + "T00:00")) : tr("No end")) : tr("Always");

export default function PromotionsPage() {
  const s = useS(["settings", "products", "categories", "branches"]);
  const [tab, setTab] = useState("all"), [form, setForm] = useState<any>(undefined);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const list: any[] = (s.settings.find(x => x.id === "promotions") as any)?.list || [];
  const save = async (l: any[], whole = false) => { try { await putListEntries("promotions", l, whole); return true; } catch { toast(tr("Couldn't save. Only the owner or an admin can change promotions."), "error"); return false; } };
  const day = todayIn(s), tabOf = (p: any) => ({ Active: "active", Scheduled: "scheduled", Expired: "expired", Inactive: "inactive" } as Record<string, string>)[status(p, day)[0]];
  const rows = list.filter(p => (tab === "deleted" ? !!p.deleted : !p.deleted && (tab === "all" || tabOf(p) === tab))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Promotions")} />
      <DataTable<any>
        data={rows} getRowId={(r: any) => r.id} key={tab}
        columns={[
          { id: "Name", title: "Name", cell: p => <><span className="font-medium text-gray-900 dark:text-gray-50">{nm(p)}</span>{p.nameAr && nm(p) !== p.nameAr && <span className="ms-2 text-gray-500 dark:text-gray-400" dir="auto">{p.nameAr}</span>}</> },
          { id: "Type", title: "Type", cell: p => <>{typeLbl(p.type)}</> },
          { id: "Offer", title: "Offer", cell: p => <>{summary(p, s.products)}</> },
          { id: "Period", title: "Period", cell: p => <>{period(p)}</> },
          { id: "Status", title: "Status", cell: p => { const st = status(p, day); return <><Badge variant={st[1] as any}>{tr(st[0])}</Badge></>; } },
        ]}
        toolbar={<SegTabs value={tab} onChange={setTab} items={[["all", tr("All")], ["active", tr("Active")], ["scheduled", tr("Scheduled")], ["expired", tr("Expired")], ["inactive", tr("Inactive")], ["deleted", tr("Deleted")]]} />}
        actions={<><Button type="button" className="gap-2 h-[30px] py-1" onClick={() => setForm(null)}><RiAddLine className="size-4" />{tr("Create Promotion")}</Button></>}
        onRowClick={tab === "deleted" ? undefined : p => { setForm(p); }}
        rowActions={[...(tab === "deleted" ? [{ label: "Restore", onSelect: (p: any) => (async () => { if (await askYes(tr("Restore this promotion?"), "Restore") && await save([{ id: p.id, deleted: false }])) toast(tr("Promotion restored")); })() }] : []), ...(tab === "deleted" ? [] : [{ label: "Open", onSelect: (p: any) => { setForm(p); } }])]}
        empty={<EmptyState text={tab === "deleted" ? tr("No deleted promotions") : tr("No promotions yet")} />}
      />
      {form !== undefined && <PromoForm p0={form} s={s} list={list} save={save} onClose={() => setForm(undefined)} />}
    </>
  );
}

function CheckList({ opts, value, onChange, empty }: { opts: [string, string][]; value: string[]; onChange: (v: string[]) => void; empty: string }) {
  const [q, setQ] = useState(""); const vis = opts.filter(o => !q || o[1].toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="rounded-md border border-gray-300 shadow-sm dark:border-gray-800">
      {opts.length > 8 && <div className="border-b border-gray-200 p-1.5 dark:border-gray-800"><Input type="search" placeholder={tr("Search")} value={q} onChange={e => setQ(e.target.value)} /></div>}
      <div className="max-h-44 overflow-y-auto p-1.5">{!opts.length ? <p className="p-2 text-sm text-gray-500 dark:text-gray-400">{empty}</p> : vis.map(([id, t]) => (
        <Label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-900">
          <Checkbox checked={value.includes(id)} onCheckedChange={c => onChange(c ? [...value, id] : value.filter(x => x !== id))} />{t}</Label>))}</div>
      {value.length > 0 && <p className="border-t border-gray-200 px-3 py-1.5 text-xs text-gray-500 dark:text-gray-400 dark:border-gray-800">{tr("{n} selected", { n: value.length })}</p>}
    </div>);
}
const Chips = ({ opts, value, onChange }: { opts: [string, string][]; value: string[]; onChange: (v: string[]) => void }) => (
  <div className="flex flex-wrap gap-2">{opts.map(([k, t]) => { const on = value.includes(k); return (
    <Toggle pressed={on} key={k} aria-pressed={on} onClick={() => onChange(on ? value.filter(x => x !== k) : [...value, k])}
      className="h-auto min-h-9 py-2 h-9">{tr(t)}</Toggle>); })}</div>);

const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex justify-between gap-3 py-2 text-sm"><span className="text-gray-500 dark:text-gray-400">{tr(k)}</span><b className="text-end font-medium text-gray-900 dark:text-gray-50">{children}</b></div>;
function PromoForm({ p0, s, list, save, onClose }: { p0: any; s: S; list: any[]; save: (l: any[], whole?: boolean) => Promise<boolean>; onClose: () => void }) {
  const ed = !!p0;
  const [P, setP] = useState<any>(() => JSON.parse(JSON.stringify(p0 || { type: "disc", valueType: "pct", orderTypes: OT.map(x => x[0]), days: [], branchIds: [], active: true, buyQty: 1, getQty: 1, getPct: 100, freeQty: 1 })));
  const [step, setStep] = useState(1), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setP((o: any) => ({ ...o, [k]: v }));
  const prods: [string, string][] = s.products.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(p => [p.id, nm(p)]);
  const cats: [string, string][] = s.categories.filter(c => live(c) && !c.channel).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(c => [c.id, nm(c)]);
  const stores: [string, string][] = s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, nm(b)]);
  const num = (k: string, l: string, req?: boolean) => <F l={l} req={req}><Input type="number" min="0" step="any" value={P[k] ?? ""} onChange={e => set(k, e.target.value === "" ? null : +e.target.value)} /></F>;
  const pick = (k: string, l: string, opts: [string, string][], req?: boolean) => <F l={l} req={req} full><CheckList opts={opts} value={P[k] || []} onChange={v => set(k, v)} empty={tr("No items yet")} /></F>;
  const vt = <><F l={tr("Discount Type")} req><SelectNative value={P.valueType === "fixed" ? "fixed" : "pct"} onChange={e => set("valueType", e.target.value)}><option value="pct">{tr("Percentage")}</option><option value="fixed">{tr("Amount")}</option></SelectNative></F>
    {num("value", tr("Discount ({x})", { x: P.valueType === "fixed" ? sym() : "%" }), true)}</>;
  const minO = num("minOrder", tr("Minimum Order ({x})", { x: sym() }));
  const fields = P.type === "freedel" ? minO
    : P.type === "disc" ? <>{vt}{P.valueType !== "fixed" && num("maxDiscount", tr("Maximum Discount ({x})", { x: sym() }))}{minO}</>
    : P.type === "bxgy" ? <>{pick("buyIds", tr("Buy Items"), prods, true)}{num("buyQty", tr("Buy Quantity"), true)}{num("getQty", tr("Get Quantity"), true)}{pick("getIds", tr("Get Items"), prods, true)}{num("getPct", tr("Discount On Get Items (%)"), true)}</>
    : P.type === "freeitem" ? <>{pick("freeIds", tr("Free Items"), prods, true)}{num("freeQty", tr("Quantity"), true)}{minO}</>
    : P.type === "itemdisc" ? <>{pick("itemIds", tr("Items"), prods)}{pick("categoryIds", tr("Categories"), cats)}{vt}</>
    : <>{pick("bundleIds", tr("Bundle Items"), prods, true)}{num("bundlePrice", tr("Bundle Price ({x})", { x: sym() }), true)}</>;
  const check1 = () => {
    if (!String(P.name || "").trim()) return tr("Enter a name.");
    if (list.some(o => !o.deleted && o.id !== P.id && String(o.name).toLowerCase() === String(P.name).trim().toLowerCase())) return tr("A promotion with this name already exists.");
    if (["disc", "itemdisc"].includes(P.type)) { if (!(+P.value > 0)) return tr("Enter the discount."); if (P.valueType !== "fixed" && +P.value > 100) return tr("A percentage can't be more than 100."); }
    if (P.type === "bxgy") { if (!(P.buyIds || []).length) return tr("Choose the items to buy."); if (!(P.getIds || []).length) return tr("Choose the items to get."); if (!(+P.buyQty >= 1) || !(+P.getQty >= 1)) return tr("Quantities must be at least 1."); if (!(+P.getPct > 0) || +P.getPct > 100) return tr("The discount must be between 1 and 100."); }
    if (P.type === "freeitem") { if (!(P.freeIds || []).length) return tr("Choose the free items."); if (!(+P.freeQty >= 1)) return tr("The quantity must be at least 1."); }
    if (P.type === "itemdisc" && !(P.itemIds || []).length && !(P.categoryIds || []).length) return tr("Choose items or categories.");
    if (P.type === "bundle") { if ((P.bundleIds || []).length < 2) return tr("Choose at least two items."); if (!(+P.bundlePrice > 0)) return tr("Enter the bundle price."); }
    return "";
  };
  const check2 = () => !(P.orderTypes || []).length ? tr("Choose at least one order type.") : P.start && P.end && P.end < P.start ? tr("The end date is before the start date.") : P.type === "freedel" && !P.orderTypes.includes("delivery") ? tr("Free delivery needs the Delivery order type.") : "";
  async function next() {
    if (step === 1) { const e = check1(); setErr(e); if (!e) setStep(2); return; }
    const e = check1() || check2(); if (e) return setErr(e);
    const data = { ...P, name: String(P.name).trim(), nameAr: String(P.nameAr || "").trim() };
    setBusy(true); // the form holds the whole promotion (a field cleared in it is gone), so it replaces the saved one
    const ok = await save([ed ? { ...data, id: P.id } : { ...data, id: newId("prm"), createdAt: new Date().toISOString() }], true); setBusy(false);
    if (ok) { toast(ed ? tr("Promotion saved") : tr("Promotion created")); onClose(); }
  }
  const st = status({ ...P, deleted: false }, todayIn(s)), dy = (P.days || []).map((k: string) => DAYS.find(x => x[0] === k)?.[1]).filter(Boolean).map((d: string) => tr(d)), br = (P.branchIds || []).map((id: string) => nm(s.branches.find(b => b.id === id))).filter(Boolean);
  const stepBtn = (n: number, t: string) => <Button type="button" variant="ghost" onClick={() => n === 1 ? setStep(1) : step === 1 && void next()} className={"flex items-center gap-2 rounded-none border-0 p-0 text-sm font-medium hover:bg-transparent dark:hover:bg-transparent " + (step === n ? "text-blue-600 dark:text-blue-500" : "text-gray-500 dark:text-gray-400")}>
    <i className={"flex size-6 items-center justify-center rounded-full text-xs not-italic " + (step === n ? "bg-blue-600 text-white" : "bg-gray-100 dark:bg-gray-900")}>{n}</i>{t}</Button>;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-4xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{ed ? tr("Edit Promotion") : tr("Create Promotion")}</DialogTitle></DialogHeader>
        <nav className="mt-4 flex items-center gap-3" aria-label={tr("Steps")}>{stepBtn(1, tr("Offer"))}<span className="inline-block text-gray-300 rtl:-scale-x-100 dark:text-gray-700" aria-hidden="true">›</span>{stepBtn(2, tr("Schedule"))}</nav>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
          <div className="grid grid-cols-1 content-start gap-x-6 gap-y-5 sm:grid-cols-2">
            {step === 1 ? <>
              <F l={tr("Name")} req><Input autoFocus value={P.name || ""} onChange={e => set("name", e.target.value)} /></F>
              <F l={tr("Name Localized")}><Input dir="auto" value={P.nameAr || ""} onChange={e => set("nameAr", e.target.value)} /></F>
              <F l={tr("Type")} req full><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{TYPES.map(([k, t, ic]) => (
                <Toggle pressed={P.type === k} key={k} onClick={() => set("type", k)} aria-pressed={P.type === k}
                  className="h-auto min-h-9 py-2 flex flex-col items-center gap-2 p-3">{ic}{tr(t)}</Toggle>))}</div></F>
              {fields}
            </> : <>
              <F l={tr("Start Date")}><DateInput value={P.start || ""} onChange={v => set("start", v)} /></F><F l={tr("End Date")}><DateInput value={P.end || ""} onChange={v => set("end", v)} /></F>
              <F l={tr("From Time")}><Input type="time" value={P.from || ""} onChange={e => set("from", e.target.value)} /></F><F l={tr("To Time")}><Input type="time" value={P.to || ""} onChange={e => set("to", e.target.value)} /></F>
              <F l={tr("Days")} full help={tr("None chosen: every day.")}><Chips opts={DAYS} value={P.days || []} onChange={v => set("days", v)} /></F>
              <F l={tr("Applies On Order Types")} req full><Chips opts={OT} value={P.orderTypes || []} onChange={v => set("orderTypes", v)} /></F>
              <F l={tr("Applies On Stores")} full help={tr("None chosen: all stores.")}><CheckList opts={stores} value={P.branchIds || []} onChange={v => set("branchIds", v)} empty={tr("No stores yet")} /></F>
              <Label className="col-span-full flex cursor-pointer items-center gap-3"><Switch checked={P.active !== false} onCheckedChange={v => set("active", !!v)} /><span className="text-sm font-medium text-gray-900 dark:text-gray-50">{tr("Active")}</span></Label>
            </>}
            {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          </div>
          <TCard className="h-fit p-4 lg:sticky lg:top-0">
            <h3 className="mb-3 text-sm font-medium text-gray-900 dark:text-gray-50">{tr("Preview")}</h3>
            <Callout className="mb-3" title={nm(P) || tr("Promotion name")}><Badge>{typeLbl(P.type)}</Badge>
              <p className="mt-2">{summary(P, s.products)}</p></Callout>
            <div className="divide-y divide-gray-200 dark:divide-gray-800">
              <KV k="Status"><Badge variant={st[1] as any}>{tr(st[0])}</Badge></KV><KV k="Period">{period(P)}</KV>
              {(P.from || P.to) && <KV k="Hours">{ltr(hm(P.from || "00:00")) + " – " + ltr(hm(P.to || "23:59"))}</KV>}
              <KV k="Days">{dy.length && dy.length < 7 ? dy.join(", ") : tr("Every day")}</KV>
              <KV k="Order Types">{(P.orderTypes || []).map((k: string) => OT.find(x => x[0] === k)?.[1]).filter(Boolean).map((t: string) => tr(t)).join(", ") || "—"}</KV>
              <KV k="Stores">{br.length ? join(br, 3) : tr("All stores")}</KV>
            </div>
          </TCard>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {ed && <Button type="button" variant="destructive" className="sm:me-auto" onClick={async () => { if (await askYes(tr("Delete this promotion?"), "Delete", true) && await save([{ id: P.id, deleted: true }])) { toast(tr("Promotion deleted")); onClose(); } }}>{tr("Delete")}</Button>}
          {step === 2 ? <Button type="button" variant="secondary" onClick={() => setStep(1)}>{tr("Back")}</Button> : <Button type="button" variant="secondary" onClick={onClose}>{tr("Cancel")}</Button>}
          <Button type="button" disabled={busy} onClick={next}>{step === 1 ? tr("Continue") : busy ? tr("Saving…") : tr("Save")}</Button>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
