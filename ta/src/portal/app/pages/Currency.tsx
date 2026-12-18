// Settings → Currency: main currency (locked after setup), symbol, decimals; optional secondary currency with its rate; quick tender
// amounts and rounding rules per currency. Same fields and rules as the previous back office (skwyd/pages/Currency.tsx); everything
// is kept in the "company" settings document.
import { Info } from "../ui/Info";
import { useState } from "react";
import { RiAddLine, RiDeleteBinLine } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { put, useCol } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { say as toast } from "../cc-lib";
import { Toasts } from "../ui/Toasts";

const F = ({ l, req, help, children }: { l: string; req?: boolean; help?: string; children: React.ReactNode }) =>
  <div className="space-y-2"><span className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50">{l}{req && <span className="text-red-600 dark:text-red-500"> *</span>}<Info text={help} /></span>{children}</div>;
const Sel = ({ label, value, onChange, opts, disabled }: { label: string; value: string; onChange: (v: string) => void; opts: [string, string][]; disabled?: boolean }) =>
  <Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger aria-label={label}><SelectValue placeholder="Choose…" /></SelectTrigger>
    <SelectContent>{opts.map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent></Select>;

const CUR_SYMS: Record<string, string[]> = { USD: ["$", "US$"], LBP: ["ل.ل", "L.L."], EUR: ["€"], AED: ["د.إ", "Dhs"], SAR: ["ر.س", "SR"], QAR: ["ر.ق", "QR"], KWD: ["د.ك", "KD"], BHD: ["د.ب", "BD"], OMR: ["ر.ع.", "RO"], JOD: ["د.أ", "JD"], SYP: ["ل.س", "£S"], IQD: ["ع.د", "ID"], EGP: ["ج.م", "E£"], TRY: ["₺", "TL"], GBP: ["£"], CAD: ["$", "C$", "CA$"], AUD: ["$", "A$", "AU$"], BRL: ["R$"], XOF: ["CFA", "F CFA"], NGN: ["₦"], CDF: ["FC"], INR: ["₹", "Rs"], PHP: ["₱"], LKR: ["Rs", "රු"], BDT: ["৳", "Tk"], ETB: ["Br"] };
const BASE: [string, string][] = [["USD", "US Dollar (USD)"], ["LBP", "Lebanese Pound (LBP)"], ["EUR", "Euro (EUR)"], ["AED", "UAE Dirham (AED)"], ["SAR", "Saudi Riyal (SAR)"], ["QAR", "Qatari Riyal (QAR)"], ["KWD", "Kuwaiti Dinar (KWD)"], ["BHD", "Bahraini Dinar (BHD)"], ["OMR", "Omani Rial (OMR)"], ["JOD", "Jordanian Dinar (JOD)"], ["SYP", "Syrian Pound (SYP)"], ["IQD", "Iraqi Dinar (IQD)"], ["EGP", "Egyptian Pound (EGP)"], ["TRY", "Turkish Lira (TRY)"], ["GBP", "British Pound (GBP)"], ["CAD", "Canadian Dollar (CAD)"], ["AUD", "Australian Dollar (AUD)"], ["BRL", "Brazilian Real (BRL)"], ["XOF", "West African CFA Franc (XOF)"], ["NGN", "Nigerian Naira (NGN)"], ["CDF", "Congolese Franc (CDF)"], ["INR", "Indian Rupee (INR)"], ["PHP", "Philippine Peso (PHP)"], ["LKR", "Sri Lankan Rupee (LKR)"], ["BDT", "Bangladeshi Taka (BDT)"], ["ETB", "Ethiopian Birr (ETB)"]];
// every currency in the world (ISO 4217), named in English; the ones above keep their place at the top
const CURRENCIES: [string, string][] = (() => { const out = BASE.slice(); try { const dn = new Intl.DisplayNames(["en"], { type: "currency" }), have = new Set(BASE.map(x => x[0])), more: [string, string][] = [];
  for (const k of ((Intl as any).supportedValuesOf ? (Intl as any).supportedValuesOf("currency") : [])) if (!have.has(k)) { const n = dn.of(k); if (n && n !== k) more.push([k, n + " (" + k + ")"]); }
  more.sort((a, b) => a[1].localeCompare(b[1])); out.push(...more); } catch { /* old browser */ } return out; })();
const intlSym = (cur: string) => { const o: string[] = []; for (const d of ["narrowSymbol", "symbol"]) { try { const p = new Intl.NumberFormat("en", { style: "currency", currency: cur, currencyDisplay: d as any }).formatToParts(1).find(x => x.type === "currency"); if (p && p.value !== cur && !o.includes(p.value)) o.push(p.value); } catch { /* unknown */ } } return o; };
const syms = (cur: string, v?: string) => { const l = [...new Set([...(CUR_SYMS[cur] || []), ...(CUR_SYMS[cur] ? [] : intlSym(cur)), cur])]; if (v && !l.includes(v)) l.push(v); return l; };
const curName = (c: string) => (CURRENCIES.find(x => x[0] === c)?.[1] || c).replace(/\s*\([A-Z]+\)$/, "");
type Rule = { from: any; to: any; up: boolean };

export default function Currency() {
  const sets = useCol("settings"), { staff } = useAuth();
  const admin = !staff?.role || staff.role === "owner" || staff.role === "admin";
  const [d, setD] = useState<any>(null), [on2, setOn2] = useState(false), [qt, setQt] = useState<Record<number, string[]>>({ 1: [], 2: [] }), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const co: any = sets?.find(x => x.id === "company") || {};
  const [setsSeen, setSetsSeen] = useState<any>(null);
  if (sets !== setsSeen) { setSetsSeen(sets); if (sets && !d) { setD({ currency: co.currency || "USD", currencySymbol: co.currencySymbol || "", priceDecimals: Math.min(2, co.priceDecimals ?? 2), currency2: co.currency2 || "", currencySymbol2: co.currencySymbol2 || "", rate2: co.rate2 ?? "", decimals2: co.decimals2 ?? 0 });
    setOn2(!!co.currency2); const sp = (v: any) => String(v || "").split(",").map(x => x.trim()).filter(Boolean); setQt({ 1: sp(co.quickTender), 2: sp(co.quickTender2) }); } }   // the saved settings, once they load
  if (!d) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const locked = !!co.country, set = (k: string, v: any) => setD((o: any) => ({ ...o, [k]: v }));
  const dec = (k: number) => k === 1 ? Math.min(2, +d.priceDecimals) : (+d.decimals2 || 0);
  function qtCheck(k: number) {
    const l = qt[k].map(x => String(x).trim()).filter(Boolean), dd = dec(k);
    if (l.length > 6) throw new Error("Up to 6 amounts.");
    for (const v of l) { if (!/^\d+(\.\d+)?$/.test(v) || !(+v > 0)) throw new Error(`"${v}" isn't a valid amount.`); if ((v.split(".")[1] || "").length > dd) throw new Error(`${v} has more than ${dd} decimal place${dd === 1 ? "" : "s"}.`); }
    if (new Set(l.map(Number)).size !== l.length) throw new Error("Remove the duplicate amounts.");
    return l.map(Number).join(",");
  }
  async function save() {
    const data: any = { currency: locked ? (co.currency || "USD") : (d.currency || "USD"), priceDecimals: +d.priceDecimals, currencySymbol: String(d.currencySymbol).slice(0, 6), currencySymbol2: String(d.currencySymbol2).slice(0, 6), currency2: d.currency2, rate2: d.rate2 === "" ? null : +d.rate2, decimals2: +d.decimals2 || 0 };
    if (!data.currencySymbol) return setErr("Choose the main currency symbol.");
    if (!on2) Object.assign(data, { currency2: "", currencySymbol2: "", rate2: null, decimals2: 0 });
    else if (!data.currency2) return setErr("Choose the secondary currency.");
    if (data.currency2 && data.currency2 === data.currency) return setErr("The secondary currency can't be the same as the main currency.");
    if (data.currency2 && !data.currencySymbol2) return setErr("Choose the secondary currency symbol.");
    if (data.currency2 && !(data.rate2 > 0)) return setErr("Enter the exchange rate for the second currency.");
    try { data.quickTender = qtCheck(1); if (on2) data.quickTender2 = qtCheck(2); } catch (e: any) { return setErr(e.message); }
    setErr(""); setBusy(true);
    try { await put("settings", "company", data); toast("Currency saved"); } catch { setErr("Couldn't save. Only the owner or an admin can change this."); }
    setBusy(false);
  }
  async function off2() {
    if (!co.currency2) { setOn2(false); return; }
    if (!(confirm("Are you sure you want to deactivate the secondary currency? Its settings will be cleared and the POS and web ordering will stop showing it."))) return;
    try { await put("settings", "company", { currency2: "", currencySymbol2: "", rate2: null, decimals2: 0, quickTender2: "" }); setOn2(false); setD((o: any) => ({ ...o, currency2: "", currencySymbol2: "", rate2: "", decimals2: 0 })); setQt(q => ({ ...q, 2: [] })); toast("Secondary currency deactivated"); }
    catch { toast("Couldn't save. Only the owner or an admin can change this.", "error"); }
  }
  return (
    <>
      <Toasts />
      {!admin && <p className="mb-6 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">Only the owner or an admin can change the currency.</p>}
      {err && <p role="alert" className="mb-6 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-400">{err}</p>}
      <div className="space-y-6">
        <Card>
          <div className="mb-5 flex items-center justify-between gap-4"><h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Main Currency</h3>
            {admin && <Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button>}</div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-3">
            <F l="Main Currency" req help={locked ? "Set when the business was created. It can't be changed." : undefined}>
              <Sel label="Main currency" disabled={!admin || locked} value={d.currency} onChange={v => setD((o: any) => ({ ...o, currency: v, currencySymbol: "", currency2: o.currency2 === v ? "" : o.currency2 }))} opts={CURRENCIES} /></F>
            <F l="Main Currency Symbol" req><Sel label="Main currency symbol" disabled={!admin} value={d.currencySymbol} onChange={v => set("currencySymbol", v)} opts={syms(d.currency, d.currencySymbol).map(s => [s, s])} /></F>
            <F l="Main Currency Decimals" req><Sel label="Main currency decimals" disabled={!admin} value={String(d.priceDecimals)} onChange={v => set("priceDecimals", +v)} opts={[["0", "0"], ["1", "1"], ["2", "2"]]} /></F>
          </div>
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Menu prices, totals and reports are in the main currency.</p>
          <div className="mt-6 grid grid-cols-1 items-start gap-4 xl:grid-cols-2"><QuickTender code={d.currency} list={qt[1]} set={l => setQt(q => ({ ...q, 1: l }))} admin={admin} />
            <Rounding k={1} code={d.currency} dec={dec(1)} saved={co.roundRules1 || []} admin={admin} /></div>
        </Card>
        <Card>
          <div className="mb-5 flex items-center justify-between gap-4"><h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Secondary Currency</h3>
            {admin && (on2 ? <div className="flex gap-3"><Button type="button" variant="secondary" onClick={off2}>Deactivate</Button><Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></div> : <Button type="button" onClick={() => setOn2(true)}>Activate</Button>)}</div>
          {!on2 ? <p className="text-sm text-gray-500 dark:text-gray-400">The secondary currency is off: the POS and web ordering show prices and totals in the main currency only. Activate it to add one.</p> : <>
            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
              <F l="Secondary Currency" req><Sel label="Secondary currency" disabled={!admin} value={d.currency2} onChange={v => setD((o: any) => ({ ...o, currency2: v, currencySymbol2: "" }))} opts={CURRENCIES.filter(([k]) => k !== d.currency)} /></F>
              <F l="Secondary Currency Symbol" req><Sel label="Secondary currency symbol" disabled={!admin || !d.currency2} value={d.currencySymbol2} onChange={v => set("currencySymbol2", v)} opts={d.currency2 ? syms(d.currency2, d.currencySymbol2).map(s => [s, s]) : []} /></F>
              <F l={`Exchange rate (1 ${d.currency} =)`} req><Input type="number" min="0" step="any" disabled={!admin} placeholder="e.g. 89500" value={d.rate2} onChange={e => set("rate2", e.target.value)} /></F>
              <F l="Secondary Currency Decimals" req><Sel label="Secondary currency decimals" disabled={!admin} value={String(d.decimals2)} onChange={v => set("decimals2", +v)} opts={[["0", "0"], ["1", "1"], ["2", "2"]]} /></F>
            </div>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Shown next to totals in the POS, on receipts, in the call center and online. The cashier can take cash in either currency, or both, and the change is shown in both.</p>
            {d.currency2 && <div className="mt-6 grid grid-cols-1 items-start gap-4 xl:grid-cols-2"><QuickTender code={d.currency2} list={qt[2]} set={l => setQt(q => ({ ...q, 2: l }))} admin={admin} />
              <Rounding k={2} code={d.currency2} dec={dec(2)} saved={co.roundRules2 || []} admin={admin} /></div>}
          </>}
        </Card>
      </div>
    </>
  );
}

/** the cash shortcut buttons the cashier taps (up to 6); saved with the page's Save */
function QuickTender({ code, list, set, admin }: { code: string; list: string[]; set: (l: string[]) => void; admin: boolean }) {
  return (
    <Card className="rounded-md p-4 shadow-none dark:border-gray-800">
      <div className="mb-3 flex items-center gap-2"><Badge variant="neutral">{code}</Badge>
        <b className="text-sm font-medium text-gray-900 dark:text-gray-50">Quick Tender · {curName(code)}</b><span className="ms-auto text-xs text-gray-500 dark:text-gray-400">{list.length} amount{list.length === 1 ? "" : "s"}</span></div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{list.map((v, i) => (
        <div key={i} className="flex items-center gap-1"><span className="w-4 text-xs text-gray-500 dark:text-gray-400">{i + 1}</span>
          <Input inputMode="decimal" disabled={!admin} aria-label={"Amount " + (i + 1)} value={v} onChange={e => set(list.map((x, j) => j === i ? e.target.value : x))} className="flex-1" />
          {admin && <Button variant="ghost" type="button" aria-label="Remove amount" onClick={() => set(list.filter((_, j) => j !== i))} className="aspect-square p-1 text-gray-500 dark:text-gray-400 hover:text-red-600">×</Button>}</div>))}</div>
      {admin && <Button type="button" variant="secondary" className="gap-1.5 px-2.5 py-1.5 mt-3" disabled={list.length >= 6} onClick={() => set([...list, ""])}><RiAddLine className="size-4" />Add Amount</Button>}
    </Card>);
}

/** rounding rules: the deciding digit (last digit at the currency's decimals) rounds up or down; saved on its own */
function Rounding({ k, code, dec, saved, admin }: { k: number; code: string; dec: number; saved: Rule[]; admin: boolean }) {
  const [l, setL] = useState<Rule[]>(saved.map(r => ({ ...r }))), [err, setErr] = useState("");
  const dig = (d: number) => { const r = l.find(x => d >= +x.from && d <= +x.to); return r ? (r.up ? "up" : "down") : ""; };
  const ex = dec ? (12.37).toFixed(dec) : "1,237";
  async function save() {
    const n = l.map(r => ({ from: Math.round(+r.from), to: Math.round(+r.to), up: !!r.up }));
    for (const r of n) { if (!(r.from >= 0 && r.from <= 9 && r.to >= 0 && r.to <= 9)) return setErr("From and To are digits from 0 to 9."); if (r.from > r.to) return setErr("From can't be bigger than To."); }
    for (let d = 0; d <= 9; d++) if (n.filter(r => d >= r.from && d <= r.to).length > 1) return setErr(`The digit ${d} is in more than one rule.`);
    try { await put("settings", "company", { ["roundRules" + k]: n }); setErr(""); toast("Rounding rules saved"); } catch { setErr("Couldn't save. Only the owner or an admin can change this."); }
  }
  return (
    <Card className="rounded-md p-4 shadow-none dark:border-gray-800">
      <div className="mb-3 flex items-center gap-2"><Badge variant="neutral">{code}</Badge>
        <b className="text-sm font-medium text-gray-900 dark:text-gray-50">Rounding · {curName(code)}</b><span className="ms-auto text-xs text-gray-500 dark:text-gray-400">{l.length} rule{l.length === 1 ? "" : "s"}</span></div>
      <div className="mb-3 flex gap-1">{Array.from({ length: 10 }, (_, d) => { const x = dig(d); return <span key={d} className={cx("flex size-7 items-center justify-center rounded-md text-xs font-medium", x === "up" ? "bg-emerald-50 text-emerald-900 ring-1 ring-inset ring-emerald-600/30 dark:bg-emerald-400/10 dark:text-emerald-400 dark:ring-emerald-400/20" : x === "down" ? "bg-red-50 text-red-900 ring-1 ring-inset ring-red-600/20 dark:bg-red-400/10 dark:text-red-400 dark:ring-red-400/20" : "bg-gray-100 text-gray-600 dark:bg-gray-900 dark:text-gray-400")}>{d}</span>; })}</div>
      <div className="space-y-2">{!l.length ? <p className="text-sm text-gray-500 dark:text-gray-400">No rules: totals are not rounded.</p> : l.map((r, i) => (
        <div key={i} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">From<Input type="number" min={0} max={9} disabled={!admin} value={r.from} onChange={e => setL(l.map((x, j) => j === i ? { ...x, from: e.target.value } : x))} className="w-16" />
          to<Input type="number" min={0} max={9} disabled={!admin} value={r.to} onChange={e => setL(l.map((x, j) => j === i ? { ...x, to: e.target.value } : x))} className="w-16" />
          <Label className="ms-2 flex items-center gap-2">Round up<Switch disabled={!admin} checked={!!r.up} onCheckedChange={v => setL(l.map((x, j) => j === i ? { ...x, up: !!v } : x))} /></Label>
          {admin && <Button variant="ghost" type="button" aria-label="Delete" onClick={() => setL(l.filter((_, j) => j !== i))} className="aspect-square p-1 ms-auto text-gray-500 dark:text-gray-400 hover:text-red-600"><RiDeleteBinLine className="size-4.5" /></Button>}</div>))}</div>
      {err && <p className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
      {admin && <div className="mt-3 flex flex-wrap gap-2"><Button type="button" variant="secondary" onClick={() => { const last = l[l.length - 1]; setL([...l, { from: last ? Math.min(9, +last.to + 1) : 0, to: 9, up: !!last }]); }} className="gap-1.5 px-2.5 py-1.5"><RiAddLine className="size-4" />Add Rule</Button>
        {l.length > 0 && <Button type="button" variant="ghost" onClick={() => setL([])} className="gap-1.5 px-2.5 py-1.5">Clear All</Button>}<Button type="button" className="gap-1.5 px-2.5 py-1.5 ms-auto" onClick={save}>Save Rules</Button></div>}
      <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">The deciding digit is the last digit of the amount at this currency's {dec} decimal place{dec === 1 ? "" : "s"}. Round down sets it to 0; round up sets it to 0 and adds one to the digit before it. For example {ex}: the deciding digit is 7.</p>
    </Card>);
}
