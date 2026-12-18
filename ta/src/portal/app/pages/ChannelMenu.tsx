// One sales channel's menu at one store (Sales channels → a channel): its categories on the left (on or off, order,
// sub-categories), the chosen category's items on the right with a switch and a price per order type, sold out, and each
// item's modifiers and options per order type. A switch first asks which other channels and stores get the same change.
// Every change is saved straight away through the old page's rules (channels-lib: applyWork), so the POS, call center
// and ordering pages read it as before.
import { Deleted } from "../ui/Deleted";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RiAddLine, RiArrowDownSLine, RiArrowLeftLine, RiMore2Line } from "@remixicon/react";
import { put, remove, softDelete, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/portal/dashboard/src/components/Dropdown";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { applyWork, bmKey, bySort, catAt, catPar, model, offAt, OTYPES, same, scCode, typeOff, useChannelData, type Ch, type M, type S } from "../channels-lib";
import { money } from "../lib";
import { Err } from "../ui/Sections";
import { ChannelDialog } from "./Channels";

const live = (r: Row) => !r.deleted;
type Work = Record<string, Record<string, any>>;
const stampNow = () => Date.now().toString(36);

// a price box that saves when it loses focus; empty = the item's own price
function PriceIn({ v, ph, dis, onSet, label }: { v: string; ph: number; dis?: boolean; onSet: (v: string) => void; label: string }) {
  return <Input key={v} aria-label={label} inputMode="decimal" defaultValue={v} placeholder={String(ph)} disabled={dis}
    className={cx("w-20 text-right", v !== "" && "border-blue-500 dark:border-blue-500")}
    onBlur={e => { const x = e.target.value.trim(); if (x === v) return; if (x !== "" && !(+x >= 0)) { e.target.value = v; return; } onSet(x); }}
    onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />;
}
const More = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" aria-label={label} className="p-1.5"><RiMore2Line className="size-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="min-w-44">{children}</DropdownMenuContent></DropdownMenu>);

export default function ChannelMenu() {
  const s = useChannelData(), { store = "", code = "" } = useParams(), nav = useNavigate();
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const M = model(s), ch = M.scFor(store).find(c => scCode(c) === code);
  if (!ch) return <div className="py-10 text-center"><p className="text-sm text-gray-500">This sales channel wasn't found.</p><Button variant="secondary" className="mt-4" onClick={() => { void nav("/channels"); }}>Back to sales channels</Button></div>;
  return <Menu key={store + code} s={s} M={M} b={store} ch={ch} />;
}

