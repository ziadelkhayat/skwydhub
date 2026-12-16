import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { SelectNative } from "@/components/tremor/SelectNative";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { put, type Row } from "@/lib/db";
import { money, sym } from "@/lib/util";
import { useState } from "react";
import { RiCloseLine } from "@remixicon/react";
import { F } from "../ui/kit";
import { toast } from "../ui/toast-lib";
import { live } from "./crud-lib";
import type { S } from "./CrudPage";
import { t as tr, nm } from "@/lib/i18n";

// Bulk edit for items and modifier options: change the price (by %, by an amount or to a set price), move to a category,
// change the tax group, or turn them on or off, for every row picked in the list at once.
const PRICE: [string, string][] = [["", "Keep the price"], ["up%", "Increase by %"], ["down%", "Decrease by %"], ["up", "Increase by an amount"], ["down", "Decrease by an amount"], ["set", "Set the price to"]];

export function BulkEditDialog({ col, rows, s, onClose }: { col: string; rows: Row[]; s: S; onClose: () => void }) {
  const items = col === "products", [v, setV] = useState({ p: "", n: "", round: "", cat: "", tax: "", on: "" }), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, x: string) => setV(o => ({ ...o, [k]: x }));
  const dec = (() => { const c: any = s.settings.find(x => x.id === "company") || {}; return c.priceDecimals === 0 || c.priceDecimals === "0" ? 0 : +c.priceDecimals || 2; })();
  const newPrice = (r: Row) => { if (!v.p || r.pricingMethod === "open") return undefined; const old = +r.price || 0, n = +v.n || 0;
    let x = v.p === "up%" ? old * (1 + n / 100) : v.p === "down%" ? old * (1 - n / 100) : v.p === "up" ? old + n : v.p === "down" ? old - n : n;
    const step = +v.round || 0; if (step > 0) x = Math.round(x / step) * step;   // e.g. to the nearest 0.25
    return Math.max(0, +x.toFixed(dec)); };
  const priced = rows.filter(r => newPrice(r) !== undefined), sample = priced.slice(0, 3);
  async function save() {
    setErr("");
    if (v.p && (v.n.trim() === "" || isNaN(+v.n) || +v.n < 0)) return setErr(tr("Enter a number of 0 or more for the price change."));
    if (v.p === "down%" && +v.n > 100) return setErr(tr("A price can't go down by more than 100%."));
    if (!v.p && !v.cat && !v.tax && !v.on) return setErr(tr("Choose at least one change."));
    setBusy(true); let n = 0;
    try { for (const r of rows) { const d: Record<string, any> = {}, p = newPrice(r);
        if (p !== undefined && p !== +r.price) d.price = p; if (v.cat && r.categoryId !== v.cat) d.categoryId = v.cat; if (v.tax && r.taxGroup !== v.tax) d.taxGroup = v.tax; if (v.on) d.active = v.on === "on";
        if (Object.keys(d).length) { await put(col, r.id, d); n++; } }
      toast(!n ? tr("Nothing needed changing") : n === 1 ? tr(items ? "1 item changed" : "1 option changed") : tr(items ? "{n} items changed" : "{n} options changed", { n })); onClose(); }
    catch (e: any) { setErr(tr("Stopped after {n}: {x}", { n, x: e?.message || tr("couldn't save") })); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      {/* the selection (and its Edit button) is gone when this closes: focus goes to the list's Select all box instead of the top of the page */}
      <DialogContent onCloseAutoFocus={e => { const t = document.querySelector<HTMLElement>(`main [aria-label="${tr("Select all")}"]`); if (t) { e.preventDefault(); t.focus({ preventScroll: true }); } }} className="grid max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto text-sm text-gray-700 dark:text-gray-300 sm:max-w-lg">
        <DialogHeader className="pe-8"><DialogTitle>{rows.length === 1 ? tr(items ? "Edit 1 Item" : "Edit 1 Option") : tr(items ? "Edit {n} Items" : "Edit {n} Options", { n: rows.length })}</DialogTitle>
          <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">{tr("Only what you change here is saved; everything else stays as it is.")}</DialogDescription></DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <F l={tr("Price")}><SelectNative value={v.p} onChange={e => set("p", e.target.value)}>{PRICE.map(([k, t]) => <option key={k} value={k}>{tr(t)}</option>)}</SelectNative></F>
          {v.p && <F l={v.p.endsWith("%") ? tr("Percent") : `${tr("Amount")} (${sym()})`} req><Input type="number" min="0" step="any" value={v.n} onChange={e => set("n", e.target.value)} /></F>}
          {v.p && <F l={tr("Round To")} help={tr("Optional, e.g. 0.25 or 1")}><Input type="number" min="0" step="any" value={v.round} placeholder={tr("No rounding")} onChange={e => set("round", e.target.value)} /></F>}
          {items && <F l={tr("Category")}><SelectNative value={v.cat} onChange={e => set("cat", e.target.value)}><option value="">{tr("Keep the category")}</option>{s.categories.filter(c => live(c) && !c.channel).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(c => <option key={c.id} value={c.id}>{nm(c)}</option>)}</SelectNative></F>}
          <F l={tr("Tax Group")}><SelectNative value={v.tax} onChange={e => set("tax", e.target.value)}><option value="">{tr("Keep the tax group")}</option>{s.tax_groups.filter(live).map(g => <option key={g.id} value={g.id}>{nm(g)}</option>)}</SelectNative></F>
          <F l={tr("Active")}><SelectNative value={v.on} onChange={e => set("on", e.target.value)}><option value="">{tr("Keep as it is")}</option><option value="on">{tr("Active")}</option><option value="off">{tr("Inactive")}</option></SelectNative></F>
        </div>
        {v.p && v.n.trim() !== "" && !isNaN(+v.n) && <div className="rounded-md border border-gray-200 p-3 dark:border-gray-800">
          <p className="font-medium text-gray-900 dark:text-gray-50">{tr(rows.length > priced.length ? "{n} of {m} get a new price (open-price ones keep theirs)" : "{n} of {m} get a new price", { n: priced.length, m: rows.length })}</p>
          {sample.map(r => <p key={r.id} className="mt-1 text-gray-600 dark:text-gray-400">{nm(r)}: <span dir="ltr">{money(+r.price || 0)} → {money(newPrice(r)!)}</span></p>)}</div>}
        {err && <p className="text-red-600 dark:text-red-500">{err}</p>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button variant="secondary" type="button" disabled={busy} onClick={onClose}>{tr("Close")}</Button><Button type="button" disabled={busy} onClick={() => void save()}>{busy ? tr("Saving…") : tr("Save")}</Button></div>
        <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose>
      </DialogContent>
    </Dialog>);
}
