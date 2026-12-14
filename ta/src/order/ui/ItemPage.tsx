// The item page: photo, description, price, variants and option groups, special instructions, quantity, then add to (or update in) the basket.
import { RiAddLine, RiCheckLine, RiCloseLine, RiDeleteBinLine, RiHeart3Fill, RiHeart3Line, RiShareLine, RiSubtractLine } from "@remixicon/react";
import { useEffect, useRef, useState } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/tremor/Accordion";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/tremor/Dialog";
import { Label } from "@/components/tremor/Label";
import { RadioGroup, RadioGroupItem } from "@/components/tremor/RadioGroup";
import { Table, TableBody, TableCell, TableRoot, TableRow } from "@/components/tremor/Table";
import { Textarea } from "@/components/tremor/Textarea";
import { cx } from "@/components/tremor/utils";
import { comboSlots, kidsOf, lineKey, modData, itRule, optNm, priceOf, rnd, type Link } from "../lib/logic";
import { useFocusBack } from "@/lib/focus-back";
import { useOrder, type ItemOpen } from "../lib/store";
import type { CartLine, Option, Product } from "../lib/types";
import { dsc, nm, t as tr } from "../lib/i18n";

const NUTL: [string, string, string][] = [["calories", "Calories", "kcal"], ["fat", "Total fat", "g"], ["satFat", "Saturated fat", "g"], ["transFat", "Trans fat", "g"], ["cholesterol", "Cholesterol", "mg"], ["carbs", "Carbohydrate", "g"],
  ["fiber", tr("Fiber"), "g"], ["sugars", tr("Total sugars"), "g"], ["addedSugars", tr("Added sugars"), "g"], ["protein", tr("Protein"), "g"], ["salt", tr("Salt"), "g"], ["sodium", tr("Sodium"), "mg"], ["caffeine", tr("Caffeine"), "mg"]];
type Sel = Map<string, number>[];
const cnt = (m: Map<string, number>) => [...m.values()].reduce((a, n) => a + n, 0);
const units = (l: Link, m: Map<string, number>) => l.list.flatMap(x => Array(m.get(x.id) || 0).fill(x) as Option[]);
const roundBtn = "size-9 rounded-full border-0 p-0 text-gray-700 hover:bg-gray-100 disabled:text-gray-700 disabled:opacity-40 disabled:hover:bg-transparent dark:text-gray-300 dark:hover:bg-gray-900 dark:disabled:text-gray-300 [&>svg]:size-5";

/** share an item: the phone's share sheet, or the link is copied; the link opens straight on this item */
async function shareItem(p: Product, brand: string, toast: (t: string) => void) {
  const u = new URL(location.href); u.searchParams.delete("preview"); u.searchParams.set("item", p.id); u.hash = ""; const url = u.toString();
  if (navigator.share) { try { await navigator.share({ title: nm(p), text: nm(p) + " · " + brand, url }); } catch { /* cancelled */ } return; }
  try { await navigator.clipboard.writeText(url); toast(tr("Link copied")); } catch { toast(tr("Copy this link: ") + url); }
}

