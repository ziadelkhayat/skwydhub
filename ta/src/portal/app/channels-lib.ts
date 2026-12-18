// Sales channels: the data rules of the old Sales Channels page, unchanged (portal: copied from skwyd/pages/SalesChannels.tsx
// so the new pages save exactly the same keys). Channels live in settings "sales_channels" { list }; each channel's menu is
// its own categories (category.channel = the channel code, productIds, inactiveBranchIds "only:store" / "x:store");
// items are on or off per store, channel and order type in product.inactiveBranchIds ("store", "store:channel",
// "store:channel:type"); prices in product.customPrices ("store" = POS, "store:channel", "store:channel:type"); sold out in
// product.outOfStockBranchIds; modifier groups and options per channel on the item's modifier links (offTypes, opts).
import { put, useCol, type Row } from "@/lib/db";

export type S = Record<string, Row[]>;
const live = (r: Row) => !r.deleted;

export type Ch = { id: string; kind: string; code?: string; name: string; branchId?: string; brandId?: string; types?: string[]; deleted?: boolean; virtual?: boolean; [k: string]: any };
export const SC_KINDS: [string, string, string[]][] = [["pos", "POS", ["dinein", "pickup", "delivery"]], ["callcenter", "Call Center", ["pickup", "delivery"]], ["online", "Web Ordering", ["dinein", "pickup", "delivery"]], ["integration", "Marketplace", ["pickup", "delivery"]]];
export const SC_ALLOWED: Record<string, string[]> = { pos: ["dinein", "pickup", "delivery"], callcenter: ["pickup", "delivery"], online: ["dinein", "pickup", "delivery"], integration: ["pickup", "delivery", "dinein"] };
export const OTYPES: [string, string][] = [["dinein", "In Store"], ["pickup", "Pickup"], ["delivery", "Delivery"]];
export const bySort = (a: Row, b: Row) => (a.sort ?? 9999) - (b.sort ?? 9999) || String(a.name || "").localeCompare(String(b.name || ""));
export const scCode = (c: Ch) => c.code || c.kind;
export const catPar = (c?: Row) => { const r = String(c?.reference || ""); return r.startsWith("sub:") ? r.slice(4) : ""; };
export const catAt = (c: Row, b: string) => { if (!b) return true; const ia = c.inactiveBranchIds || []; if (ia.includes("x:" + b)) return false; const only = ia.filter((k: string) => String(k).startsWith("only:")); return !only.length || only.includes("only:" + b); };
export const offAt = (arr: any[], b: string, ch: string) => !!b && ((arr || []).includes(b) || (arr || []).includes(b + ":" + ch));
export const typeOff = (arr: any[], b: string, ch: string, t: string) => offAt(arr, b, ch) || (arr || []).includes(b + ":" + ch + ":" + (t === "takeaway" ? "pickup" : t));
export const same = (a: any, b: any) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
export const bmKey = (c?: Row) => String(c?.name || "").trim().toLowerCase();

