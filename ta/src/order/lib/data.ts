// Loading the ordering page: which brand (its address or ?brand=), its Web Ordering settings and its web menu. The same queries as the old order.html.
import { sb } from "@/lib/supabase";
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
  const path = decodeURIComponent(location.pathname.replace(/^\/+|\/+$/g, "").split("/")[0] || "").toLowerCase().replace(/\.html$/, "");
  const slug = (params.get("b") || (path && !["order", "order-app"].includes(path) ? path : "")).toLowerCase();
  return { id, slug };
}

export async function loadMenu(): Promise<Load> {
  const w = wanted();
  const pPub = sb.rpc("skwyd_public_settings").then(r => r, () => ({ error: true, data: null }));   // asked at the same time as the brands
  const bl = await sb.from("brands").select("id,name,slug").not("deleted", "is", true).order("name");
  if (bl.error) return { kind: "error" };
  const brands = (bl.data || []) as Brand[];
  const brandId = w.id || (w.slug ? brands.find(b => String(b.slug || "").toLowerCase() === w.slug)?.id || "-" : "");
  if (!brandId) return { kind: "pick" };
  const brand = brands.find(b => b.id === brandId);
  if (!brand) return { kind: "gone" };

  const pr0 = await pPub; const pd = (!pr0.error && pr0.data ? pr0.data : {}) as Partial<Pub>;
  const pub: Pub = { decimals: 2, currency: "USD", ...pd, ...(pd.decimals == null ? { decimals: 2 } : {}) };
  pub.symbol = String(pub.symbol || "").trim(); pub.symbol2 = String(pub.symbol2 || "").trim();
  let promos: Promo[] = [];
  await sb.rpc("skwyd_public_promotions", { p_brand: brandId }).then(r => { if (!r.error && Array.isArray(r.data)) promos = (r.data as Promo[]).filter(p => p && !p.deleted && p.active !== false); }, () => {});   // Marketing → Promotions

  const [st, br, ca, pr0b, zo, mg, tx, tg, mo] = await Promise.all([
    sb.from("settings").select("data").eq("id", "online_" + brandId).maybeSingle(),
    sb.from("branches").select("id,name,open_time,close_time,settings,active").eq("brand_id", brandId),
    sb.from("categories").select("id,name,sort,inactive_branch_ids,deleted,channel,product_ids,image_url,reference").order("sort").order("name"),
    sb.from("products").select("id,deleted,name,price,description,category_id,active,channels,branch_ids,pricing_method,custom_prices,inactive_branch_ids,out_of_stock_branch_ids,modifiers,sort,image_url,tax_group,variants,nutrition,allergens").order("sort").order("name"),
    sb.from("delivery_zones").select("id,name,branch_id,fee,min_order,eta,polygon,active,deleted").order("name"),
    sb.from("modifiers").select("id,name,sort,deleted"),
    sb.from("taxes").select("*"), sb.from("tax_groups").select("id,tax_ids,deleted"),
    sb.from("modifier_options").select("id,modifier_id,name,price,custom_prices,inactive_branch_ids,out_of_stock_branch_ids,sort,active,deleted"),
  ]);
  let pr: { data: unknown; error: unknown } = pr0b;
  if (pr.error) {   // nutrition and allergens not readable yet: show the menu without them
    const r2 = await sb.from("products").select("id,deleted,name,price,description,category_id,active,channels,branch_ids,pricing_method,custom_prices,inactive_branch_ids,out_of_stock_branch_ids,modifiers,sort,image_url,tax_group,variants").order("sort").order("name");
    if (!r2.error) pr = { data: r2.data, error: null };
  }
  const wc = await sb.rpc("skwyd_web_channel", { p_brand: brandId }).then(r => r, () => ({ error: true, data: null }));
  const webOff = !wc.error && !!wc.data && (wc.data as { on?: boolean }).on === false;   // the brand needs an active Web Ordering sales channel
  if ([st, br, ca, pr, zo].some(r => r.error)) return { kind: "error" };

  const cfg = ((st.data as { data?: Cfg } | null)?.data || {}) as Cfg;
  const branches = ((br.data || []) as Branch[]).filter(b => b.active !== false);
  const cats = ((ca.data || []) as Category[]).filter(c => !c.deleted && c.channel === "online");   // the Web Ordering channel's own menu, never the general one
  const products = ((pr.data || []) as Product[]).filter(p => !p.deleted && p.active !== false);
  const zones = ((zo.data || []) as Zone[]).filter(z => !z.deleted && z.active !== false && branches.some(b => b.id === z.branch_id));
  const mgroups: Menu["mgroups"] = {}; ((mg.data || []) as { id: string; name: string; sort?: number; deleted?: boolean }[]).forEach(x => { if (!x.deleted) mgroups[x.id] = { name: x.name, sort: x.sort }; });
  const taxDef: Menu["taxDef"] = {}; ((tx?.data || []) as Tax[]).filter(t => !t.deleted).forEach(t => { taxDef[t.id] = { rate: (+(t.rate || 0) || 0) / 100, inc: t.inclusive !== false, ot: t.order_types || [] }; });
  const m: Menu = { brand, cfg, pub, promos, branches, cats, products, zones, mgroups, mopts: ((mo.data || []) as ModOption[]).filter(o => !o.deleted && o.active !== false),
    taxDef, taxGroups: ((tg?.data || []) as TaxGroup[]).filter(g => !g.deleted), webOff };
  if (webOff || !cats.length) return { kind: "ok", m, closed: "channel" };
  if (!cfg.enabled && !PREVIEW) return { kind: "ok", m, closed: "off" };
  return { kind: "ok", m };
}

// ---------- kept on this device ----------
export const lsGet = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return (v ?? d) as T; } catch { return d; } };
export const lsSet = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
