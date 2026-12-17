// The Call Center's item windows, drawn with Tremor Raw: an item's options (modifiers) and its variants, opened in the menu's place with the cart in view.
// Same rules as the POS item windows (pos/ui/Pickers.tsx, which the POS keeps): min/max per modifier, free options, repeatable options.
import { RiCheckLine, RiDeleteBinLine, RiRestaurant2Line } from "@remixicon/react";
import { priceDec } from "@/lib/util";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { cx, focusRing } from "@/components/tremor/utils";
import { useState } from "react";
import { modRule, type ModData, type ModOpt } from "@/pos/lib/pos";
import { Panel, type Area } from "./cc-ui";
import { rowKeys } from "@/lib/row-keys";
import { t as tr } from "@/lib/i18n";

// how many to pick (the POS's modRule, in the page's language)
const ccRule = (l: Parameters<typeof modRule>[0]) => { const mn = +(l.min || 0), mx = +(l.max || 0); if (mn && mx && mn === mx) return tr("Choose {n}", { n: mn }); if (mn && mx) return tr("Choose {n} to {m}", { n: mn, m: mx }); if (mn) return tr("Choose at least {n}", { n: mn }); if (mx) return tr("Up to {n}", { n: mx }); return tr("Optional"); };

type Picked = { options: { id: string; modifierId: string; name: string; price: number }[]; unitPrice: number; mods: string; note: string; qty?: number };
// edit: a cart line being changed (its options start picked, the button says Save)
export function ModPicker({ name, basePrice, data, money, onDone, edit, area, onRemove }: { name: string; basePrice: number; data: ModData; money: (n: number) => string; onDone: (r: Picked | null) => void; onRemove?: () => void;
  edit?: { options: { id: string; modifierId?: string }[]; note?: string; qty?: number }; area: Area }) {
  const links = data.links.map(l => ({ ...l, opts: data.options.filter(o => o.modifierId === l.modifierId) }));
  const [sel, setSel] = useState<Record<string, number>[]>(() => links.map(l => { const m: Record<string, number> = {};
    if (edit) { edit.options.forEach(o => { if (l.opts.some(y => y.id === o.id) && (!o.modifierId || o.modifierId === l.modifierId)) m[o.id] = (m[o.id] || 0) + 1; }); return m; }
    (l.defaults || []).forEach(id => { if (l.opts.some(o => o.id === id)) m[id] = 1; }); return m; }));
  const note = edit?.note || "", [err, setErr] = useState(""), qty = edit?.qty || 1;   // the note and quantity are changed from the cart, not in this window
  // editing a cart line: Save stays greyed until something changes
  const [start] = useState(() => JSON.stringify({ sel, note, qty })), same = !!edit && JSON.stringify({ sel, note, qty }) === start;
  const cnt = (gi: number) => Object.values(sel[gi]).reduce((a, n) => a + n, 0);
  const units = (gi: number) => links[gi].opts.flatMap(o => Array(sel[gi][o.id] || 0).fill(o) as ModOpt[]);
  const price = () => { let t = basePrice; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { if (free > 0) free--; else t += o.price; }); }); return t; };
  const tap = (gi: number, o: ModOpt, d = 1) => {
    const l = links[gi], mx = +(l.max || 0), n = (sel[gi][o.id] || 0);
    setSel(s => s.map((m, j) => {
      if (j !== gi) return m;
      if (mx === 1) return n ? {} : { [o.id]: 1 };
      if (!l.multi) { if (n) { const { [o.id]: _, ...rest } = m; return rest; } return mx && cnt(gi) >= mx ? m : { ...m, [o.id]: 1 }; }
      const v = n + d; if (d > 0 && mx && cnt(gi) >= mx) return m;
      if (v <= 0) { const { [o.id]: _, ...rest } = m; return rest; } return { ...m, [o.id]: v };
    }));
    setErr("");
  };
  const ok = () => {
    const bad = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0));
    if (bad >= 0) return setErr(`${data.groups[links[bad].modifierId]?.name || tr("Options")}: ${ccRule(links[bad]).toLowerCase()}`);
    const chosen: Picked["options"] = []; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { const c = free > 0 ? 0 : o.price; if (free > 0) free--; chosen.push({ id: o.id, modifierId: l.modifierId, name: o.name, price: c }); }); });
    const tally: { name: string; n: number }[] = []; chosen.forEach(o => { const t = tally.find(y => y.name === o.name); if (t) t.n++; else tally.push({ name: o.name, n: 1 }); });
    onDone({ options: chosen, unitPrice: +price().toFixed(priceDec()), mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), note: note.trim(), qty });
  };
  // the first required group still short of picks: Add stays greyed and names it
  const missing = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0)), missName = missing >= 0 ? data.groups[links[missing].modifierId]?.name || tr("Options") : "";
  const RB = cx("flex size-7 shrink-0 items-center justify-center rounded-full text-base font-semibold leading-none", focusRing);   // a round button inside the tile's stepper
  const groups = links.map((l, gi) => { const mx = +(l.max || 0), need = +(l.min || 0), short = cnt(gi) < need, rep = l.multi && mx !== 1;
    return (
    <section key={l.modifierId} className="mb-6">
      <div className="mb-2.5 flex items-center gap-2">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">{data.groups[l.modifierId]?.name || tr("Options")}</h3>
        {/* Required (red) / Optional (grey); a group that takes several shows how many are picked */}
        <Badge variant={need ? "error" : "neutral"}>{need ? tr("Required") : tr("Optional")} · {ccRule(l).toLowerCase()}</Badge>
        {mx > 1 || (l.multi && !mx) ? <Badge variant="default">{mx ? tr("{n} of {m}", { n: cnt(gi), m: mx }) : tr("{n} picked", { n: cnt(gi) })}</Badge> : null}
        {+(l.free || 0) ? <span className="text-sm text-gray-500 dark:text-gray-400">{tr("{n} free", { n: +(l.free || 0) })}</span> : null}
      </div>
      <div className="grid auto-rows-[88px] grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{/* every option tile the same size */}
        {l.opts.map(o => { const n = sel[gi][o.id] || 0, full = !!mx && mx > 1 && cnt(gi) >= mx, dis = o.oos || (full && !n);
          return (
            <Card key={o.id} asChild className={cx("flex h-full flex-col items-start justify-start gap-0.5 overflow-hidden rounded-md px-3.5 py-2.5 transition disabled:cursor-not-allowed disabled:opacity-50",
                n ? "border-blue-500 dark:border-blue-500"
                  : cx("hover:bg-gray-50 dark:hover:bg-gray-900", short && !o.oos ? "border-red-300 dark:border-red-500/50" : "border-gray-200 dark:border-gray-800"))}><button type="button" disabled={dis} onClick={() => tap(gi, o)} aria-label={(o.label || o.name) + (n ? ", " + tr("{n} picked", { n }) : "")}>
              <span className="line-clamp-2 text-sm font-medium leading-snug text-gray-900 dark:text-gray-50">{o.label || o.name}</span>
              <span className={cx("text-xs", o.oos ? "text-amber-600 dark:text-amber-500" : "text-blue-600 dark:text-blue-500")}>{o.oos ? tr("Out of stock") : o.price ? "+" + money(o.price) : tr("Free")}</span>
              {rep ? (
                // several of the same: + alone at 0; bin · 1 · + at one; − · n · + above
                <span className={cx("absolute bottom-2 end-2 flex items-center gap-0.5 rounded-full p-0.5", n ? "bg-blue-500" : "")}>
                  {n ? <span role="button" {...rowKeys(() => tap(gi, o, -1))} aria-label={tr(n === 1 ? "Remove {x}" : "One less {x}", { x: o.label || o.name })} onClick={e => { e.stopPropagation(); tap(gi, o, -1); }}
                    className={cx(RB, n === 1 ? "bg-red-50 text-red-600 dark:bg-red-400/10 dark:text-red-400" : "bg-white text-blue-600 dark:bg-gray-950 dark:text-blue-400")}>{n === 1 ? <RiDeleteBinLine className="size-3.5" aria-hidden="true" /> : "−"}</span> : null}
                  {n ? <span className="min-w-6 text-center text-sm font-semibold tabular-nums text-white">{n}</span> : null}
                  <span role="button" {...rowKeys(() => { if (!full) tap(gi, o, 1); })} aria-label={tr("One more {x}", { x: o.label || o.name })} onClick={e => { e.stopPropagation(); if (!full) tap(gi, o, 1); }}
                    className={cx(RB, n ? "bg-white text-blue-600 dark:bg-gray-950 dark:text-blue-400" : "bg-blue-600 text-white", full && "opacity-40")}>+</span>
                </span>)
                : n ? <span className="absolute bottom-2 end-2 flex size-6 items-center justify-center rounded-full bg-blue-500 text-white"><RiCheckLine className="size-4" aria-hidden="true" /></span>
                : <span className="absolute bottom-2.5 end-2.5 size-5 rounded-full border border-gray-300 dark:border-gray-700" aria-hidden />}
            </button></Card>); })}
      </div>
    </section>); });
  return (
    <Panel area={area} icon={RiRestaurant2Line} title={name} onClose={() => onDone(null)} className="flex flex-col p-0"
      action={<>{onRemove ? <Button variant="secondary" className="shrink-0 gap-2 text-red-600 dark:text-red-500" onClick={onRemove}><RiDeleteBinLine className="size-4" aria-hidden="true" />{tr("Remove item")}</Button> : null}
        <Button className="shrink-0" disabled={same || missing >= 0} onClick={ok}>{(missing >= 0 ? tr("Pick {x}", { x: missName }) : edit ? tr("Save") : tr("Add")) + " · " + money(price() * qty)}</Button></>}>
      {err ? <p className="px-6 pt-3 text-sm text-red-600 dark:text-red-500">{err}</p> : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-6">{groups}</div>
    </Panel>);
}