/** one option group: its name and rule, then its choices — a Tremor RadioGroup when only one can be picked, else Tremor Checkboxes */
function Group({ id, title, rule, req, done, bad, one, value, onPick, children }: {
  id: string; title: string; rule: string; req: boolean; done: boolean; bad: boolean; one?: boolean; value?: string; onPick?: (v: string) => void; children: React.ReactNode;
}) {
  const box = cx("mt-2 gap-0 overflow-hidden rounded-xl border bg-white dark:bg-gray-950 [&>*:not(:last-child)]:border-b [&>*:not(:last-child)]:border-gray-200 dark:[&>*:not(:last-child)]:border-gray-800",
    bad ? "border-red-500 dark:border-red-500" : "border-gray-200 dark:border-gray-800");
  return (
    <div id={id} className="mt-5 scroll-mt-4">
      <div className="flex items-end justify-between gap-2 px-1"><div><b id={id + "-t"} className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{title}</b><small className="text-xs text-gray-500 dark:text-gray-400">{rule}</small></div>
        {req && (done ? <Badge variant="success"><RiCheckLine className="size-3.5" aria-label={tr("Done")} /></Badge> : <Badge variant={bad ? "error" : "neutral"}>{tr("Required")}</Badge>)}</div>
      {one ? <RadioGroup aria-labelledby={id + "-t"} aria-required={req || undefined} value={value || ""} onValueChange={v => onPick?.(v)} className={box}>{children}</RadioGroup>
        : <div role="group" aria-labelledby={id + "-t"} className={box}>{children}</div>}
    </div>
  );
}
/** a choice row: the Tremor radio or checkbox, the name (its label) and the price */
const Choice = ({ id, ctl, name, price, off }: { id: string; ctl: React.ReactNode; name: string; price?: string; off?: boolean }) => (
  <div className={cx("flex items-center gap-3 px-3.5 hover:bg-gray-50 dark:hover:bg-gray-900", off && "opacity-50 hover:bg-transparent dark:hover:bg-transparent")}>
    {ctl}
    <Label htmlFor={id} disabled={off} className={cx("flex flex-1 items-center gap-3 py-3 text-gray-900 dark:text-gray-50", off ? "cursor-not-allowed" : "cursor-pointer")}>
      <span className="flex-1">{name}</span>{price && <span className="text-gray-500 dark:text-gray-400">{price}</span>}</Label>
  </div>
);