function Menu({ s, M, b, ch }: { s: S; M: M; b: string; ch: Ch }) {
  const nav = useNavigate(), code = scCode(ch), br = s.branches.find(x => x.id === b), types = OTYPES.filter(([t]) => M.chTypes(b, code).includes(t));
  const [cat0, setCat] = useState(""), [cq, setCq] = useState(""), [q, setQ] = useState(""), [isel, setIsel] = useState<Set<string>>(new Set());
  const [item, setItem] = useState(""), [edit, setEdit] = useState<false | null | Row>(false), [adding, setAdding] = useState(false), [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState(""), [err, setErr] = useState(""), [ask, setAsk] = useState<null | ((v: Record<string, string[]> | null) => void)>(null);

  const cats = M.chCats(code, b), top = (c: Row) => !catPar(c) || !cats.some(x => x.id === catPar(c));
  const rows0 = () => { const out: { c: Row; sub: boolean }[] = [], qq = cq.trim().toLowerCase(), m = (c: Row) => !qq || String(c.name || "").toLowerCase().includes(qq);
    cats.filter(top).forEach(t => { const ss = cats.filter(c => catPar(c) === t.id && !top(c)), ms = m(t) ? ss : ss.filter(m); if (m(t) || ms.length) { out.push({ c: t, sub: false }); ms.forEach(c => out.push({ c, sub: true })); } }); return out; };
  const catRows = rows0();
  const cat = cats.some(c => c.id === cat0) ? cat0 : cats[0]?.id || "", cur = cats.find(c => c.id === cat);
  const catOn = (c: Row) => !offAt(c.inactiveBranchIds, b, code);
  const all = (() => { const seen = new Set<string>(), out: Row[] = []; cats.forEach(c => M.catProds(c).forEach(p => { if (!seen.has(p.id)) { seen.add(p.id); out.push(p); } })); return out; })();
  const inCur = cur ? M.catProds(cur) : [], qq = q.trim().toLowerCase();
  const rows = inCur.filter(p => !qq || String(p.name || "").toLowerCase().includes(qq) || M.varKids(p).some(k => String(k.name || "").toLowerCase().includes(qq)));

  // an item's state on this channel at this store
  const st = (r: Row) => { const ia = r.inactiveBranchIds || [], inB = !r.branchIds?.length || r.branchIds.includes(b), cps = r.customPrices || {}, cp = cps[M.priceKey(b, code)];
    const typesOn = Object.fromEntries(types.map(([t]) => [t, inB && !typeOff(ia, b, code, t)])) as Record<string, boolean>;
    const tprices = Object.fromEntries(types.map(([t]) => { const v = cps[b + ":" + code + ":" + t]; return [t, v != null && v !== "" ? String(v) : ""]; })) as Record<string, string>;
    return { on: Object.values(typesOn).some(Boolean), types: typesOn, tprices, stock: !(r.outOfStockBranchIds || []).includes(b), price: cp != null && cp !== "" ? String(cp) : "", fallback: code !== "pos" && cps[b] != null && cps[b] !== "" ? +cps[b] : +r.price || 0 }; };
  const optSt = (p: Row, o: Row) => { const k = b + ":" + code, sx = (((p.modifiers || []).find((l: any) => l.modifierId === o.modifierId)?.opts) || {})[o.id] || {};
    return { on: !(sx.off || []).includes(k), types: Object.fromEntries(types.map(([t]) => [t, !(sx.off || []).includes(k + ":" + t)])) as Record<string, boolean>,
      tprices: Object.fromEntries(types.map(([t]) => { const v = (sx.price || {})[k + ":" + t]; return [t, v != null && v !== "" ? String(v) : ""]; })) as Record<string, string> }; };
  const grpTypes = (l: any) => Object.fromEntries(types.map(([t]) => [t, !(l.offTypes || []).includes(b + ":" + code + ":" + t)])) as Record<string, boolean>;

  // every change saves straight away; a switch (on / off) first asks which other channels and stores get it too
  async function change(work: Work) {
    const isSwitch = Object.values(work).some(d => Object.keys(d).some(k => k === "on" || /^(t_|to_)/.test(k)));
    let map: Record<string, string[]> | null = { [b]: [code] };
    if (isSwitch) { map = await new Promise(res => setAsk(() => res)); setAsk(null); if (!map) return; }
    setBusy("Saving…"); setErr("");
    try { for (const [bb, chs] of Object.entries(map)) { const codes = M.codesOf(bb).filter(c => chs.includes(c)); if (codes.length) await applyWork(s, M, work, bb, [...new Set(codes)]); } }
    catch { setErr("Couldn't save. Only the owner or an admin can change the menu."); }
    setBusy("");
  }
  const withKids = (ids: string[]) => ids.flatMap(id => { const p = M.prod(id); return p ? [p.id, ...M.varKids(p).map(k => k.id)] : []; });
  const setTypesOf = (ids: string[], on: boolean) => change(Object.fromEntries(ids.map(id => [id, Object.fromEntries(types.map(([t]) => ["t_" + t, on]))])));

  // the order set here is copied to this store's other channels: categories match by name, items by the item itself
  async function saveCatOrder(ids: string[]) {
    setBusy("Saving…"); setErr("");
    try {
      for (const [k, id] of ids.entries()) { const r = s.categories.find(x => x.id === id); if (r && r.sort !== (k + 1) * 10) await put("categories", id, { sort: (k + 1) * 10 }); }
      const rank = new Map(ids.map((id, i) => [bmKey(s.categories.find(x => x.id === id)), i]));
      for (const c2 of M.codesOf(b)) { if (c2 === code) continue; const l = M.chCats(c2, b), sorted = l.map((c, i) => [c, rank.has(bmKey(c)) ? rank.get(bmKey(c))! : 1e6 + i] as [Row, number]).sort((a, z) => a[1] - z[1]).map(x => x[0]);
        for (const [k, c] of sorted.entries()) if (c.sort !== (k + 1) * 10) await put("categories", c.id, { sort: (k + 1) * 10 }); }
    } catch { setErr("Couldn't save the new order."); }
    setBusy("");
  }
  async function saveItemOrder(c: Row, ids: string[]) {
    setBusy("Saving…"); setErr("");
    try {
      const rest = [...new Set<string>((c.productIds || []).map(M.root))].filter(id => !ids.includes(id)), next = [...ids, ...rest]; await put("categories", c.id, { productIds: next });
      const rank = new Map(next.map((id, i) => [id, i]));
      for (const c2 of M.codesOf(b)) { if (c2 === code) continue; const o = M.chCats(c2, b).find(x => bmKey(x) === bmKey(c)); if (!o) continue;
        const curL = [...new Set<string>((o.productIds || []).map(M.root))], n2 = curL.map((id, i) => [id, rank.has(id) ? rank.get(id)! : 1e6 + i] as [string, number]).sort((a, z) => a[1] - z[1]).map(x => x[0]);
        if (n2.join() !== curL.join()) await put("categories", o.id, { productIds: n2 }); }
    } catch { setErr("Couldn't save the new order."); }
    setBusy("");
  }
  const moveCat = (c: Row, d: number) => { const sib = cats.filter(x => catPar(x) === catPar(c)), ids = sib.map(x => x.id), i = ids.indexOf(c.id), j = i + d; if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]]; const order = cats.map(x => x.id).filter(id => !ids.includes(id)); void saveCatOrder(catPar(c) ? [...order, ...ids] : [...ids, ...order]); };
  const moveItem = (id: string, d: number) => { if (!cur) return; const ids = inCur.map(p => p.id), i = ids.indexOf(id), j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; void saveItemOrder(cur, ids); };

  async function delCat(c: Row) {
    const ids = [c.id, ...M.subIds(c.id)], nSub = ids.length - 1;
    if (!confirm(`Delete ${c.name}${nSub ? ` and its ${nSub} sub-categor${nSub === 1 ? "y" : "ies"}` : ""} from the ${ch.name} menu? The items stay in the catalog. You can restore it from Deleted categories.`)) return;
    setBusy("Deleting…"); setErr(""); try { for (const id of ids) await softDelete("categories", id); } catch { setErr("Couldn't delete. Only the owner or an admin can change the menu."); } setBusy("");
  }
  async function removeItems(ids: string[]) {
    if (!cur || !confirm(`Remove ${ids.length === 1 ? "this item" : ids.length + " items"} from ${cur.name}? ${ids.length === 1 ? "It stays" : "They stay"} in the catalog.`)) return;
    setErr(""); try { await put("categories", cur.id, { productIds: (cur.productIds || []).filter((x: string) => !ids.includes(M.root(x))) }); setIsel(new Set()); } catch { setErr("Couldn't save."); }
  }
  async function copyFrom(src: string) {
    const srcCh = M.scFor(b).find(c => scCode(c) === src); if (!srcCh) return;
    if (!confirm(`Replace the ${ch.name} menu at ${br?.name} with the ${srcCh.name} menu? Items, order types and prices are copied.`)) return;
    setBusy("Copying…"); setErr("");
    try {
      for (const r of all) { const ia = r.inactiveBranchIds || [], m = M.typeModel(ia, b), srcOn = new Set(M.chTypes(b, src).filter(t => !typeOff(ia, b, src, t) && (!r.branchIds?.length || r.branchIds.includes(b))));
        m[code] = new Set(OTYPES.map(x => x[0]).filter(t => !M.chTypes(b, code).includes(t) || (M.chTypes(b, src).includes(t) ? !srcOn.has(t) : m[code].has(t))));
        const c2: any = {}, next = M.typeList(ia, b, m); if (!same(next, ia)) c2.inactiveBranchIds = next;
        const cps = r.customPrices || {}, spr = cps[M.priceKey(b, src)] ?? (src !== "pos" ? cps[b] : undefined), cp = { ...cps }, k = M.priceKey(b, code);
        if (spr == null || spr === "") delete cp[k]; else cp[k] = +spr;
        OTYPES.forEach(([t]) => { const v = cps[b + ":" + src + ":" + t], kk = b + ":" + code + ":" + t; if (v == null || v === "" || !M.chTypes(b, code).includes(t)) delete cp[kk]; else cp[kk] = +v; });
        if (!same(cp, cps)) c2.customPrices = cp; if (Object.keys(c2).length) await put("products", r.id, c2); }
      // the other channel's categories replace this channel's
      for (const c of cats) { const ia = c.inactiveBranchIds || [];
        if (ia.includes("only:" + b) && ia.filter((k: string) => String(k).startsWith("only:")).length === 1) await remove("categories", c.id);
        else await put("categories", c.id, { inactiveBranchIds: [...ia.filter((k: string) => k !== "only:" + b), "x:" + b] }); }
      const srcCats = M.chCats(src, b), nid: Record<string, string> = {}, stamp = stampNow(); srcCats.forEach((c, k) => { nid[c.id] = "cat_" + code + "_" + stamp + k; });
      for (const c of [...srcCats.filter(x => !catPar(x)), ...srcCats.filter(x => catPar(x))]) await put("categories", nid[c.id], { name: c.name, nameAr: c.nameAr || null, brandId: c.brandId || null, imageUrl: catPar(c) ? null : c.imageUrl || null, sort: c.sort, channel: code, productIds: [...(c.productIds || [])], reference: catPar(c) && nid[catPar(c)] ? "sub:" + nid[catPar(c)] : null,
        inactiveBranchIds: [...(c.inactiveBranchIds || []).filter((x: string) => !/^(only|x):/.test(x)).map((x: string) => x.endsWith(":" + src) ? x.slice(0, -src.length) + code : x), ...(code === "online" ? [] : ["only:" + b])] });
    } catch { setErr("Couldn't copy. Only the owner or an admin can change the menu."); }
    setBusy("");
  }

  const others = M.scFor(b).filter(c => scCode(c) !== code), topCats = catRows.filter(x => !x.sub).map(x => x.c);
  const where = ch.kind === "online" ? `${s.brands.find(x => x.id === ch.brandId)?.name || ""} · all stores` : [s.brands.find(x => x.id === br?.brandId)?.name, br?.name].filter(Boolean).join(" · ");
  return (
    <>
      <Link to="/channels" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Sales channels</Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{ch.name}</h1>{busy && <Badge variant="warning">{busy}</Badge>}</div>
          <p className="mt-1 text-sm text-gray-500">{where} · {types.map(t => t[1]).join(", ")}</p>
        </div>
        <div className="flex gap-2">
          {others.length > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="secondary" className="gap-1.5">Copy from<RiArrowDownSLine className="size-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">{others.map(c => <DropdownMenuItem key={c.id} onClick={() => { void copyFrom(scCode(c)); }}>{c.name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}
          <Button variant="secondary" onClick={() => setSettings(true)}>Settings</Button>
        </div>
      </div>
      <Err t={err} />

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="self-start p-0">
          <div className="flex items-center gap-2 border-b border-gray-200 px-4 py-3 dark:border-gray-800">
            <span className="font-medium text-gray-900 dark:text-gray-50">Categories</span><span className="text-xs text-gray-500">{topCats.filter(catOn).length} of {topCats.length} on</span>
            <Button className="ml-auto gap-1.5 px-2.5 py-1.5" onClick={() => setEdit(null)}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />Add</Button>
          </div>
          {cats.length > 3 && <div className="border-b border-gray-200 px-4 py-3 dark:border-gray-800"><Input type="search" placeholder="Search categories" value={cq} onChange={e => setCq(e.target.value)} /></div>}
          <div className="max-h-[65vh] overflow-y-auto">
            {!cats.length ? <p className="px-4 py-8 text-center text-sm text-gray-500">No categories yet. Add the first category of the {ch.name} menu.</p>
              : !catRows.length ? <p className="px-4 py-8 text-center text-sm text-gray-500">No categories match.</p>
              : catRows.map(({ c, sub }) => { const on = catOn(c), sib = cats.filter(x => catPar(x) === catPar(c)), i = sib.findIndex(x => x.id === c.id); return (
                <div key={c.id} className={cx("flex items-center gap-2.5 border-b border-gray-100 px-4 py-2 text-sm last:border-0 dark:border-gray-800", sub && "pl-10", c.id === cat ? "bg-blue-50 dark:bg-blue-500/10" : "hover:bg-gray-50 dark:hover:bg-gray-900")}>
                  <Switch size="small" checked={on} aria-label={`Show ${c.name}`} onCheckedChange={v => { void change({ ["cat:" + c.id]: { on: v } }); }} />
                  <button type="button" className={cx("min-w-0 flex-1 truncate py-1 text-left font-medium text-gray-900 dark:text-gray-50", !on && "opacity-60")} onClick={() => { setCat(c.id); setIsel(new Set()); }}>{c.name}</button>
                  <More label={`${c.name} actions`}>
                    <DropdownMenuItem disabled={!!cq || i <= 0} onClick={() => moveCat(c, -1)}>Move up</DropdownMenuItem>
                    <DropdownMenuItem disabled={!!cq || i < 0 || i >= sib.length - 1} onClick={() => moveCat(c, 1)}>Move down</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setEdit(c)}>Edit</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-red-600 dark:text-red-500" onClick={() => { void delCat(c); }}>Delete</DropdownMenuItem>
                  </More>
                </div>); })}
          </div>
        </Card>

        <Card className="min-w-0 self-start p-0">
          {!cur ? <div className="px-6 py-14 text-center"><p className="font-medium text-gray-900 dark:text-gray-50">Start the {ch.name} menu</p><p className="mt-1 text-sm text-gray-500">Add a category, then the items it shows.</p>
            <Button className="mt-4 gap-1.5" onClick={() => setEdit(null)}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />Add category</Button></div> : <>
            <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800">
              <span className="font-medium text-gray-900 dark:text-gray-50">{(p => p ? p.name + " › " : "")(cats.find(x => x.id === catPar(cur)))}{cur.name}</span>
              <span className="text-xs text-gray-500">{inCur.filter(p => st(p).on).length} of {inCur.length} on</span>
              <Button className="ml-auto gap-1.5 px-2.5 py-1.5" onClick={() => setAdding(true)}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />Add items</Button>
            </div>
            {!inCur.length ? <div className="px-6 py-14 text-center"><p className="font-medium text-gray-900 dark:text-gray-50">No items in {cur.name}</p><p className="mt-1 text-sm text-gray-500">Pick the items this category shows on the {ch.name} menu.</p></div> : <>
              <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <Label className="flex items-center gap-2 text-sm"><Checkbox checked={!!rows.length && rows.every(p => isel.has(p.id))} onCheckedChange={v => setIsel(v === true ? new Set(rows.map(p => p.id)) : new Set())} />{isel.size ? `${isel.size} selected` : "Select all"}</Label>
                {isel.size > 0 && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="secondary" className="gap-1.5 px-2.5 py-1.5">Actions<RiArrowDownSLine className="size-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => { void setTypesOf(withKids([...isel]), true).then(() => setIsel(new Set())); }}>Turn on</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { void setTypesOf(withKids([...isel]), false).then(() => setIsel(new Set())); }}>Turn off</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-red-600 dark:text-red-500" onClick={() => { void removeItems([...isel]); }}>Remove from {cur.name}</DropdownMenuItem>
                  </DropdownMenuContent></DropdownMenu>}
                <Input type="search" className="w-full sm:ml-auto sm:w-64" placeholder="Search items" value={q} onChange={e => setQ(e.target.value)} />
              </div>
              <TableRoot><Table className="min-w-[640px]">
                <TableHead><TableRow><TableHeaderCell className="w-20 pl-4" /><TableHeaderCell>Item</TableHeaderCell>{types.map(([t, tl]) => <TableHeaderCell key={t}>{tl} <span className="font-normal text-gray-500">· price</span></TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
                <TableBody>{!rows.length ? <TableRow><TableCell colSpan={types.length + 3} className="py-8 text-center text-gray-500">No items match.</TableCell></TableRow>
                  : rows.flatMap(r => [{ r, par: undefined as Row | undefined }, ...M.varKids(r).map(k => ({ r: k, par: r }))]).map(({ r, par }) => {
                    const x = st(r), vk = par ? [] : M.varKids(r), nm = par ? ((par.variants || []).find((v: any) => v.productId === r.id)?.name || r.name) : r.name, base = x.price !== "" ? +x.price : x.fallback, links = par ? [] : M.links(r), pos = inCur.findIndex(p => p.id === r.id);
                    return (
                      <TableRow key={r.id} className={cx(!x.on && "opacity-60")}>
                        <TableCell className="pl-4"><div className="flex items-center gap-2">
                          {!par && <Checkbox aria-label={`Select ${nm}`} checked={isel.has(r.id)} onCheckedChange={v => setIsel(o => { const n = new Set(o); if (v === true) n.add(r.id); else n.delete(r.id); return n; })} />}
                          <Switch size="small" checked={x.on} aria-label={`${nm} on the ${ch.name} menu`} className={cx(par && "ml-6")} onCheckedChange={v => { void setTypesOf(par ? [r.id] : withKids([r.id]), v); }} />
                        </div></TableCell>
                        <TableCell className="min-w-44">
                          <span className={cx("block font-medium text-gray-900 dark:text-gray-50", par && "pl-4 font-normal")}>{par && "↳ "}{nm}{!x.stock && <Badge variant="error" className="ml-2">Sold out</Badge>}</span>
                          <span className="text-xs text-gray-500">{vk.length ? `${vk.length} variants below` : money(base)}
                            {links.length > 0 && <button type="button" className="ml-2 text-blue-600 hover:underline dark:text-blue-500" onClick={() => setItem(r.id)}>{links.length} modifier{links.length === 1 ? "" : "s"}</button>}</span>
                        </TableCell>
                        {types.map(([t, tl]) => <TableCell key={t}>{!vk.length && <div className="flex items-center gap-2">
                          <Switch size="small" checked={x.types[t]} aria-label={`${nm} as ${tl}`} onCheckedChange={v => { void change({ [r.id]: { ["t_" + t]: v } }); }} />
                          <PriceIn v={x.tprices[t]} ph={base} dis={!x.types[t]} label={`${nm} ${tl} price`} onSet={v => { void change({ [r.id]: { ["tp_" + t]: v } }); }} /></div>}</TableCell>)}
                        <TableCell className="text-right">
                          <More label={`${nm} actions`}>
                            <DropdownMenuItem onClick={() => { void change({ [r.id]: { stock: !x.stock } }); }}>{x.stock ? `Sold out at ${br?.name || "this store"}` : "Back in stock"}</DropdownMenuItem>
                            {Object.values(x.tprices).some(Boolean) && <DropdownMenuItem onClick={() => { void change({ [r.id]: Object.fromEntries(types.map(([t]) => ["tp_" + t, ""])) }); }}>Same price for all order types</DropdownMenuItem>}
                            {links.length > 0 && <DropdownMenuItem onClick={() => setItem(r.id)}>Modifiers</DropdownMenuItem>}
                            {!par && <><DropdownMenuItem disabled={!!qq || pos <= 0} onClick={() => moveItem(r.id, -1)}>Move up</DropdownMenuItem>
                              <DropdownMenuItem disabled={!!qq || pos < 0 || pos >= inCur.length - 1} onClick={() => moveItem(r.id, 1)}>Move down</DropdownMenuItem>
                              <DropdownMenuSeparator /><DropdownMenuItem className="text-red-600 dark:text-red-500" onClick={() => { void removeItems([r.id]); }}>Remove from {cur.name}</DropdownMenuItem></>}
                          </More>
                        </TableCell>
                      </TableRow>); })}
                </TableBody>
              </Table></TableRoot>
              <p className="px-4 py-3 text-xs text-gray-500">An empty price box uses the item's own price. Prices and switches here apply to {ch.name}{ch.kind === "online" ? "" : ` at ${br?.name || "this store"}`} only, unless you pick more channels when asked.</p>
            </>}
          </>}
        </Card>
      </div>

      {item && <ModifiersDrawer r={s.products.find(x => x.id === item && live(x))} M={M} types={types} grpTypes={grpTypes} optSt={optSt} change={change} where={[where, ch.name].join(" · ")} onClose={() => setItem("")} />}
      {edit !== false && <CategoryDialog s={s} M={M} b={b} code={code} c={edit} cats={cats} onClose={() => setEdit(false)} onNew={id => setCat(id)} />}
      {adding && cur && <AddItems s={s} M={M} c={cur} onClose={() => setAdding(false)} />}
      <Deleted what="categories" col="categories" rows={s.categories.filter(c => c.deleted && c.channel === code && catAt(c, b))} sub={r => `${(r.productIds || []).length} items${catPar(r) ? " · sub-category" : ""}`} />
      {settings && <ChannelDialog s={s} M={M} b={b} code={code} onClose={() => setSettings(false)} onSaved={c => { void nav(`/channels/${b}/${c}`); }} onDeleted={() => { void nav("/channels"); }} />}
      {ask && <ScopeAsk s={s} M={M} b={b} code={code} onDone={v => ask(v)} />}
    </>
  );
}

function ModifiersDrawer({ r, M, types, grpTypes, optSt, change, where, onClose }: {
  r?: Row; M: M; types: [string, string][]; where: string; onClose: () => void; change: (w: Work) => Promise<void>;
  grpTypes: (l: any) => Record<string, boolean>; optSt: (p: Row, o: Row) => { on: boolean; types: Record<string, boolean>; tprices: Record<string, string> };
}) {
  if (!r) return null;
  const ls = M.links(r);
  const rule = (l: any) => { const mn = +l.min || 0, mx = +l.max || 0; return mn && mx && mn === mx ? `Choose ${mn}` : mn && mx ? `Choose ${mn} to ${mx}` : mn ? `At least ${mn}` : mx ? `Up to ${mx}` : "Optional"; };
  return (
    <Drawer open onOpenChange={o => !o && onClose()}>
      <DrawerContent className="sm:max-w-3xl">
        <DrawerHeader><DrawerTitle>{r.name} · modifiers</DrawerTitle><DrawerDescription className="mt-1 text-sm">{where}. Switch groups or options off for some order types, or give an option its own price here.</DrawerDescription></DrawerHeader>
        <DrawerBody>
          {!ls.length ? <p className="text-sm text-gray-500">This item has no modifiers.</p> : <TableRoot><Table className="min-w-[560px]">
            <TableHead><TableRow><TableHeaderCell>Modifier · option</TableHeaderCell>{types.map(([t, tl]) => <TableHeaderCell key={t}>{tl}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{ls.flatMap((l: any) => { const os = M.modOptions(l.modifierId), gt = grpTypes(l), gOn = types.some(([t]) => gt[t]); return [
              <TableRow key={l.modifierId} className={cx("bg-gray-50 dark:bg-gray-900", !gOn && "opacity-60")}>
                <TableCell><div className="flex flex-wrap items-center gap-2">
                  <Switch size="small" checked={gOn} aria-label={`${M.modName(l.modifierId)} on this menu`} onCheckedChange={v => { void change({ ["mg:" + r.id + "|" + l.modifierId]: Object.fromEntries(types.map(([t]) => ["to_" + t, v])) }); }} />
                  <span className="font-medium text-gray-900 dark:text-gray-50">{M.modName(l.modifierId)}</span><Badge variant="neutral">{rule(l)}</Badge>{+l.free > 0 && <Badge variant="neutral">{l.free} free</Badge>}</div></TableCell>
                {types.map(([t, tl]) => <TableCell key={t}><Switch size="small" checked={gt[t]} aria-label={`${M.modName(l.modifierId)} for ${tl}`} onCheckedChange={v => { void change({ ["mg:" + r.id + "|" + l.modifierId]: { ["to_" + t]: v } }); }} /></TableCell>)}
              </TableRow>,
              ...os.map(o => { const x = optSt(r, o), ob = +o.price || 0; return (
                <TableRow key={o.id} className={cx(!x.on && "opacity-60")}>
                  <TableCell><div className="flex items-center gap-3 pl-4">
                    <Switch size="small" checked={x.on} aria-label={String(o.name)} onCheckedChange={v => { void change({ ["mo:" + r.id + "|" + o.id]: { on: v, ...Object.fromEntries(types.map(([t]) => ["to_" + t, v])) } }); }} />
                    <span><span className="block text-gray-900 dark:text-gray-50">{o.name}</span><span className="text-xs text-gray-500">{ob ? money(ob) : "Free"}</span></span></div></TableCell>
                  {types.map(([t, tl]) => <TableCell key={t}><div className="flex items-center gap-2">
                    <Switch size="small" checked={x.types[t]} aria-label={`${o.name} for ${tl}`} onCheckedChange={v => { const on2 = types.some(([y]) => y === t ? v : x.types[y]); void change({ ["mo:" + r.id + "|" + o.id]: { ["to_" + t]: v, on: on2 } }); }} />
                    <PriceIn v={x.tprices[t]} ph={ob} dis={!x.types[t]} label={`${o.name} ${tl} price`} onSet={v => { void change({ ["mo:" + r.id + "|" + o.id]: { ["tp_" + t]: v } }); }} /></div></TableCell>)}
                </TableRow>); })]; })}
            </TableBody>
          </Table></TableRoot>}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
}

/** a channel category: name, localized name, and a parent when it's a sub-category (its picture is kept as it is) */
function CategoryDialog({ s, M, b, code, c, cats, onClose, onNew }: { s: S; M: M; b: string; code: string; c: Row | null; cats: Row[]; onClose: () => void; onNew: (id: string) => void }) {
  const [name, setName] = useState(String(c?.name || "")), [nameAr, setNameAr] = useState(String(c?.nameAr || "")), [par, setPar] = useState(catPar(c || undefined)), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const hasSubs = !!c && M.subIds(c.id).length > 0, parents = cats.filter(x => !catPar(x) && x.id !== c?.id), img = c?.imageUrl || "";
  async function save() {
    setErr(""); if (!name.trim()) return setErr("Enter a name.");
    const data: any = { name: name.trim(), nameAr: nameAr.trim() || null, imageUrl: par ? null : img || null };
    let id = c?.id || "";
    if (c) {
      if (par) { const p = s.categories.find(x => x.id === par); if (!p || par === c.id) return setErr("Choose another category."); if (catPar(p)) return setErr("Choose a main category."); if (hasSubs) return setErr("This category has sub-categories, so it can't go under another category."); data.reference = "sub:" + p.id; }
      else if (catPar(c)) data.reference = null;
    } else if (par) {
      const p = s.categories.find(x => x.id === par); if (!p) return setErr("Choose the category."); const mine = s.categories.filter(x => live(x) && catPar(x) === p.id);
      Object.assign(data, { channel: p.channel, reference: "sub:" + p.id, productIds: [], inactiveBranchIds: (p.inactiveBranchIds || []).filter((k: string) => String(k).startsWith("only:")), brandId: p.brandId || null, sort: Math.max(0, ...mine.map(x => +x.sort || 0)) + 10 });
      id = "cat_" + p.channel + "_" + Date.now().toString(36);
    } else {
      const mine = s.categories.filter(x => live(x) && x.channel === code);
      Object.assign(data, { channel: code, productIds: [], sort: Math.max(0, ...mine.map(x => +x.sort || 0)) + 10, ...(code !== "online" ? { inactiveBranchIds: ["only:" + b] } : {}) });
      id = "cat_" + code + "_" + Date.now().toString(36);
    }
    setBusy(true);
    try { await put("categories", id, data); if (!c) onNew(id); onClose(); } catch { setErr("Couldn't save. Only the owner or an admin can change the menu."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{c ? "Edit category" : "Add category"}</DialogTitle><DialogDescription className="mt-1 text-sm">Menu categories belong to this channel's menu only; Catalog categories stay as they are.</DialogDescription></DialogHeader>
          <div className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col space-y-2"><Label htmlFor="cc-name" className="font-medium">Name</Label><Input id="cc-name" value={name} onChange={e => setName(e.target.value)} /></div>
            <div className="flex flex-col space-y-2"><Label htmlFor="cc-ar" className="font-medium">Name localized</Label><Input id="cc-ar" dir="auto" value={nameAr} onChange={e => setNameAr(e.target.value)} /></div>
            {!hasSubs && <div className="flex flex-col space-y-2"><Label htmlFor="cc-par" className="font-medium">Inside</Label>
              <Select value={par || "__main"} onValueChange={v => setPar(v === "__main" ? "" : v)}><SelectTrigger id="cc-par"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="__main">Nothing (a main category)</SelectItem>{parents.map(x => <SelectItem key={x.id} value={x.id}>{String(x.name)}</SelectItem>)}</SelectContent></Select></div>}
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** pick the items of a channel category: ticked = in it (variants come with their item) */
function AddItems({ s, M, c, onClose }: { s: S; M: M; c: Row; onClose: () => void }) {
  const have = new Set<string>((c.productIds || []).map(M.root)), kidIds = new Set(s.products.filter(live).flatMap(x => (x.variants || []).map((v: any) => v.productId).filter(Boolean)));
  const prods = s.products.filter(p => live(p) && !kidIds.has(p.id)), [on, setOn] = useState<Set<string>>(new Set(have)), [q, setQ] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const qq = q.trim().toLowerCase(), catName = (id: string) => String(s.categories.find(x => x.id === id)?.name || "No category"), groups: Record<string, Row[]> = {};
  prods.filter(p => !qq || `${p.name} ${p.sku || ""}`.toLowerCase().includes(qq)).forEach(p => (groups[catName(p.categoryId)] ||= []).push(p));
  const add = [...on].filter(x => !have.has(x)), rm = [...have].filter(x => !on.has(x));
  const priceOf = (p: Row) => { const k = M.varKids(p); return k.length ? "From " + money(Math.min(...k.map(x => +x.price || 0))) : p.pricingMethod === "open" ? "Open price" : money(p.price); };
  async function save() {
    setBusy(true); setErr("");
    try { await put("categories", c.id, { productIds: [...(c.productIds || []).filter((x: string) => on.has(M.root(x))), ...add] }); onClose(); } catch { setErr("Couldn't save."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>Items in {c.name}</DialogTitle><DialogDescription className="mt-1 text-sm">Tick the items this category shows. Variants come with their item.</DialogDescription></DialogHeader>
        <Input type="search" className="mt-4" placeholder="Search items" value={q} onChange={e => setQ(e.target.value)} />
        <div className="mt-4 max-h-[55vh] space-y-5 overflow-y-auto pr-1">{!Object.keys(groups).length ? <p className="py-8 text-center text-sm text-gray-500">No items.</p> : Object.keys(groups).sort().map(g => { const ps = groups[g].sort(bySort), allOn = ps.every(p => on.has(p.id)); return (
          <div key={g}>
            <div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium text-gray-900 dark:text-gray-50">{g}</span>
              <button type="button" className="text-sm text-blue-600 hover:underline dark:text-blue-500" onClick={() => setOn(o => { const n = new Set(o); ps.forEach(p => { if (allOn) n.delete(p.id); else n.add(p.id); }); return n; })}>{allOn ? "Clear" : "Select all"}</button></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">{ps.map(p => (
              <Label key={p.id} className={cx("flex cursor-pointer items-center gap-3 rounded-md border p-2", on.has(p.id) ? "border-blue-500" : "border-gray-200 dark:border-gray-800")}>
                <Checkbox checked={on.has(p.id)} onCheckedChange={v => setOn(o => { const n = new Set(o); if (v === true) n.add(p.id); else n.delete(p.id); return n; })} />
                <span className="min-w-0"><span className="block truncate font-medium text-gray-900 dark:text-gray-50">{p.name}</span><span className="text-xs text-gray-500">{priceOf(p)}</span></span></Label>))}</div>
          </div>); })}</div>
        <Err t={err} />
        <DialogFooter className="mt-6 items-center sm:justify-between">
          <span className="text-sm text-gray-500">{on.size} in this category{add.length ? ` · ${add.length} to add` : ""}{rm.length ? ` · ${rm.length} to remove` : ""}</span>
          <div className="flex gap-2"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button isLoading={busy} disabled={!(add.length || rm.length)} onClick={() => { void save(); }}>Save</Button></div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** where a switch applies: this channel always; tick other channels of this store or other stores */
function ScopeAsk({ s, M, b, code, onDone }: { s: S; M: M; b: string; code: string; onDone: (v: Record<string, string[]> | null) => void }) {
  const [pick, setPick] = useState<Record<string, Set<string>>>({});
  const brs = s.branches.filter(x => live(x) && x.active !== false).map(x => ({ x, chs: [...new Map(M.scFor(x.id).map(c => [scCode(c), c.name])).entries()].filter(([c]) => !(x.id === b && c === code)) })).filter(g => g.chs.length);
  const tog = (bid: string, c: string, v: boolean) => setPick(o => { const n = { ...o, [bid]: new Set(o[bid] || []) }; if (v) n[bid].add(c); else n[bid].delete(c); return n; });
  const go = () => { const map: Record<string, string[]> = { [b]: [code] }; Object.entries(pick).forEach(([bid, set]) => set.forEach(c => (map[bid] ||= []).push(c))); onDone(map); };
  const n = Object.values(pick).reduce((a, x) => a + x.size, 0);
  return (
    <Dialog open onOpenChange={o => !o && onDone(null)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>Where should this change apply?</DialogTitle><DialogDescription className="mt-1 text-sm">This channel gets it. Tick any other channels that should get the same change.</DialogDescription></DialogHeader>
        <div className="mt-4 max-h-[55vh] divide-y divide-gray-200 overflow-y-auto dark:divide-gray-800">{!brs.length ? <p className="py-3 text-sm text-gray-500">No other sales channels.</p> : brs.map(({ x, chs }) => (
          <div key={x.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3"><span className="w-36 text-sm font-medium text-gray-900 dark:text-gray-50">{x.name}</span>
            {chs.map(([c, nm]) => <Label key={c} className="flex items-center gap-2"><Checkbox checked={!!pick[x.id]?.has(c)} onCheckedChange={v => tog(x.id, c, v === true)} />{nm}</Label>)}</div>))}</div>
        <DialogFooter className="mt-6"><Button variant="secondary" onClick={() => onDone(null)}>Cancel</Button><Button onClick={go}>{n ? `Apply to ${n + 1} channels` : "Apply here"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

