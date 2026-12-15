// The ordering rules, the same as the old order.html: opening hours, menu visibility, prices, options, taxes, promotions, delivery zones, time slots.
// Every function takes the loaded menu and the order as it stands (order type and store), and changes nothing.
import { addDay, dayStart, dowOf, wall } from "@/skwyd/ui/date-lib";
import type { Addr, Branch, CartLine, Category, Menu, Mode, ModOption, Option, Product, Promo, Prices } from "./types";
import { area, inside } from "@/lib/geo";
import { hoursText, openAt } from "@/lib/hours";
import { dLoc, isAr, nm, t } from "./i18n";

/** the store's time zone (the business's, from the server with the menu): opening hours, time slots, promotions and dates
 *  use it, as the server's order check does, whatever the customer's phone clock says */
export const zone = { tz: "Asia/Beirut" };

export interface At { m: Menu; mode: Mode; branch: string }   // branch: the store the order goes to ("" = not chosen yet)

const set = (v: unknown) => v != null && v !== "" && v !== false;
export const typeKey = (mode: Mode) => (mode === "takeaway" ? "pickup" : mode);
export const bcfg = (m: Menu, id?: string | null) => (id && m.cfg.branches?.[id]) || {};
export const modeOn = (m: Menu, mode: Mode, b?: string) => m.cfg.modes?.[mode] !== false && (!b || bcfg(m, b)[mode] !== false);
const MODES: [Mode, string][] = [["delivery", "Delivery"], ["takeaway", "Pickup"], ["dinein", "In-Store"]];
export const modesOn = (m: Menu) => MODES.filter(([k]) => modeOn(m, k)).map(([k, l]) => [k, t(l)] as [Mode, string]);

// ---------- dates and times: dd-mm-yyyy, 12-hour ----------
const p2 = (n: number) => String(n).padStart(2, "0");
export const dmy = (d: Date) => { if (isNaN(+d)) return "—"; const [y, mo, da] = wall(d, zone.tz).date.split("-"); return da + "-" + mo + "-" + y; };
/** in English, for what the store reads (the order's note) */
export const timeEn = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: zone.tz });
export const dayEn = (d: Date) => { const n = wall(Date.now(), zone.tz).date, x = wall(d, zone.tz).date; return x === n ? "Today" : x === addDay(n, 1) ? "Tomorrow" : dmy(d); };
/** in the page's language, for the customer */
export const timeLbl = (d: Date) => d.toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit", timeZone: zone.tz });
export const dayLbl = (d: Date) => { const n = wall(Date.now(), zone.tz).date, x = wall(d, zone.tz).date; return x === n ? t("Today") : x === addDay(n, 1) ? t("Tomorrow") : dmy(d); };

// ---------- opening hours (special days, weekly hours, open/close times: lib/hours) ----------
/** is the store open at a time? also off when web orders or delivery are paused */
export function brOpenNow(b: Branch | undefined, mode: Mode, t = new Date()) {
  if (!b) return true;
  const bs = b.settings || {}; if (bs.webOff) return false; if (mode === "delivery" && bs.pauseDelivery) return false;
  return openAt(b, t, zone.tz);
}
export const brHoursToday = (b?: Branch, d = new Date()) => hoursText(b, d, zone.tz);
/** the hours text shown to the customer, in the page's language */
export const hrsLbl = (s: string) => (isAr() ? s.replace("closed today", t("closed today")).replace("open all day", t("open all day")).replace(/ AM\b/g, " ص").replace(/ PM\b/g, " م") : s);

// ---------- the menu ----------
const chPos = (c: Category, p: Product) => { const ids = c.product_ids || [], k = [p.id, ...(p.variants || []).map(v => v.productId)].map(x => ids.indexOf(x || "")).filter(i => i >= 0); return k.length ? Math.min(...k) : -1; };
const inCat = (c: Category, p: Product) => chPos(c, p) >= 0;   // the Web Ordering channel's own categories
const catOrder = (c: Category) => (a: Product, b: Product) => chPos(c, a) - chPos(c, b);
const off = (ids: string[] | null | undefined, ...keys: string[]) => keys.some(k => (ids || []).includes(k));
export const visible = ({ m, mode, branch: b }: At) => m.products.filter(p => p.pricing_method !== "open" && (!b || (
  !off(p.inactive_branch_ids, b, b + ":online", b + ":online:" + typeKey(mode)) && !off(m.cats.find(c => c.id === p.category_id)?.inactive_branch_ids, b, b + ":online"))));
