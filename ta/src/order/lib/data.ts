// Loading the ordering page: which brand (its address or ?brand=), its Web Ordering settings and its web menu. The same queries as the old order.html.
import { sb } from "@/lib/supabase";
import { zone } from "./logic";
import type { Brand, Branch, Category, Cfg, Menu, ModOption, Product, Promo, Pub, Tax, TaxGroup, Zone } from "./types";

export const params = new URLSearchParams(location.search);
export const PREVIEW = params.has("preview");
export const qrBranch = params.get("branch") || "", qrTable = params.get("table") || "";

export type Load =
  | { kind: "pick" }                     // no brand in the address: never list other businesses
  | { kind: "gone" }                     // no such brand
  | { kind: "error" }                    // couldn't load
  | { kind: "ok"; m: Menu; closed?: "channel" | "off" };   // channel: no Web Ordering channel or no web menu; off: Web Ordering turned off

/** the brand's address: order.skwydhub.com/<address>, or ?brand=<id> / ?b=<address> */
function wanted() {
  const id = params.get("brand");
  let path = location.pathname.replace(/^\/+|\/+$/g, "").split("/")[0] || "";
  try { path = decodeURIComponent(path); } catch { /* a broken %-escape: the address as typed */ }
  path = path.toLowerCase().replace(/\.html$/, "");
  const slug = (params.get("b") || (path && !["order", "order-app"].includes(path) ? path : "")).toLowerCase();
  return { id, slug };
}

export async function loadMenu(): Promise<Load> {
  const w = wanted();
  if (!w.id && !w.slug) return { kind: "pick" };
  // One call returns only this brand's menu: visitors cannot read other businesses' tables
  const r = await sb.rpc("skwyd_public_menu", { p_brand: w.id || null, p_slug: w.id ? null : w.slug });
  if (r.error) return { kind: "error" };
  if (!r.data) return { kind: "gone" };
  const d = r.data as {
    brand: Brand; pub?: Partial<Pub> | null; promos?: Promo[] | null; webChannel?: { on?: boolean } | null; cfg?: Cfg | null;
    branches?: Branch[]; categories?: Category[]; products?: Product[]; zones?: Zone[];
    modifiers?: { id: string; name: string; name_ar?: string | null; sort?: number }[]; options?: ModOption[]; taxes?: Tax[]; taxGroups?: TaxGroup[]; timeZone?: string;
  };
  const brand = d.brand;
  if (d.timeZone) { try { new Intl.DateTimeFormat("en-US", { timeZone: d.timeZone }); zone.tz = d.timeZone; } catch { /* unknown zone: keep Asia/Beirut, as the server does */ } }

  const pd = d.pub || {};   // this brand's currency and decimals
  const pub: Pub = { decimals: 2, currency: "USD", ...pd, ...(pd.decimals == null ? { decimals: 2 } : {}) };
  pub.symbol = String(pub.symbol || "").trim(); pub.symbol2 = String(pub.symbol2 || "").trim();
  const promos = (Array.isArray(d.promos) ? d.promos : []).filter(p => p && !p.deleted && p.active !== false);   // Marketing → Promotions
  const webOff = !!d.webChannel && d.webChannel.on === false;   // the brand needs an active Web Ordering sales channel

  const cfg = (d.cfg || {}) as Cfg;
  const branches = (d.branches || []).filter(b => b.active !== false);
  const cats = (d.categories || []).filter(c => !c.deleted && c.channel === "online");   // the Web Ordering channel's own menu, never the general one
  const products = (d.products || []).filter(p => !p.deleted && p.active !== false);
  const zones = (d.zones || []).filter(z => !z.deleted && z.active !== false && branches.some(b => b.id === z.branch_id));
  const mgroups: Menu["mgroups"] = {}; (d.modifiers || []).forEach(x => { mgroups[x.id] = { name: x.name, name_ar: x.name_ar, sort: x.sort }; });
  const taxDef: Menu["taxDef"] = {}; (d.taxes || []).filter(t => !t.deleted).forEach(t => { taxDef[t.id] = { rate: (+(t.rate || 0) || 0) / 100, inc: t.inclusive !== false, ot: t.order_types || [] }; });
  const m: Menu = { brand, cfg, pub, promos, branches, cats, products, zones, mgroups, mopts: (d.options || []).filter(o => !o.deleted && o.active !== false),
    taxDef, taxGroups: (d.taxGroups || []).filter(g => !g.deleted), webOff };
  if (webOff || !cats.length) return { kind: "ok", m, closed: "channel" };
  if (!cfg.enabled && !PREVIEW) return { kind: "ok", m, closed: "off" };
  return { kind: "ok", m };
}

// ---------- kept on this device ----------
export const lsGet = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return (v ?? d) as T; } catch { return d; } };
export const lsSet = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