function Body({ it, close }: { it: ItemOpen; close: () => void }) {
  const o = useOrder(), { at, usd, usd2, show, co, cart } = o, p = it.p, kids = kidsOf(at, p);
  const line: CartLine | undefined = it.edit != null ? cart[it.edit] : undefined;
  const [kid, setKid] = useState<Product | null>(() => (line && kids.find(k => k.p.id === line.productId)?.p) || (kids.length === 1 ? kids[0].p : null));
  const base = kids.length ? kid : p, links = base ? modData(at, base) : [];
  const initSel = (b: Product | null): Sel => { const ls = b ? modData(at, b) : [], s = ls.map(() => new Map<string, number>());
    (line?.options || []).forEach(x => { const gi = ls.findIndex(l => l.modifierId === x.modifierId && l.list.some(y => y.id === x.id)); if (gi >= 0) s[gi].set(x.id, (s[gi].get(x.id) || 0) + 1); }); return s; };
  const [sel, setSel] = useState<Sel>(() => initSel(base)), [qty, setQty] = useState(line?.qty || 1), [note, setNote] = useState(line?.note || ""), [err, setErr] = useState(-1);
  // a combo: one pick per slot (its item, then that item's own options); editing a line starts with its picks
  const slots = p.combo ? comboSlots(at, p) : [], lk = (id: string | null) => { const q = id ? at.m.products.find(x => x.id === id) : undefined; return q ? modData(at, q) : []; };
  const [cpk, setCpk] = useState<{ id: string | null; sel: Sel }[]>(() => { const used = new Set<Option>();
    return slots.map(sl => { const was = (line?.options || []).find(x => !used.has(x) && x.id.split(":")[0] === "cmb" && x.id.split(":")[1] === sl.groupId && sl.items.some(i => i.p.id === x.productId && !i.oos));
      if (was) { used.add(was); const ls = lk(was.productId!), m = ls.map(() => new Map<string, number>());
        (was.options || []).forEach(x => { const gi = ls.findIndex(l => l.modifierId === x.modifierId && l.list.some(y => y.id === x.id)); if (gi >= 0) m[gi].set(x.id, (m[gi].get(x.id) || 0) + 1); });
        return { id: was.productId!, sel: m }; }
      const ok = sl.items.filter(i => !i.oos); return ok.length === 1 ? { id: ok[0].p.id, sel: lk(ok[0].p.id).map(() => new Map()) } : { id: null, sel: [] }; }); });
  const [cerr, setCerr] = useState("");
  const sig = (k: Product | null, s: Sel, n: string) => JSON.stringify([k?.id || "", s.map(m => [...m.entries()].filter(([, v]) => v > 0).sort((a, b) => a[0].localeCompare(b[0]))), n.trim(),
    cpk.map(c => [c.id, c.sel.map(m => [...m.entries()].filter(([, v]) => v > 0).sort((a, b) => a[0].localeCompare(b[0])))])]);
  const [orig] = useState(() => (line ? { qty: line.qty, sig: sig(kid, sel, note) } : null));
  const box = useRef<HTMLDivElement>(null);

  // the options picked in some groups, the free ones first: what each one costs
  const charged = (ls: Link[], s: Sel) => { const out: Option[] = []; ls.forEach((l, gi) => { let free = l.free; units(l, s[gi] || new Map()).forEach(x => { const c = free > 0 ? 0 : x.price; if (free > 0) free--; out.push({ id: x.id, modifierId: l.modifierId, name: x.name, price: c }); }); }); return out; };
  const comboAdd = () => slots.reduce((a, sl, k) => { const c = cpk[k]; if (!c?.id) return a; const it = sl.items.find(i => i.p.id === c.id); return a + (it?.extra || 0) + charged(lk(c.id), c.sel).reduce((b, x) => b + x.price, 0); }, 0);
  const unit = () => { let t = base ? priceOf(at, base) : 0; links.forEach((l, gi) => { let free = l.free; units(l, sel[gi] || new Map()).forEach(x => { if (free > 0) free--; else t += x.price; }); }); return t + comboAdd(); };
  // a combo slot: its item (another item clears the options picked for the last one), or one of that item's options (as pick())
  const cpickItem = (k: number, id: string) => { setCpk(cpk.map((c, j) => (j === k ? (c.id === id ? c : { id, sel: lk(id).map(() => new Map()) }) : c))); setCerr(""); };
  const cpick = (k: number, gi: number, id: string, d: "t" | 1 | -1) => { const c = cpk[k], l = lk(c.id)[gi], mx = l.max, m = new Map(c.sel[gi]);
    if (d === "t") { if (mx === 1) { const on = m.has(id); m.clear(); if (!on) m.set(id, 1); } else if (m.has(id)) m.delete(id); else if (!mx || cnt(m) < mx) m.set(id, 1); }
    else { const n = (m.get(id) || 0) + d; if (d > 0 && mx && cnt(m) >= mx) return; if (n <= 0) m.delete(id); else m.set(id, n); }
    setCpk(cpk.map((x, j) => (j === k ? { ...x, sel: x.sel.map((y, i) => (i === gi ? m : y)) } : x))); setCerr(""); };
  const failC = (key: string) => { setCerr(key); requestAnimationFrame(() => box.current?.querySelector("#" + key)?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const pick = (gi: number, id: string, d: "t" | 1 | -1) => {
    const l = links[gi], mx = l.max, m = new Map(sel[gi]);
    if (d === "t") { if (mx === 1) { const on = m.has(id); m.clear(); if (!on) m.set(id, 1); } else if (m.has(id)) m.delete(id); else if (!mx || cnt(m) < mx) m.set(id, 1); }
    else { const n = (m.get(id) || 0) + d; if (d > 0 && mx && cnt(m) >= mx) return; if (n <= 0) m.delete(id); else m.set(id, n); }
    setSel(sel.map((x, i) => (i === gi ? m : x))); if (err === gi) setErr(-1);
  };
  const fail = (gi: number) => { setErr(gi); requestAnimationFrame(() => box.current?.querySelector(gi === -2 ? "#ig-v" : "#ig-" + gi)?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const editing = it.edit != null, same = editing && !!orig && qty === orig.qty && sig(kid, sel, note) === orig.sig;

  function add() {
    if (editing && qty === 0) { const ei = it.edit!; const next = cart.filter((_, i) => i !== ei); o.setCart(next); close(); if (next.length) o.setSheet({ k: "basket" }); return; }
    if (same) { close(); return o.setSheet({ k: "basket" }); }
    if (kids.length && !kid) return fail(-2);
    const bad = links.findIndex((l, gi) => cnt(sel[gi]) < l.min); if (bad >= 0) return fail(bad);
    if (p.combo) { const k = slots.findIndex((_, j) => !cpk[j]?.id); if (k >= 0 || !slots.length) return failC("ig-c" + Math.max(0, k));
      for (let j = 0; j < slots.length; j++) { const ls = lk(cpk[j].id), gi = ls.findIndex((l, i) => cnt(cpk[j].sel[i] || new Map()) < l.min); if (gi >= 0) return failC("ig-c" + j + "-" + gi); } }
    const b = base as Product, chosen: Option[] = p.combo ? slots.map((sl, k) => { const c = cpk[k], it = sl.items.find(i => i.p.id === c.id)!, so = charged(lk(c.id), c.sel);
        const tl: { name: string; n: number }[] = []; so.forEach(x => { const t = tl.find(y => y.name === x.name); if (t) t.n++; else tl.push({ name: x.name, n: 1 }); });
        const ml = tl.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", ");
        return { id: "cmb:" + sl.groupId + ":" + it.p.id + (so.length ? ":" + so.map(x => x.id).sort().join(".") : ""), modifierId: "cmb", name: it.p.name + (ml ? " (" + ml + ")" : ""),
          price: rnd(at.m, it.extra + so.reduce((a, x) => a + x.price, 0)), productId: it.p.id, ...(so.length ? { options: so } : {}) }; }) : [];
    if (!p.combo) links.forEach((l, gi) => { let free = l.free; units(l, sel[gi]).forEach(x => { const c = free > 0 ? 0 : x.price; if (free > 0) free--; chosen.push({ id: x.id, modifierId: l.modifierId, name: x.name, price: c }); }); });
    const tally: { name: string; n: number }[] = []; chosen.forEach(x => { const t = tally.find(y => y.name === x.name); if (t) t.n++; else tally.push({ name: x.name, n: 1 }); });
    const u = rnd(at.m, unit()), bp = priceOf(at, b), n = note.trim();
    const nl: CartLine = { productId: b.id, name: b.name, price: u, qty, ...(chosen.length ? { options: chosen, mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), optPrice: rnd(at.m, u - bp) } : {}), ...(n ? { note: n } : {}) };
    if (editing && cart[it.edit!]) { o.setCart(cart.map((x, i) => (i === it.edit ? nl : x))); close(); return o.setSheet({ k: "basket" }); }
    if (!cart.some(i => i.productId === p.id || i.productId === b.id || (p.variants || []).some(v => v.productId === i.productId))) o.buzz();
    const k = lineKey(b.id, chosen, n), ex = cart.findIndex(i => lineKey(i.productId, i.options, i.note) === k);
    o.setCart(ex >= 0 ? cart.map((x, i) => (i === ex ? { ...x, qty: x.qty + qty } : x)) : [...cart, nl]);
    close(); o.toast(tr("Added {x}", { x: (qty > 1 ? qty + " × " : "") + nm(b) }));
  }

  const src = base || p, nut = NUTL.filter(([k]) => src.nutrition?.[k] != null && src.nutrition[k] !== "");
  const fromV = kids.length && !kid ? Math.min(...kids.map(k => priceOf(at, k.p))) : base ? priceOf(at, base) : 0, shown = (kids.length && !kid ? tr("From ") : "") + usd(fromV), shown2 = show.cur2 === true && fromV ? usd2(fromV) : "";
  const fav = o.isFav(p.id), favBtn = () => {
    if (!o.user) { close(); return o.openAuth(tr("Sign in to save your favorites."), () => { o.setSheet(null); if (!o.isFav(p.id)) o.togFav(p.id); o.setItem({ p }); }); }
    const on = o.togFav(p.id); o.toast(on ? tr("Added to favorites") : tr("Removed from favorites"));
  };
  const hdBtn = "size-10 rounded-full border-0 bg-white/90 p-0 text-gray-900 shadow-sm backdrop-blur hover:bg-white dark:bg-gray-950/80 dark:text-gray-50 dark:hover:bg-gray-950/80 [&>svg]:size-5";

  return (
    <>
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="relative">
          {p.image_url ? <img src={p.image_url} alt="" className="aspect-[4/3] w-full object-cover sm:aspect-[16/9]" /> : <div className="h-16" />}
          <div className="absolute inset-x-0 top-0 flex items-center gap-2 p-3">
            <DialogClose asChild><Button variant="ghost" className={hdBtn} aria-label={tr("Close")}><RiCloseLine /></Button></DialogClose><span className="flex-1" />
            <Button variant="ghost" type="button" className={hdBtn} onClick={() => shareItem(p, nm(o.m.brand), o.toast)} aria-label={tr("Share ") + nm(p)}><RiShareLine /></Button>
            <Button variant="ghost" type="button" className={cx(hdBtn, fav && "text-red-600 dark:text-red-500")} onClick={favBtn} aria-label={fav ? tr("Remove from favorites") : tr("Add to favorites")} aria-pressed={fav}>{fav ? <RiHeart3Fill /> : <RiHeart3Line />}</Button>
          </div>
        </div>
        <div className="px-4 pt-4 pb-6">
          <DialogTitle className="text-xl font-semibold text-gray-900 dark:text-gray-50">{nm(p)}</DialogTitle>
          {dsc(p) && <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{dsc(p)}</p>}
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2"><span className="text-base font-semibold text-blue-600 dark:text-blue-400">{shown}</span>{shown2 && <span className="text-xs text-gray-500 dark:text-gray-400">{shown2}</span>}
            {src.nutrition?.calories != null && src.nutrition.calories !== "" && <span className="text-xs text-gray-500 dark:text-gray-400">{src.nutrition.calories} kcal</span>}</div>
          {(src.allergens || []).length > 0 && <div className="mt-3 flex flex-wrap items-center gap-1.5"><b className="text-xs font-semibold text-gray-700 dark:text-gray-300">{tr("Contains")}</b>{(src.allergens || []).map(a => <Badge key={a} variant="warning">{a}</Badge>)}</div>}
          {nut.length > 0 && <Accordion type="single" collapsible className="mt-3 rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
            <AccordionItem value="nut" className="border-b-0"><AccordionTrigger className="px-3">{tr("Nutritional values")}</AccordionTrigger>
              <AccordionContent className="pb-0"><TableRoot className="border-t border-gray-200 dark:border-gray-800"><Table><TableBody>{nut.map(([k, l, u]) => <TableRow key={k}><TableCell className="py-1.5">{tr(l)}</TableCell><TableCell className="py-1.5 text-end font-medium text-gray-900 tabular-nums dark:text-gray-50">{src.nutrition![k]} {u}</TableCell></TableRow>)}</TableBody></Table></TableRoot></AccordionContent></AccordionItem></Accordion>}

          {kids.length > 1 && <Group id="ig-v" title={(p.variants || []).find(v => v.group)?.group || tr("Choose one")} rule={tr("Choose 1")} req done={!!kid} bad={err === -2}
            one value={kid?.id} onPick={id => { const k = kids.find(x => x.p.id === id); if (!k) return; setKid(k.p); setSel(initSel(k.p)); setErr(-1); }}>
            {kids.map(k => <Choice key={k.p.id} id={"iv-" + k.p.id} ctl={<RadioGroupItem id={"iv-" + k.p.id} value={k.p.id} />} name={k.name} price={usd(priceOf(at, k.p))} />)}
          </Group>}
          {links.map((l, gi) => { const s = sel[gi] || new Map<string, number>(), one = l.max === 1, full = l.max > 0 && cnt(s) >= l.max;
            return <Group key={l.modifierId} id={"ig-" + gi} title={nm(o.m.mgroups[l.modifierId]) || tr("Options")} rule={itRule(l) + (l.free ? " · " + tr("{n} free", { n: l.free }) : "")} req={!!l.min} done={!!l.min && cnt(s) >= l.min} bad={err === gi}
              one={one} value={one ? l.list.find(x => s.has(x.id))?.id : undefined} onPick={id => pick(gi, id, "t")}>
              {l.list.map(x => { const n = s.get(x.id) || 0, on = n > 0;
                if (l.multi && !one) return <div key={x.id} className="flex items-center gap-3 px-3.5 py-2 text-sm"><span className="flex-1 text-gray-900 dark:text-gray-50">{optNm(o.m, x)}</span>{x.price ? <span className="text-gray-500 dark:text-gray-400">+{usd(x.price)}</span> : null}
                  <span className="flex items-center gap-1"><Button variant="ghost" type="button" className={roundBtn} disabled={!on} onClick={() => pick(gi, x.id, -1)} aria-label={tr("Less ") + optNm(o.m, x)}><RiSubtractLine /></Button><b className="w-5 text-center tabular-nums">{n}</b>
                    <Button variant="ghost" type="button" className={roundBtn} disabled={full} onClick={() => pick(gi, x.id, 1)} aria-label={tr("More ") + optNm(o.m, x)}><RiAddLine /></Button></span></div>;
                const cid = "io-" + gi + "-" + x.id, price = x.price ? "+" + usd(x.price) : undefined;
                // one choice: a Tremor radio (pressing the picked one again clears it when the group is optional); several: Tremor checkboxes
                if (one) return <Choice key={x.id} id={cid} name={optNm(o.m, x)} price={price} ctl={<RadioGroupItem id={cid} value={x.id} onClick={() => { if (on && !l.min) pick(gi, x.id, "t"); }} />} />;
                const off = !on && full;
                return <Choice key={x.id} id={cid} name={optNm(o.m, x)} price={price} off={off} ctl={<Checkbox id={cid} checked={on} disabled={off} onCheckedChange={() => pick(gi, x.id, "t")} />} />; })}
            </Group>; })}
          {slots.map((sl, k) => { const c = cpk[k], ls = lk(c?.id || null);
            return <div key={sl.key}>
              <Group id={"ig-c" + k} title={sl.title} rule={tr("Choose 1")} req done={!!c?.id} bad={cerr === "ig-c" + k} one value={c?.id || undefined} onPick={id => cpickItem(k, id)}>
                {sl.items.map(i => { const cid = "ic-" + k + "-" + i.p.id; return <Choice key={i.p.id} id={cid} name={nm(i.p)} off={i.oos} price={i.oos ? tr("Sold out") : i.extra ? "+" + usd(i.extra) : undefined}
                  ctl={<RadioGroupItem id={cid} value={i.p.id} disabled={i.oos} />} />; })}
              </Group>
              {c?.id ? ls.map((l, gi) => { const s = c.sel[gi] || new Map<string, number>(), one = l.max === 1, full = l.max > 0 && cnt(s) >= l.max, pn = nm(at.m.products.find(x => x.id === c.id));
                return <Group key={c.id + l.modifierId} id={"ig-c" + k + "-" + gi} title={pn + ": " + (nm(o.m.mgroups[l.modifierId]) || tr("Options"))} rule={itRule(l) + (l.free ? " · " + tr("{n} free", { n: l.free }) : "")} req={!!l.min} done={!!l.min && cnt(s) >= l.min}
                  bad={cerr === "ig-c" + k + "-" + gi} one={one} value={one ? l.list.find(x => s.has(x.id))?.id : undefined} onPick={id => cpick(k, gi, id, "t")}>
                  {l.list.map(x => { const n = s.get(x.id) || 0, on = n > 0, cid = "ico-" + k + "-" + gi + "-" + x.id, price = x.price ? "+" + usd(x.price) : undefined;
                    if (l.multi && !one) return <div key={x.id} className="flex items-center gap-3 px-3.5 py-2 text-sm"><span className="flex-1 text-gray-900 dark:text-gray-50">{optNm(o.m, x)}</span>{price ? <span className="text-gray-500 dark:text-gray-400">{price}</span> : null}
                      <span className="flex items-center gap-1"><Button variant="ghost" type="button" className={roundBtn} disabled={!on} onClick={() => cpick(k, gi, x.id, -1)} aria-label={tr("Less ") + optNm(o.m, x)}><RiSubtractLine /></Button><b className="w-5 text-center tabular-nums">{n}</b>
                        <Button variant="ghost" type="button" className={roundBtn} disabled={full} onClick={() => cpick(k, gi, x.id, 1)} aria-label={tr("More ") + optNm(o.m, x)}><RiAddLine /></Button></span></div>;
                    if (one) return <Choice key={x.id} id={cid} name={optNm(o.m, x)} price={price} ctl={<RadioGroupItem id={cid} value={x.id} onClick={() => { if (on && !l.min) cpick(k, gi, x.id, "t"); }} />} />;
                    const offB = !on && full;
                    return <Choice key={x.id} id={cid} name={optNm(o.m, x)} price={price} off={offB} ctl={<Checkbox id={cid} checked={on} disabled={offB} onCheckedChange={() => cpick(k, gi, x.id, "t")} />} />; })}
                </Group>; }) : null}
            </div>; })}
          {co.notes !== false && <div className="mt-5"><Label htmlFor="ipNote" className="px-1 font-semibold">{tr("Special instructions")}</Label>
            <Textarea id="ipNote" rows={2} className="mt-2" placeholder={tr("Tell Us Here")} value={note} onChange={e => setNote(e.target.value)} /></div>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 border-t border-gray-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-gray-800 dark:bg-gray-950">
        <span className="flex items-center gap-1 rounded-full bg-gray-100 p-0.5 dark:bg-gray-900">
          <Button variant="ghost" type="button" className={roundBtn} disabled={qty <= (editing ? 0 : 1)} onClick={() => setQty(qty - 1)} aria-label={tr("Less")}>{editing && qty === 1 ? <RiDeleteBinLine /> : <RiSubtractLine />}</Button>
          <b className="w-6 text-center text-sm font-semibold tabular-nums">{qty}</b>
          <Button variant="ghost" type="button" className={roundBtn} onClick={() => setQty(qty + 1)} aria-label={tr("More")}><RiAddLine /></Button></span>
        {editing && qty === 0 ? <Button variant="destructive" className="h-11 flex-1" onClick={add}>{tr("Remove from cart")}</Button>
          : <Button variant={same ? "secondary" : "primary"} className="h-11 flex-1 justify-between gap-3 px-4" onClick={add}><span>{same ? tr("In cart") : editing ? tr("Update item") : tr("Add {n} to basket", { n: qty })}</span><span className="tabular-nums">{usd(rnd(at.m, unit()) * qty)}</span></Button>}
      </div>
    </>
  );
}

export function ItemPage() {
  const o = useOrder(), it = o.item;
  const close = () => o.setItem(null);
  // the phone's back button closes the item page
  const isOpen = !!it;
  useEffect(() => {
    if (!it) return; try { history.pushState({ skwydItem: 1 }, ""); } catch { /* no history */ }
    const pop = () => o.setItem(null); addEventListener("popstate", pop);
    return () => { removeEventListener("popstate", pop); if (history.state?.skwydItem) try { history.back(); } catch { /* no history */ } };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the item page opens or closes
  }, [isOpen]);
  const fb = useFocusBack();
  return (
    <Dialog open={!!it} onOpenChange={v => { if (!v) close(); }}>
      <DialogContent aria-describedby={undefined}
        // on open, focus the window itself rather than its first control (as in Sheet), so Tab starts inside it and stays there
        onOpenAutoFocus={e => { fb.remember(); e.preventDefault(); (e.target as HTMLElement | null)?.focus({ preventScroll: true }); }} onCloseAutoFocus={fb.restore}
        className={cx("inset-0 flex w-full max-w-none translate-x-0 translate-y-0 flex-col overflow-visible rounded-none border-0 bg-gray-50 p-0 shadow-none focus-visible:outline-0 data-[state=open]:animate-slide-up-and-fade! dark:border-gray-800 dark:bg-gray-950",
          "sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[min(36rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-hidden sm:rounded-xl sm:border sm:border-gray-200 sm:shadow-lg sm:data-[state=open]:animate-dialog-content-show!")}>
        {it && <Body key={it.p.id + ":" + (it.edit ?? "")} it={it} close={close} />}
      </DialogContent>
    </Dialog>
  );
}