/** the order type's web price, else the web menu's price, else the store price */
export const priceOf = ({ mode, branch: b }: At, p: Product) => { const cp: Prices = p.custom_prices || {}, ot = b && cp[b + ":online:" + typeKey(mode)], w = b && cp[b + ":online"], c = b && cp[b];
  return set(ot) ? +(ot as number) : set(w) ? +(w as number) : set(c) ? +(c as number) : +p.price; };
export const oos = (at: At, p?: Product): boolean => !!at.branch && !!p && ((p.out_of_stock_branch_ids || []).includes(at.branch) || (!!p.combo && !comboOk(at, p)));   // a combo with a group sold out can't be ordered
/** variants are full products linked from their parent; only the parent is listed and it asks for the variant */
const kidIds = (m: Menu) => new Set(m.products.flatMap(p => (p.variants || []).map(v => v.productId).filter(Boolean) as string[]));
export const kidsOf = (at: At, p: Product) => { const ok = visible(at); return (p.variants || []).map(v => ({ name: v.name, p: ok.find(x => x.id === v.productId) as Product })).filter(x => x.p && !oos(at, x.p)); };
export const isMine = (p: Product, i: CartLine) => i.productId === p.id || (p.variants || []).some(v => v.productId === i.productId);
export const hasMods = (m: Menu, p: Product) => (p.modifiers || []).some(l => m.mgroups[l.modifierId]);
const catPar = (c?: Category) => { const r = String(c?.reference || ""); return r.startsWith("sub:") ? r.slice(4) : ""; };

interface Section { c: Category; list: Product[]; subs: [Category, Product[]][]; n: number }
/** the categories to show and their items (sub-categories show inside their category, under their own heading) */
export function sections(at: At, q: string, soldOut: boolean): Section[] {
  const { m, branch: b } = at, kids = kidIds(m), ql = q.trim().toLowerCase();
  const vis = visible(at).filter(p => !kids.has(p.id) && (!(p.variants || []).some(v => v.productId) || kidsOf(at, p).length) && (soldOut || !oos(at, p)) && (!ql || [p.name, p.description, p.name_ar, p.description_ar].join(" ").toLowerCase().includes(ql)));
  const onC = m.cats.filter(c => !(b && off(c.inactive_branch_ids, b, b + ":online")));
  const isTop = (c: Category) => !catPar(c) || !onC.some(x => x.id === catPar(c));
  const subsOf = (id: string) => onC.filter(c => catPar(c) === id && !isTop(c) && vis.some(p => inCat(c, p)));
  return onC.filter(c => isTop(c) && (vis.some(p => inCat(c, p)) || subsOf(c.id).length)).map(c => {
    const list = vis.filter(p => inCat(c, p)).sort(catOrder(c)), subs = subsOf(c.id).map(sc => [sc, vis.filter(p => inCat(sc, p)).sort(catOrder(sc))] as [Category, Product[]]);
    return { c, list, subs, n: list.length + subs.reduce((a, [, l]) => a + l.length, 0) }; });
}

