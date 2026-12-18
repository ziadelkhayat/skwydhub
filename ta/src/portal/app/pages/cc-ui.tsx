// The call center order screen's windows, drawn with the Tremor Dashboard template's parts: an item's options and variants,
// an open price, yes/no, a reason, notes, tags, charges, the order's and the items' discounts, and the customer's past orders.
// They follow the same rules as the previous screen's windows (skwyd/pages/cc/*): min / max / free picks per modifier, repeatable
// options, saved discounts that can't be combined, open discounts and charges asking their value, coupons checked on the server.
import { useState } from "react";
import { RiCheckLine, RiCoupon3Line, RiDeleteBinLine, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line } from "@remixicon/react";
import { priceDec } from "@/lib/util";
import { chName, srcName } from "@/lib/channel";
import { modRule } from "@/pos/lib/pos";
import { alone, couponSet, orderTags, setIdOf, soloAdd, soloBlocked, type CouponCheck } from "@/pos/ui/pops-lib";
import { HG } from "@/pos/ui/customer-lib";
import type { LineDisc } from "@/pos/lib/pos";
import type { DiscKept } from "@/skwyd/pages/cc/cc-windows";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { RadioCardGroup, RadioCardGroupIndicator, RadioCardItem } from "@/portal/dashboard/src/components/RadioCard";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { cx } from "@/portal/dashboard/src/lib/utils";
import type { Opt, PickIn, PickOut } from "../cc-lib";

const money2 = (n: number) => +(+n || 0).toFixed(priceDec());
const same = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

