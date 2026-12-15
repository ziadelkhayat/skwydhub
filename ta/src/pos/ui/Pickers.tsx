"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The windows the register opens over the sale, from Tremor: modifiers, variants, a number (open price, table…), a cart line's note / discount.
// Same rules as modpick.js: min/max per modifier, free options, repeatable options, a note on the item.
import { RiAddLine, RiCheckLine, RiDeleteBack2Line, RiDeleteBinLine, RiRestaurantLine, RiSubtractLine } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { Input } from "@/components/tremor/Input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/tremor/Popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { modRule, type ComboGroupAt, type ModData, type ModOpt } from "../lib/pos";
import { Keyboard, Panel } from "./Touch";
import { AreaCtx, touchUI } from "./touch-lib";
import { t as tr, tc, nm } from "@/lib/i18n";

// how many to pick (modRule), in the employee's language
const rule = (l: Parameters<typeof modRule>[0]) => { const mn = +(l.min || 0), mx = +(l.max || 0); if (mn && mx && mn === mx) return tr("Choose {n}", { n: mn }); if (mn && mx) return tr("Choose {n} to {m}", { n: mn, m: mx }); if (mn) return tr("Choose at least {n}", { n: mn }); if (mx) return tr("Up to {n}", { n: mx }); return tr("Optional"); };
// a combo group without a name is "Choice" (comboGroups)
const gName = (g: { name: string }) => (g.name === "Choice" ? tr("Choice") : nm(g));

/** a Tremor dialog that answers once */
export function Sheet({ title, onClose, width = 680, children, footer, back }: { title: string; onClose: () => void; width?: number; children: ReactNode; footer?: ReactNode; back?: string }) {
  const area = useContext(AreaCtx);
  // on the register: in the menu's place (a Tremor Drawer, the cart in view), its buttons in the Drawer's footer
  if (area) return (
    <Panel area={area} title={title} onClose={onClose} back={back} className="flex flex-col" action={footer}>
      <div className="mx-auto w-full" style={{ maxWidth: Math.max(width, 420) }}>{children}</div>
    </Panel>);
  return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto" style={{ maxWidth: width }}>
        <DialogHeader><DialogTitle className="truncate">{title}</DialogTitle></DialogHeader>
        <div className="mt-4">{children}</div>
        {footer ? <DialogFooter className="mt-6 items-center gap-2">{footer}</DialogFooter> : null}
      </DialogContent>
    </Dialog>
  );
}

/** the item's note and quantity, fixed at the top of an item window; a tap on the note opens the keyboard under it */
function NoteQtyBar({ note, setNote, qty, setQty, minQty = 1, noQty }: { note: string; setNote: (f: (s: string) => string) => void; qty: number; setQty: (f: (n: number) => number) => void; minQty?: number; noQty?: boolean }) {
  const [kb, setKb] = useState(false);
  return (
    <div className="shrink-0 border-b border-gray-100 px-5 py-3.5 dark:border-gray-800">
      <div className="flex items-center gap-3">
        <Input value={note} inputMode="none" readOnly={false} onFocus={() => setKb(true)} onClick={() => setKb(true)} onChange={e => setNote(() => e.target.value)} placeholder={tr("Note for this item")} aria-label={tr("Item note")} className="flex-1" inputClassName="h-14 min-h-14 rounded-md text-base" />
        {kb ? <Button variant="secondary" className="h-14 rounded-md px-5 text-base" onClick={() => setKb(false)}>{tc("Done", "button")}</Button> : null}
        {noQty ? null : <Stepper n={qty} onLess={() => setQty(q => Math.max(minQty, q - 1))} onMore={() => setQty(q => Math.min(999, q + 1))} lessOff={qty <= minQty} />}
      </div>
      {kb ? <><Keyboard value={note} onKey={k => setNote(m => k === "\b" ? m.slice(0, -1) : k === "\n" ? m : (m + k).slice(0, 200))} /></> : null}
    </div>);
}

/** a − n + stepper from Tremor buttons */
// − and + everywhere (POS and Call Center): big touch boxes in the system's light blue, outlined so they stand out
export const STEP_BTN = "size-12 shrink-0 p-0 text-2xl leading-none";   // on a Tremor secondary Button
export const Stepper = ({ n, onLess, onMore, lessOff }: { n: number; onLess: () => void; onMore: () => void; lessOff?: boolean }) => (
  <div className="flex items-center gap-2">
    <Button type="button" variant="secondary" aria-label={tr("One less")} disabled={lessOff} onClick={onLess} className={STEP_BTN}><RiSubtractLine className="size-6" aria-hidden="true" /></Button>
    <span className="min-w-10 text-center text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{n}</span>
    <Button type="button" variant="secondary" aria-label={tr("One more")} onClick={onMore} className={STEP_BTN}><RiAddLine className="size-6" aria-hidden="true" /></Button>
  </div>);