// ---------- combos: each group asks its items once per pick (a group of 2 drinks: "Drink 1 of 2", "Drink 2 of 2") ----------
interface ComboItem { p: Product; extra: number; oos: boolean }
interface Slot { key: string; groupId: string; title: string; items: ComboItem[] }
/** the combo's choices at this store: the group's items sold here (they needn't be on the web menu), sold out ones shown but not picked */
export function comboSlots(at: At, p: Product): Slot[] {
  const { m, mode, branch: b } = at, kt = b + ":online:" + typeKey(mode);
  return (p.combo?.groups || []).flatMap(g => { const n = Math.max(1, Math.round(+(g.pick || 1)) || 1);
    const items = (g.items || []).map(it => { const q = m.products.find(x => x.id === it.productId);
      if (!q || q.deleted || q.active === false || q.combo || (b && off(q.inactive_branch_ids, b, b + ":online", kt))) return null;
      return { p: q, extra: Math.max(0, +(it.extra || 0) || 0), oos: !!b && (q.out_of_stock_branch_ids || []).includes(b) }; }).filter(Boolean) as ComboItem[];
    return Array.from({ length: n }, (_, k) => ({ key: g.id + ":" + k, groupId: g.id, title: (g.name || t("Choice")) + (n > 1 ? " " + t("{n} of {m}", { n: k + 1, m: n }) : ""), items })); });
}
const comboOk = (at: At, p: Product) => { const s = comboSlots(at, p); return s.length > 0 && s.every(x => x.items.some(i => !i.oos)); };

// ---------- options (modifiers) ----------
export interface Link { modifierId: string; min: number; max: number; free: number; multi: boolean; list: Option[] }
export function modData(at: At, p: Product): Link[] {
  const { m, mode, branch: b } = at, links = (p.modifiers || []).filter(l => m.mgroups[l.modifierId]), ids = new Set(links.map(l => l.modifierId)), kt = b + ":online:" + typeKey(mode);
  const opts = m.mopts.filter((o: ModOption) => ids.has(o.modifier_id) && !(b && off(o.inactive_branch_ids, b, b + ":online", kt)) && !(b && (o.out_of_stock_branch_ids || []).includes(b)))
    .sort((x, y) => (x.sort ?? 999) - (y.sort ?? 999) || x.name.localeCompare(y.name))
    .filter(o => { const l = links.find(x => x.modifierId === o.modifier_id), s = l?.opts?.[o.id] || {}; return !(b && (off(s.off, b + ":online", kt) || (l?.offTypes || []).includes(kt))); })
    .filter(o => !(links.find(l => l.modifierId === o.modifier_id)?.excluded || []).includes(o.id))
    .map(o => { const s = links.find(l => l.modifierId === o.modifier_id)?.opts?.[o.id] || {}, sp0 = b && (s.price || {})[kt], sp = set(sp0) ? sp0 : b && (s.price || {})[b + ":online"];
      const c = set(sp) ? sp : b && ((o.custom_prices || {})[b + ":online"] ?? (o.custom_prices || {})[b]);
      return { id: o.id, modifierId: o.modifier_id, name: o.name, price: set(c) ? +(c as number) : +(o.price || 0) || 0 }; });
  return links.map(l => ({ modifierId: l.modifierId, min: +(l.min || 0) || 0, max: +(l.max || 0) || 0, free: +(l.free || 0) || 0, multi: !!l.multi, list: opts.filter(o => o.modifierId === l.modifierId) })).filter(l => l.list.length);
}
export const itRule = (l: Link) => { const mn = l.min, mx = l.max; if (mn && mx && mn === mx) return t("Choose {n}", { n: mn }); if (mn && mx) return t("Choose {n} to {m}", { n: mn, m: mx }); if (mn) return t("Choose at least {n}", { n: mn }); if (mx) return t("Choose up to {n}", { n: mx }); return t("Optional"); };
/** the same line in the basket: same item, same options (and the same note) */
export const lineKey = (productId: string, options?: Option[], note?: string) => productId + "|" + (options || []).map(x => x.id).sort().join(",") + "|" + (note || "");
/** a basket or order line's item name on screen: the menu's Arabic name on the Arabic page (the line itself keeps the English one the restaurant gets) */
export const lineNm = (m: Menu, i: { productId?: string; name?: string }) => (isAr() && m.products.find(p => p.id === i.productId)?.name_ar?.trim()) || i.name || "";
/** an option's name on screen, the same way */
export const optNm = (m: Menu, x: { id: string; name: string }) => (isAr() && m.mopts.find(o => o.id === x.id)?.name_ar?.trim()) || x.name;
/** one line per option ("2× Cheese"), then the item note */
export function modLines(i: CartLine, m?: Menu) { if (m && isAr() && Array.isArray(i.options) && i.options.length) i = { ...i, options: i.options.map(x => ({ ...x, name: optNm(m, x) })) }; return modLinesEn(i).map(x => (x.startsWith("Note: ") ? t("Note:") + " " + x.slice(6) : x)); }
function modLinesEn(i: CartLine) {
  if (Array.isArray(i.options) && i.options.length) { const t: { name: string; n: number }[] = []; i.options.forEach(x => { const f = t.find(y => y.name === x.name); if (f) f.n++; else t.push({ name: x.name, n: 1 }); });
    return [...t.map(x => (x.n > 1 ? x.n + "× " : "") + x.name), ...(i.note ? ["Note: " + i.note] : [])]; }
  const l = String(i.mods || "").split(" · ").flatMap(p => (p.startsWith("Note: ") ? [p] : p.split(", "))).map(x => x.trim()).filter(Boolean);
  if (i.note && !l.some(x => x.startsWith("Note: "))) l.push("Note: " + i.note); return l;
}
/** the basket follows the store the order goes to: items not sold there leave, prices are that store's */
/** the options are all still offered at this store for this order type (as on the item page); a combo line's picks are all
 *  sold at this store and in stock, and each pick's own options are offered too. If not, the line leaves, as any item not sold there */