/** everything that depends on the data: channels per store, categories per channel, items, the order types each channel sells */
export function model(s: S) {
  const doc: any = s.settings.find(x => x.id === "sales_channels") || {}, list: Ch[] = doc.list || [];
  const brandOf = (b: string) => s.branches.find(x => x.id === b)?.brandId || "";
  const inScope = (c: Ch, b: string) => c.kind === "online" ? (c.brandId || "") === brandOf(b) : c.branchId === b;
  // POS, Call Center and Web Ordering start existing; once deleted (saved as deleted) they stay gone until created again
  const scFor = (b: string, withDeleted = false): Ch[] => { const mine = list.filter(c => inScope(c, b)), saved = mine.filter(c => withDeleted || !c.deleted);
    const base = SC_KINDS.slice(0, 3).filter(([k]) => !mine.some(c => c.kind === k)).map(([k, t, ty]) => k === "online" ? { id: "brand|" + brandOf(b) + "|online", kind: k, code: k, name: t, brandId: brandOf(b), types: ty, virtual: true } : { id: b + "|" + k, kind: k, code: k, name: t, branchId: b, types: ty, virtual: true });
    const rank = (c: Ch) => { const i = SC_KINDS.findIndex(k => k[0] === c.kind); return i < 0 ? 9 : i; };
    return [...base, ...saved].sort((a, c) => rank(a) - rank(c) || String(a.name).localeCompare(String(c.name))); };
  const codesOf = (b: string) => scFor(b).map(scCode);
  const chTypes = (b: string, c: string) => { const r = scFor(b).find(x => scCode(x) === c); return (r?.types?.length ? OTYPES.map(x => x[0]).filter(t => r.types!.includes(t)) : null) || SC_KINDS.find(k => k[0] === c)?.[2] || ["pickup", "delivery"]; };
  const chCats = (ch: string, b: string) => s.categories.filter(c => live(c) && c.channel === ch && catAt(c, b)).sort(bySort);
  const prod = (id: string) => { const p = s.products.find(x => x.id === id); return p && live(p) ? p : null; };
  const varParent = (id: string) => s.products.find(x => live(x) && (x.variants || []).some((v: any) => v.productId === id));
  const varKids = (p: Row) => (p?.variants || []).map((v: any) => s.products.find(x => x.id === v.productId && live(x))).filter(Boolean) as Row[];
  const root = (id: string) => varParent(id)?.id || id;
  const catProds = (c: Row) => { const seen = new Set<string>(), out: Row[] = []; (c.productIds || []).forEach((id: string) => { const p = prod(root(id)); if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); } }); return out; };
  const subIds = (id: string) => s.categories.filter(c => live(c) && catPar(c) === id).map(c => c.id);
  const modName = (id: string) => s.modifiers.find(m => m.id === id)?.name || "—";
  const modOptions = (id: string) => s.modifier_options.filter(o => live(o) && o.modifierId === id).sort((a, b) => (a.sort ?? 999) - (b.sort ?? 999) || String(a.name || "").localeCompare(String(b.name || "")));
  const links = (p: Row) => (p.modifiers || []).filter((l: any) => s.modifiers.some(m => m.id === l.modifierId && live(m)));
  // per order type inside a channel: "store:channel:type" (all of a channel's types off = "store:channel"; every channel off = "store")
  const typeModel = (ia: any[], b: string) => { const m: Record<string, Set<string>> = {}; codesOf(b).forEach(c => m[c] = new Set(OTYPES.map(x => x[0]).filter(t => typeOff(ia, b, c, t)))); return m; };
  const typeList = (ia: any[], b: string, m: Record<string, Set<string>>) => { const rest = (ia || []).filter(x => x !== b && !String(x).startsWith(b + ":")), all = (c: string) => chTypes(b, c).every(t => m[c].has(t)), AC = codesOf(b);
    if (AC.every(all)) return [...rest, b]; return [...rest, ...AC.flatMap(c => all(c) ? [b + ":" + c] : [...m[c]].filter(t => chTypes(b, c).includes(t)).map(t => b + ":" + c + ":" + t))]; };
  const offSetOf = (ia: any[], b: string) => new Set(codesOf(b).filter(c => offAt(ia, b, c)));
  const chList = (ia: any[], b: string, off: Set<string>) => { const rest = (ia || []).filter(x => x !== b && !String(x).startsWith(b + ":")), AC = codesOf(b); return off.size === AC.length ? [...rest, b] : [...rest, ...AC.filter(c => off.has(c)).map(c => b + ":" + c)]; };
  const priceKey = (b: string, ch: string) => ch === "pos" ? b : b + ":" + ch;
  return { list, brandOf, inScope, scFor, codesOf, chTypes, chCats, prod, varParent, varKids, root, catProds, subIds, modName, modOptions, links, typeModel, typeList, offSetOf, chList, priceKey };
}
export type M = ReturnType<typeof model>;