export type Picked = { options: { id: string; modifierId: string; name: string; price: number }[]; unitPrice: number; mods: string; note: string; qty?: number };
// edit: a cart line being changed (its options start picked, its note filled in, the button says Save)
// area: the options open in the menu's place on the register, big for touch, the cart stays in view
// step: an item picked in a combo (as on the Android POS): no quantity, and the button goes on to the next choice
export function ModPicker({ name, basePrice, data, money, onDone, edit, area, onRemove, step }: { name: string; basePrice: number; data: ModData; money: (n: number) => string; onDone: (r: Picked | null) => void; onRemove?: () => void;
  edit?: { options: { id: string; modifierId?: string }[]; note?: string; qty?: number }; area?: { cartW: string }; step?: boolean }) {
  const links = data.links.map(l => ({ ...l, opts: data.options.filter(o => o.modifierId === l.modifierId) }));
  const [sel, setSel] = useState<Record<string, number>[]>(() => links.map(l => { const m: Record<string, number> = {};
    if (edit) { edit.options.forEach(o => { if (l.opts.some(y => y.id === o.id) && (!o.modifierId || o.modifierId === l.modifierId)) m[o.id] = (m[o.id] || 0) + 1; }); return m; }
    (l.defaults || []).forEach(id => { if (l.opts.some(o => o.id === id)) m[id] = 1; }); return m; }));
  // as on the Android POS: a note for this item and how many, at the bottom of the window (the note is typed on the on-screen keyboard)
  const [note, setNote] = useState(edit?.note || ""), [err, setErr] = useState(""), [qty, setQty] = useState(edit?.qty || 1), [kb, setKb] = useState(false);
  // editing a cart line: Save stays greyed until something changes
  const [start] = useState(() => JSON.stringify({ sel, note: edit?.note || "", qty: edit?.qty || 1 })), same = !!edit && !step && JSON.stringify({ sel, note, qty }) === start;   // a combo's step always goes on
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
    if (bad >= 0) return setErr(`${nm(data.groups[links[bad].modifierId]) || tr("Options")}: ${rule(links[bad]).toLowerCase()}`);
    const chosen: Picked["options"] = []; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(o => { const c = free > 0 ? 0 : o.price; if (free > 0) free--; chosen.push({ id: o.id, modifierId: l.modifierId, name: o.name, price: c }); }); });
    const tally: { name: string; n: number }[] = []; chosen.forEach(o => { const t = tally.find(y => y.name === o.name); if (t) t.n++; else tally.push({ name: o.name, n: 1 }); });
    onDone({ options: chosen, unitPrice: +price().toFixed(3), mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), note: note.trim(), qty });
  };
  // the first required group still short of picks: Add stays greyed and names it
  const missing = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0)), missName = missing >= 0 ? nm(data.groups[links[missing].modifierId]) || tr("Options") : "";
  const RB = "size-10 shrink-0 rounded-full border-0 p-0";   // a round Tremor Button in the tile's stepper
  const okLbl = step ? (price() ? tr("Next") + " · +" + money(price()) : tr("Next")) : (edit ? tr("Save") : tr("Add")) + " · " + money(price() * qty);
  const groups = links.map((l, gi) => { const mx = +(l.max || 0), need = +(l.min || 0), short = cnt(gi) < need, rep = l.multi && mx !== 1;
    return (
    <section key={l.modifierId} className="mb-6">
      <div className="mb-2.5 flex items-center gap-2">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{nm(data.groups[l.modifierId]) || tr("Options")}</h3>
        {/* Required (red) / Optional (grey); a group that takes several shows how many are picked */}
        <Badge variant={need ? "error" : "neutral"}>{need ? tr("Required") : tr("Optional")} · {rule(l).toLowerCase()}</Badge>
        {mx > 1 || (l.multi && !mx) ? <Badge variant="default">{mx ? tr("{n} of {m}", { n: cnt(gi), m: mx }) : tr("{n} picked", { n: cnt(gi) })}</Badge> : null}
        {+(l.free || 0) ? <span className="text-sm text-gray-500 dark:text-gray-400">{tr("{n} free", { n: +(l.free || 0) })}</span> : null}
      </div>
      <div className="grid auto-rows-[112px] grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{/* every option tile the same size */}
        {l.opts.map(o => { const on = o.label || nm(o), n = sel[gi][o.id] || 0, full = !!mx && mx > 1 && cnt(gi) >= mx, dis = o.oos || (full && !n);
          return (
            // the tile is a Card holding its own button (the name and price) and, beside it, the − / + Tremor Buttons (a button can't sit inside another)
            <Card key={o.id} className={cx("relative h-full overflow-hidden rounded-lg p-0 dark:border-gray-800",
              n ? "border-blue-500 dark:border-blue-500"
                : short && !o.oos && "border-red-300 dark:border-red-500/50", dis && "opacity-45")}>
              <Button type="button" variant="ghost" disabled={dis} onClick={() => tap(gi, o)} aria-label={on + (n ? ", " + tr("{n} picked", { n }) : "")}
                className="flex size-full flex-col items-start justify-start gap-0.5 whitespace-normal rounded-lg border-0 px-3.5 py-3 text-start font-normal hover:bg-transparent active:bg-gray-50 dark:hover:bg-transparent dark:active:bg-gray-900">
                <span className="line-clamp-2 text-base font-medium leading-snug text-gray-900 dark:text-gray-50">{on}</span>
                <span className={cx("text-sm", o.oos ? "text-amber-600" : "text-blue-700 dark:text-blue-400")}>{o.oos ? tr("Out of stock") : o.price ? "+" + money(o.price) : tr("Free")}</span>
                {rep ? null : n ? <span className="absolute bottom-2.5 end-2.5 flex size-8 items-center justify-center rounded-full bg-blue-600 text-white"><RiCheckLine className="size-4" aria-hidden="true" /></span>
                  : <span className="absolute bottom-3 end-3 size-6 rounded-full ring-2 ring-inset ring-blue-200 dark:ring-blue-500/40" aria-hidden />}
              </Button>
              {rep ? (
                // several of the same: + alone at 0; bin · 1 · + at one; − · n · + above (bottom right, big for fingers)
                <span className={cx("absolute bottom-2 end-2 flex items-center gap-0.5 rounded-full p-0.5", n ? "bg-blue-600" : "")}>
                  {n ? <Button variant={n === 1 ? "destructive" : "secondary"} disabled={dis} aria-label={tr(n === 1 ? "Remove {x}" : "One less {x}", { x: on })} onClick={() => tap(gi, o, -1)} className={RB}>
                    {n === 1 ? <RiDeleteBinLine className="size-[18px]" aria-hidden="true" /> : <RiSubtractLine className="size-[18px]" aria-hidden="true" />}</Button> : null}
                  {n ? <span className="min-w-7 text-center text-base font-semibold tabular-nums text-white">{n}</span> : null}
                  <Button variant={n ? "secondary" : "primary"} disabled={dis || full} aria-label={tr("One more {x}", { x: on })} onClick={() => tap(gi, o, 1)} className={RB}><RiAddLine className="size-[18px]" aria-hidden="true" /></Button>
                </span>) : null}
            </Card>); })}
      </div>
    </section>); });
  if (area) return (
    // the options open in the menu's place, in the same rounded window as Discount; the cart stays in view
    <Panel area={area} icon={RiRestaurantLine} title={name} onClose={() => onDone(null)} className="flex flex-col p-0"
      action={<>{onRemove ? <Button variant="destructive" className="h-14 shrink-0 gap-2 rounded-md px-5 text-base" onClick={onRemove}><RiDeleteBinLine className="size-5" aria-hidden="true" />{tr("Remove item")}</Button> : null}
        <Button className="h-14 shrink-0 rounded-md px-7 text-base" disabled={same || missing >= 0} onClick={ok}>{missing >= 0 ? tr("Pick {x}", { x: missName }) + (step ? "" : " · " + money(price() * qty)) : okLbl}</Button></>}>
      {err ? <p className="px-5 pt-3 text-sm text-red-600 dark:text-red-500">{err}</p> : null}
      <div className="min-h-0 flex-1 overflow-y-auto p-5">{groups}</div>
      <div className="flex shrink-0 items-center gap-3 border-t border-gray-200 px-5 py-3 dark:border-gray-800">
        <Input inputMode="none" value={note} onFocus={() => setKb(true)} onChange={e => setNote(e.target.value)} placeholder={tr("Note for this item")} aria-label={tr("Item note")} className="flex-1" inputClassName="h-14 text-base" />
        {step ? null : <Stepper n={qty} lessOff={qty <= 1} onLess={() => setQty(q => Math.max(1, q - 1))} onMore={() => setQty(q => Math.min(99, q + 1))} />}
      </div>
      {kb ? <Keyboard value={note} onKey={k => (k === "\n" ? setKb(false) : setNote(v => (k === "\b" ? v.slice(0, -1) : (v + k).slice(0, 200))))} /> : null}
    </Panel>);
  return (
    <Sheet title={name} onClose={() => onDone(null)} footer={<>
      <span className="flex-1 text-sm text-red-600 dark:text-red-500">{err}</span>
      <Button variant="secondary" onClick={() => onDone(null)}>{tr("Cancel")}</Button>
      <Button onClick={ok}>{okLbl}</Button></>}>
      {groups}
      <h3 className="mb-2 font-semibold text-gray-900 dark:text-gray-50">{tr("Item note")}</h3>
      <Textarea value={note} onChange={e => setNote(e.target.value)} placeholder={tr("No onions, extra spicy…")} />
    </Sheet>);
}