const optsOk = (at: At, p: Product, os?: Option[]) => { if (!os?.length) return true; const ok = new Set(modData(at, p).flatMap(l => l.list.map(x => x.id))); return os.every(o => ok.has(o.id)); };
const picksOk = (at: At, i: CartLine, p?: Product) => { if (!p) return true;
  if (!p.combo) return optsOk(at, p, (i.options || []).filter(o => o.modifierId !== "cmb"));
  const s = comboSlots(at, p);
  return (i.options || []).filter(o => String(o.id).startsWith("cmb:")).every(o => { const [, g, pid] = String(o.id).split(":"), id = o.productId || pid;
    const it = s.find(x => x.groupId === g)?.items.find(y => y.p.id === id && !y.oos); return !!it && optsOk(at, it.p, o.options); }); };
export const fitCart = (at: At, cart: CartLine[]) => cart.filter(i => { const p = at.m.products.find(x => x.id === i.productId); return visible(at).some(x => x.id === i.productId) && !oos(at, p) && picksOk(at, i, p); })
  .map(i => { const p = at.m.products.find(x => x.id === i.productId); return p ? { ...i, price: rnd(at.m, priceOf(at, p) + (+(i.optPrice || 0) || 0)) } : i; });

// ---------- money: the basket, taxes, delivery, promotions ----------
/** money rounded to the currency's decimals (2 for USD, 3 for KWD, 0 for LBP…), the same way the prices are shown */
export const rnd = (m: Menu, n: number) => { const d = Math.round(+m.pub.decimals); return +(+n || 0).toFixed(d >= 0 && d <= 4 ? d : 2); };
export const sub = (cart: CartLine[]) => cart.reduce((a, i) => a + i.price * i.qty, 0);
function taxParts({ m, mode }: At, cart: CartLine[]) {
  const ty = typeKey(mode);
  return cart.reduce((a, i) => { const p = m.products.find(x => x.id === i.productId), g = p && m.taxGroups.find(x => x.id === p.tax_group), r = { inc: 0, exc: 0 };
    (g?.tax_ids || []).forEach(tid => { const t = m.taxDef[tid]; if (t && (!t.ot.length || t.ot.includes(ty))) r[t.inc ? "inc" : "exc"] += t.rate; });
    const l = (+i.price || 0) * (+i.qty || 1), base = l / (1 + r.inc); a.tax += l - base + base * r.exc; a.add += base * r.exc; return a; }, { tax: 0, add: 0 });
}
const allIncl = (m: Menu) => !Object.values(m.taxDef).some(t => !t.inc);
const zoneOf = (m: Menu, id: string) => m.zones.find(z => z.id === id);
const fee = (at: At, zoneId: string) => (at.mode === "delivery" ? +(zoneOf(at.m, zoneId)?.fee || 0) || 0 : 0);
export const minOrder = (at: At, zoneId: string, branchId: string) => (at.mode === "delivery" ? +(zoneOf(at.m, zoneId)?.min_order || 0) || 0 : at.mode === "takeaway" ? +(bcfg(at.m, branchId).minPickup || 0) || 0 : 0);