/** writes a set of menu changes to one store and some of its channels (the same as the portal's bmApplyWork) */
export async function applyWork(s: S, M: M, work: Record<string, any>, b: string, mchs: string[]) {
  for (const [id, d] of Object.entries(work)) {
    if (id.startsWith("mg:") || id.startsWith("mo:")) {
      const [pid, xid] = id.slice(3).split("|"), r = s.products.find(x => x.id === pid); if (!r) continue;
      const mods = JSON.parse(JSON.stringify(r.modifiers || []));
      if (id.startsWith("mg:")) { const l = mods.find((x: any) => x.modifierId === xid); if (!l) continue;
        mchs.forEach(c => OTYPES.forEach(([t]) => { const v = d["to_" + t]; if (v == null) return; const k = b + ":" + c + ":" + t, off = new Set(l.offTypes || []); if (v) off.delete(k); else off.add(k); l.offTypes = [...off]; })); }
      else { const o = s.modifier_options.find(x => x.id === xid); if (!o) continue; const l = mods.find((x: any) => x.modifierId === o.modifierId); if (!l) continue;
        const st = (l.opts ||= {})[xid] ||= {};
        mchs.forEach(c => { const k = b + ":" + c;
          if (d.on != null) { const off = new Set(st.off || []); if (d.on) off.delete(k); else off.add(k); st.off = [...off]; }
          OTYPES.forEach(([t]) => { const v = d["tp_" + t]; if (v == null) return; st.price ||= {}; if (v === "") delete st.price[k + ":" + t]; else st.price[k + ":" + t] = +v; });
          OTYPES.forEach(([t]) => { const v = d["to_" + t]; if (v == null) return; const off = new Set(st.off || []); if (v) off.delete(k + ":" + t); else off.add(k + ":" + t); st.off = [...off]; }); });
        if (d.stock != null) { const os = new Set(st.oos || []); if (d.stock) os.delete(b); else os.add(b); st.oos = [...os]; } }
      await put("products", pid, { modifiers: mods }); r.modifiers = mods; continue;
    }
    if (id.startsWith("cat:")) { const c = s.categories.find(x => x.id === id.slice(4)); if (!c) continue;
      const off = M.offSetOf(c.inactiveBranchIds, b); mchs.forEach(x => d.on ? off.delete(x) : off.add(x)); const next = M.chList(c.inactiveBranchIds, b, off);
      if (!same(next, c.inactiveBranchIds)) { await put("categories", c.id, { inactiveBranchIds: next }); c.inactiveBranchIds = next; } continue; }
    const r = s.products.find(x => x.id === id); if (!r) continue; const ch: any = {};
    if (OTYPES.some(([t]) => d["t_" + t] != null)) {
      const m = M.typeModel(r.inactiveBranchIds, b); OTYPES.forEach(([t]) => { if (d["t_" + t] == null) return; mchs.forEach(c => d["t_" + t] ? m[c].delete(t) : m[c].add(t)); });
      mchs.forEach(c => OTYPES.forEach(([t]) => { if (!M.chTypes(b, c).includes(t)) m[c].add(t); }));
      const next = M.typeList(r.inactiveBranchIds, b, m); if (!same(next, r.inactiveBranchIds)) ch.inactiveBranchIds = next;
      if (OTYPES.some(([t]) => d["t_" + t]) && r.branchIds?.length && !r.branchIds.includes(b)) ch.branchIds = [...r.branchIds, b]; }
    if (d.stock != null) { const os = new Set(r.outOfStockBranchIds || []); if (d.stock === os.has(b)) { if (d.stock) os.delete(b); else os.add(b); ch.outOfStockBranchIds = [...os]; } }
    if (d.price != null) { const k = M.priceKey(b, mchs[0]), cp = { ...(ch.customPrices || r.customPrices || {}) }; if (d.price === "") delete cp[k]; else cp[k] = +d.price; ch.customPrices = cp; }
    OTYPES.forEach(([t]) => { if (d["tp_" + t] == null) return; const cp = { ...(ch.customPrices || r.customPrices || {}) };
      mchs.forEach(c => { const k = b + ":" + c + ":" + t; if (d["tp_" + t] === "") delete cp[k]; else cp[k] = +d["tp_" + t]; }); if (!same(cp, r.customPrices || {})) ch.customPrices = cp; });
    if (Object.keys(ch).length) { await put("products", id, ch); Object.assign(r, ch); }
  }
}


/** the collections the channel pages read, once all have loaded */
export function useChannelData(): S | null {
  const settings = useCol("settings"), branches = useCol("branches"), brands = useCol("brands"), categories = useCol("categories"),
    products = useCol("products"), modifiers = useCol("modifiers"), modifier_options = useCol("modifier_options");
  if (!settings || !branches || !brands || !categories || !products || !modifiers || !modifier_options) return null;
  return { settings, branches, brands, categories, products, modifiers, modifier_options };
}