// an item's variants (sizes…): choose one
export function VariantPicker({ name, setName, list, money, area, onDone }: { name: string; setName?: string; list: { name: string; price: number; id: string; oos?: boolean }[]; money: (n: number) => string; area: Area; onDone: (id: string | null) => void }) {
  return (
    <Panel area={area} title={name} onClose={() => onDone(null)} className="flex flex-col">
      <div className="mx-auto w-full max-w-[620px]">
        <div className="mb-3 flex items-center gap-2"><h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">{setName || tr("Choose a variant")}</h3><Badge variant="neutral">{tr("Choose 1")}</Badge></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {list.map(v => <Card key={v.id} asChild className="flex h-24 flex-col justify-between rounded-md border-gray-200 p-4 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-800 dark:hover:bg-gray-900"><button type="button" disabled={v.oos} onClick={() => onDone(v.id)}>
            <span className="text-sm font-semibold text-gray-900 dark:text-gray-50">{v.name}</span><span className={cx("text-sm font-medium", v.oos ? "text-amber-600 dark:text-amber-500" : "text-blue-600 dark:text-blue-500")}>{v.oos ? tr("Out of stock") : money(v.price)}</span>
          </button></Card>)}
        </div>
      </div>
    </Panel>);
}

// an open-price item (Catalog: pricing "open"): its price typed first, as on the POS
export function PriceAsk({ name, money, area, onDone }: { name: string; money: (n: number) => string; area: Area; onDone: (v: number | null) => void }) {
  const [v, setV] = useState(""), ok = v.trim() !== "" && !isNaN(+v) && +v >= 0;
  return (
    <Panel area={area} title={tr("Price for {x}", { x: name })} onClose={() => onDone(null)} action={<Button disabled={!ok} onClick={() => onDone(+(+v).toFixed(priceDec()))} className="shrink-0 gap-2">{tr("Save")}{ok ? " · " + money(+v) : ""}</Button>}>
      <div className="w-full max-w-xs">
        <Input type="number" inputMode="decimal" min={0} step="any" autoFocus aria-label={tr("Price")} placeholder="0" value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && ok) onDone(+(+v).toFixed(priceDec())); }} />
      </div>
    </Panel>);
}
