import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiCloseLine, RiSearchLine } from "@remixicon/react";
import { Callout } from "@/components/tremor/Callout";
import { refClean } from "@/lib/ref";
import { DataTable } from "@/components/tremor/data-table/DataTable";
import { Label } from "@/components/tremor/Label";
import { Card } from "@/components/tremor/Card";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Marketing → Loyalty, Gift Cards and Coupons: same settings documents ("loyalty", "gift_cards", "coupons"), fields, rules and
// database calls (skwyd_gift_info, skwyd_gift_adjust, skwyd_coupon_counts) as the current portal, in the Tremor layout.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { newId, put, putListEntries, useCol } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { coSet, money, openWin, sym } from "@/lib/util";
import { useEffect, useState } from "react";
import { live } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F, L } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { bizDateOf, todayOf, tzOf } from "../ui/date-lib";
import { dmy } from "./em";
import { ltr, nm, t as tr, tc } from "@/lib/i18n";

const doc = (sets: any[] | null, id: string): any => (sets || []).find(x => x.id === id) || {};
const saveDoc = async (id: string, data: any, what: string) => { try { await put("settings", id, data); return true; } catch { toast(tr("Couldn't save. Only the owner or an admin can change {what}.", { what: tr(what) }), "error"); return false; } };
// list entries (gift cards, coupons) are saved one by one, so one saved meanwhile on another screen is kept
const saveEntries = async (id: string, l: any[], what: string) => { try { await putListEntries(id, l); return true; } catch { toast(tr("Couldn't save. Only the owner or an admin can change {what}.", { what: tr(what) }), "error"); return false; } };
/** today in the business's time zone (coupon dates are business dates) */
const today = () => todayOf(tzOf(coSet()));

function FormDialog({ title, onClose, onSave, onDelete, saveLbl, busy, err, children }: { title: string; onClose: () => void; onSave: () => void; onDelete?: () => void; saveLbl?: string; busy?: boolean; err?: string; children: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{title}</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); onSave(); }}>
          {children}
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {onDelete && <Button variant="destructive" type="button" className="sm:me-auto" onClick={onDelete}>{tr("Delete")}</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : saveLbl ?? tr("Save")}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

/* ---------------- Loyalty ---------------- */
const LY_DEF: Record<string, any> = { enabled: false, method: "points", minOrder: 1, delayMin: 60, rewardType: "pct", rewardValue: 10, maxDiscount: 0, required: 0, validityDays: 365, sms: false };

