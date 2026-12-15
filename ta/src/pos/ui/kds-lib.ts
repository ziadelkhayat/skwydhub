"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// kds-lib.ts: what the kitchen display shows (Kds.tsx). Each order of this store that has gone to the kitchen is a ticket with the
// lines this station makes (Manage → Kitchen Flows: a station takes some categories; none = every item). The order keeps each
// station's progress in orders.kds[station] = { done: { line key: qty done }, at: last bump, voids: voided lines seen, voidOk }
// (2026-12-14-kitchen-display.sql): the database merges one station's entry into the others'.
import type { Data, Row } from "../lib/db";
import { appSet, modLines, printerHas, type Printer } from "../lib/print";

type Station = { id: string; name: string; categoryIds?: string[]; branchIds?: string[]; deleted?: boolean };
export type StKds = { done?: Record<string, number>; at?: string; voids?: number; voidOk?: boolean };
export type Line = { key: string; name: string; qty: number; left: number; opts: string[] };
export type Ticket = { o: Row; lines: Line[]; voids: { name: string; qty: number; opts: string[] }[]; start: number; added: boolean; voided: boolean; k: StKds; voidCount: number; late: 0 | 1 | 2 };

export const ALL = "all";
// Manage → Kitchen Flows: the stations and when a ticket turns amber (warn) and red (late), in minutes
const flows = (S: Data) => { const d: any = S.settings.find(x => x.id === "kitchen_flows") || {};
  return { stations: ((d.stations || []) as Station[]).filter(s => !s.deleted && s.name), warn: +d.warn > 0 ? +d.warn : 10, late: +d.late > 0 ? +d.late : 20 }; };
export const stationsAt = (S: Data, branchId?: string) => flows(S).stations.filter(s => !(s.branchIds || []).length || (!!branchId && s.branchIds!.includes(branchId)));

// one line of the kitchen: the same item with the same choices and note, however many times it was added
const lineKey = (i: any) => [i.productId || i.name || "", (Array.isArray(i.options) ? i.options.map((x: any) => x.id || x.name) : []).sort().join("."), i.options?.length ? "" : i.mods || "", i.note || ""].join("|");
const takes = (S: Data, st: Station | null, i: any) => !st || printerHas(S, { cats: st.categoryIds || [] } as Printer, i);
const HOURS = 12;   // a ticket older than this leaves the screen (a day's leftovers)
const qtyOf = (i: any) => Math.max(+i.qty || 1, +i.kq || 0);   // kq: the line's quantity before the check was split (Register)
const label = (i: any) => ({ name: String(i.name || "Item"), qty: qtyOf(i), opts: modLines(i) });