/* ---------- a combo's choices (Catalog → Combos), as on the Android POS: each group's items, as many as it picks; a group of one item is included ---------- */
export type ComboPick = { groupId: string; productId: string; name: string; extra: number };
export type ComboPicked = { picks: ComboPick[]; qty: number; note: string };
// more: an item of the combo has modifiers, asked next (the button says Next instead of Add); edit: a cart line being changed (its picks start picked)
export function ComboPicker({ name, basePrice, groups, money, onDone, area, edit, more, onRemove }: { name: string; basePrice: number; groups: ComboGroupAt[]; money: (n: number) => string; onDone: (r: ComboPicked | null) => void; more?: boolean;
  area: { cartW: string }; edit?: { picks: { groupId: string; productId: string }[]; note?: string; qty?: number }; onRemove?: () => void }) {
  // a group with one item in stock and one to pick starts picked; editing a line starts with its picks (ones out of stock now are left out)
  const [sel, setSel] = useState<Record<string, number>[]>(() => groups.map(g => { const m: Record<string, number> = {};
    if (edit) { edit.picks.forEach(k => { if (k.groupId === g.id && g.items.some(i => i.productId === k.productId && !i.oos)) m[k.productId] = (m[k.productId] || 0) + 1; }); return m; }
    const ok = g.items.filter(i => !i.oos); if (ok.length === 1 && g.pick === 1) m[ok[0].productId] = 1; return m; }));
  const [note, setNote] = useState(edit?.note || ""), [qty, setQty] = useState(edit?.qty || 1), [kb, setKb] = useState(false);
  const cnt = (gi: number) => Object.values(sel[gi]).reduce((a, n) => a + n, 0);
  const extra = () => groups.reduce((a, g, gi) => a + g.items.reduce((b, i) => b + (sel[gi][i.productId] || 0) * i.extra, 0), 0);
  const tap = (gi: number, id: string, d = 1) => { const g = groups[gi], n = sel[gi][id] || 0;
    setSel(s => s.map((m, j) => { if (j !== gi) return m;
      if (g.pick === 1) return n ? {} : { [id]: 1 };   // one to pick: tapping another swaps it
      const v = n + d; if (d > 0 && cnt(gi) >= g.pick) return m;
      if (v <= 0) { const { [id]: _, ...rest } = m; return rest; } return { ...m, [id]: v }; })); };
  // the first group still short of picks: the button stays greyed and names it
  const missing = groups.findIndex((g, gi) => cnt(gi) < g.pick);
  const ok = () => { if (missing >= 0) return;
    const picks: ComboPick[] = []; groups.forEach((g, gi) => g.items.forEach(i => { for (let k = 0; k < (sel[gi][i.productId] || 0); k++) picks.push({ groupId: g.id, productId: i.productId, name: i.name, extra: i.extra }); }));
    onDone({ picks, qty, note: note.trim() }); };
  const RB = "size-10 shrink-0 rounded-full border-0 p-0";   // a round Tremor Button in the tile's stepper
  return (
    <Panel area={area} icon={RiRestaurantLine} title={name} sub={tr("Combo · {x}", { x: money(basePrice) })} onClose={() => onDone(null)} className="flex flex-col p-0"
      action={<>{onRemove ? <Button variant="destructive" className="h-14 shrink-0 gap-2 rounded-md px-5 text-base" onClick={onRemove}><RiDeleteBinLine className="size-5" aria-hidden="true" />{tr("Remove item")}</Button> : null}
        <Button className="h-14 shrink-0 rounded-md px-7 text-base" disabled={missing >= 0} onClick={ok}>{missing >= 0 ? tr("Pick {x}", { x: gName(groups[missing]) }) : (more ? tr("Next") : edit ? tr("Save") : tr("Add")) + " · " + money((basePrice + extra()) * qty)}</Button></>}>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {groups.map((g, gi) => { const full = cnt(gi) >= g.pick, rep = g.pick > 1;
          return (
            <section key={g.id} className="mb-6">
              <div className="mb-2.5 flex items-center gap-2">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{gName(g)}</h3>
                <Badge variant={full ? "neutral" : "error"}>{tr("Choose {n}", { n: g.pick })}</Badge>
                {rep ? <Badge variant="default">{tr("{n} of {m}", { n: cnt(gi), m: g.pick })}</Badge> : null}
              </div>
              <div className="grid auto-rows-[112px] grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                {g.items.map(i => { const iN = nm(i), n = sel[gi][i.productId] || 0, dis = i.oos || (rep && full && !n);   // out of stock: shown, not picked
                  return (
                    <Card key={i.productId} className={cx("relative h-full overflow-hidden rounded-lg p-0 dark:border-gray-800", n ? "border-blue-500 dark:border-blue-500" : !full && !i.oos && "border-red-300 dark:border-red-500/50", dis && !n && "opacity-45")}>
                      <Button type="button" variant="ghost" disabled={dis && !n} onClick={() => tap(gi, i.productId)} aria-label={iN + (n ? ", " + tr("{n} picked", { n }) : "")}
                        className="flex size-full flex-col items-start justify-start gap-0.5 whitespace-normal rounded-lg border-0 px-3.5 py-3 text-start font-normal hover:bg-transparent active:bg-gray-50 dark:hover:bg-transparent dark:active:bg-gray-900">
                        <span className="line-clamp-2 text-base font-medium leading-snug text-gray-900 dark:text-gray-50">{iN}</span>
                        <span className={cx("text-sm", i.oos ? "text-amber-600 dark:text-amber-500" : "text-blue-700 dark:text-blue-400")}>{i.oos ? tr("Out of stock") : i.extra ? "+" + money(i.extra) : tr("Included")}</span>
                        {rep ? null : n ? <span className="absolute bottom-2.5 end-2.5 flex size-8 items-center justify-center rounded-full bg-blue-600 text-white"><RiCheckLine className="size-4" aria-hidden="true" /></span>
                          : <span className="absolute bottom-3 end-3 size-6 rounded-full ring-2 ring-inset ring-blue-200 dark:ring-blue-500/40" aria-hidden />}
                      </Button>
                      {rep && !i.oos ? (
                        // picked more than once: + alone at 0; bin · 1 · + at one; − · n · + above
                        <span className={cx("absolute bottom-2 end-2 flex items-center gap-0.5 rounded-full p-0.5", n ? "bg-blue-600" : "")}>
                          {n ? <Button variant={n === 1 ? "destructive" : "secondary"} aria-label={tr(n === 1 ? "Remove {x}" : "One less {x}", { x: iN })} onClick={() => tap(gi, i.productId, -1)} className={RB}>
                            {n === 1 ? <RiDeleteBinLine className="size-[18px]" aria-hidden="true" /> : <RiSubtractLine className="size-[18px]" aria-hidden="true" />}</Button> : null}
                          {n ? <span className="min-w-7 text-center text-base font-semibold tabular-nums text-white">{n}</span> : null}
                          <Button variant={n ? "secondary" : "primary"} disabled={full} aria-label={tr("One more {x}", { x: iN })} onClick={() => tap(gi, i.productId, 1)} className={RB}><RiAddLine className="size-[18px]" aria-hidden="true" /></Button>
                        </span>) : null}
                    </Card>); })}
              </div>
            </section>); })}
      </div>
      <div className="flex shrink-0 items-center gap-3 border-t border-gray-200 px-5 py-3 dark:border-gray-800">
        <Input inputMode="none" value={note} onFocus={() => setKb(true)} onChange={e => setNote(e.target.value)} placeholder={tr("Note for this combo")} aria-label={tr("Combo note")} className="flex-1" inputClassName="h-14 text-base" />
        <Stepper n={qty} lessOff={qty <= 1} onLess={() => setQty(q => Math.max(1, q - 1))} onMore={() => setQty(q => Math.min(99, q + 1))} />
      </div>
      {kb ? <Keyboard value={note} onKey={k => (k === "\n" ? setKb(false) : setNote(v => (k === "\b" ? v.slice(0, -1) : (v + k).slice(0, 200))))} /> : null}
    </Panel>);
}