// a value in bold; amounts and percentages (no Arabic letters) keep left-to-right order inside Arabic text
const B = ({ children }: { children: React.ReactNode }) => <b className="font-semibold text-gray-900 dark:text-gray-50">({typeof children === "string" && !/[\u0600-\u06ff]/.test(children) ? <span dir="ltr">{children}</span> : children})</b>;
// a translated sentence with {name} parts drawn bold (B), so the sentence stays whole in Arabic word order
const bold = (s: string, vars: Record<string, React.ReactNode>) => s.split(/(\{\w+\})/).map((x, i) => { const m = /^\{(\w+)\}$/.exec(x); return m && m[1] in vars ? <B key={i}>{vars[m[1]]}</B> : x; });
export function LoyaltyPage() {
  const sets = useCol("settings");
  const [c, setC] = useState<Record<string, any> | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  if (sets && !c) { const d = doc(sets, "loyalty"), o = { ...LY_DEF }; Object.keys(LY_DEF).forEach(k => { if (d[k] !== undefined && d[k] !== null) o[k] = d[k]; }); setC(o); }   // the saved loyalty settings, once they load
  if (!c) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const set = (k: string, v: any) => setC(p => ({ ...p!, [k]: v })), pt = c.method === "punches", amt = c.rewardType === "amount";
  const unit = (n: number) => pt ? (n == 1 ? tr("1 punch") : tr("{n} punches", { n })) : (n == 1 ? tr("1 point") : tr("{n} points", { n }));
  const mins = (n: number) => n == 1 ? tr("1 minute") : tr("{n} minutes", { n }), days = (n: number) => n == 1 ? tr("1 day") : tr("{n} days", { n });
  async function save() {
    const n = (k: string) => c![k] === "" || c![k] == null ? NaN : +c![k];
    if (c!.enabled) {
      for (const [k, l] of [["minOrder", "Minimum Order Price"], ["delayMin", "Earning Delay"], ["rewardValue", "Reward Value"], ["required", pt ? "Reward Required Punches" : "Reward Required Points"], ["validityDays", "Reward Validity"]]) if (!(n(k) >= 0)) return setErr(tr("{field} is required.", { field: tr(l) }));
      if (!amt && !(n("maxDiscount") >= 0)) return setErr(tr("Maximum Discount Amount is required."));
      if (!(n("required") > 0)) return setErr(pt ? tr("The required punches must be more than 0.") : tr("The required points must be more than 0."));
      if (!amt && n("rewardValue") > 100) return setErr(tr("A percentage can't be more than 100."));
    }
    setErr(""); setBusy(true);
    const data = { enabled: c!.enabled, method: c!.method, minOrder: +c!.minOrder || 0, delayMin: Math.round(+c!.delayMin || 0), rewardType: c!.rewardType, rewardValue: +c!.rewardValue || 0, maxDiscount: amt ? 0 : (+c!.maxDiscount || 0), required: Math.round(+c!.required || 0), validityDays: Math.round(+c!.validityDays || 0), sms: c!.sms };
    if (await saveDoc("loyalty", data, "loyalty settings")) toast(tr("Loyalty settings saved")); setBusy(false);
  }
  const num = (k: string, l: string) => <F l={l} req><Input type="number" min="0" step="any" value={c[k] ?? ""} onChange={e => set(k, e.target.value)} /></F>;
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Loyalty Settings")} />
      <Card className="p-5 lg:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Label className="flex cursor-pointer items-center gap-3"><Switch checked={!!c.enabled} onCheckedChange={v => set("enabled", !!v)} /><span className="text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Enable Loyalty")}</span></Label>
          <Button type="button" disabled={busy} onClick={save}>{busy ? tr("Saving…") : tr("Save Changes")}</Button>
        </div>
        {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}
        {c.enabled && <>
          <Callout className="mt-6" title={tr("How it works")}><div className="space-y-2 leading-6">
            <p>{pt ? bold(tr("When your customer spends {min} or more on 1 order, a punch will be added to their account after {delay} from closing the order. They can get at most 1 punch per day."), { min: money(+c.minOrder || 0), delay: mins(+c.delayMin || 0) })
              : bold(tr("When your customer spends {min} or more on 1 order, they will get {one} for each {each} spent. The points are added after {delay} from closing the order."), { min: money(+c.minOrder || 0), one: tr("1 point"), each: money(1), delay: mins(+c.delayMin || 0) })}</p>
            <p>{bold(amt ? tr("Once the customer accumulates {need} they can receive an order discount of {reward} within {days} from the creation date.") : tr("Once the customer accumulates {need} they can receive an order discount of {reward} up to {max} within {days} from the creation date."),
              { need: unit(+c.required || 0), reward: amt ? money(+c.rewardValue || 0) : (+c.rewardValue || 0) + " %", max: money(+c.maxDiscount || 0), days: days(+c.validityDays || 0) })}</p>
          </div></Callout>
          <div className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
            <F l={tr("Loyalty Method")} req><SelectNative value={c.method} onChange={e => set("method", e.target.value)}><option value="points">{tr("Points")}</option><option value="punches">{tr("Punches")}</option></SelectNative></F>
            {num("minOrder", tr("Minimum Order Price ({x})", { x: sym() }))}{num("delayMin", tr("Earning Delay (Minute)"))}
            <F l={tr("Reward Type")} req><SelectNative value={c.rewardType} onChange={e => set("rewardType", e.target.value)}><option value="pct">{tr("Discount Percentage")}</option><option value="amount">{tc("Discount Amount", "type")}</option></SelectNative></F>
            {num("rewardValue", tr("Reward Value ({x})", { x: amt ? sym() : "%" }))}{!amt && num("maxDiscount", tr("Maximum Discount Amount ({x})", { x: sym() }))}
            {num("required", pt ? tr("Reward Required Punches") : tr("Reward Required Points"))}{num("validityDays", tr("Reward Validity (Days)"))}
          </div>
          <Label className="mt-6 flex cursor-pointer items-start gap-3"><Switch checked={!!c.sms} onCheckedChange={v => set("sms", !!v)} />
            <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{tr("Send Notifications By SMS")}</span><span className="text-xs text-gray-500 dark:text-gray-400">{tr("Check this to send loyalty notifications to the customer by SMS")}</span></span></Label>
        </>}
      </Card>
    </>
  );
}