/** a picked tile: a Card button with a check when on */
function Tile({ on, disabled, onClick, title, sub, err, children }: { on: boolean; disabled?: boolean; onClick: () => void; title: React.ReactNode; sub?: React.ReactNode; err?: boolean; children?: React.ReactNode }) {
  return (
    <Card asChild className={cx("relative flex min-h-[76px] flex-col items-start justify-start gap-0.5 p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
      on ? "border-blue-500 ring-1 ring-blue-500 dark:border-blue-500 dark:ring-blue-500" : cx("hover:bg-gray-50 dark:hover:bg-gray-900", err && "border-red-300 dark:border-red-500/50"))}>
      <button type="button" disabled={disabled} onClick={onClick} aria-pressed={on}>
        <span className="line-clamp-2 pr-6 text-sm font-medium text-gray-900 dark:text-gray-50">{title}</span>
        {sub != null && <span className="text-xs text-gray-500">{sub}</span>}
        {on && !children ? <span className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-blue-500 text-white"><RiCheckLine className="size-3.5" aria-hidden="true" /></span> : null}
        {children}
      </button>
    </Card>);
}

/* ---------------- an item's options ---------------- */
export function ModsDialog({ o, onDone }: { o: PickIn; onDone: (r: PickOut | null) => void }) {
  const opts: Opt[] = (o.options || []).map(x => ({ ...x, oos: !!x.oos }));
  const links = (o.links || []).filter(l => opts.some(x => x.modifierId === l.modifierId)).map(l => ({ ...l, opts: opts.filter(x => x.modifierId === l.modifierId) }));
  const edit = o.edit;
  const [sel, setSel] = useState<Record<string, number>[]>(() => links.map(l => { const m: Record<string, number> = {};
    if (edit) { edit.initial.forEach(x => { if (l.opts.some(y => y.id === x.id) && (!x.modifierId || x.modifierId === l.modifierId)) m[x.id] = (m[x.id] || 0) + 1; }); return m; }
    (l.defaults || []).forEach(id => { if (l.opts.some(x => x.id === id)) m[id] = 1; }); return m; }));
  const [note, setNote] = useState(edit?.note || ""), [qty, setQty] = useState(edit?.qty || 1);
  const [start] = useState(() => JSON.stringify({ sel, note: edit?.note || "", qty: edit?.qty || 1 })), unchanged = !!edit && JSON.stringify({ sel, note, qty }) === start;
  const cnt = (gi: number) => Object.values(sel[gi]).reduce((a, n) => a + n, 0);
  const units = (gi: number) => links[gi].opts.flatMap(x => Array(sel[gi][x.id] || 0).fill(x) as Opt[]);
  const price = () => { let t = o.basePrice; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(x => { if (free > 0) free--; else t += x.price; }); }); return t; };
  const tap = (gi: number, x: Opt, d = 1) => {
    const l = links[gi], mx = +(l.max || 0), n = sel[gi][x.id] || 0;
    setSel(s => s.map((m, j) => {
      if (j !== gi) return m;
      if (mx === 1) return n ? {} : { [x.id]: 1 };
      if (!l.multi) { if (n) { const { [x.id]: _, ...rest } = m; return rest; } return mx && cnt(gi) >= mx ? m : { ...m, [x.id]: 1 }; }
      const v = n + d; if (d > 0 && mx && cnt(gi) >= mx) return m;
      if (v <= 0) { const { [x.id]: _, ...rest } = m; return rest; } return { ...m, [x.id]: v };
    }));
  };
  const missing = links.findIndex((l, gi) => cnt(gi) < +(l.min || 0)), missName = missing >= 0 ? o.groups[links[missing].modifierId]?.name || "Options" : "";
  const ok = () => {
    if (missing >= 0) return;
    const chosen: PickOut["options"] = []; links.forEach((l, gi) => { let free = +(l.free || 0); units(gi).forEach(x => { const c = free > 0 ? 0 : x.price; if (free > 0) free--; chosen.push({ id: x.id, modifierId: l.modifierId, name: x.name, price: c }); }); });
    const tally: { name: string; n: number }[] = []; chosen.forEach(x => { const t = tally.find(y => y.name === x.name); if (t) t.n++; else tally.push({ name: x.name, n: 1 }); });
    onDone({ options: chosen, unitPrice: money2(price()), mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), note: note.trim(), qty,
      ...(edit ? { disc: edit.disc ? { kind: edit.disc.kind, v: +edit.disc.v || 0 } : { kind: "pct" as const, v: 0 } } : {}) });
  };
  return (
    <Dialog open onOpenChange={v => !v && onDone(null)}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
        <DialogHeader><DialogTitle>{o.name}</DialogTitle><DialogDescription className="mt-1 text-sm">{links.length ? "Pick the options, then add it to the order." : "Add a note for the kitchen if needed."}</DialogDescription></DialogHeader>
        <div className="-mx-6 mt-4 min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-2">
          {links.map((l, gi) => { const mx = +(l.max || 0), need = +(l.min || 0), short = cnt(gi) < need, rep = l.multi && mx !== 1;
            return (
              <section key={l.modifierId}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">{o.groups[l.modifierId]?.name || "Options"}</h3>
                  <Badge variant={need ? (short ? "error" : "success") : "neutral"}>{need ? "Required" : "Optional"} · {modRule(l).toLowerCase()}</Badge>
                  {mx > 1 || (l.multi && !mx) ? <Badge variant="default">{mx ? `${cnt(gi)} of ${mx}` : `${cnt(gi)} picked`}</Badge> : null}
                  {+(l.free || 0) ? <span className="text-xs text-gray-500">{+(l.free || 0)} free</span> : null}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {l.opts.map(x => { const n = sel[gi][x.id] || 0, full = !!mx && mx > 1 && cnt(gi) >= mx;
                    return (
                      <Tile key={x.id} on={n > 0} disabled={x.oos || (full && !n)} err={short && !x.oos} onClick={() => tap(gi, x)} title={x.label || x.name}
                        sub={x.oos ? <span className="text-amber-600 dark:text-amber-500">Out of stock</span> : <span className="text-blue-600 dark:text-blue-500">{x.price ? "+" + o.money(x.price) : "Free"}</span>}>
                        {rep && n > 0 ? <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-blue-500 p-0.5 text-white">
                          <span role="button" tabIndex={0} aria-label={"One less " + x.name} onClick={e => { e.stopPropagation(); tap(gi, x, -1); }} onKeyDown={e => { if (e.key === "Enter") { e.stopPropagation(); tap(gi, x, -1); } }}
                            className="flex size-6 items-center justify-center rounded-full bg-white text-sm font-semibold text-blue-600 dark:bg-gray-950">{n === 1 ? <RiDeleteBinLine className="size-3.5" aria-hidden="true" /> : "−"}</span>
                          <span className="min-w-5 text-center text-xs font-semibold tabular-nums">{n}</span>
                          <span role="button" tabIndex={0} aria-label={"One more " + x.name} onClick={e => { e.stopPropagation(); if (!full) tap(gi, x, 1); }} onKeyDown={e => { if (e.key === "Enter") { e.stopPropagation(); if (!full) tap(gi, x, 1); } }}
                            className={cx("flex size-6 items-center justify-center rounded-full bg-white text-sm font-semibold text-blue-600 dark:bg-gray-950", full && "opacity-40")}>+</span>
                        </span> : n > 0 ? <span className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-blue-500 text-white"><RiCheckLine className="size-3.5" aria-hidden="true" /></span> : null}
                      </Tile>); })}
                </div>
              </section>); })}
          {(o.askNote || edit) && <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
            <div className="space-y-2"><Label htmlFor="cc-item-note">Note for the kitchen</Label><Input id="cc-item-note" value={note} placeholder="e.g. no onions" onChange={e => setNote(e.target.value)} /></div>
            <div className="space-y-2"><span className="block text-sm font-medium text-gray-900 dark:text-gray-50">Quantity</span>
              <div className="flex items-center gap-2"><Button variant="secondary" className="size-9 p-0" aria-label="Less" disabled={qty <= 1} onClick={() => setQty(q => Math.max(1, q - 1))}>−</Button>
                <span className="min-w-8 text-center font-semibold tabular-nums text-gray-900 dark:text-gray-50">{qty}</span>
                <Button variant="secondary" className="size-9 p-0" aria-label="More" onClick={() => setQty(q => q + 1)}>+</Button></div></div>
          </div>}
        </div>
        <DialogFooter className="mt-4 sm:justify-between">
          <div>{edit && <Button variant="destructive" onClick={() => onDone({ options: [], unitPrice: 0, mods: "", remove: true })}>Remove item</Button>}</div>
          <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose>
            <Button disabled={unchanged || missing >= 0} onClick={ok}>{missing >= 0 ? `Pick ${missName}` : `${edit ? "Save" : "Add"} · ${o.money(price() * qty)}`}</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>);
}