/** a promotion is on now (dates, days, hours), for this order type and store */
export function promoOn(at: At, p: Promo, any = false) {
  const w = wall(Date.now(), zone.tz), t = p2(w.h) + ":" + p2(w.m), f = p.from || "00:00", e = p.to || "23:59", hrs = !!(p.from || p.to);
  const d = hrs && f > e && t <= e ? addDay(w.date, -1) : w.date;   // past midnight in a window that started the day before: that day's date and weekday
  if (p.start && d < p.start) return false; if (p.end && d > p.end) return false;
  if ((p.days || []).length && !(p.days || []).map(String).includes(String(dowOf(d)))) return false;
  if (hrs && (f <= e ? t < f || t > e : t < f && t > e)) return false;
  if (!any && (p.orderTypes || []).length && !(p.orderTypes || []).includes(typeKey(at.mode))) return false;
  return !at.branch || !(p.branchIds || []).length || (p.branchIds || []).includes(at.branch);
}
function promoAmt(at: At, cart: CartLine[], p: Promo, s: number) {
  if (+(p.minOrder || 0) && s < +(p.minOrder || 0)) return 0;
  const units = (ids?: string[]) => cart.filter(i => (ids || []).includes(i.productId)).flatMap(i => Array(Math.max(1, Math.round(+i.qty || 1))).fill(+i.price || 0) as number[]).sort((a, b) => a - b);
  const sum = (a: number[]) => a.reduce((x, v) => x + v, 0), val = +(p.value || 0) || 0;
  const offOf = (base: number) => (p.valueType === "fixed" ? Math.min(val, base) : Math.min((base * val) / 100, +(p.maxDiscount || 0) > 0 ? +(p.maxDiscount || 0) : Infinity));
  if (p.type === "disc") return offOf(s);
  if (p.type === "itemdisc") { const base = sum(cart.filter(i => (p.itemIds || []).includes(i.productId) || (p.categoryIds || []).includes(at.m.products.find(x => x.id === i.productId)?.category_id || "")).map(i => i.price * i.qty));
    return base ? (p.valueType === "fixed" ? Math.min(val, base) : (base * val) / 100) : 0; }
  if (p.type === "bxgy") { const bq = Math.max(1, +(p.buyQty || 1)), gq = Math.max(1, +(p.getQty || 1)), pct = (p.getPct == null ? 100 : +p.getPct) / 100, buy = p.buyIds || [], get = p.getIds || [], buyOnly = buy.filter(id => !get.includes(id));
    if (!buyOnly.length) { const u = units([...new Set([...buy, ...get])]), sets = Math.floor(u.length / (bq + gq)); return sum(u.slice(0, sets * gq)) * pct; }
    const sets = Math.floor(units(buyOnly).length / bq); return sum(units(get).slice(0, sets * gq)) * pct; }
  if (p.type === "freeitem") return sum(units(p.freeIds).slice(0, Math.max(1, +(p.freeQty || 1))));
  if (p.type === "bundle") { const ids = p.bundleIds || []; if (ids.length < 2) return 0; const per = ids.map(id => units([id])); if (per.some(u => !u.length)) return 0;
    const sets = Math.min(...per.map(u => u.length)); return Math.max(0, sum(per.map(u => sum(u.slice(0, sets)))) - sets * (+(p.bundlePrice || 0) || 0)); }
  return 0;
}
/** the best promotion that's on now (worked out like the POS) */
function promoBest(at: At, cart: CartLine[]) {
  if (!cart.length || !at.m.promos.length) return null; const s = sub(cart); let best: { id: string; name: string; amount: number } | null = null;
  for (const p of at.m.promos) { if (!promoOn(at, p)) continue; const a = rnd(at.m, Math.min(promoAmt(at, cart, p, s), s)); if (a > 0 && (!best || a > best.amount)) best = { id: p.id, name: p.name || "Promotion", amount: a }; }
  return best;
}
export function promoLine(m: Menu, p: Promo, money: (n: number | string | undefined) => string) {
  const v = p.valueType === "fixed" ? money(p.value) : (+(p.value || 0) || 0) + "%", L = (a: string[]) => a.slice(0, 3).join(", ");
  const names = (ids?: string[]) => (ids || []).map(id => nm(m.products.find(x => x.id === id))).filter(Boolean) as string[];
  if (p.type === "disc") return +(p.minOrder || 0) ? t("{v} off your order over {x}", { v, x: money(p.minOrder) }) : t("{v} off your order", { v });
  if (p.type === "itemdisc") { const n = [...names(p.itemIds), ...((p.categoryIds || []).map(id => nm(m.cats.find(c => c.id === id))).filter(Boolean) as string[])]; return t("{v} off {x}", { v, x: n.length ? L(n) : t("selected items") }); }
  if (p.type === "bxgy") { const b = names(p.buyIds), g = names(p.getIds), pc = p.getPct == null ? 100 : +p.getPct; return t("Buy {n} {x}, get {m} {y} {z}", { n: +(p.buyQty || 1), x: L(b), m: +(p.getQty || 1), y: L(g), z: pc >= 100 ? t("free") : t("{p}% off", { p: pc }) }).replace(/\s+/g, " ").replace(" ,", ","); }
  if (p.type === "freeitem") { const n = names(p.freeIds); return t("Free {x}", { x: n.length ? L(n) : t("item") }) + (+(p.minOrder || 0) ? " " + t("on orders over {x}", { x: money(p.minOrder) }) : ""); }
  if (p.type === "bundle") { const n = names(p.bundleIds); return t("{x} for {y}", { x: n.length ? L(n) : t("Bundle"), y: money(p.bundlePrice) }); }
  return "";
}
/** what the customer pays: the basket, taxes added on top, delivery, minus the promotion */
export function totals(at: At, cart: CartLine[], zoneId: string) {
  const s = sub(cart), tp = taxParts(at, cart), pb = promoBest(at, cart), f = fee(at, zoneId), disc = pb?.amount || 0;
  const tf = s > 0 ? Math.max(0, 1 - Math.min(disc, s) / s) : 1;   // a promotion lowers the taxed amount: tax shrinks by the share of the subtotal taken off (as the server works it out)
  return { sub: s, subShown: allIncl(at.m) ? s : s + tp.add * tf, tax: rnd(at.m, tp.tax * tf), fee: f, promo: pb, disc, grand: rnd(at.m, Math.max(0, s + f + tp.add * tf - disc)) };
}