/* ---------------- Gift Cards ---------------- */
export function GiftCardsPage() {
  const sets = useCol("settings"), cats = useCol("categories");
  const [tab, setTab] = useState("all"), [form, setForm] = useState<any>(undefined), [check, setCheck] = useState(false);
  if (!sets || !cats) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const list: any[] = doc(sets, "gift_cards").list || [], del = tab === "deleted";
  const save = (l: any[]) => saveEntries("gift_cards", l, "gift cards");
  const catOpts = cats.filter(c => live(c) && !c.channel).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const rows = list.filter(g => !!g.deleted === del).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Gift Cards")} />
      <DataTable<any>
        data={rows} getRowId={(r: any) => r.id} key={tab}
        columns={[
          { id: "Name", title: "Name", cell: g => <><span className="font-medium text-gray-900 dark:text-gray-50">{nm(g)}</span>{g.nameAr && nm(g) !== g.nameAr && <span className="ms-2 text-gray-500 dark:text-gray-400" dir="auto">{g.nameAr}</span>}</> },
          { id: "SKU", title: "SKU", cell: g => <><span className="font-mono">{g.sku || "—"}</span></> },
          { id: "Category", title: "Category", cell: g => <>{nm(cats.find(c => c.id === g.categoryId)) || "—"}</> },
          { id: "Pricing Method", title: "Pricing Method", cell: g => <>{g.pricing === "open" ? tr("Open Price") : tr("Fixed Price")}</> },
          { id: "Price", title: "Price", num: true, cell: g => <>{g.pricing === "open" ? "—" : money(+g.price || 0)}</> },
        ]}
        toolbar={<SegTabs value={tab} onChange={setTab} items={[["all", tr("All")], ["deleted", tr("Deleted")]]} />}
        actions={<><Button type="button" variant="secondary" className="gap-2 h-[30px] py-1" onClick={() => setCheck(true)}><RiSearchLine className="size-4" />{tr("Check Balance")}</Button><Button type="button" className="gap-2 h-[30px] py-1" onClick={() => setForm(null)}><RiAddLine className="size-4" />{tr("Create Gift Card")}</Button></>}
        onRowClick={del ? undefined : g => { setForm(g); }}
        rowActions={[...(del ? [{ label: "Restore", onSelect: (g: any) => (async () => { if (await save([{ id: g.id, deleted: false }])) toast(tr("Gift card restored")); })() }] : []), ...(del ? [] : [{ label: "Open", onSelect: (g: any) => { setForm(g); } }])]}
        empty={<EmptyState text={del ? tr("No deleted gift cards") : tr("Create Gift Cards which customers can buy and later use to pay for their orders. The gift card is sold as an item and the amount of selling will not be reflected in the sales reports.")} />}
      />
      {form !== undefined && <GiftForm g={form} list={list} cats={catOpts} save={save} onClose={() => setForm(undefined)} />}
      {check && <GiftCheck onClose={() => setCheck(false)} />}
    </>
  );
}
function GiftForm({ g, list, cats, save, onClose }: { g: any; list: any[]; cats: any[]; save: (l: any[]) => Promise<boolean>; onClose: () => void }) {
  const nextSku = () => { let n = 0; list.forEach(x => { const m = /^GC-?(\d+)$/i.exec(x.sku || ""); if (m) n = Math.max(n, +m[1]); }); return "GC-" + String(n + 1).padStart(4, "0"); };
  const [v, setV] = useState({ name: g?.name || "", nameAr: g?.nameAr || "", categoryId: g?.categoryId || "", sku: g?.sku || nextSku(), pricing: g?.pricing === "open" ? "open" : "fixed", price: g?.price == null ? "" : String(g.price) });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  async function go() {
    const n = v.name.trim(), sku = v.sku.trim();
    if (!n) return setErr(tr("Name is required.")); if (!v.categoryId) return setErr(tr("Category is required.")); if (!sku) return setErr(tr("SKU is required."));
    if (v.pricing === "fixed" && (v.price === "" || +v.price <= 0)) return setErr(tr("Price is required."));
    if (list.some(o => !o.deleted && o.id !== g?.id && String(o.sku).toLowerCase() === sku.toLowerCase())) return setErr(tr("That SKU is already used."));
    const data = { name: n, nameAr: v.nameAr.trim(), categoryId: v.categoryId, sku, pricing: v.pricing, price: v.pricing === "fixed" ? +v.price : null };
    setBusy(true);
    const ok = await save([g ? { id: g.id, ...data } : { id: newId("gcd"), ...data, active: true, createdAt: new Date().toISOString() }]);
    setBusy(false); if (ok) { toast(g ? tr("Gift card saved") : tr("Gift card created")); onClose(); }
  }
  return (
    <FormDialog title={g ? tr("Edit Gift Card") : tr("Create Gift Card")} onClose={onClose} onSave={go} busy={busy} err={err}
      onDelete={g ? async () => { if (await askYes(tr("Delete this gift card?"), "Delete", true) && await save([{ id: g.id, deleted: true }])) { toast(tr("Gift card deleted")); onClose(); } } : undefined}>
      <F l={tr("Name")} req><Input autoFocus value={v.name} onChange={e => set("name", e.target.value)} /></F>
      <F l={tr("Name Localized")}><Input dir="auto" value={v.nameAr} onChange={e => set("nameAr", e.target.value)} /></F>
      <F l={tr("Category")} req><SelectNative value={v.categoryId} onChange={e => set("categoryId", e.target.value)}><option value="">{tr("Choose…")}</option>{cats.map(c => <option key={c.id} value={c.id}>{nm(c)}</option>)}</SelectNative></F>
      <F l={tr("SKU")} req><div className="flex gap-3"><Input value={v.sku} maxLength={20} onChange={e => set("sku", refClean(e.target.value))} className="flex-1" /><Button variant="secondary" type="button" className="h-9" onClick={() => set("sku", nextSku())}>{tr("Generate")}</Button></div></F>
      <F l={tr("Pricing Method")} req><SelectNative value={v.pricing} onChange={e => set("pricing", e.target.value)}><option value="fixed">{tr("Fixed Price")}</option><option value="open">{tr("Open Price")}</option></SelectNative></F>
      {v.pricing === "fixed" && <F l={tr("Price ({x})", { x: sym() })} req><Input type="number" min="0" step="any" value={v.price} onChange={e => set("price", e.target.value)} /></F>}
    </FormDialog>);
}
const giftWhat = (h: any) => h.kind === "issue" ? tr("Sold") : h.kind === "redeem" ? tr("Spent") : h.kind === "adjust" ? tr("Adjusted") : h.kind === "refund" ? (+h.amount < 0 ? tr("Cancelled (void or return)") : tr("Given back (void or return)")) : h.kind;
// look up a sold gift card by its code; owners, admins and managers can also add to or take from its balance
function GiftCheck({ onClose }: { onClose: () => void }) {
  const { staff } = useAuth(), canAdj = !staff?.role || ["owner", "admin", "manager"].includes(staff.role);
  const [code, setCode] = useState(""), [res, setRes] = useState<any>(null), [busy, setBusy] = useState(false);
  const [amt, setAmt] = useState<string | null>(null), [err, setErr] = useState(""), [hist, setHist] = useState<any[] | null>(null);
  // every movement of the card, newest first: sold, spent, given back on a void or return, adjusted
  const loadHist = async (c: string) => { setHist(null); const { data, error } = await sb.from("gift_card_ledger").select("id,kind,amount,order_id,by_name,created_at").eq("code", c).order("created_at", { ascending: false }).limit(200); setHist(error ? [] : data || []); };
  async function go() {
    if (amt !== null) return adjust();
    if (!code.trim()) return toast(tr("Enter the gift card code."), "error"); setBusy(true);
    try { const r = await sb.rpc("skwyd_gift_info", { p_code: code.trim() }); if (r.error) throw r.error; setRes(r.data || {}); if (r.data?.found) void loadHist(r.data.code); else setHist(null); } catch { toast(tr("Couldn't check the gift card. Check the connection."), "error"); }
    setBusy(false);
  }
  async function adjust() {
    const v = +(amt || ""), bal = +res.balance || 0;
    if (!amt?.trim() || !Number.isFinite(v) || v === 0) return setErr(tr("Enter the amount to add, or a minus amount to take away."));
    if (bal + v < -0.0001) return setErr(tr("The balance is only {amount}.", { amount: money(bal) }));
    setBusy(true); setErr("");
    const { data, error } = await sb.rpc("skwyd_gift_adjust", { p_code: res.code, p_amount: v, p_note: null });
    setBusy(false); if (error) return setErr(/not allowed/i.test(error.message) ? tr("Only an owner, admin or manager can adjust a gift card.") : tr("Couldn't save: ") + error.message);
    toast(tr("Gift card balance adjusted")); setRes(data || res); setAmt(null); void loadHist(res.code);
  }
  return (
    <FormDialog title={tr("Check Balance")} onClose={onClose} onSave={go} saveLbl={amt !== null ? tr("Save Adjustment") : tc("Check", "action")} busy={busy} err={err}>
      <F l={tr("Gift Card Code")} req full><Input autoFocus autoComplete="off" value={code} onChange={e => { setCode(e.target.value); setRes(null); setAmt(null); setErr(""); }} /></F>
      {res && (res.found
        ? <div className="col-span-full grid grid-cols-2 gap-4 rounded-md bg-gray-50 p-4 sm:grid-cols-3 dark:bg-gray-900">
          <L l={tr("Code")}><span className="font-mono">{ltr(res.code)}</span></L><L l={tr("Gift Card")}>{nm(res) || "—"}</L><L l={tr("Balance")}><b>{money(+res.balance || 0)}</b></L>
          <L l={tr("Initial Amount")}>{money(+res.initial || 0)}</L><L l={tr("Sold On")}>{res.createdAt ? ltr(dmy(bizDateOf(res.createdAt, tzOf(coSet())))) : "—"}</L>
          {canAdj && amt === null && <div className="flex items-end"><Button type="button" variant="secondary" onClick={() => { setAmt(""); setErr(""); }}>{tr("Adjust Balance")}</Button></div>}</div>
        : <p className="col-span-full text-sm text-gray-500 dark:text-gray-400">{tr("No gift card with this code.")}</p>)}
      {res?.found && amt !== null && <F l={tr("Amount ({x})", { x: sym() })} req full help={tr("A minus amount takes it away.") + (amt.trim() && Number.isFinite(+amt) && +amt ? " " + tr("New balance: {amount}.", { amount: money((+res.balance || 0) + +amt) }) : "")}>
        <Input autoFocus type="number" step="any" value={amt} onChange={e => setAmt(e.target.value)} placeholder={tr("25 or -25")} /></F>}
      {res?.found && <div className="col-span-full"><p className="mb-2 font-medium text-gray-900 dark:text-gray-50">{tr("History")}</p>
        {!hist ? <p className="text-gray-500 dark:text-gray-400">{tr("Loading…")}</p> : !hist.length ? <p className="text-gray-500 dark:text-gray-400">{tr("No movements yet.")}</p>
          : <div className="max-h-64 overflow-auto"><Table><TableHead><TableRow>{["Date", "What", "Order", "By", "Amount"].map(h => <TableHeaderCell key={h} className={h === "Amount" ? "text-end" : ""}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
            {hist.map(h => { const ord = String(h.order_id || "").replace(/(:void|-\d+)$/, ""); return <TableRow key={h.id}><TableCell>{ltr(dmy(bizDateOf(h.created_at, tzOf(coSet()))))}</TableCell><TableCell>{giftWhat(h)}</TableCell>
              <TableCell>{ord ? <Button type="button" variant="ghost" aria-label={tr("Open the order: {what}, {date}", { what: giftWhat(h), date: ltr(dmy(bizDateOf(h.created_at, tzOf(coSet())))) })} className="h-7 px-2 text-blue-600 dark:text-blue-500" onClick={() => openWin("/order?id=" + encodeURIComponent(ord))}>{tr("Open")}</Button> : "—"}</TableCell><TableCell>{h.by_name || "—"}</TableCell>
              <TableCell className={"text-end tabular-nums " + (+h.amount < 0 ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50")}>{ltr((+h.amount > 0 ? "+" : "") + money(+h.amount))}</TableCell></TableRow>; })}
          </TableBody></Table></div>}</div>}
    </FormDialog>);
}

/* ---------------- Coupons ---------------- */
const cpCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 8; i++) s += A[Math.floor(Math.random() * A.length)]; return s; };
const dsAmt = (d: any) => d.open ? (d.type === "fixed" ? tr("Open amount") : tr("Open %")) : d.type === "fixed" ? money(+d.amount || 0) : ltr((+d.amount || 0) + "%");

export function CouponsPage() {
  const sets = useCol("settings");
  const [tab, setTab] = useState("all"), [form, setForm] = useState<{ c: any; bulk: boolean } | null>(null), [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => { let on = true; void sb.rpc("skwyd_coupon_counts").then(r => { if (!on) return; if (r.error) toast(tr("Couldn't load the coupon uses."), "error"); else setCounts((r.data as any) || {}); }); return () => { on = false; }; }, []);
  if (!sets) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const list: any[] = doc(sets, "coupons").list || [], discs: any[] = doc(sets, "discounts").list || [], del = tab === "deleted";
  const save = (l: any[]) => saveEntries("coupons", l, "coupons");
  const status = (c: any) => c.active === false ? "Inactive" : c.end && c.end < today() ? "Expired" : c.start && c.start > today() ? "Scheduled" : c.maxUses && (counts?.[c.id] || 0) >= c.maxUses ? "Used Up" : "Active";
  const color = (s: string) => s === "Active" ? "success" : s === "Expired" || s === "Used Up" ? "error" : s === "Scheduled" ? "warning" : "neutral";
  const rows = list.filter(c => !!c.deleted === del).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Coupons")} />
      <DataTable<any>
        data={rows} getRowId={(r: any) => r.id} key={tab}
        columns={[
          { id: "Name", title: "Name", cell: c => <>{nm(c)}</> },
          { id: "Code", title: "Code", cell: c => <><span className="font-mono">{c.code}</span></> },
          { id: "Coupon Type", title: "Coupon Type", cell: c => <>{c.type === "product" ? tr("Item") : tr("Order")}</> },
          { id: "Discount", title: "Discount", cell: c => <>{nm(discs.find(d => d.id === c.discountId)) || "—"}</> },
          { id: "Uses", title: "Uses", num: true, value: c => counts?.[c.id] || 0, cell: c => <>{ltr((counts ? (counts[c.id] || 0) : "…") + " / " + (c.maxUses ?? "—"))}</> },
          { id: "Per Customer", title: "Per Customer", num: true, cell: c => <>{c.maxPerCustomer ?? tr("No limit")}</> },
          { id: "Start Date", title: "Start Date", cell: c => <>{c.start ? ltr(dmy(c.start)) : "—"}</> },
          { id: "End Date", title: "End Date", cell: c => <>{c.end ? ltr(dmy(c.end)) : "—"}</> },
          { id: "Status", title: "Status", cell: c => { const st = status(c); return <><Badge variant={color(st) as any}>{tr(st)}</Badge></>; } },
        ]}
        toolbar={<SegTabs value={tab} onChange={setTab} items={[["all", tr("All")], ["deleted", tr("Deleted")]]} />}
        actions={<><Button type="button" variant="secondary" className="h-[30px] py-1" onClick={() => setForm({ c: null, bulk: true })}>{tr("Bulk Create")}</Button><Button type="button" className="gap-2 h-[30px] py-1" onClick={() => setForm({ c: null, bulk: false })}><RiAddLine className="size-4" />{tr("Create Coupon")}</Button></>}
        onRowClick={del ? undefined : c => { setForm({ c, bulk: false }); }}
        rowActions={[...(del ? [{ label: "Restore", onSelect: (c: any) => (async () => { if (await save([{ id: c.id, deleted: false }])) toast(tr("Coupon restored")); })() }] : []), ...(del ? [] : [{ label: "Open", onSelect: (c: any) => { setForm({ c, bulk: false }); } }])]}
        empty={<EmptyState text={del ? tr("No deleted coupons") : tr("Create coupons that your customers can use to get discounts on orders.")} />}
      />
      {form && <CouponForm c={form.c} bulk={form.bulk} list={list} discs={discs} save={save} onClose={() => setForm(null)} />}
    </>
  );
}
function CouponForm({ c, bulk, list, discs, save, onClose }: { c: any; bulk: boolean; list: any[]; discs: any[]; save: (l: any[]) => Promise<boolean>; onClose: () => void }) {
  const [v, setV] = useState<Record<string, any>>({ n: "10", name: c?.name || "", type: c?.type === "product" ? "product" : "order", code: c?.code || "", discountId: c?.discountId || "", maxUses: c?.maxUses == null ? "" : String(c.maxUses), perCust: c?.maxPerCustomer == null ? "" : String(c.maxPerCustomer), start: c?.start || today(), end: c?.end || "", active: c?.active !== false });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(p => ({ ...p, [k]: x }));
  const opts = discs.filter(d => !d.deleted && (d.qualification === v.type || d.qualification === "both"));
  async function go() {
    const n = v.name.trim(), code = bulk ? "" : v.code.trim().toUpperCase(), cnt = bulk ? Math.round(+v.n || 0) : 1;
    if (bulk && !(cnt >= 1 && cnt <= 500)) return setErr(tr("Number Of Coupons must be between 1 and 500."));
    if (!n) return setErr(tr("Name is required.")); if (!bulk && !code) return setErr(tr("Code is required.")); if (!bulk && !/^[A-Z0-9]+$/.test(code)) return setErr(tr("The code may only contain numbers or letters."));
    if (!v.discountId) return setErr(tr("Discount is required.")); if (!(+v.maxUses >= 1)) return setErr(tr("Maximum Uses is required."));
    if (v.perCust !== "" && !(+v.perCust >= 1 && Number.isInteger(+v.perCust))) return setErr(tr("Maximum Uses Per Customer must be a whole number, 1 or more, or empty."));
    if (v.perCust !== "" && +v.perCust > +v.maxUses) return setErr(tr("Maximum Uses Per Customer can't be more than Maximum Uses."));
    if (!v.start) return setErr(tr("Start Date is required.")); if (!v.end) return setErr(tr("End Date is required.")); if (v.end < v.start) return setErr(tr("The end date must be after the start date."));
    const used = new Set(list.filter(o => !o.deleted && o.id !== c?.id).map(o => String(o.code).toUpperCase()));
    if (!bulk && used.has(code)) return setErr(tr("This code is already used by another coupon."));
    const data = { name: n, type: v.type, discountId: v.discountId, maxUses: Math.round(+v.maxUses), maxPerCustomer: v.perCust === "" ? null : Math.round(+v.perCust), start: v.start, end: v.end };
    let l: any[];
    if (c) l = [{ id: c.id, ...data, code, active: v.active }];
    else { const add: any[] = []; for (let i = 0; i < cnt; i++) { let k = code; if (bulk) { do k = cpCode(); while (used.has(k)); } used.add(k); add.push({ id: newId("cpn"), ...data, code: k, active: true, createdAt: new Date(Date.now() + i).toISOString() }); } l = add; }
    setBusy(true); const ok = await save(l); setBusy(false);
    if (ok) { toast(bulk ? (cnt === 1 ? tr("1 coupon created") : tr("{n} coupons created", { n: cnt })) : c ? tr("Coupon saved") : tr("Coupon created")); onClose(); }
  }
  return (
    <FormDialog title={bulk ? tr("Bulk Create Coupons") : c ? tr("Edit Coupon") : tr("Create Coupon")} saveLbl={bulk ? tr("Create") : tr("Save")} onClose={onClose} onSave={go} busy={busy} err={err}
      onDelete={c ? async () => { if (await askYes(tr("Delete this coupon?"), "Delete", true) && await save([{ id: c.id, deleted: true }])) { toast(tr("Coupon deleted")); onClose(); } } : undefined}>
      {bulk && <F l={tr("Number Of Coupons")} req help={tr("Number of Coupons to be created.")}><Input type="number" min="1" max="500" step="1" value={v.n} onChange={e => set("n", e.target.value)} /></F>}
      <F l={tr("Name")} req help={tr("The name of the coupon, used for reporting.")}><Input autoFocus value={v.name} onChange={e => set("name", e.target.value)} /></F>
      <F l={tr("Coupon Type")} req help={tr("Whether the coupon applies on an order level or an item level")}><SelectNative value={v.type} onChange={e => setV(p => ({ ...p, type: e.target.value, discountId: "" }))}><option value="product">{tr("Item")}</option><option value="order">{tr("Order")}</option></SelectNative></F>
      {!bulk && <F l={tr("Code")} req help={tr("Customers use this code. Only numbers or letters.")}><div className="flex gap-3"><Input value={v.code} onChange={e => set("code", e.target.value)} className="flex-1" inputClassName="uppercase" />
        <Button variant="secondary" type="button" className="h-9" onClick={() => set("code", cpCode())}>{tr("Generate")}</Button></div></F>}
      <F l={tr("Discount")} req help={tr("A discount from Marketing → Discounts that matches the coupon type")}><SelectNative value={v.discountId} onChange={e => set("discountId", e.target.value)}><option value="">{tr("Choose…")}</option>{opts.map(d => <option key={d.id} value={d.id}>{nm(d)} ({dsAmt(d)})</option>)}</SelectNative></F>
      <F l={tr("Maximum Uses")} req help={tr("How many times this coupon can be used.")}><Input type="number" min="1" step="1" value={v.maxUses} onChange={e => set("maxUses", e.target.value)} /></F>
      <F l={tr("Maximum Uses Per Customer")} help={tr("Leave empty for no limit. With a limit, the cashier adds the customer to the order before the coupon.")}><Input type="number" min="1" step="1" placeholder={tr("No limit")} value={v.perCust} onChange={e => set("perCust", e.target.value)} /></F>
      <F l={tr("Start Date")} req><DateInput value={v.start} onChange={x => set("start", x)} /></F>
      <F l={tr("End Date")} req><DateInput value={v.end} onChange={x => set("end", x)} /></F>
      {c && <Label className="col-span-full flex cursor-pointer items-center gap-3"><Switch checked={v.active} onCheckedChange={x => set("active", !!x)} /><span className="text-sm font-medium text-gray-900 dark:text-gray-50">{tr("Active")}</span></Label>}
    </FormDialog>);
}
