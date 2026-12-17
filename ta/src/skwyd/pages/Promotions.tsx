import { RiAddLine, RiBox3Line, RiCloseLine, RiMoneyDollarCircleLine, RiPriceTag3Line, RiStarLine, RiTruckLine } from "@remixicon/react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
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
import { FxPick } from "@/components/tremor/FxPick";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { PageHead } from "../ui/Record";
import { Section } from "../ui/Section";
import { PickMany } from "../ui/PickMany";

const TYPES: [string, string, React.ReactNode][] = [["freedel", "Free Delivery", <RiTruckLine key="freedel" className="size-6" />], ["disc", "Discount", <RiMoneyDollarCircleLine key="disc" className="size-6" />], ["bxgy", "Buy X Get Y", <RiStarLine key="bxgy" className="size-6" />],
  ["freeitem", "Free Item", <RiStarLine key="freeitem" className="size-6" />], ["itemdisc", "Items Discount", <RiPriceTag3Line key="itemdisc" className="size-6" />], ["bundle", "Meal Bundle", <RiBox3Line key="bundle" className="size-6" />]];
const OT: [string, string][] = [["dinein", "In Store"], ["pickup", "Pick Up"], ["delivery", "Delivery"]];
const DAYS: [string, string][] = [["1", "Mon"], ["2", "Tue"], ["3", "Wed"], ["4", "Thu"], ["5", "Fri"], ["6", "Sat"], ["0", "Sun"]];
const BO = () => document.documentElement.classList.contains("bo");
const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0") + ":00");
const typeLbl = (k: string) => (TYPES.find(x => x[0] === k) || TYPES[1])[1];
const join = (a: string[], n = 3) => a.length > n ? a.slice(0, n).join(", ") + " +" + (a.length - n) : a.join(", ");
const off = (p: any) => p.valueType === "fixed" ? money(+p.value || 0) + " off" : (+p.value || 0) + "% off";
function summary(p: any, prods: Row[]) {
  const names = (ids: string[]) => (ids || []).map(id => prods.find(x => x.id === id)?.name).filter(Boolean) as string[];
  const min = +p.minOrder ? " on orders over " + money(+p.minOrder) : "";
  if (p.type === "freedel") return "Free delivery" + min;
  if (p.type === "disc") return off(p) + " the order" + min;
  if (p.type === "bxgy") { const g = +p.getPct >= 100 || p.getPct == null ? "free" : "at " + (+p.getPct || 0) + "% off"; return `Buy ${+p.buyQty || 1} ${join(names(p.buyIds), 2) || "item"}, get ${+p.getQty || 1} ${join(names(p.getIds), 2) || "item"} ${g}`; }
  if (p.type === "freeitem") return `Free ${(+p.freeQty || 1) > 1 ? (+p.freeQty) + " × " : ""}${join(names(p.freeIds), 2) || "item"}` + min;
  if (p.type === "itemdisc") { const n = (p.itemIds || []).length, c = (p.categoryIds || []).length; return off(p) + " " + (n ? join(names(p.itemIds), 2) : c ? c + (c === 1 ? " category" : " categories") : "selected items"); }
  if (p.type === "bundle") return (join(names(p.bundleIds), 3).replace(/, /g, " + ") || "Bundle") + " for " + money(+p.bundlePrice || 0);
  return "";
}
// today in the business's time zone (not the browser's), so a promotion starts and ends on the store's day
const todayIn = (s: S) => todayOf(tzOf(s.settings.find(x => x.id === "company") || {}));
function status(p: any, t: string): [string, string] {
  if (p.deleted) return ["Deleted", "error"]; if (p.active === false) return ["Inactive", "neutral"];
  if (p.start && p.start > t) return ["Scheduled", "warning"]; if (p.end && p.end < t) return ["Expired", "error"]; return ["Active", "success"];
}
const period = (p: any) => p.start || p.end ? (p.start ? fmtDate(p.start + "T00:00") : "Now") + " – " + (p.end ? fmtDate(p.end + "T00:00") : "No end") : "Always";