// ---------- delivery: zones and addresses ----------
export const zoneList = (m: Menu) => m.zones.filter(z => modeOn(m, "delivery", z.branch_id) && Array.isArray(z.polygon) && z.polygon.length >= 3);
/** the zone an address is in; where zones overlap, the smallest (most precise) one */
export const zoneAt = (m: Menu, lat?: number, lng?: number) => (lat == null || lng == null ? undefined
  : zoneList(m).filter(z => inside([lat, lng], z.polygon as [number, number][])).sort((a, b) => area(a.polygon as [number, number][]) - area(b.polygon as [number, number][]))[0]);
export const addrLine = (a: Partial<Addr>) => [a.street, a.building && t("Bldg") + " " + a.building, a.floor && t("Floor") + " " + a.floor].filter(Boolean).join(", ") || (a.lat ? t("Pinned on the map") : "");
/** one line the store and call center can read and split again: "[Home] Hamra · Bldg: … · Floor: … · Info: …" */
export const addrJoin = (a: Partial<Addr>) => { const c = (v?: string) => String(v || "").replace(/\s*·\s*/g, ", ").trim();
  return [c(a.label) ? "[" + c(a.label).replace(/[[\]]/g, "") + "]" : "", [c(a.street), c(a.building) && "Bldg: " + c(a.building), c(a.floor) && "Floor: " + c(a.floor), c(a.door) && "Door: " + c(a.door), c(a.extra) && "Info: " + c(a.extra)].filter(Boolean).join(" · ")].filter(Boolean).join(" "); };