export function VariantPicker({ name, setName, list, money, onDone }: { name: string; setName?: string; list: { name: string; price: number; id: string; oos?: boolean }[]; money: (n: number) => string; onDone: (id: string | null) => void }) {
  return (
    <Sheet title={name} onClose={() => onDone(null)} width={620}>
      <div className="mb-3 flex items-center gap-2"><h3 className="font-semibold text-gray-900 dark:text-gray-50">{setName || tr("Choose a variant")}</h3><Badge variant="neutral">{tr("Choose 1")}</Badge></div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {list.map(v => <Card key={v.id} asChild className={cx("flex h-28 flex-col justify-between rounded-lg p-5 text-start hover:bg-gray-50 active:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900 dark:active:bg-gray-900", v.oos && "opacity-45")}>
          <button type="button" disabled={v.oos} onClick={() => onDone(v.id)}>
            <span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{nm(v)}</span><span className={cx("text-base font-medium tabular-nums", v.oos ? "text-amber-600 dark:text-amber-500" : "text-blue-600 dark:text-blue-500")}>{v.oos ? tr("Out of stock") : money(v.price)}</span>
          </button></Card>)}
      </div>
    </Sheet>);
}

/** a keypad of Tremor buttons */
export function NumPad({ onKey, dot }: { onKey: (k: string) => void; dot?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", dot ? "." : "c", "0", "b"];
  // finger-sized square keys, Tremor blue with white numbers; the same pad everywhere (POS and Call Center), as wide as its column so it lines up with the buttons under it
  return <div className="mx-auto grid w-full max-w-[min(330px,40dvh)] grid-cols-3 gap-2.5">{/* shrinks with a short screen so the window never scrolls */}{keys.map(k => <Button type="button" key={k} variant={k === "c" || k === "b" ? "ghost" : "primary"} aria-label={k === "c" ? tr("Clear") : k === "b" ? tr("Delete") : k} onClick={() => onKey(k)}
    className={cx("aspect-square h-auto w-full rounded-lg p-0 text-2xl font-semibold", (k === "c" || k === "b") && "text-gray-700 dark:text-gray-300")}>
    {k === "b" ? <RiDeleteBack2Line className="size-7" aria-hidden="true" /> : k === "c" ? <span className="text-base font-medium">{tr("Clear")}</span> : k}</Button>)}</div>;
}

// a number box with its keypad in a bubble just under it (not a keypad fixed on the screen):
// the bubble opens with the box, a tap on the box opens it again, a tap anywhere else closes it
export function PadBubble({ children, onKey, dot, className, footer }: { children: ReactNode; onKey: (k: string) => void; dot?: boolean; className?: string; footer?: ReactNode }) {
  const keyRef = useRef(onKey); keyRef.current = onKey;
  const touch = touchUI();
  // Call Center (a computer): no keypad; digits, ".", Backspace and Delete typed on the keyboard go into the box
  useEffect(() => { if (touch) return;
    const h = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (t?.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "." || e.key === "," ? (dot ? "." : "") : e.key === "Backspace" ? "b" : e.key === "Delete" || e.key === "Escape" ? "c" : "";
      if (k) { e.preventDefault(); keyRef.current(k); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [touch, dot]);
  if (!touch) return <div data-keys className={className}>{children}{footer ? <div className="mt-2.5">{footer}</div> : null}</div>;
  // the tablet: the keypad fixed right under the box, always shown (no bubble)
  return (
    <div className={cx("w-full max-w-[min(330px,40dvh)] space-y-3", className)}>
      {children}<NumPad onKey={onKey} dot={dot} />{footer ? <div>{footer}</div> : null}
    </div>);
}

// an open discount's or charge's value: a Tremor Popover at the tile that was tapped (its box, the keypad, Cancel / Add).
// grid: the tiles' grid (each tile in a wrapper with data-tile={id})
export function TileAsk({ grid, id, children, onKey, dot, footer, onClose, onEnter }: { grid: RefObject<HTMLDivElement | null>; id: string; children: ReactNode; onKey: (k: string) => void; dot?: boolean; footer?: ReactNode; onClose: () => void; onEnter?: () => void }) {
  const [tile, setTile] = useState<HTMLElement | null>(null), keyRef = useRef(onKey), enterRef = useRef(onEnter), touch = touchUI();
  useLayoutEffect(() => { keyRef.current = onKey; enterRef.current = onEnter; });
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the tapped tile is found on the page once it is drawn
  useLayoutEffect(() => { setTile(grid.current?.querySelector<HTMLElement>(`[data-tile="${id}"]`) ?? null); }, [id, grid]);
  // Enter adds (Escape closes: the Popover does it)
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); enterRef.current?.(); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);
  // typed on a computer's keyboard
  useEffect(() => { if (touch) return;
    const h = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (t?.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "." || e.key === "," ? (dot ? "." : "") : e.key === "Backspace" ? "b" : e.key === "Delete" ? "c" : ""; if (k) { e.preventDefault(); keyRef.current(k); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [touch, dot]);
  if (!tile) return null;
  // a Tremor Popover at the tile (under it, or above when there's no room); a tap outside closes it, a tap on another tile switches to that one
  return (
    <Popover open onOpenChange={o => { if (!o) onClose(); }}>
      <PopoverAnchor virtualRef={{ current: tile }} />
      <PopoverContent data-keys aria-label={(tile.innerText || "").split("\n")[0].trim() || tr("Amount")} side={document.documentElement.dir === "rtl" ? "left" : "right"} align="start" collisionPadding={8} className="z-50 w-72 space-y-2.5 p-3"
        onOpenAutoFocus={e => e.preventDefault()} onCloseAutoFocus={e => e.preventDefault()}
        onPointerDownOutside={e => { if ((e.target as Element | null)?.closest?.("[data-tile]")) e.preventDefault(); }}>
        {children}{touch ? <NumPad onKey={onKey} dot={dot} /> : null}{footer}
      </PopoverContent>
    </Popover>);
}

// a number typed on the pad: open price, table, guests, opening cash…
export function NumberAsk({ title, initial = "", money, onDone, back }: { title: string; initial?: string; money?: (n: number) => string; onDone: (v: number | null) => void; back?: string }) {
  const [v, setV] = useState(initial);
  const key = (k: string) => setV(s => k === "c" ? "" : k === "b" ? s.slice(0, -1) : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 9 ? s : s === "0" ? k : s + k);
  const area = useContext(AreaCtx), ok = v !== "" && !isNaN(+v);
  // on the register: the Discount window's layout (the number and the keypad on the left), Save at the top right
  if (area) return (
    <Panel area={area} title={title} onClose={() => onDone(null)} back={back} action={<Button disabled={!ok} onClick={() => onDone(+v)} className="h-12 shrink-0 gap-2 px-6 text-base">{tr("Save")}</Button>}>
      <div className="w-[330px] space-y-2.5">
        <PadBubble onKey={key} dot={!!money}><div className="flex h-20 items-center justify-end rounded-lg border-2 border-blue-600 px-5 text-4xl font-semibold tabular-nums text-gray-900 dark:border-blue-500 dark:text-gray-50">{v === "" ? (money ? money(0) : "0") : money && !v.endsWith(".") ? money(+v) : v}</div></PadBubble>
      </div>
    </Panel>);
  return (
    <Sheet title={title} back={back} onClose={() => onDone(null)} width={380} footer={<>
      <Button variant="secondary" className="flex-1" onClick={() => onDone(null)}>{tr("Cancel")}</Button>
      <Button className="flex-1" disabled={v === "" || isNaN(+v)} onClick={() => onDone(+v)}>{tr("OK")}</Button></>}>
      <PadBubble onKey={key} dot={!!money}><div className="mb-4 flex h-20 items-center justify-center rounded-lg border-2 border-blue-500 text-4xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v === "" ? " " : money && !v.endsWith(".") ? money(+v) : v}</div></PadBubble>
    </Sheet>);
}

// a cart line's note (printed on the kitchen ticket) and its discount, as a % (follows the quantity) or an amount
// area: the cart's place on the register: the cart column turns into this line's editor; part: "note" or "disc" only
export type LineEdit = { note: string; disc?: number; discPct?: number; qty?: number; remove?: boolean };
export function LineExtras({ name, unit, qty, note, disc, discPct, money, dec = 2, canPct, canAmt, onDone, area, minQty = 0, part, noDisc }: { name: string; unit: number; qty: number; note?: string; disc?: number; discPct?: number; money: (n: number) => string; dec?: number; canPct: boolean; canAmt: boolean;
  onDone: (r: LineEdit | null) => void; area?: { cartW: string }; minQty?: number; part?: "note" | "disc"; noDisc?: boolean }) {
  const [n, setN] = useState(note || ""), [kind, setKind] = useState<"pct" | "amt">(disc && !discPct && canAmt ? "amt" : canPct ? "pct" : "amt"), [v, setV] = useState(discPct ? String(discPct) : disc ? String(disc) : "");
  const [q, setQ] = useState(qty);
  const full = unit * (area ? q : qty), x = Math.max(0, +v.replace(",", ".") || 0), d = kind === "pct" ? full * Math.min(100, x) / 100 : Math.min(x, full), allowed = kind === "pct" ? canPct : canAmt;
  // the note alone (noDisc, part "note"): only the note (and quantity) come back, so the line's discount stays as it is; disc 0 = the discount taken off
  const withDisc = !noDisc && part !== "note";
  const save = () => { if (withDisc && x > 0 && !allowed) return; const base: LineEdit = { note: n.trim(), ...(area && q !== qty ? { qty: q } : {}) };
    onDone(!withDisc ? base : x > 0 ? (kind === "pct" ? { ...base, discPct: Math.min(100, x), disc: +d.toFixed(dec) } : { ...base, disc: +d.toFixed(dec) }) : { ...base, disc: 0 }); };
  const key = (k: string) => setV(s => k === "b" ? s.slice(0, -1) : k === "c" ? "" : k === "." ? (s.includes(".") ? s : (s || "0") + ".") : s.length > 7 ? s : s === "0" ? k : s + k);
  const discount = !canPct && !canAmt ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Your role doesn't allow discounts.")}</p> : <>
    <Tabs value={kind} onValueChange={k => { setKind(k as any); setV(""); }}>
      <TabsList variant="solid" className="w-full">{canPct && <TabsTrigger value="pct" className="flex-1">%</TabsTrigger>}{canAmt && <TabsTrigger value="amt" className="flex-1">{tr("Amount")}</TabsTrigger>}</TabsList></Tabs>
    <PadBubble key={kind} onKey={key} dot={kind === "amt"}><div className="flex h-12 items-center justify-between rounded-md border border-gray-300 px-3 dark:border-gray-800"><span className="text-sm text-gray-500 dark:text-gray-400">{tr("Item discount")}</span><span className="text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v || "0"}{kind === "pct" ? " %" : ""}</span></div></PadBubble></>;
  if (area) return (
    // in the menu's place like Discount: the quantity, the item's note on the keyboard, and Remove
    <Panel area={area} icon={RiRestaurantLine} title={name} onClose={() => onDone(null)} className="flex flex-col p-0"
      action={<>{!part && !minQty ? <Button variant="destructive" className="h-14 shrink-0 gap-2 rounded-md px-5 text-base" onClick={() => onDone({ note: n.trim(), remove: true })}><RiDeleteBinLine className="size-5" aria-hidden="true" />{tr("Remove item")}</Button> : null}
        <Button className="h-14 shrink-0 rounded-md px-7 text-base" disabled={q === qty && n.trim() === (note || "").trim() && (noDisc || part === "note" || (+v || 0) === (discPct || disc || 0))} onClick={save}>{tr("Save")} · {money(full - d)}</Button></>}>
      {part !== "disc" ? <NoteQtyBar note={n} setNote={f => setN(f)} qty={q} setQty={f => setQ(f)} minQty={Math.max(1, minQty)} noQty /> : null}
      {part === "note" || noDisc ? null : <div className="space-y-3 p-5">{discount}</div>}
    </Panel>);
  return (
    <Sheet title={qty + " × " + name} onClose={() => onDone(null)} footer={<><Button variant="secondary" onClick={() => onDone(null)}>{tr("Cancel")}</Button><Button onClick={save}>{tr("Save")}</Button></>}>
      <div className="space-y-3">
        <h3 className="font-semibold text-gray-900 dark:text-gray-50">{tr("Item note")}</h3>
        <Textarea value={n} onChange={e => setN(e.target.value)} placeholder={tr("No onions, extra spicy…")} aria-label={tr("Item note")} />
        <h3 className="pt-2 font-semibold text-gray-900 dark:text-gray-50">{tr("Item discount")}</h3>
        {discount}
        <p className="text-sm text-gray-500 dark:text-gray-400">{d > 0 ? `${money(full)} − ${money(d)} = ${money(full - d)}` : tr("Line total {x}", { x: money(full) })}</p>
      </div>
    </Sheet>);
}