export function tickets(S: Data, device: Row, st: Station | null, now: number) {
  const f = flows(S), stKey = st?.id || ALL, a = appSet(S, S.branches.find(b => b.id === device.branchId)?.brandId);
  const rank = (i: any) => S.categories.find(c => c.id === S.products.find(p => p.id === i.productId)?.categoryId)?.sort ?? 999;
  const open: Ticket[] = [], done: Ticket[] = []; let later = 0;
  for (const o of S.orders) {
    if (o.branchId !== device.branchId || o.deleted || o.mergedInto) continue;
    // in the kitchen: an open order (or, with "Auto Send To Kitchen After Full Payment", once it's paid), a paid one, or one voided while there
    const okStatus = o.status === "closed" || o.status === "void" || (o.status === "active" && !a.autoKitchenOnPay);
    if (!okStatus) continue;
    // a split check is one order to the kitchen: part 1 with the full quantities (kq), or the rest when it stayed open; the other parts are skipped
    const sp = o.payment?.split; if (sp && (+sp.part > 1 || sp.rest)) continue;
    // a later order comes up 30 minutes before its time, and its time on the screen starts then
    let start = +new Date(o.acceptedAt || o.createdAt || 0);
    if (o.scheduledAt) { const due = +new Date(o.scheduledAt) - 30 * 60000; if (due > now) { if (due - now < HOURS * 3600000) later++; continue; } if (due) start = Math.max(start, due); }
    if (!start || now - start > HOURS * 3600000) continue;
    const k: StKds = o.kds?.[stKey] || {}, dn = k.done || {};
    const its = (Array.isArray(o.items) ? o.items : []).filter((i: any) => takes(S, st, i));
    const voided = o.status === "void", group = (l: any[]) => { const out: Line[] = [];
      for (const i of l) { const key = lineKey(i), z = out.find(y => y.key === key); if (z) z.qty += qtyOf(i); else out.push({ key, ...label(i), left: 0 }); }
      out.forEach(z => { z.left = Math.max(0, z.qty - (+dn[z.key] || 0)); }); return out; };
    const live = its.filter((i: any) => !i.voided);
    const lines = voided ? [] : group(a.kitchenSort === "category" ? [...live].sort((x: any, y: any) => rank(x) - rank(y)) : live);
    const vl = [...(voided ? live : its.filter((i: any) => i.voided)), ...(Array.isArray(o.voidedItems) ? o.voidedItems : []).filter((i: any) => takes(S, st, i))].map(label);
    const seen = !!k.at || Object.keys(dn).length > 0, left = lines.some(l => l.left > 0);
    // voids the kitchen hasn't seen yet: a voided order it hadn't finished, or lines voided on a ticket it had started
    const unseen = voided ? live.length > 0 && !k.voidOk && group(live).some(l => l.left > 0) : seen && vl.length > (k.voids ?? 0);
    const mins = (now - start) / 60000, late: 0 | 1 | 2 = mins >= f.late ? 2 : mins >= f.warn ? 1 : 0;
    const t: Ticket = { o, lines, voids: vl, start, added: !!k.at && left, voided, k, voidCount: vl.length, late };
    if (left || unseen) open.push(t);
    else if (k.at && lines.length) done.push(t);
  }
  open.sort((x, y) => x.start - y.start);
  done.sort((x, y) => +new Date(y.k.at || 0) - +new Date(x.k.at || 0));
  return { open, recall: done.slice(0, 12), later, warn: f.warn, late: f.late, stKey };
}

// the station's entry after a bump (everything done, the voids seen), a tap on one line, and a recall
export const bumped = (t: Ticket, at: string): StKds => ({ ...t.k, done: Object.fromEntries(t.lines.map(l => [l.key, l.qty])), at, voids: t.voidCount, ...(t.voided ? { voidOk: true } : {}) });
export const tapped = (t: Ticket, key: string, at: string): StKds => {
  const done = { ...(t.k.done || {}) }, l = t.lines.find(z => z.key === key); if (!l) return t.k;
  if (l.left > 0) done[key] = l.qty; else delete done[key];
  const all = t.lines.every(z => (z.key === key ? (done[key] || 0) >= z.qty : z.left === 0));
  return all ? bumped({ ...t, k: { ...t.k, done } }, at) : { ...t.k, done };   // the last line done: the ticket is bumped
};
export const recalled = (t: Ticket): StKds => ({ done: {}, voids: t.k.voids || 0 });

// "All day": how many of each item the open tickets still need
export const allDay = (open: Ticket[]) => { const m = new Map<string, number>();
  open.forEach(t => t.lines.forEach(l => { if (l.left > 0) m.set(l.name, (m.get(l.name) || 0) + l.left); }));
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };

export const typeLabel = (o: Row) => o.type === "dinein" ? "Dine-in" + (o.table ? " · T" + o.table : "") : o.type === "delivery" ? "Delivery" : "Pickup";
export const chLabel = (o: Row) => o.channel === "pos" ? "" : o.channel === "callcenter" ? "Call Center" : o.channel === "web" || o.channel === "online" ? "Web" : o.source || "API";
export const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60); return m >= 60 ? Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") : m + ":" + String(s % 60).padStart(2, "0"); };