// ---------- scheduled orders: the next days and the times the store is open ----------
export function slots(m: Menu, b: Branch | undefined, mode: Mode) {
  const out: { day: Date; ts: Date[] }[] = [], co = m.cfg.checkout || {}, prep = +(bcfg(m, b?.id).prep || 20) || 20, days = Math.max(0, Math.min(14, +(co.scheduleDays ?? 3))), step = +(co.slot || 30) || 30, now = Date.now() + prep * 60000;
  const today = wall(Date.now(), zone.tz).date;   // the store's days and times, not the phone's
  for (let d = 0; d <= days; d++) { const date = addDay(today, d), day = dayStart(date, zone.tz), end = +dayStart(addDay(date, 1), zone.tz);
    const ts: Date[] = []; for (let x = +day; x < end; x += step * 60000) { const t = new Date(x); if (x > now && brOpenNow(b, mode, t)) ts.push(t); }
    if (ts.length) out.push({ day, ts }); }
  return out;
}
export function payList(m: Menu, mode: Mode): [string, string, "cash" | "card"][] {
  const p = m.cfg.checkout?.pay || {}, l: [string, string, "cash" | "card"][] = [];
  if (p.cash !== false) l.push(["Cash", mode === "delivery" ? "Pay the driver" : "Pay at the counter", "cash"]);
  if (p.card) l.push(["Card", mode === "delivery" ? "Card machine on delivery" : "Pay by card at the counter", "card"]);
  return l.length ? l : [["Cash", "", "cash"]];
}

// ---------- order tracking ----------
const TFIN = ["closed", "done"];
export const TBAD = ["void", "voided", "declined", "returned", "refund"];
export const tkLive = (o?: { status?: string }) => !!o && !TFIN.includes(o.status || "") && !TBAD.includes(o.status || "");
export const tkSteps = (o: { status?: string; type?: string }): [string, string][] => tkStepsEn(o).map(([a, b]) => [t(a), t(b)]);
function tkStepsEn(o: { status?: string; type?: string }): [string, string][] {
  const t = o.type || "delivery", last: [string, string] = t === "delivery" ? ["Delivered", "Enjoy your meal!"] : t === "pickup" ? ["Picked up", "Thanks for ordering with us"] : ["Served", "Enjoy your meal!"];
  return [["Order placed", o.status === "review" ? "Waiting for the restaurant to confirm your order" : "Waiting for the restaurant to accept"], ["Preparing", "The kitchen is preparing your order"],
    [t === "delivery" ? "On its way" : t === "pickup" ? "Ready for pickup" : "Ready", t === "delivery" ? "Your order is ready and heading to you" : "Your order is ready"], last];
}
export const tkStep = (o: { status?: string; type?: string; dispatched_at?: string; ready?: boolean }) => (TBAD.includes(o.status || "") ? -1 : TFIN.includes(o.status || "") ? 3 : o.status === "active" ? ((o.type === "delivery" ? o.dispatched_at : o.ready) ? 2 : 1) : 0);
export const tkTitle = (o: { status?: string; type?: string; dispatched_at?: string; ready?: boolean }) => (TBAD.includes(o.status || "") ? (o.status === "declined" ? t("Order declined") : t("Order cancelled")) : tkSteps(o)[tkStep(o)][0]);
export const OST: Record<string, [string, "w" | "a" | "c" | "bad"]> = { review: ["Waiting for confirmation", "w"], pending: ["Waiting for the store", "w"], active: ["Being prepared", "a"], closed: ["Completed", "c"], done: ["Completed", "c"],
  void: ["Cancelled", "bad"], voided: ["Cancelled", "bad"], declined: ["Declined", "bad"], returned: ["Returned", "bad"] };

// ---------- the customer ----------
/** one Name field: the first word is kept as first name, the rest as last name */
export const splitName = (n: string) => { const w = String(n || "").trim().replace(/\s+/g, " ").split(" "); return { first_name: w[0] || "", last_name: w.slice(1).join(" ") || null }; };