/* ---------------- variants, an open price, yes / no ---------------- */
export function VariantDialog({ name, setName, list, money, onDone }: { name: string; setName: string; list: { name: string; price: number; id: string; oos?: boolean }[]; money: (n: number) => string; onDone: (id: string | null) => void }) {
  return (
    <Dialog open onOpenChange={v => !v && onDone(null)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{name}</DialogTitle><DialogDescription className="mt-1 text-sm">{setName}: choose one.</DialogDescription></DialogHeader>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{list.map(v => (
          <Tile key={v.id} on={false} disabled={v.oos} onClick={() => onDone(v.id)} title={v.name} sub={v.oos ? <span className="text-amber-600 dark:text-amber-500">Out of stock</span> : <span className="text-blue-600 dark:text-blue-500">{money(v.price)}</span>} />))}</div>
        <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose></DialogFooter>
      </DialogContent>
    </Dialog>);
}

export function PriceDialog({ name, money, onDone }: { name: string; money: (n: number) => string; onDone: (v: number | null) => void }) {
  const [v, setV] = useState(""), ok = v.trim() !== "" && !isNaN(+v) && +v >= 0;
  return (
    <Dialog open onOpenChange={x => !x && onDone(null)}>
      <DialogContent className="sm:max-w-sm">
        <form noValidate onSubmit={e => { e.preventDefault(); if (ok) onDone(money2(+v)); }}>
          <DialogHeader><DialogTitle>Price for {name}</DialogTitle><DialogDescription className="mt-1 text-sm">This item has an open price: type what it costs on this order.</DialogDescription></DialogHeader>
          <Input className="mt-4" type="number" inputMode="decimal" min={0} step="any" autoFocus aria-label="Price" placeholder="0" value={v} onChange={e => setV(e.target.value)} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" disabled={!ok}>Save{ok ? " · " + money(+v) : ""}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

export function ConfirmDialog({ text, ok, danger, onDone }: { text: string; ok: string; danger?: boolean; onDone: (v: boolean) => void }) {
  return (
    <Dialog open onOpenChange={v => !v && onDone(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{text}</DialogTitle></DialogHeader>
        <DialogFooter className="mt-6"><Button variant="secondary" onClick={() => onDone(false)}>Cancel</Button><Button variant={danger ? "destructive" : "primary"} onClick={() => onDone(true)}>{ok}</Button></DialogFooter>
      </DialogContent>
    </Dialog>);
}

/** a reason picked from the list (Manage → Reasons), or written */
export function ReasonDialog({ title, ok, reasons, onClose, onGo }: { title: string; ok: string; reasons: string[]; onClose: () => void; onGo: (why: string) => void }) {
  const [r, setR] = useState(""), [other, setOther] = useState(""), why = r === "_other" ? other.trim() : r;
  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="mt-1 text-sm">Pick the reason. The store sees it.</DialogDescription></DialogHeader>
        <RadioCardGroup value={r} onValueChange={setR} className="mt-4 grid-cols-1 sm:grid-cols-2" aria-label={title}>
          {[...reasons, "_other"].map(z => <RadioCardItem key={z} value={z} className="flex items-center gap-3 py-3"><RadioCardGroupIndicator /><span className="text-sm font-medium">{z === "_other" ? "Other…" : z}</span></RadioCardItem>)}
        </RadioCardGroup>
        {r === "_other" && <Input className="mt-3" autoFocus placeholder="Type the reason" value={other} onChange={e => setOther(e.target.value)} />}
        <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Back</Button></DialogClose><Button variant="destructive" disabled={!why} onClick={() => onGo(why)}>{ok}</Button></DialogFooter>
      </DialogContent>
    </Dialog>);
}

/* ---------------- drawers: notes, tags, charges ---------------- */
function Side({ title, desc, onClose, foot, children }: { title: string; desc?: string; onClose: () => void; foot: React.ReactNode; children: React.ReactNode }) {
  return (
    <Drawer open onOpenChange={v => !v && onClose()}>
      <DrawerContent className="sm:max-w-lg">
        <DrawerHeader><DrawerTitle>{title}</DrawerTitle>{desc && <DrawerDescription className="mt-1 text-sm">{desc}</DrawerDescription>}</DrawerHeader>
        <DrawerBody className="-mx-6 space-y-4 overflow-y-auto px-6">{children}</DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">{foot}</DrawerFooter>
      </DrawerContent>
    </Drawer>);
}

export function NotesDrawer({ init, onDone }: { init: { kitchen: string; receipt: string }; onDone: (v: { kitchen: string; receipt: string } | null) => void }) {
  const [n, setN] = useState(init), unchanged = n.kitchen.trim() === (init.kitchen || "").trim() && n.receipt.trim() === (init.receipt || "").trim();
  return (
    <Side title="Notes" desc="The kitchen note prints on the kitchen ticket, the receipt note on the customer's receipt." onClose={() => onDone(null)}
      foot={<><DrawerClose asChild><Button variant="secondary">Cancel</Button></DrawerClose><Button disabled={unchanged} onClick={() => onDone({ kitchen: n.kitchen.trim(), receipt: n.receipt.trim() })}>Save</Button></>}>
      <div className="space-y-2"><Label htmlFor="cc-kn">Kitchen note</Label><Textarea id="cc-kn" rows={4} autoFocus value={n.kitchen} placeholder="e.g. allergy: peanuts" onChange={e => setN(m => ({ ...m, kitchen: e.target.value }))} /></div>
      <div className="space-y-2"><Label htmlFor="cc-rn">Receipt note</Label><Textarea id="cc-rn" rows={4} value={n.receipt} placeholder="e.g. happy birthday!" onChange={e => setN(m => ({ ...m, receipt: e.target.value }))} /></div>
    </Side>);
}

export function TagsDrawer({ settings, init, onDone }: { settings: any[]; init: string[]; onDone: (ids: string[] | null) => void }) {
  const l = orderTags({ settings } as any), [sel, setSel] = useState<string[]>(init);
  return (
    <Side title="Tags" desc="Order tags (Manage → Tags). Tags are saved without the store's approval." onClose={() => onDone(null)}
      foot={<><DrawerClose asChild><Button variant="secondary">Cancel</Button></DrawerClose><Button disabled={same(sel, init)} onClick={() => onDone(sel)}>Save</Button></>}>
      {!l.length ? <p className="text-sm text-gray-500">No order tags yet. Add them under Settings → Tags.</p> :
        <div className="space-y-1">{l.map(t => <Label key={t.id} className="flex cursor-pointer items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900">
          <Checkbox checked={sel.includes(t.id)} onCheckedChange={c => setSel(v => c === true ? [...v, t.id] : v.filter(y => y !== t.id))} />
          <RiPriceTag3Line className="size-4 text-gray-500" aria-hidden="true" style={t.color ? { color: t.color } : undefined} /><span className="text-sm font-medium">{t.name}</span></Label>)}</div>}
    </Side>);
}

export function ChargesDrawer({ list, money, picked, open, onDone }: { list: any[]; money: (n: number) => string; picked: string[]; open: Record<string, number>; onDone: (v: { picked: string[]; open: Record<string, number> } | null) => void }) {
  const [p, setP] = useState(picked), [o, setO] = useState<Record<string, number>>(open);
  const unchanged = same(p, picked) && JSON.stringify(o) === JSON.stringify(open), bad = list.some(c => c.type === "open" && p.includes(c.id) && !(+o[c.id] > 0));
  return (
    <Side title="Charges" desc="Fees for this order. An open charge takes its amount." onClose={() => onDone(null)}
      foot={<><DrawerClose asChild><Button variant="secondary">Cancel</Button></DrawerClose><Button disabled={unchanged || bad} onClick={() => onDone({ picked: p, open: o })}>Apply</Button></>}>
      {!list.length ? <p className="text-sm text-gray-500">No charges for this order type. Add them under Settings → Charges.</p> :
        <div className="space-y-2">{list.map(c => { const on = p.includes(c.id); return (
          <div key={c.id} className={cx("rounded-md border px-3 py-2.5", on ? "border-blue-500 dark:border-blue-500" : "border-gray-200 dark:border-gray-800")}>
            <Label className="flex cursor-pointer items-center gap-3"><Checkbox checked={on} onCheckedChange={x => setP(l => x === true ? [...l, c.id] : l.filter(y => y !== c.id))} />
              <RiMoneyDollarCircleLine className="size-4 text-gray-500" aria-hidden="true" /><span className="flex-1 text-sm font-medium">{c.name}</span>
              <span className="text-sm tabular-nums text-gray-500">{c.type === "percent" ? c.value + "%" : c.type === "open" ? "Open" : money(+c.value || 0)}</span></Label>
            {on && c.type === "open" && <Input className="mt-2" type="number" min={0} step="any" inputMode="decimal" placeholder="Amount" aria-label={c.name + " amount"} value={o[c.id] ?? ""} onChange={e => setO(m => ({ ...m, [c.id]: +e.target.value }))} />}
          </div>); })}</div>}
    </Side>);
}

/* ---------------- discounts ---------------- */
const dIcon = (x: any) => x.coupon ? RiCoupon3Line : x.type !== "fixed" ? RiPercentLine : RiMoneyDollarCircleLine;
function CouponBox({ kind, check, onOk }: { kind: "order" | "product"; check: CouponCheck; onOk: (set: any) => void }) {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { if (!code || busy) return; setBusy(true); setErr("");
    try { const r = await check(code);
      if (!r.ok || !r.coupon || !r.discount) return setErr(r.msg || "This coupon can't be used");
      if ((r.coupon.type === "product") !== (kind === "product")) return setErr(kind === "product" ? "This is a coupon for the whole order: use it from the order's Discount" : "This is a coupon for items: open an item in the cart, then Discount");
      onOk(couponSet(r.discount, r.coupon)); setCode(""); }
    catch { setErr("Couldn't check the coupon. Try again."); } finally { setBusy(false); } };
  return (
    <div className="rounded-md border border-dashed border-gray-300 p-3 dark:border-gray-700">
      <Label htmlFor={"cpn-" + kind} className="flex items-center gap-2"><RiCoupon3Line className="size-4 text-gray-500" aria-hidden="true" />Coupon code</Label>
      <div className="mt-2 flex gap-2"><Input id={"cpn-" + kind} placeholder="e.g. WELCOME10" value={code} hasError={!!err} onChange={e => { setCode(e.target.value.replace(/[^0-9a-z]/gi, "").toUpperCase()); setErr(""); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void go(); } }} />
        <Button variant="secondary" disabled={!code} isLoading={busy} onClick={() => { void go(); }}>Check</Button></div>
      {err && <p className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
    </div>);
}

/** the discounts listed as rows: tap to pick, an open one asks its value first */
function DiscList({ sets, picked, offOf, cap, money, sym, onPick, onDrop }: { sets: any[]; picked: { set: any; value: number }[]; offOf: (d: any) => string; cap: number; money: (n: number) => string; sym: string;
  onPick: (set: any, value: number) => void; onDrop: (id: string) => void }) {
  const [ask, setAsk] = useState<any>(null), [v, setV] = useState("");
  const pct = !!ask && ask.type !== "fixed", vOk = +v > 0 && (pct ? +v <= 100 : +v <= cap + 1e-9);
  return (
    <div className="space-y-2">{sets.map(x => { const z = picked.find(y => y.set.id === x.id), why = offOf(x), isP = x.type !== "fixed", Ic = dIcon(x), blocked = soloBlocked(picked, x.id) && !z;
      return (
        <div key={x.id} className={cx("rounded-md border", z ? "border-blue-500 dark:border-blue-500" : "border-gray-200 dark:border-gray-800", (why || blocked) && !z && "opacity-60")}>
          <button type="button" disabled={(!!why || blocked) && !z} onClick={() => { if (z) { onDrop(x.id); setAsk(null); } else if (x.open) { setAsk(x); setV(""); } else { setAsk(null); onPick(x, +x.amount || 0); } }}
            className="flex w-full items-center gap-3 px-3 py-2.5 text-left disabled:cursor-not-allowed">
            <Checkbox checked={!!z} tabIndex={-1} aria-hidden="true" className="pointer-events-none" /><Ic className="size-4 text-gray-500" aria-hidden="true" />
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-50">{x.name}</span>{why && !z ? <span className="block text-xs text-amber-600 dark:text-amber-500">{why}</span> : blocked ? <span className="block text-xs text-gray-500">Can't be combined with the one picked</span> : null}</span>
            <span className="text-sm tabular-nums text-gray-500">{x.open ? (z ? (isP ? z.value + "%" : money(z.value)) : isP ? "Open %" : "Open amount") : isP ? (+x.amount || 0) + "%" : money(+x.amount || 0)}</span>
          </button>
          {ask?.id === x.id && <form noValidate className="flex gap-2 border-t border-gray-200 p-3 dark:border-gray-800" onSubmit={e => { e.preventDefault(); if (vOk) { onPick(ask, +v); setAsk(null); } }}>
            <Input autoFocus type="number" min={0} step="any" inputMode="decimal" placeholder={pct ? "%" : sym} aria-label={x.name + (pct ? " percent" : " amount")} value={v} onChange={e => setV(e.target.value)} hasError={+v > 0 && !vOk} />
            <Button type="submit" disabled={!vOk}>Add</Button></form>}
          {ask?.id === x.id && +v > 0 && !vOk && <p className="px-3 pb-2 text-xs text-red-600 dark:text-red-500">{pct ? "Up to 100%" : "Not more than " + money(cap)}</p>}
        </div>); })}</div>);
}

/** Discount on the whole order: saved discounts (several add up), coupons */
export function OrderDiscDrawer({ sets: all, every, initList, sub, money, sym, saveOf, offOf, coupon, onDone }: { sets: any[]; every: any[]; initList: DiscKept[]; sub: number; money: (n: number) => string; sym: string;
  saveOf: (set: any, t: "pct" | "amt", v: number) => number; offOf: (set: any) => string; coupon?: CouponCheck; onDone: (list: { set: any; value: number }[] | null | undefined) => void }) {
  const [start] = useState(() => initList.map(z => { const d = z.coupon ? every.find(y => y.id === z.id) : all.find(y => y.id === z.id);
    return { set: d && z.coupon ? couponSet(d, { ...z.coupon, name: z.name }) : d, value: +(z.val || 0) }; }).filter(z => z.set) as { set: any; value: number }[]);
  const [picked, setPicked] = useState(start);
  const offOne = (z: { set: any; value: number }) => saveOf(z.set, z.set.type !== "fixed" ? "pct" : "amt", z.set.open ? z.value : +z.set.amount || 0);
  const save = +Math.min(sub > 0 ? sub : Infinity, picked.reduce((a, z) => a + offOne(z), 0)).toFixed(priceDec());
  const changed = JSON.stringify(picked.map(z => [z.set.id, z.value])) !== JSON.stringify(start.map(z => [z.set.id, z.value]));
  const list = [...all, ...picked.map(z => z.set).filter(x => x.coupon)];
  const off = (x: any) => offOf(x) || (x.type === "fixed" && !x.open && +x.amount > sub + 1e-9 ? "More than the order" : "");
  return (
    <Side title="Discount · whole order" desc="Pick one or more saved discounts; they add up. They follow the cart as it changes." onClose={() => onDone(undefined)}
      foot={<><div>{start.length > 0 && <Button variant="destructive" onClick={() => onDone(null)}>Remove discount</Button>}</div>
        <div className="flex gap-2"><DrawerClose asChild><Button variant="secondary">Cancel</Button></DrawerClose><Button disabled={!picked.length || !changed || !(save > 0)} onClick={() => onDone(picked)}>Apply</Button></div></>}>
      {!list.length && !coupon ? <p className="text-sm text-gray-500">No discounts for this store and order type. Add them under Marketing → Discounts.</p> :
        <DiscList sets={list} picked={picked} offOf={off} cap={sub} money={money} sym={sym} onPick={(set, value) => setPicked(l => soloAdd(l, { set, value }))} onDrop={id => setPicked(l => l.filter(z => z.set.id !== id))} />}
      {coupon && <CouponBox kind="order" check={coupon} onOk={x => { if (!picked.some(z => z.set.id === x.id)) setPicked(l => soloAdd(l, { set: x, value: +x.amount || 0 })); }} />}
      {save > 0 && <div className="flex items-center justify-between rounded-md bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-400/10"><span className="text-gray-700 dark:text-gray-300">New subtotal</span>
        <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(sub - save)} <span className="font-medium text-emerald-600 dark:text-emerald-500">(−{money(save)})</span></span></div>}
    </Side>);
}

/** Discount on cart lines: saved item discounts (several add up on the item's original total), coupons for items */
type DLine = { idx: number; name: string; qty: number; price: number; disc?: number; discPct?: number; discs?: LineDisc[] };
export function ItemDiscDrawer({ lines, sets, money, sym, coupon, onClose, onDone }: { lines: DLine[]; sets: any[]; money: (n: number) => string; sym: string; coupon?: CouponCheck; onClose: () => void;
  onDone: (r: { idx: number; disc?: number; discPct?: number; discs?: LineDisc[] }[]) => void }) {
  const [picked, setPicked] = useState<{ set: any; value: number }[]>([]), [nq, setNq] = useState<Record<number, number>>({});
  const many = (e: DLine) => e.qty > 1 && Number.isInteger(e.qty), nOf = (e: DLine) => many(e) ? Math.min(e.qty, Math.max(1, nq[e.idx] ?? 1)) : e.qty;
  const have = (e: DLine): LineDisc[] => e.discs?.length ? e.discs : e.disc ? [{ name: "Discount", ...(e.discPct ? { pct: e.discPct } : { amt: e.disc }) }] : [];
  const res = picked.length ? lines.map(e => { const n = nOf(e), f = e.price * n, ids = picked.map(z => setIdOf(z.set));
    const add: LineDisc[] = picked.map(({ set, value }) => { const pct = set.type !== "fixed"; let d = pct ? f * Math.min(100, value) / 100 : Math.min(value, f); const capped = pct && set.maxDiscount != null && d > +set.maxDiscount; if (capped) d = +set.maxDiscount;
      const who = { name: set.name, setId: setIdOf(set), ...(set.coupon ? { coupon: set.coupon } : {}) };
      return pct && n === e.qty && !capped ? { ...who, pct: Math.min(100, value) } : { ...who, amt: money2(d), ...(pct ? { rate: Math.min(100, value) } : {}) }; });
    const solo = picked.some(z => alone(z.set)), kept = solo ? [] : have(e).filter(d => !d.setId || (!ids.includes(d.setId) && !alone(sets.find(s => s.id === d.setId))));
    const discs = [...kept, ...add], F0 = e.price * e.qty;
    return { idx: e.idx, disc: money2(Math.min(F0, discs.reduce((a, d) => a + (d.pct ? F0 * d.pct / 100 : +(d.amt || 0)), 0))), discs }; }) : null;
  const off = res ? res.reduce((a, r) => a + (r.disc || 0), 0) : 0, full = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const cap = lines.length ? Math.min(...lines.map(e => e.price * nOf(e))) : 0;
  const list = [...sets, ...picked.map(z => z.set).filter(x => x.coupon)];
  return (
    <Side title={"Discount · " + (lines.length === 1 ? lines[0].name : lines.length + " items")} desc="Discounts for items (Marketing → Discounts, applies to items). Several add up." onClose={onClose}
      foot={<><div>{lines.some(l => l.disc || (l.discs || []).length) && <Button variant="destructive" onClick={() => onDone(lines.map(l => ({ idx: l.idx })))}>Remove discount</Button>}</div>
        <div className="flex gap-2"><DrawerClose asChild><Button variant="secondary">Cancel</Button></DrawerClose><Button disabled={!res || !(off > 0)} onClick={() => res && onDone(res)}>Apply</Button></div></>}>
      {lines.map(e => many(e) && <div key={e.idx} className="flex items-center justify-between gap-3 rounded-md bg-gray-50 px-3 py-2 text-sm dark:bg-gray-900">
        <span>How many of the {e.qty} get it</span>
        <span className="flex items-center gap-2"><Button variant="secondary" className="size-8 p-0" aria-label="Fewer" disabled={nOf(e) <= 1} onClick={() => setNq(m => ({ ...m, [e.idx]: nOf(e) - 1 }))}>−</Button>
          <b className="min-w-6 text-center tabular-nums">{nOf(e)}</b><Button variant="secondary" className="size-8 p-0" aria-label="More" disabled={nOf(e) >= e.qty} onClick={() => setNq(m => ({ ...m, [e.idx]: nOf(e) + 1 }))}>+</Button></span></div>)}
      {!list.length && !coupon ? <p className="text-sm text-gray-500">No discounts for items. Set a discount's Qualification to Item or Order &amp; Item under Marketing → Discounts.</p> :
        <DiscList sets={list} picked={picked} offOf={x => !x.open && x.type === "fixed" && +x.amount > cap + 1e-9 ? "More than the item" : ""} cap={cap} money={money} sym={sym}
          onPick={(set, value) => setPicked(l => soloAdd(l, { set, value }))} onDrop={id => setPicked(l => l.filter(z => z.set.id !== id))} />}
      {coupon && <CouponBox kind="product" check={coupon} onOk={x => { if (!picked.some(z => z.set.id === x.id)) setPicked(l => soloAdd(l, { set: x, value: +x.amount || 0 })); }} />}
      <div className="flex items-center justify-between rounded-md bg-emerald-50 px-4 py-3 text-sm dark:bg-emerald-400/10"><span className="text-gray-700 dark:text-gray-300">{lines.length === 1 ? "Item total" : "Items total"}</span>
        <b className="tabular-nums text-gray-900 dark:text-gray-50">{off > 0 ? money(full - off) : money(full - lines.reduce((a, l) => a + (+(l.disc || 0)), 0))}</b></div>
    </Side>);
}

/* ---------------- the customer's past orders ---------------- */
const HS: Record<string, [string, "default" | "neutral" | "success" | "error" | "warning"]> = { closed: ["Done", "success"], returned: ["Returned", "error"], refund: ["Returned", "error"], declined: ["Declined", "error"], void: ["Void", "error"] };
export function HistoryDrawer({ list, money, when, place, onPick, onClose }: { list: any[]; money: (n: number) => string; when: (iso: string) => string; place: (o: any) => string; onPick: (o: any) => void; onClose: () => void }) {
  const groups = HG.map(([g, sts]) => [g, list.filter(o => sts.includes(o.status))] as [string, any[]]).filter(g => g[1].length);
  return (
    <Side title="Orders history" desc="The customer's finished orders. Open one to see it in the cart and reorder it." onClose={onClose} foot={<DrawerClose asChild><Button variant="secondary">Close</Button></DrawerClose>}>
      {!groups.length ? <p className="text-sm text-gray-500">No finished orders yet.</p> : groups.map(([g, l]) => (
        <section key={g}><h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-50">{g} <span className="font-normal text-gray-500">({l.length})</span></h3>
          <div className="space-y-2">{l.map(o => { const st = HS[o.status] || [o.status, "neutral"], bad = ["void", "declined"].includes(o.status);
            return (
              <Card key={o.id} asChild className="block w-full p-3 text-left hover:bg-gray-50 dark:hover:bg-gray-900"><button type="button" onClick={() => onPick(o)}>
                <span className="flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0"><span className="block font-medium text-gray-900 dark:text-gray-50">{o.ref || "—"}{o.no ? ` (${o.no})` : ""} · {o.type === "delivery" ? "Delivery" : o.type === "dinein" ? "In store" : "Pickup"}</span>
                    <span className="block truncate text-xs text-gray-500">{when(o.created_at)} · {place(o)} · {chName(o)}{srcName(o) ? " / " + srcName(o) : ""}</span></span>
                  <span className="text-right"><span className={cx("block font-semibold tabular-nums", bad ? "text-gray-500 line-through" : "text-gray-900 dark:text-gray-50")}>{money(+o.total || 0)}</span><Badge variant={st[1]}>{st[0]}</Badge></span>
                </span>
              </button></Card>); })}</div></section>))}
    </Side>);
}