export default function PromotionsPage() {
  const s = useS(["settings", "products", "categories", "branches"]);
  const [tab, setTab] = useState("all"), [form, setForm] = useState<any>(undefined);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const list: any[] = (s.settings.find(x => x.id === "promotions") as any)?.list || [];
  const save = async (l: any[], whole = false) => { try { await putListEntries("promotions", l, whole); return true; } catch { toast("Couldn't save. Only the owner or an admin can change promotions.", "error"); return false; } };
  const day = todayIn(s), tabOf = (p: any) => ({ Active: "active", Scheduled: "scheduled", Expired: "expired", Inactive: "inactive" } as Record<string, string>)[status(p, day)[0]];
  const rows = list.filter(p => (tab === "deleted" ? !!p.deleted : !p.deleted && (tab === "all" || tabOf(p) === tab))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  if (BO() && form !== undefined) return <PromoForm p0={form} s={s} list={list} save={save} onClose={() => setForm(undefined)} />;
  return (
    <>
      <PageBreadcrumb pageTitle="Promotions" />
      <DataTable<any>
        data={rows} getRowId={(r: any) => r.id} key={tab}
        columns={[
          { id: "Name", title: "Name", cell: p => <><span className="font-medium text-gray-900 dark:text-gray-50">{p.name}</span>{p.nameAr && <span className="ms-2 text-gray-500 dark:text-gray-400" dir="auto">{p.nameAr}</span>}</> },
          { id: "Type", title: "Type", cell: p => <>{typeLbl(p.type)}</> },
          { id: "Offer", title: "Offer", cell: p => <>{summary(p, s.products)}</> },
          { id: "Period", title: "Period", cell: p => <>{period(p)}</> },
          { id: "Status", title: "Status", cell: p => { const st = status(p, day); return <><Badge variant={st[1] as any}>{st[0]}</Badge></>; } },
        ]}
        toolbar={<SegTabs value={tab} onChange={setTab} items={[["all", "All"], ["active", "Active"], ["scheduled", "Scheduled"], ["expired", "Expired"], ["inactive", "Inactive"], ["deleted", "Deleted"]]} />}
        actions={<><Button type="button" className="gap-2 h-[30px] py-1" onClick={() => setForm(null)}><RiAddLine className="size-4" />Create Promotion</Button></>}
        onRowClick={tab === "deleted" ? undefined : p => { setForm(p); }}
        rowActions={[...(tab === "deleted" ? [{ label: "Restore", onSelect: (p: any) => (async () => { if (await askYes("Restore this promotion?", "Restore") && await save([{ id: p.id, deleted: false }])) toast("Promotion restored"); })() }] : []), ...(tab === "deleted" ? [] : [{ label: "Open", onSelect: (p: any) => { setForm(p); } }])]}
        empty={<EmptyState text={document.documentElement.classList.contains("bo") ? "Create promotions to encourage your customers to buy more or certain items from your menu and get special discounts or rewards." : tab === "deleted" ? "No deleted promotions" : "No promotions yet"} />}
      />
      {form !== undefined && <PromoForm p0={form} s={s} list={list} save={save} onClose={() => setForm(undefined)} />}
    </>
  );
}

function CheckList({ opts, value, onChange, empty }: { opts: [string, string][]; value: string[]; onChange: (v: string[]) => void; empty: string }) {
  const [q, setQ] = useState(""); const vis = opts.filter(o => !q || o[1].toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="rounded-md border border-gray-300 shadow-sm dark:border-gray-800">
      {opts.length > 8 && <div className="border-b border-gray-200 p-1.5 dark:border-gray-800"><Input type="search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></div>}
      <div className="max-h-44 overflow-y-auto p-1.5">{!opts.length ? <p className="p-2 text-sm text-gray-500 dark:text-gray-400">{empty}</p> : vis.map(([id, t]) => (
        <Label key={id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-900">
          <Checkbox checked={value.includes(id)} onCheckedChange={c => onChange(c ? [...value, id] : value.filter(x => x !== id))} />{t}</Label>))}</div>
      {value.length > 0 && <p className="border-t border-gray-200 px-3 py-1.5 text-xs text-gray-500 dark:text-gray-400 dark:border-gray-800">{value.length} selected</p>}
    </div>);
}
const Chips = ({ opts, value, onChange }: { opts: [string, string][]; value: string[]; onChange: (v: string[]) => void }) => (
  <div className="flex flex-wrap gap-2">{opts.map(([k, t]) => { const on = value.includes(k); return (
    <Toggle pressed={on} key={k} aria-pressed={on} onClick={() => onChange(on ? value.filter(x => x !== k) : [...value, k])}
      className="h-auto min-h-9 py-2 h-9">{t}</Toggle>); })}</div>);

const KV = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex justify-between gap-3 py-2 text-sm"><span className="text-gray-500 dark:text-gray-400">{k}</span><b className="text-end font-medium text-gray-900 dark:text-gray-50">{children}</b></div>;
function PromoForm({ p0, s, list, save, onClose }: { p0: any; s: S; list: any[]; save: (l: any[], whole?: boolean) => Promise<boolean>; onClose: () => void }) {
  const ed = !!p0;
  const [P, setP] = useState<any>(() => JSON.parse(JSON.stringify(p0 || { type: "disc", valueType: "pct", orderTypes: OT.map(x => x[0]), days: [], branchIds: [], active: true, buyQty: 1, getQty: 1, getPct: 100, freeQty: 1 })));
  const [step, setStep] = useState(1), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setP((o: any) => ({ ...o, [k]: v }));
  const prods: [string, string][] = s.products.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(p => [p.id, p.name]);
  const cats: [string, string][] = s.categories.filter(c => live(c) && !c.channel).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map(c => [c.id, c.name]);
  const stores: [string, string][] = s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, b.name]);
  const num = (k: string, l: string, req?: boolean) => <F l={l} req={req}><Input type="number" min="0" step="any" value={P[k] ?? ""} onChange={e => set(k, e.target.value === "" ? null : +e.target.value)} /></F>;
  const pick = (k: string, l: string, opts: [string, string][], req?: boolean) => <F l={l} req={req} full>{BO()
    ? <FxPick multiple value={P[k] || []} onChange={v => set(k, v)} options={opts.map(([value, label]) => ({ value, label }))} />
    : <CheckList opts={opts} value={P[k] || []} onChange={v => set(k, v)} empty="No items yet" />}</F>;
  const vt = <><F l="Discount Type" req><SelectNative value={P.valueType === "fixed" ? "fixed" : "pct"} onChange={e => set("valueType", e.target.value)}><option value="pct">Percentage</option><option value="fixed">Amount</option></SelectNative></F>
    {num("value", `Discount (${P.valueType === "fixed" ? sym() : "%"})`, true)}</>;
  const minO = num("minOrder", `Minimum Order (${sym()})`);
  const fields = P.type === "freedel" ? minO
    : P.type === "disc" ? <>{vt}{P.valueType !== "fixed" && num("maxDiscount", `Maximum Discount (${sym()})`)}{minO}</>
    : P.type === "bxgy" ? <>{pick("buyIds", "Buy Items", prods, true)}{num("buyQty", "Buy Quantity", true)}{num("getQty", "Get Quantity", true)}{pick("getIds", "Get Items", prods, true)}{num("getPct", "Discount On Get Items (%)", true)}</>
    : P.type === "freeitem" ? <>{pick("freeIds", "Free Items", prods, true)}{num("freeQty", "Quantity", true)}{minO}</>
    : P.type === "itemdisc" ? <>{pick("itemIds", "Items", prods)}{pick("categoryIds", "Categories", cats)}{vt}</>
    : <>{pick("bundleIds", "Bundle Items", prods, true)}{num("bundlePrice", `Bundle Price (${sym()})`, true)}</>;
  const check1 = () => {
    if (!String(P.name || "").trim()) return "Enter a name.";
    if (list.some(o => !o.deleted && o.id !== P.id && String(o.name).toLowerCase() === String(P.name).trim().toLowerCase())) return "A promotion with this name already exists.";
    if (["disc", "itemdisc"].includes(P.type)) { if (!(+P.value > 0)) return "Enter the discount."; if (P.valueType !== "fixed" && +P.value > 100) return "A percentage can't be more than 100."; }
    if (P.type === "bxgy") { if (!(P.buyIds || []).length) return "Choose the items to buy."; if (!(P.getIds || []).length) return "Choose the items to get."; if (!(+P.buyQty >= 1) || !(+P.getQty >= 1)) return "Quantities must be at least 1."; if (!(+P.getPct > 0) || +P.getPct > 100) return "The discount must be between 1 and 100."; }
    if (P.type === "freeitem") { if (!(P.freeIds || []).length) return "Choose the free items."; if (!(+P.freeQty >= 1)) return "The quantity must be at least 1."; }
    if (P.type === "itemdisc" && !(P.itemIds || []).length && !(P.categoryIds || []).length) return "Choose items or categories.";
    if (P.type === "bundle") { if ((P.bundleIds || []).length < 2) return "Choose at least two items."; if (!(+P.bundlePrice > 0)) return "Enter the bundle price."; }
    return "";
  };
  const check2 = () => !(P.orderTypes || []).length ? "Choose at least one order type." : P.start && P.end && P.end < P.start ? "The end date is before the start date." : P.type === "freedel" && !P.orderTypes.includes("delivery") ? "Free delivery needs the Delivery order type." : "";
  async function next() {
    if (step === 1) { const e = check1(); setErr(e); if (!e) setStep(2); return; }
    const e = check1() || check2(); if (e) return setErr(e);
    await next2();
  }
  async function next2() {
    const data = { ...P, name: String(P.name).trim(), nameAr: String(P.nameAr || "").trim() };
    setBusy(true); // the form holds the whole promotion (a field cleared in it is gone), so it replaces the saved one
    const ok = await save([ed ? { ...data, id: P.id } : { ...data, id: newId("prm"), createdAt: new Date().toISOString() }], true); setBusy(false);
    if (ok) { toast(ed ? "Promotion saved" : "Promotion created"); onClose(); }
  }
  const st = status({ ...P, deleted: false }, todayIn(s)), dy = (P.days || []).map((k: string) => DAYS.find(x => x[0] === k)?.[1]).filter(Boolean), br = (P.branchIds || []).map((id: string) => s.branches.find(b => b.id === id)?.name).filter(Boolean);
  const stepBtn = (n: number, t: string) => <Button type="button" variant="ghost" onClick={() => n === 1 ? setStep(1) : step === 1 && void next()} className={"flex items-center gap-2 rounded-none border-0 p-0 text-sm font-medium hover:bg-transparent dark:hover:bg-transparent " + (step === n ? "text-blue-600 dark:text-blue-500" : "text-gray-500 dark:text-gray-400")}>
    <i className={"flex size-6 items-center justify-center rounded-full text-xs not-italic " + (step === n ? "bg-blue-600 text-white" : "bg-gray-100 dark:bg-gray-900")}>{n}</i>{t}</Button>;
  if (BO()) {
    // Foodics "New Promotion": a page of its own — Back, the title and Save Promotion on top; Basic Details, Promotion Details and the stores
    // in one 816px column, one field per line
    const saveAll = async () => { const e = check1() || check2(); setErr(e); if (e) return; await next2(); };
    const hrs = (v: string) => [...new Set([...(v ? [v] : []), ...HOURS])].sort().map(h => ({ value: h, label: h }));
    const one = "grid grid-cols-1 gap-6";
    const COL = "in-[.bo]:max-w-[816px]";
    const shown = stores.filter(([id]) => (P.branchIds || []).includes(id));
    return <>
      <PageHead back={<Button type="button" variant="ghost" onClick={onClose}>Back</Button>} title={ed ? P.name || "Promotion" : "New Promotion"}
        actions={<>{ed && <Button type="button" variant="secondary" className="text-red-600 dark:text-red-500" onClick={async () => { if (await askYes("Delete this promotion?", "Delete", true) && await save([{ id: P.id, deleted: true }])) { toast("Promotion deleted"); onClose(); } }}>Delete</Button>}
          <Button type="button" disabled={busy} onClick={() => void saveAll()}>{busy ? "Saving…" : "Save Promotion"}</Button></>} />
      {err && <p className="mx-auto mb-6 max-w-[816px] text-sm text-red-600 dark:text-red-500" role="alert">{err}</p>}
      <Section title="Basic Details" className={COL}><div className={one}>
        <F l="Name" req><Input autoFocus value={P.name || ""} onChange={e => set("name", e.target.value)} /></F>
        <F l="Name Localized"><Input dir="auto" value={P.nameAr || ""} onChange={e => set("nameAr", e.target.value)} /></F>
        <F l="Start Date"><DateInput value={P.start || ""} onChange={v => set("start", v)} /></F>
        <F l="End Date"><DateInput value={P.end || ""} onChange={v => set("end", v)} /></F>
        <F l="Start Time"><FxPick value={P.from || ""} onChange={v => set("from", v)} options={hrs(P.from)} /></F>
        <F l="End Time"><FxPick value={P.to || ""} onChange={v => set("to", v)} options={hrs(P.to)} /></F>
        <F l="Applies On Days" help="None chosen: every day."><FxPick multiple value={P.days || []} onChange={v => set("days", v)} options={DAYS.map(([value, label]) => ({ value, label }))} /></F>
        <F l="Applies On Order Types" req><FxPick multiple value={P.orderTypes || []} onChange={v => set("orderTypes", v)} options={OT.map(([value, label]) => ({ value, label }))} /></F>
        <Label className="flex cursor-pointer items-center gap-3"><Checkbox checked={P.active !== false} onCheckedChange={v => set("active", !!v)} /><span className="text-sm text-gray-900 dark:text-gray-50">Active</span></Label>
      </div></Section>
      <Section title="Promotion Details" className={COL}><div className={one}>
        <F l="Promotion Type" req><FxPick value={P.type} onChange={v => set("type", v)} options={TYPES.map(([value, label]) => ({ value, label }))} /></F>
        {fields}
      </div></Section>
      <Section title="Applies On Stores" className={COL} act={<PickMany label="Add Stores" opts={stores.filter(([id]) => !(P.branchIds || []).includes(id)).map(([id, name]) => ({ id, name }))} onAdd={ids => set("branchIds", [...(P.branchIds || []), ...ids])} />}>
        {!shown.length ? <p className="py-2 text-center text-base text-gray-900 dark:text-gray-50">Select the stores where this promotion can be applied. None chosen: all stores.</p>
          : <Table><TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell /></TableRow></TableHead><TableBody>
            {shown.map(([id, name]) => <TableRow key={id}><TableCell>{name}</TableCell><TableCell className="text-end"><Button type="button" variant="ghost" className="text-red-600 dark:text-red-500" onClick={() => set("branchIds", (P.branchIds || []).filter((x: string) => x !== id))}>Remove</Button></TableCell></TableRow>)}
          </TableBody></Table>}
      </Section>
    </>;
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-4xl" aria-describedby={undefined}>
        <DialogHeader className="pr-8"><DialogTitle>{ed ? "Edit" : "Create"} Promotion</DialogTitle></DialogHeader>
        <nav className="mt-4 flex items-center gap-3" aria-label="Steps">{stepBtn(1, "Offer")}<span className="text-gray-300">›</span>{stepBtn(2, "Schedule")}</nav>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
          <div className="grid grid-cols-1 content-start gap-x-6 gap-y-5 sm:grid-cols-2">
            {step === 1 ? <>
              <F l="Name" req><Input autoFocus value={P.name || ""} onChange={e => set("name", e.target.value)} /></F>
              <F l="Name Localized"><Input dir="auto" value={P.nameAr || ""} onChange={e => set("nameAr", e.target.value)} /></F>
              <F l="Type" req full><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{TYPES.map(([k, t, ic]) => (
                <Toggle pressed={P.type === k} key={k} onClick={() => set("type", k)} aria-pressed={P.type === k}
                  className="h-auto min-h-9 py-2 flex flex-col items-center gap-2 p-3">{ic}{t}</Toggle>))}</div></F>
              {fields}
            </> : <>
              <F l="Start Date"><DateInput value={P.start || ""} onChange={v => set("start", v)} /></F><F l="End Date"><DateInput value={P.end || ""} onChange={v => set("end", v)} /></F>
              <F l="From Time"><Input type="time" value={P.from || ""} onChange={e => set("from", e.target.value)} /></F><F l="To Time"><Input type="time" value={P.to || ""} onChange={e => set("to", e.target.value)} /></F>
              <F l="Days" full help="None chosen: every day."><Chips opts={DAYS} value={P.days || []} onChange={v => set("days", v)} /></F>
              <F l="Applies On Order Types" req full><Chips opts={OT} value={P.orderTypes || []} onChange={v => set("orderTypes", v)} /></F>
              <F l="Applies On Stores" full help="None chosen: all stores."><CheckList opts={stores} value={P.branchIds || []} onChange={v => set("branchIds", v)} empty="No stores yet" /></F>
              <Label className="col-span-full flex cursor-pointer items-center gap-3"><Switch checked={P.active !== false} onCheckedChange={v => set("active", !!v)} /><span className="text-sm font-medium text-gray-900 dark:text-gray-50">Active</span></Label>
            </>}
            {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          </div>
          <TCard className="h-fit p-4 lg:sticky lg:top-0">
            <h3 className="mb-3 text-sm font-medium text-gray-900 dark:text-gray-50">Preview</h3>
            <Callout className="mb-3" title={P.name || "Promotion name"}><Badge>{typeLbl(P.type)}</Badge>
              <p className="mt-2">{summary(P, s.products)}</p></Callout>
            <div className="divide-y divide-gray-200 dark:divide-gray-800">
              <KV k="Status"><Badge variant={st[1] as any}>{st[0]}</Badge></KV><KV k="Period">{period(P)}</KV>
              {(P.from || P.to) && <KV k="Hours">{(P.from || "00:00") + " – " + (P.to || "23:59")}</KV>}
              <KV k="Days">{dy.length && dy.length < 7 ? dy.join(", ") : "Every day"}</KV>
              <KV k="Order Types">{(P.orderTypes || []).map((k: string) => OT.find(x => x[0] === k)?.[1]).filter(Boolean).join(", ") || "—"}</KV>
              <KV k="Stores">{br.length ? join(br, 3) : "All stores"}</KV>
            </div>
          </TCard>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {ed && <Button type="button" variant="destructive" className="sm:me-auto" onClick={async () => { if (await askYes("Delete this promotion?", "Delete", true) && await save([{ id: P.id, deleted: true }])) { toast("Promotion deleted"); onClose(); } }}>Delete</Button>}
          {step === 2 ? <Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button> : <Button type="button" variant="secondary" onClick={onClose}>Close</Button>}
          <Button type="button" disabled={busy} onClick={next}>{step === 1 ? "Continue" : busy ? "Saving…" : "Save"}</Button>
        </div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label="Close" className="absolute right-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
