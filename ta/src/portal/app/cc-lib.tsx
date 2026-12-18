/* eslint-disable react-hooks/exhaustive-deps */
// The call center order screen's workings, unchanged from the previous screen (skwyd/pages/CallCenterOrder.tsx): the customer lookup
// by phone, the call center menu with its prices per store and order type, modifiers, combos and variants, the cart, discounts
// (saved ones, coupons, promotions), charges, taxes and rounding, and Send / Save draft / Accept / Decline / Cancel / Void, with
// changes to an order the store accepted sent to the store for approval. The windows it opens (item options, variants, a price,
// a yes/no question) are asked through `ui`, so the portal page draws them with the Dashboard template's parts.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth-context";
import { newId, put, putTags, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet, money, isoNow, priceDec } from "@/lib/util";
import { dsCalc, lineKey, modLabel, promoBest } from "@/pos/lib/pos";
import { couponSet, setIdOf, type CouponCheck } from "@/pos/ui/pops-lib";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { who } from "@/skwyd/pages/em";
import { tzOf } from "@/skwyd/ui/date-lib";
import { phoneCheck, phoneOk } from "@/lib/phone";
import { type Addr, addrJoin, addrSplit } from "@/skwyd/pages/cc-addr";
import { hoursText, openAt } from "@/lib/hours";
import { arPage, nm, t as tr } from "@/lib/i18n";
import type { DiscKept } from "@/skwyd/pages/cc/cc-windows";

/* ---------- short messages (toasts) shown by the order screen ---------- */
type Note = { id: number; text: string; kind: "success" | "error" };
let notes: Note[] = [], nid = 0; const nsubs = new Set<() => void>();
const nemit = () => nsubs.forEach(f => f());
export function say(text: string, kind: "success" | "error" = "success") { const id = ++nid; notes = [...notes.slice(-3), { id, text, kind }]; nemit(); setTimeout(() => { notes = notes.filter(n => n.id !== id); nemit(); }, 3600); }
export const useNotes = () => useSyncExternalStore(f => { nsubs.add(f); return () => { nsubs.delete(f); }; }, () => notes);
export const dropNote = (id: number) => { notes = notes.filter(n => n.id !== id); nemit(); };

/* ---------- the windows the workings ask for ---------- */
export type Opt = { id: string; modifierId: string; name: string; label?: string; price: number; oos?: boolean };
export type Link = { modifierId: string; min?: number; max?: number; free?: number; multi?: boolean; defaults?: string[] };
export type PickIn = { name: string; basePrice: number; links: Link[]; groups: Record<string, { name: string }>; options: Opt[]; money: (n: number) => string; askNote?: boolean;
  edit?: { initial: { id: string; modifierId?: string }[]; note?: string; qty: number; disc?: { kind: "pct" | "amt"; v: string } } };
export type PickOut = { options: { id: string; modifierId: string; name: string; price: number }[]; unitPrice: number; mods: string; note?: string; qty?: number; remove?: boolean; disc?: { kind: "pct" | "amt"; v: number } };
export type Ui = {
  pickMods: (o: PickIn) => Promise<PickOut | null>;
  pickVariant: <V extends { name: string; price: number; id?: string; oos?: boolean }>(o: { name: string; setName: string; variants: V[]; money: (n: number) => string }) => Promise<V | null>;
  askPrice: (o: { name: string; money: (n: number) => string }) => Promise<number | null>;
  confirm: (text: string, ok?: string, danger?: boolean) => Promise<boolean>;
};

const DLV_ST: Record<string, [string, string]> = { delivered: ["Delivered", "bg-emerald-500"], picked: ["On the Way", "bg-blue-500"], accepted: ["Driver Accepted", "bg-blue-500"], assigned: ["Driver Assigned", "bg-amber-500"], declined: ["Driver Declined", "bg-red-500"], dispatched: ["Dispatched", "bg-blue-500"], preparing: ["Preparing", "bg-blue-500"] };
const dlvSt = (o: any): [string, string] | null => !o || o.type !== "delivery" || !["active", "closed"].includes(o.status) ? null : DLV_ST[o.deliveredAt || o.driverStatus === "delivered" || o.status === "closed" ? "delivered" : o.driverStatus && DLV_ST[o.driverStatus] ? o.driverStatus : o.dispatchedAt ? "dispatched" : "preparing"];

const CCS = ["+961", "+971", "+966", "+974", "+965", "+973", "+968", "+962", "+20", "+90", "+33", "+44", "+1"];
const SOURCES_DEF = ["Phone", "Toters", "NokNok", "Talabat", "WhatsApp", "Walk-in"];
// a line discount in % follows the quantity; an amount stays as entered (never more than the line: capped when the quantity goes down, as on the POS)
// several item discounts: each on the item's original total, added up; a % follows the quantity, each amount is capped at the line too
const reDisc = (x: any) => { const f = +((+x.price || 0) * (+x.qty || 1)).toFixed(priceDec());
  if (x.discs?.length) { const discs = x.discs.map((d: any) => !d.pct && +d.amt > f ? { ...d, amt: f } : d);
    return { ...x, discs, disc: +Math.min(f, discs.reduce((a: number, d: any) => a + (d.pct ? f * Math.min(100, d.pct) / 100 : +(d.amt || 0)), 0)).toFixed(priceDec()) }; }
  return x.discPct ? { ...x, disc: +(f * Math.min(100, +x.discPct) / 100).toFixed(priceDec()) } : +x.disc > f ? { ...x, disc: f } : x; };
const lineNet = (i: any) => Math.max(0, (+i.price || 0) * (+i.qty || 1) - (+i.disc || 0));
// a line's options text without its "Note: …" part (the note is kept on the line and added back by modLabel)
const baseMods = (m?: string) => String(m || "").split(" · ").filter(x => x && !x.startsWith("Note: ")).join(" · ");
// an item's call center price at a store for an order type (the store's own price for the type, then for the call center, then for the store)
const priceAt = (p: Row, branch: string, type: string) => { const cps = p.customPrices || {}, c = branch && (cps[branch + ":callcenter:" + type] ?? cps[branch + ":callcenter"] ?? cps[branch]); return c != null && c !== "" ? +c : +p.price || 0; };
const rrApply = (v: number, dec: number, rules: any[]) => { if (!rules || !rules.length) return v; const f = Math.pow(10, dec), x = Math.round(Math.abs(+v || 0) * f), dg = x % 10, r = rules.find(r => dg >= +r.from && dg <= +r.to); if (!r || !dg) return v; return Math.sign(v) * (r.up ? x - dg + 10 : x - dg) / f; };
const offAt = (arr: any[], b: string, ch: string) => !!b && ((arr || []).includes(b) || (arr || []).includes(b + ":" + ch));
const typeOff = (arr: any[], b: string, ch: string, t: string) => offAt(arr, b, ch) || (arr || []).includes(b + ":" + ch + ":" + (t === "takeaway" ? "pickup" : t));
const catAt = (c: Row, b: string) => { if (!b) return true; const ia = c.inactiveBranchIds || []; if (ia.includes("x:" + b)) return false; const only = ia.filter((k: string) => String(k).startsWith("only:")); return !only.length || only.includes("only:" + b); };
const bySort = (a: Row, b: Row) => (a.sort ?? 999) - (b.sort ?? 999) || String(a.name).localeCompare(String(b.name));
// a store's opening hours now (special days, weekly hours) in the business's time zone, the same rules as the ordering page
const brOpen = (b: any, tz: string) => !b || openAt(b, new Date(), tz), brHours = (b: any, tz: string) => hoursText(b, new Date(), tz);
const ccLabel = (o: any) => o.ref || (o.no ? String(o.no) : o.invoiceNo ? String(o.invoiceNo).padStart(6, "0") : tr("Draft"));
const loadMods = async () => ({ key: lineKey, label: modLabel });   // the cart line key and the options text on tickets (the same as the POS)


export function useCcOrder({ order, onClose, init, onNav, ui }: { order: any; onClose: () => void; init?: any; onNav: (to: string) => void; ui: Ui }) {
  const s = useS(["products", "categories", "modifiers", "modifier_options", "branches", "brands", "taxes", "tax_groups", "charges", "settings", "order_sources", "zones", "variant_sets"]);
  // names on screen: the Arabic one (Name Localized) when the page is in Arabic; the order itself keeps the main names
  const iNm = (i: any) => (arPage() && s?.products.find((x: any) => x.id === i.productId)?.nameAr?.trim()) || i.name;
  const oNm = (x: any) => (arPage() && s?.modifier_options.find((y: any) => y.id === x.id)?.nameAr?.trim()) || x.name;
  const { staff } = useAuth(), by = who(staff);
  const o = order, h0 = !order && init ? init : null, locked = !!o && o.status !== "draft", erWait = !!o && ["active", "pending"].includes(o.status) && o.editRequest?.status === "pending", ro = !!o && (!["draft", "review", "pending", "active"].includes(o.status) || erWait);   // an accepted (active) order can be changed: the store approves the change
  const sp = (() => { const p = String(o?.phone || h0?.phone || ""), cc = CCS.find(x => p.startsWith(x)) || "+961"; return { cc, num: p.startsWith(cc) ? p.slice(cc.length) : p }; })();
  const [cc, setCc] = useState(sp.cc), [num, setNum] = useState(sp.num), [name, setName] = useState(o?.customerName || h0?.customerName || ""), [type, setType] = useState((o || h0)?.type === "delivery" ? "delivery" : "pickup");
  const [source, setSource] = useState(o?.source || h0?.source || ""), [brand, setBrand] = useState(o?.brandId || ""), [branch, setBranch] = useState(o?.branchId || "")   /* a new order: brand and store empty, picked by the agent */, [addr, setAddr] = useState<Addr>(addrSplit((o || h0)?.address));
  const [cart, setCart] = useState<any[]>((o || h0) ? ((o || h0).items || []).map((i: any) => ({ ...i })) : []), [cat, setCat] = useState(""), [q, setQ] = useState("");
  const o1 = o || h0;
  const [discType, setDiscType] = useState(o1?.discountType === "amt" ? "amt" : "pct"), [disc, setDisc] = useState<number>(o1 && !o1.promo ? (o1.discountType === "amt" ? +o1.discount || 0 : +o1.discountPct || 0) : 0), [discName, setDiscName] = useState<string>(o?.discountName || "");   // the saved discount's name, shown in the cart as on the POS
  const [discPicks, setDiscPicks] = useState<DiscKept[]>(() => (Array.isArray(o?.discounts) ? o.discounts : []));   // the saved discounts picked for the whole order (several add up); an order reopened keeps its own, coupons too
  const [chg, setChg] = useState<Set<string> | null>(o1 ? new Set((o1.charges || []).map((c: any) => c.id)) : null), [open, setOpen] = useState<Record<string, number>>(() => Object.fromEntries((o1?.charges || []).filter((c: any) => c.type === "open").map((c: any) => [c.id, +c.amount || 0])));
  const [notes, setNotes] = useState(o?.notes || h0?.notes || ""), [rnotes, setRNotes] = useState(o?.receiptNotes || h0?.receiptNotes || ""), [cust, setCust] = useState<any>(null), [past, setPast] = useState<any[]>([]), [addrIx, setAddrIx] = useState<number | null>(null), [prevO, setPrevO] = useState<any>(null), [hist, setHist] = useState(false), [loy, setLoy] = useState<any>(null);   // prevO: a past order shown in the cart (as on the POS): Reorder or clear
  const [busy, setBusy] = useState(false), [dlg, setDlg] = useState<"" | "cust" | "disc" | "chg" | "notes" | "reason" | "tags" | "void" | "cancel">(!order && (!init || init.openCust) ? "cust" : ""), [tags, setTags] = useState<string[] | null>(h0?.tags || null), [sig0, setSig0] = useState<string | null>(null), [line, setLine] = useState<number | null>(null);
  const setErr = (m: string) => { if (m) say(m, "error"); };   // a Tremor toast (each time, even the same message twice)
  const phone = num.trim() ? (num.trim().startsWith("+") ? num.replace(/[^0-9+]/g, "") : cc + num.replace(/\D/g, "").replace(/^0+/, "")) : "";
  // Customer Details: the cart shows the customer and source only once Save is pressed; X puts back what was there before the window opened
  const [discSel, setDiscSel] = useState<number[]>([]), [, setLineBar] = useState<number | null>(null), [lineOn, setLineOn] = useState<number | null>(null);   // lineOn: the line whose options are open (shown selected)   // bar: the cart line showing its buttons   // with Discount open, tapping cart lines picks them for an item discount (as on the POS)
  // lines added or removed: the buttons close; the last item removed from the cart: the order's kitchen and receipt notes go too
  const [nPrev, setNPrev] = useState(cart.length);
  if (cart.length !== nPrev) { setNPrev(cart.length); setLineBar(null); if (nPrev > 0 && !cart.length) { setNotes(""); setRNotes(""); } }
  // the details when the window opened: Save stays grey until something changes (and always once the order is sent or done)
  // the cart shows the customer as they were when Customer Details opened, until it is closed
  const shownNow = { name: name.trim(), phone, source, brand, branch };
  const [snap, setSnap] = useState<any>(null), [shownAtOpen, setShownAtOpen] = useState(shownNow), [seenDlg, setSeenDlg] = useState<typeof dlg | null>(null);
  if (dlg !== seenDlg) { setSeenDlg(dlg); if (dlg !== "disc") setDiscSel([]); if (dlg === "cust") { setSnap({ cc, num, name, source, brand, branch, addr, addrIx }); setShownAtOpen(shownNow); } }
  const snapV = snap ? JSON.stringify(snap) : "", custShown = dlg === "cust" ? shownAtOpen : shownNow;
  const custCancel = () => { const x = snap; if (x && !locked) { setCc(x.cc); setNum(x.num); setName(x.name); setSource(x.source); setBrand(x.brand); setBranch(x.branch); setAddr(x.addr); setAddrIx(x.addrIx); } setDlg(""); };
  // the customer: looked up by phone (the same number written with or without the country code or a leading 0)
  // the number cleared: the name goes with it (only when there was a number before, so a name typed first stays)
  const hadNum = useRef(phone.length >= 6);
  useEffect(() => { const has = phone.length >= 6; if (hadNum.current && !has && !locked) setName(""); hadNum.current = has; }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [seenPhone, setSeenPhone] = useState<string | null>(null);
  if (phone !== seenPhone) { setSeenPhone(phone); if (phone.length < 6) { setCust(null); setPast([]); } }
  useEffect(() => { if (phone.length < 6) return; let off = false;
    const t = setTimeout(async () => { const m = CCS.slice().sort((a, b) => b.length - a.length).find(c => phone.startsWith(c)), n = m ? phone.slice(m.length) : "", vars = [...new Set([phone, ...(m ? [n, "0" + n, m + " " + n] : [])])];
      const { data, error } = await sb.from("customers").select("id,name,phone,addresses,blacklisted,notes,tags,created_at").in("phone", vars).limit(1); if (off) return;
      if (error) return say(tr("Couldn't look up the customer. Check the connection."), "error");
      const c = data?.[0] || null; setCust(c); setLoy(null);
      if (!c) { setPast([]); return; }
      if (!locked && c.name) setName(c.name);   // a saved customer: their saved name replaces what was typed
      sb.rpc("skwyd_loyalty_info", { p_customer: c.id }).then(({ data: l }: any) => { if (!off) setLoy(l || null); });   // loyalty status and points
      const { data: p, error: pe } = await sb.from("orders").select("id,ref,no,invoice_no,channel,status,total,items,type,source,brand_id,branch_id,address,notes,receipt_notes,created_at").eq("customer_id", c.id).order("created_at", { ascending: false }).limit(100); if (off) return;
      if (pe) say(tr("Couldn't load the customer's past orders."), "error"); else setPast(p || []); }, 300);
    return () => { off = true; clearTimeout(t); }; }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const S0 = s;
  const derived = useMemo(() => { if (!S0) return null; const s = S0;
    const set = (id: string) => (s.settings.find(x => x.id === id) as any) || {}, co = coSet();
    const brandSet = (id: string) => ({ webOrderRoute: co.webOrderRoute || "branch", ...set("brand_" + id) });
    const brands = s.brands.filter(b => live(b) && b.active !== false);
    const branches = s.branches.filter(b => (live(b) && b.active !== false && b.callCenter !== false && !((brandSet(b.brandId) as any).ccInactiveBranches || []).includes(b.id) || b.id === o?.branchId) && (brand ? b.brandId === brand : !brands.length));
    const sources = (() => { const l = s.order_sources.filter(r => live(r) && String(r.name || "").toUpperCase() !== "POS" && !["WEB", "API", "WEBSITE"].includes(String(r.name || "").trim().toUpperCase())).sort(bySort).map(r => r.name); const out = l.length ? l : SOURCES_DEF; return o?.source && !out.includes(o.source) ? [o.source, ...out] : out; })();
    // the store's Call Center sales channel exists (it starts existing; once deleted it is gone until created again)
    const scl = (set("sales_channels").list || []).filter((c: any) => c.kind === "callcenter" && c.branchId === branch), ccOn = !branch || scl.some((c: any) => !c.deleted);   // the store needs an active Call Center channel
    const chc = s.categories.filter(c => live(c) && c.channel === "callcenter" && catAt(c, branch)).sort(bySort);   // only the Call Center channel's own menu
    const cats = !ccOn ? [] : chc.filter(c => !branch || !offAt(c.inactiveBranchIds, branch, "callcenter"));
    const varParent = (id: string) => s.products.find(x => live(x) && (x.variants || []).some((v: any) => v.productId === id));
    const chPos = (c: Row, p: Row) => { const ids = c.productIds || [], k = [p.id, ...(p.variants || []).map((v: any) => v.productId)].map((x: string) => ids.indexOf(x)).filter((i: number) => i >= 0); return k.length ? Math.min(...k) : -1; };
    const prods = ((brands.length && !brand) || !branch || !ccOn) ? [] : s.products.filter(p => live(p) && p.active !== false && !offAt(p.inactiveBranchIds, branch, "callcenter") && !typeOff(p.inactiveBranchIds, branch, "callcenter", type)
      && chc.some(c => chPos(c, p) >= 0 || (varParent(p.id) && chPos(c, varParent(p.id)!) >= 0)));
    const inCat = (c: Row, p: Row) => c.channel ? chPos(c, p) >= 0 : p.categoryId === c.id;
    const isKid = (p: Row) => !!varParent(p.id);
    // an item's variants on this menu; an item is out of stock at the store when it is marked so there (one with variants: when every variant is)
    const kidsOf = (p: Row) => (p.variants || []).map((v: any) => ({ name: v.name, p: prods.find(x => x.id === v.productId) })).filter((x: any) => x.p) as { name: string; p: Row }[];
    const oosOf = (p: Row): boolean => { const k = kidsOf(p); return k.length ? k.every(y => oosOf(y.p)) : (p.outOfStockBranchIds || []).includes(branch); };
    const price = (p: Row) => priceAt(p, branch, type);
    // a tax counts only on the order types it applies to
    const taxOn = (x: any) => { const l = x.orderTypes || []; return !l.length || l.includes(type); };
    const prodRates = (id: string) => { const p = s.products.find(x => x.id === id), bg = s.branches.find(b => b.id === branch)?.settings?.taxGroup, g = p && s.tax_groups.find(x => x.id === (p.taxGroup || bg) && live(x)), r = { inc: 0, exc: 0 };
      (g?.taxIds || []).forEach((t: string) => { const x = s.taxes.find(y => y.id === t && live(y)); if (x && taxOn(x)) (r as any)[x.inclusive === false ? "exc" : "inc"] += (+x.rate || 0) / 100; }); return r; };
    const chgRates = (c: any) => { const g = c?.taxGroup && s.tax_groups.find(x => x.id === c.taxGroup && live(x)), r = { inc: 0, exc: 0 }; (g?.taxIds || []).forEach((t: string) => { const x = s.taxes.find(y => y.id === t && live(y)); if (x && taxOn(x)) (r as any)[x.inclusive === false ? "exc" : "inc"] += (+x.rate || 0) / 100; }); return r; };
    // delivery charge from Delivery Charges: the customer's saved address is in a zone this store delivers to
    const zoneCharge = () => { if (type !== "delivery" || !cust) return null; const a = (cust.addresses || []).find((x: any) => x.zoneId && addrJoin(addrSplit(x.address)) === addrJoin(addr)); const z = a && s.zones.find(z => z.id === a.zoneId && live(z) && z.active !== false);
      if (!z || z.branchId !== branch) return null; const id = set("dcharges").map?.[z.id]; const c = id && s.charges.find(x => x.id === id && live(x)); return c && c.active !== false ? c : null; };
    const chList = s.charges.filter(c => live(c) && c.active !== false && (!(c.orderTypes || []).length || c.orderTypes.includes(type === "takeaway" ? "pickup" : type)) && (!(c.brandIds || []).length || c.brandIds.includes(brand)) && (!(c.branchIds || []).length || c.branchIds.includes(branch))).sort(bySort);
    const zc = zoneCharge(); if (zc && !chList.some(c => c.id === zc.id)) chList.push(zc);
    return { brands, branches, sources, cats, prods, inCat, isKid, kidsOf, oosOf, price, prodRates, chgRates, chList, zc, brandSet, co };
  }, [S0, brand, branch, type, cust, addr, o]);
  // a brand with one store taking call center orders: pick it; the brand's default source
  const dsKey = brand + "|" + (derived ? derived.branches.length : ""), [seenDs, setSeenDs] = useState<string | null>(null);
  if (dsKey !== seenDs) { setSeenDs(dsKey); if (derived) { const ds = (derived.brandSet(brand || derived.branches[0]?.brandId || "") as any).ccDefaultSource; if (ds && !source && derived.sources.includes(ds)) setSource(ds); } }
  if (!s || !derived) return null;
  const D = derived, tz = tzOf(D.co), picked = D.chList.filter(c => chg ? chg.has(c.id) : c.id === D.zc?.id);
  const gross0 = cart.reduce((a, i) => a + lineNet(i), 0);
  // the saved discounts picked for the order follow the cart, as on the POS: worked out again on every change with the POS rules (dsCalc: minimum order,
  // minimum item price, the items / categories / tags it is for, its cap). One that no longer fits takes nothing off and says why; it comes back when the cart fits again
  const dsList = ((((s.settings.find(x => x.id === "discounts") || {}) as any).list || []) as any[]);
  const dx = { S: { settings: s.settings, products: s.products }, device: { branchId: branch }, branch: null, otype: type } as any;   // the POS rules' register context, from this order
  const dsHereOk = (d: any) => (!(d.branchIds || []).length || d.branchIds.includes(branch)) && (!(d.orderTypes || []).length || d.orderTypes.includes(type));
  let left = gross0;   // several add up, each on the order as it is; never more than the order (the last ones shrink)
  const picks: { z: any; name: string; pct: number; a: number; why: string }[] = [];
  for (const z of discPicks) { const d0 = dsList.find(y => y.id === z.id && !y.deleted), d = d0 && z.coupon ? couponSet(d0, { ...z.coupon, name: z.name }) : d0;
    const name = z.name || d?.name || "Discount", pct = d && d.type !== "fixed" ? +(d.open ? z.val || 0 : d.amount || 0) : 0;
    const r = !d ? { amt: 0, why: tr("Discount removed") } : !z.coupon && !dsHereOk(d) ? { amt: 0, why: tr("Not for this store or order type") } : dsCalc(dx, cart, d, z.val);
    const a = +Math.min(left, r.amt).toFixed(priceDec()); left = +(left - a).toFixed(priceDec());
    picks.push({ z, name, pct, a, why: r.amt > 0 ? "" : r.why || tr("Not for this order") }); }
  const manual = picks.length ? picks.reduce((x, p) => x + p.a, 0) : discType === "amt" ? Math.min(+disc || 0, gross0) : gross0 * (+disc || 0) / 100;
  const discOff = cart.length ? picks.filter(p => p.why).map(p => tr("{x} isn't applied: {y}", { x: p.name, y: p.why })).join(". ") : "";   // said once when it stops fitting
  const hasDisc = disc > 0 || discPicks.length > 0;
  // no discount picked: the best promotion on now applies by itself (Marketing → Promotions: dates, days and hours, as a happy hour), as on the POS and the web page
  const promo = hasDisc || !branch ? null : promoBest({ S: { ...s, settings: [...s.settings.filter(x => x.id !== "company"), { ...D.co, id: "company" }] } as any, device: { id: "", branchId: branch }, branch: null, otype: type as any }, cart as any, gross0);
  const discAmt = promo ? promo.amount : manual;
  // totals: inclusive taxes are inside the prices, exclusive ones are added; charges on the gross (or after the discount); rounding rules last
  const calc = (() => { let gross = 0, tax = 0, add = 0;
    cart.forEach(i => { const l = lineNet(i), r = D.prodRates(i.productId), base = l / (1 + r.inc); gross += l; tax += (l - base) + base * r.exc; add += base * r.exc; });
    const d = Math.min(+discAmt || 0, gross); if (gross > 0 && d > 0) { tax *= 1 - d / gross; add *= 1 - d / gross; }
    const ch: any[] = []; for (const c of picked) { const b = D.co.chargesBeforeDisc !== false ? gross : gross - d, amount = +(c.type === "percent" ? b * (+c.value || 0) / 100 : c.type === "open" ? +(open[c.id] ?? c.value ?? 0) || 0 : +c.value || 0).toFixed(priceDec()), r = D.chgRates(c), base = amount / (1 + r.inc); tax += (amount - base) + base * r.exc; add += base * r.exc;
      ch.push({ id: c.id, name: c.name, type: c.type, value: c.type === "open" ? amount : +c.value || 0, amount, ...(c.taxGroup ? { taxGroup: c.taxGroup } : {}) }); } const chT = ch.reduce((a, c) => a + c.amount, 0);
    const raw = +(gross - d + chT + add).toFixed(priceDec()), total = +rrApply(raw, priceDec(D.co), D.co.roundRules1).toFixed(priceDec());
    return { gross: +gross.toFixed(priceDec()), disc: d, charges: ch, chargesTotal: +chT.toFixed(priceDec()), tax: +tax.toFixed(priceDec()), total, rounding: +(total - raw).toFixed(priceDec()) }; })();
  // the order type or the store changed: every line priced again, as the POS does on a type switch: the item's price there plus its options as picked;
  // an open-price item keeps its price; a % discount follows the new price
  const reprice = (b: string, t: string) => setCart(c => c.map(l => { const p = s.products.find(z => z.id === l.productId);
    return p && p.pricingMethod !== "open" ? reDisc({ ...l, price: +(priceAt(p, b, t) + (l.options || []).reduce((a: number, x: any) => a + (+x.price || 0), 0)).toFixed(priceDec()) }) : l; }));
  const delMiss = type === "delivery" ? ([["street", "area / street"], ["building", "building"], ["floor", "floor"]] as const).filter(([k]) => !addr[k]) : [];

  // the modifiers this item asks for at this store and order type (as the portal: options on, priced per store / channel / type)
  function modSetup(p: Row) {
    if (!(p.modifiers || []).length) return null;
        const groups: any = {}; s!.modifiers.filter(live).forEach(m => groups[m.id] = { name: nm(m), sort: m.sort });   // shown only (Arabic on an Arabic page)
        const ids = new Set((p.modifiers || []).map((l: any) => l.modifierId)), linkOpt = (op: Row) => (((p.modifiers || []).find((l: any) => l.modifierId === op.modifierId)?.opts) || {})[op.id] || {};
        const k = branch + ":callcenter", kt = k + ":" + type;
        const opts = s!.modifier_options.filter(op => live(op) && op.active !== false && ids.has(op.modifierId) && !offAt(op.inactiveBranchIds, branch, "callcenter") && !typeOff(op.inactiveBranchIds, branch, "callcenter", type))
          .sort((x, y) => (x.sort ?? 999) - (y.sort ?? 999) || String(x.name || "").localeCompare(String(y.name || "")))
          .filter(op => { const st = linkOpt(op), l = (p.modifiers || []).find((x: any) => x.modifierId === op.modifierId); return !(st.off || []).includes(k) && !(st.off || []).includes(kt) && !(l?.offTypes || []).includes(kt); })
          .map(op => { const st = linkOpt(op), pt = (st.price || {})[kt], spp = pt != null && pt !== "" ? pt : (st.price || {})[k], c = spp != null && spp !== "" ? spp : ((op.customPrices || {})[k] ?? (op.customPrices || {})[branch]);
            return { id: op.id, modifierId: op.modifierId, name: op.name, label: nm(op), price: c != null && c !== "" ? +c : +op.price || 0, oos: (op.outOfStockBranchIds || []).includes(branch) || (st.oos || []).includes(branch) }; });
        const links = (p.modifiers || []).filter((l: any) => groups[l.modifierId] && opts.some(x => x.modifierId === l.modifierId));   // a modifier with no active options is hidden
    return links.length ? { links, groups, opts } : null;
  }
  // a combo (Catalog → Combos): each group asks its items once per pick ("Drink 1 of 2") as a required one-choice group in the item window,
  // an item's extra as its price; then each picked item's own options. Each pick is kept on the line as an option (id cmb:<group>:<item>…,
  // its item, the extra plus its options), as the POS and the web page do, so kitchen tickets and receipts show them and stock follows the items
  function comboSetup(p: Row) {
    const items = (g: any) => (g.items || []).map((it: any) => { const q = s!.products.find(x => x.id === it.productId);
      if (!q || !live(q) || q.active === false || q.combo || offAt(q.inactiveBranchIds, branch, "callcenter") || typeOff(q.inactiveBranchIds, branch, "callcenter", type)) return null;
      return { q, extra: Math.max(0, +it.extra || 0), oos: (q.outOfStockBranchIds || []).includes(branch) }; }).filter(Boolean) as { q: Row; extra: number; oos: boolean }[];
    const links: { modifierId: string; min: number; max: number; defaults?: string[] }[] = [], groups: Record<string, { name: string }> = {}, opts: { id: string; modifierId: string; name: string; price: number; oos: boolean }[] = [];
    (p.combo?.groups || []).forEach((g: any) => { const n = Math.max(1, Math.round(+g.pick || 1)), l = items(g);
      for (let k = 0; k < n; k++) { const id = "cmb:" + g.id + ":" + k, ok = l.filter(x => !x.oos);
        links.push({ modifierId: id, min: 1, max: 1, ...(ok.length === 1 ? { defaults: ["cmb:" + g.id + ":" + ok[0].q.id] } : {}) }); groups[id] = { name: (g.name || tr("Choice")) + (n > 1 ? " " + tr("{n} of {m}", { n: k + 1, m: n }) : "") };
        l.forEach(x => opts.push({ id: "cmb:" + g.id + ":" + x.q.id, modifierId: id, name: x.q.name, price: x.extra, oos: x.oos })); } });
    return { links, groups, opts, ok: links.length > 0 && links.every(l => opts.some(o => o.modifierId === l.modifierId && !o.oos)) };
  }
  // it: the cart line being changed (its picks start picked, its discount is asked again as for any item)
  async function comboPick(p: Row, it?: any) {
    const cs = comboSetup(p); if (!cs.ok) { say(tr(cs.links.length ? "{x} can't be ordered now: a choice is out of stock" : "{x} has no choices yet (Catalog → Combos)", { x: nm(p) }), "error"); return null; }
    const used = new Set<any>(), initial = it ? cs.links.map(l => { const gid = l.modifierId.split(":")[1], o = (it.options || []).find((x: any) => !used.has(x) && String(x.id).split(":")[0] === "cmb" && String(x.id).split(":")[1] === gid);
      if (!o) return null; used.add(o); return { id: "cmb:" + gid + ":" + o.productId, modifierId: l.modifierId }; }).filter(Boolean) as { id: string; modifierId: string }[] : [];
    const r = await ui.pickMods({ name: p.name, basePrice: D.price(p), links: cs.links, groups: cs.groups, options: cs.opts, money, askNote: true,
      ...(it ? { edit: { initial, note: it.note || "", qty: +it.qty || 1, disc: it.discPct ? { kind: "pct" as const, v: String(+it.discPct) } : +it.disc ? { kind: "amt" as const, v: String(+it.disc) } : undefined } } : {}) });
    if (!r) return null; if (r.remove) return { remove: true as const };
    const options: any[] = [], used2 = new Set<any>();
    for (const o of r.options) {
      const pid = o.id.split(":").slice(2).join(":"), q = s!.products.find(x => x.id === pid), ms = q && modSetup(q); let so: any[] = [], lbl = "";
      if (q && ms) { const old = it && (it.options || []).find((x: any) => !used2.has(x) && x.productId === pid && String(x.id).startsWith(o.id)); if (old) used2.add(old);
        const links = old ? ms.links.map((l: any) => ({ ...l, defaults: (old.options || []).filter((y: any) => y.modifierId === l.modifierId).map((y: any) => y.id) })) : ms.links;
        const c = await ui.pickMods({ name: p.name + " · " + q.name, basePrice: 0, links, groups: ms.groups, options: ms.opts, money }); if (!c) return null;
        so = c.options; lbl = c.mods; }
      options.push({ id: o.id + (so.length ? ":" + so.map(x => String(x.id)).sort((a, b) => a.localeCompare(b)).join(".") : ""), modifierId: "cmb", name: o.name + (lbl ? " (" + lbl + ")" : ""),
        price: +(o.price + so.reduce((a, x) => a + (+x.price || 0), 0)).toFixed(priceDec()), productId: pid, ...(so.length ? { options: so } : {}) });
    }
    const tally: { name: string; n: number }[] = []; options.forEach(x => { const t = tally.find(y => y.name === x.name); if (t) t.n++; else tally.push({ name: x.name, n: 1 }); });
    return { options, price: +(D.price(p) + options.reduce((a, x) => a + x.price, 0)).toFixed(priceDec()), mods: tally.map(t => (t.n > 1 ? t.n + "× " : "") + t.name).join(", "), note: r.note || "", qty: Math.max(1, +(r as any).qty || 1), disc: r.disc };
  }
  // tapping a cart line: an item with modifiers opens its window again (modifiers, note, discount); any other line just the note and discount
  async function editLine(ix: number) {
    const it = cart[ix], p = s!.products.find(x => x.id === it.productId), ms = p && modSetup(p);
    if (p?.combo) { const M = await loadMods(), c = await comboPick(p, it); if (!c) return; if ("remove" in c) return setCart(cl => cl.filter((_, j) => j !== ix));
      return setCart(cl => cl.map((x, j) => { if (j !== ix) return x; const y: any = { ...x, price: c.price, options: c.options, mods: M.label(c.mods, c.note), note: c.note, qty: c.qty };
        if (!y.note) delete y.note; if (!y.mods) delete y.mods; delete y.disc; delete y.discPct;
        const d = c.disc; if (d && d.v > 0) { if (d.kind === "pct") y.discPct = Math.min(100, d.v); else y.disc = +Math.min(d.v, y.price * (+y.qty || 1)).toFixed(priceDec()); }
        return reDisc(y); })); }
    if (!p || !ms) return setLine(ix);
    // an open-price item keeps the price typed for it (the line's price less its options), as on the POS
    const base = p.pricingMethod === "open" ? +((+it.price || 0) - (it.options || []).reduce((a: number, o: any) => a + (+o.price || 0), 0)).toFixed(priceDec()) : D.price(p);
    const M = await loadMods(), r = await ui.pickMods({ name: it.name, basePrice: base, links: ms.links, groups: ms.groups, options: ms.opts, money, edit: { initial: it.options || [], note: it.note || "", qty: +it.qty || 1, disc: it.discPct ? { kind: "pct", v: String(+it.discPct) } : +it.disc ? { kind: "amt", v: String(+it.disc) } : undefined } });
    if (!r) return;
    if (r.remove) return setCart(c => c.filter((_, j) => j !== ix));   // Remove item
    setCart(c => c.map((x, j) => { if (j !== ix) return x; const y: any = { ...x, price: r.unitPrice, options: r.options, mods: M.label(r.mods, r.note || ""), note: r.note || "", ...(r.qty ? { qty: r.qty } : {}) };
      if (!y.options.length) delete y.options; if (!y.note) delete y.note; if (!y.mods) delete y.mods; delete y.disc; delete y.discPct;
      const d = r.disc!; if (d.v > 0) { if (d.kind === "pct") y.discPct = Math.min(100, d.v); else y.disc = +Math.min(d.v, y.price * (+y.qty || 1)).toFixed(priceDec()); }
      return reDisc(y); }));
  }
  async function addProduct(p: Row) {
    if (prevO) setPrevO(null);   // a past order shown in the cart: adding an item clears it and goes on with this order
    if (D.oosOf(p)) return say(tr("{x} is out of stock", { x: nm(p) }), "error");   // out of stock at this store (as on the POS)
    try {
      const M0 = await loadMods(), M = { ...M0, pick: ui.pickMods, variant: ui.pickVariant };
      if (p.combo) { const c = await comboPick(p); if (!c || "remove" in c) return;
        return setCart(cl => [...cl, { productId: p.id, name: p.name, price: c.price, qty: c.qty, options: c.options, ...(c.note ? { note: c.note } : {}), mods: M.label(c.mods, c.note) }]); }
      // variants: an out-of-stock one is greyed out and can't be picked
      const kids = D.kidsOf(p);
      if (kids.length && M.variant) { const vs = s!.variant_sets.find(x => x.id === p.variantSetId && live(x)); const v = await M.variant({ name: p.name, setName: vs?.name || (p.variants || []).find((x: any) => x.group)?.group || tr("Variant"), variants: kids.map(k => ({ name: k.name, price: D.price(k.p), id: k.p.id, oos: D.oosOf(k.p) })), money }); if (!v) return; return addProduct(kids.find(k => k.p.id === v.id)!.p); }
      let price = D.price(p), options: any[] = [], mods = "", note = "", qty = 1;
      // an open-price item: its price asked first, then its options (as on the POS)
      if (p.pricingMethod === "open") { const v = await ui.askPrice({ name: p.name, money }); if (v == null) return; price = v; }
      const ms = modSetup(p);
      if (ms) {
        const { links, groups, opts } = ms;
        const r = await M.pick({ name: p.name, basePrice: price, links, groups, options: opts, money, askNote: true }); if (!r) return;
        options = r.options; mods = r.mods; price = r.unitPrice; note = r.note || ""; qty = Math.max(1, +(r as any).qty || 1);
      }
      // the same item joins a plain line only; a line with a note, options or a discount stays as it is and the item gets its own line
      setCart(c => { const k = M.key(p.id, options), ex = !note && !options.length && c.find(i => !i.note && !(+i.disc > 0) && !+i.discPct && !(i.discs || []).length && !(i.options || []).length && M.key(i.productId, i.options) === k && +i.price === +price);
        if (ex) return c.map(i => i === ex ? { ...i, qty: +i.qty + qty } : i);
        return [...c, { productId: p.id, name: p.name, price, qty, ...(options.length ? { options } : {}), ...(note ? { note } : {}), ...(options.length || note ? { mods: M.label(mods, note) } : {}) }]; });
    } catch (e: any) { say(e.message || tr("Couldn't add the item."), "error"); }
  }
  async function save(status: string, extra?: any) {
    setErr("");
    if (!phone) return setErr(tr("Enter the customer's phone number.")); if (phoneCheck(phone)) return setErr(phoneCheck(phone) + "."); if (!name.trim()) return setErr(tr("Enter the customer's name."));
    if (!source) return setErr(tr("Choose the order source.")); if (!type) return setErr(tr("Choose the order type: delivery or pickup."));
    const bs: any = D.brandSet(brand || s!.branches.find(b => b.id === branch)?.brandId || "");
    if ((bs.ccInactiveTypes || []).includes(type)) return setErr(tr(type === "delivery" ? "Delivery orders aren't taken by the call center for this brand." : "Pickup orders aren't taken by the call center for this brand."));
    const sent = status !== "draft";
    // a new order, a draft or an online order waiting for the call center is only sent to a store that is open now
    if (status === "pending" && (!o || o.status === "draft" || o.status === "review")) { const bb = s!.branches.find(x => x.id === branch); if (bb && !brOpen(bb, tz)) { const hh = brHours(bb, tz); return setErr(tr("{x} is closed now", { x: nm(bb) }) + (hh ? " (" + hh + ")" : "") + ". " + (o?.status === "review" ? tr("Accept it when the store opens, or decline it.") : tr("Save it as a draft and send it when the store opens."))); } }
    if (sent && D.brands.length && !brand) return setErr(tr("Choose the brand.")); if (sent && !branch) return setErr(tr("Pick the store that will prepare this order."));
    if (sent && !cart.length) return setErr(tr("Add at least one item."));
    if (sent && delMiss.length) return setErr(tr("Delivery address needs the {x}.", { x: delMiss.map(x => tr(x[1])).join(", ").replace(/, ([^,]*)$/, " " + tr("and") + " $1") }));
    // saved discounts: the ones that apply now, as picked (a coupon among them is one use of it, recorded when the order is saved), with what they take off now;
    // a single % one on the whole order stays a %. A discount typed as a % or amount (an older order) stays as it is
    const okP = picks.filter(p => p.a > 0), one = okP.length === 1 ? okP[0] : null, onePct = !!one?.pct && Math.abs(one.a - +(calc.gross * Math.min(100, one.pct) / 100).toFixed(priceDec())) < 1e-6;
    const dq = promo ? { discount: calc.disc, discountType: "amt", discountPct: calc.gross ? +(calc.disc / calc.gross * 100).toFixed(2) : 0, discounts: [], discountName: "", promo: { ...promo, amount: calc.disc } }
      : picks.length ? { discount: calc.disc, discountType: onePct ? "pct" : "amt", discountPct: onePct ? one!.pct : (calc.gross ? +(calc.disc / calc.gross * 100).toFixed(2) : 0),
        discounts: calc.disc > 0 ? okP.map(p => p.z) : [], discountName: calc.disc > 0 ? okP.map(p => p.name).join(" + ") : "", promo: null }
      : { discount: calc.disc, discountType: discType, discountPct: discType === "pct" ? +disc || 0 : (calc.gross ? +(calc.disc / calc.gross * 100).toFixed(2) : 0), discounts: [], discountName: calc.disc > 0 ? discName : "", promo: null };
    const data: any = locked
      ? { source, type, notes: notes.trim(), receiptNotes: rnotes.trim(), items: cart, ...dq, subtotal: calc.gross, charges: calc.charges, chargesTotal: calc.chargesTotal, tax: calc.tax, total: calc.total, ...(type === "delivery" && !o.address ? { address: addrJoin(addr) } : {}) }
      : { brandId: brand, phone, customerName: name.trim(), source, type, address: type === "delivery" ? addrJoin(addr) : "", branchId: branch, notes: notes.trim(), receiptNotes: rnotes.trim(), items: cart, ...dq, subtotal: calc.gross, charges: calc.charges, chargesTotal: calc.chargesTotal, tax: calc.tax, total: calc.total, status };
    if (!o) { data.agent = by; data.channel = "callcenter"; }
    if (extra) Object.assign(data, extra);
    // an order the store already accepted: the change waits at the store to be approved; the order stays as it is until then
    // an order sent to the store (pending) or accepted by it (active): the change waits at the store to be approved or declined; the order stays as it is until then
    if (o && ["active", "pending"].includes(o.status)) {
      // tags aren't something the store approves: saved straight away; only the tags changed: no change sent to the store
      if (sigCore === core0) { if (!tags) return; setBusy(true);
        try { await putTags("order", o.id, tags); say(tr("Tags saved")); onClose(); } catch { setErr(tr("Couldn't save the tags.")); } finally { setBusy(false); } return; }
      const key = (i: any) => (i.productId || i.name) + "|" + JSON.stringify(i.options || i.mods || "") + "|" + (i.note || ""), now = isoNow();
      const orig = (o.items || []).filter((i: any) => !i.voided), pool = orig.map((i: any) => ({ k: key(i), q: +i.qty || 0 })), added: any[] = [], voided: any[] = [];
      cart.forEach((i: any) => { let need = +i.qty || 0; pool.forEach((x: any) => { if (x.k === key(i) && x.q > 0 && need > 0) { const t = Math.min(x.q, need); x.q -= t; need -= t; } }); if (need > 0) { const { saved: _saved, ...rest } = i; added.push({ ...rest, qty: need }); } });
      const left = cart.map((i: any) => ({ k: key(i), q: +i.qty || 0 }));
      orig.forEach((i: any) => { const m = left.find(x => x.k === key(i) && x.q > 0), keep = m ? Math.min(m.q, +i.qty || 0) : 0; if (m) m.q -= keep; if (keep < (+i.qty || 0)) { const { saved: _saved, ...rest } = i; voided.push({ ...rest, qty: (+i.qty || 0) - keep, voidedAt: now, voidedBy: by }); } });
      if (!cart.length) return setErr(tr("To remove every item, cancel the order instead."));
      const ed = { ...data, items: cart.map(({ saved: _saved, ...i }: any) => i), ...(voided.length && o.status === "active" ? { voidedItems: [...(o.voidedItems || []), ...voided] } : {}) };
      // the other changes, listed for the store: discount, item discounts, charges, notes, order type, address
      const lineDisc = (l: any[]) => l.filter((i: any) => !i.voided).reduce((a: number, i: any) => a + (+i.disc || 0), 0), changes: string[] = [];
      if (Math.abs((+ed.discount || 0) - (+o.discount || 0)) > 0.001) changes.push(+ed.discount > 0 ? "Discount: −" + money(+ed.discount) : "Discount removed");
      if (Math.abs(lineDisc(ed.items) - lineDisc(o.items || [])) > 0.001) changes.push("Item discounts changed (−" + money(lineDisc(ed.items)) + ")");
      if (Math.abs((+ed.chargesTotal || 0) - (+o.chargesTotal || 0)) > 0.001) changes.push("Charges: " + money(+ed.chargesTotal || 0));
      if ((ed.notes || "") !== (o.notes || "")) changes.push("Kitchen note: " + (ed.notes || "removed"));
      if ((ed.receiptNotes || "") !== (o.receiptNotes || "")) changes.push("Receipt note: " + (ed.receiptNotes || "removed"));
      if (ed.type && ed.type !== o.type) changes.push("Order type: " + (ed.type === "delivery" ? "Delivery" : "Pickup"));
      if (ed.address && ed.address !== o.address) changes.push("Address: " + ed.address);
      if (Math.abs((+ed.total || 0) - (+o.total || 0)) > 0.001) changes.push("New total: " + money(+ed.total || 0));
      const er = { id: newId("er"), status: "pending", at: now, by, data: ed, summary: { added, changes, voided: voided.map(v => ({ name: v.name, qty: v.qty, productId: v.productId, ...(v.options ? { options: v.options } : {}), ...(v.mods ? { mods: v.mods } : {}) })) } };
      setBusy(true);
      try { await put("orders", o.id, { editRequest: er });
        let tagMsg = ""; if (tags) { try { await putTags("order", o.id, tags); tagMsg = " · " + tr("tags saved"); } catch { say(tr("Couldn't save the tags."), "error"); } }
        say(tr("Changes sent to {x} for approval", { x: nm(s!.branches.find(b => b.id === o.branchId)) || tr("the store") }) + tagMsg); onClose(); }
      catch { setErr(tr("Couldn't send the changes.")); } finally { setBusy(false); }
      return;
    }
    setBusy(true);
    const oid = o?.id || newId("ord");
    try { await put("orders", oid, data);
      if (tags) await putTags("order", oid, tags);
      const bn = nm(s!.branches.find(b => b.id === (o?.branchId || branch))) || tr("the store");
      say(o && o.status !== "draft" ? tr("Order {n} updated · {x} sees the changes", { n: ccLabel(o), x: bn }) : status === "pending" ? tr("Order sent to {x}", { x: bn }) : tr("Draft saved")); onClose(); }
    catch { setErr(tr("Couldn't save the order.")); } finally { setBusy(false); }
  }
  // what was changed since the order opened; the tags apart (they are saved without the store's approval)
  const sigCore = JSON.stringify([type, source, cart, discType, disc, discPicks, chg ? [...chg].sort() : null, open, notes, rnotes, addrJoin(addr)]), sig = JSON.stringify([sigCore, tags]);
  if (sig0 == null) setSig0(sig); const changed = sig0 != null && sig !== sig0, core0 = sig0 != null ? JSON.parse(sig0)[0] : sigCore;
  // as the POS reorder: only items still on the menu and in stock at the order's store, without their discounts
  const reorderOf = (r: any) => { const b = r.branchId ?? r.branch_id ?? "", t = r.type || type;
    const all = (r.items || []).filter((i: any) => !i.voided), ok = all.filter((i: any) => { const p = s!.products.find(q => q.id === i.productId);
      return p && live(p) && p.active !== false && !offAt(p.inactiveBranchIds, b, "callcenter") && !typeOff(p.inactiveBranchIds, b, "callcenter", t) && !(p.outOfStockBranchIds || []).includes(b); });
    if (!ok.length) return say(tr("These items aren't on the menu now"), "error");
    if (ok.length < all.length) say(tr("Some items aren't on the menu now"), "error");
    const x = { phone: r.phone ?? phone, customerName: r.customerName ?? r.customer_name ?? name, type: r.type, source: r.source, brandId: r.brandId ?? r.brand_id, branchId: b, address: r.address,
      items: ok.map((i: any) => ({ productId: i.productId, name: i.name, price: +i.price || 0, qty: +i.qty || 1, ...(i.options?.length ? { options: i.options } : {}), ...(i.note ? { note: i.note } : {}), ...(i.mods ? { mods: i.mods } : {}) })), notes: r.notes, receiptNotes: r.receiptNotes ?? r.receipt_notes };
    try { sessionStorage.setItem("skwydCcInit", JSON.stringify(x)); } catch { /* */ } onNav("/call-center/order?held=re&t=" + Date.now()); };
  // a past order of this customer, put into a new order (the current cart is replaced, so ask first when it has items)
  const reorderPast = async (r: any) => { if (cart.length && !await ui.confirm(tr("Replace the items in this order with order {n}?", { n: r.ref || r.no || "" }))) return; reorderOf({ ...r, phone, customerName: name.trim() || cust?.name }); };
  // a saved address taken off the customer
  const delAddr = async (i: number) => { const a = cust.addresses[i], x = addrSplit(a.address); if (!await ui.confirm(tr("Delete the saved address {x}?", { x: x.label || x.street || tr("Address {n}", { n: i + 1 }) }), tr("Delete"), true)) return;
    const list = cust.addresses.filter((_: any, k: number) => k !== i), { error } = await sb.from("customers").update({ addresses: list }).eq("id", cust.id);
    if (error) return setErr(tr("Couldn't delete the address.")); setCust({ ...cust, addresses: list }); setAddrIx(null); setAddr(addrSplit("")); say(tr("Address deleted")); };
  async function setStatus(st: string, why?: string) {
    setBusy(true);
    try { if (st === "pending") await save("keep" as any, { status: "pending", agent: by });
      else { await put("orders", o.id, { status: st, voidReason: why, doneAt: isoNow(), handledBy: by }); say(tr(o.status === "review" ? "Order declined" : "Order cancelled")); onClose(); } }
    catch { setErr(tr("Couldn't update the order.")); } finally { setBusy(false); }
  }
  const cats = D.cats.filter(c => D.prods.some(p => D.inCat(c, p)));
  const shown = D.prods.filter(p => !D.isKid(p) && (q.trim() ? String(p.name || "").toLowerCase().includes(q.trim().toLowerCase()) : !cat || D.inCat(D.cats.find(c => c.id === cat)!, p)));
  const reasons = (() => { const a: any = s.settings.find(x => x.id === "app") || {}; return a.cancelReasons == null ? ["Customer cancelled", "Duplicate order", "Wrong order details"] : String(a.cancelReasons).split("\n").map((x: string) => x.trim()).filter(Boolean); })();
  // Save in Customer Details stays greyed until every required field is filled (and the delivery address for a delivery)
  // Send Order stays grey until everything it needs is in: the customer's phone and name, the source, the brand and store, the delivery address
  const sendReady = phoneOk(phone) && !!name.trim() && !!source && (!D.brands.length || !!brand) && !!branch && (type !== "delivery" || !delMiss.length);
  // Discount shows only when it can be used: items in the cart (or one already on) and a discount set for this store and order type
  // (or a coupon: any coupon can be typed)
  // a coupon the customer gives: checked on the server for this customer's phone (a limit per customer needs it)
  const couponCheck: CouponCheck = async code => { const { data, error } = await sb.rpc("skwyd_coupon_check", { p_code: code, p_phone: phone || null });
    if (error) throw error; return data as any; };
  const hasCoupons = ((((s.settings.find(x => x.id === "coupons") || {}) as any).list || []) as any[]).some(c => !c.deleted && c.active !== false);
  const ccCanDisc = (cart.length > 0 || hasDisc) && (hasCoupons || ((((s.settings.find(x => x.id === "discounts") || {}) as any).list || []) as any[]).some(d => !d.deleted && (!(d.branchIds || []).length || d.branchIds.includes(branch)) && (!(d.orderTypes || []).length || d.orderTypes.includes(type))));
  const custOk = locked || (phoneOk(phone) && !!name.trim() && !!source && (type !== "delivery" || !delMiss.length));
  const typeLocked = ro || (!!o && !["callcenter", "pos"].includes(o.channel));
  const stLabel = o ? (({ review: tr("Waiting for call center"), draft: tr("Draft"), pending: tr("Sent to store"), active: tr("Preparing"), closed: tr("Done"), declined: tr("Declined"), void: tr("Void"), returned: tr("Returned"), merged: tr("Merged") } as any)[o.status] || o.status) : "";
  // ---- what the page draws from (the rest of the previous screen's own actions, moved here unchanged) ----
  const dsSets = dsList;
  const clearCart = () => { setCart([]); setDisc(0); setDiscType("pct"); setDiscName(""); setDiscPicks([]); setChg(null); setOpen({}); setTags(o ? [] : null); };
  const cancelDraft = async () => { setBusy(true); try { const { data, error } = await sb.from("orders").delete().eq("id", o.id).eq("status", "draft").select("id"); if (error) throw error;
    if (!data?.length) return say(tr("This order isn't a draft anymore."), "error"); say(tr("Draft cancelled")); onClose(); } catch { setErr(tr("Couldn't cancel the draft.")); } finally { setBusy(false); } };
  const sendVoid = async (why: string) => { setDlg(""); setBusy(true); const now = new Date().toISOString(), sa = (s.settings.find(x => x.id === "app") as any)?.stockAction;
    try { await put("orders", o.id, { editRequest: { id: newId("er"), status: "pending", at: now, by, data: { status: "void", voidReason: why, voidedAt: now, voidedBy: by, ...(sa ? { stockAction: sa } : {}) }, summary: { voidAll: true, reason: why } } });
      say(tr("Void sent to {x} for approval", { x: nm(s.branches.find(b => b.id === o.branchId)) || tr("the store") })); onClose(); } catch { setErr(tr("Couldn't send the void.")); } finally { setBusy(false); } };
  const sendCancel = async (why: string) => { setDlg(""); setBusy(true); const now = new Date().toISOString();
    try { await put("orders", o.id, { editRequest: { id: newId("er"), status: "pending", at: now, by, data: { status: "declined", voidReason: why, doneAt: now, handledBy: by }, summary: { voidAll: true, cancel: true, reason: why } } });
      say(tr("Cancellation sent to {x} for approval", { x: nm(s.branches.find(b => b.id === o.branchId)) || tr("the store") })); onClose(); } catch { setErr(tr("Couldn't send the cancellation.")); } finally { setBusy(false); } };
  const tagsNow = (() => { const td: any = s.settings.find(x => x.id === "tags") || {}; return tags ?? (o ? ((td.on || {}).order || {})[o.id] || [] : []); })();
  const saveTags = async (ids: string[]) => { setTags(ids); if (ro && o) { try { await putTags("order", o.id, ids); say(tr("Tags saved")); } catch { say(tr("Couldn't save the tags."), "error"); } } };
  const itemSets = dsSets.filter(d => !d.deleted && (d.qualification === "product" || d.qualification === "both") && (!(d.branchIds || []).length || d.branchIds.includes(branch)) && (!(d.orderTypes || []).length || d.orderTypes.includes(type)));
  const orderSets = dsSets.filter(d => !d.deleted && d.qualification !== "product" && dsHereOk(d));
  const offOf = (d: any) => { if (d.open || !cart.length) return ""; const c = dsCalc(dx, cart, d, 0); return c.amt > 0 ? "" : c.why || tr("Not for this order"); };
  const saveOf = (d: any, t: "pct" | "amt", v: number) => d ? dsCalc(dx, cart, d, v).amt : !(v > 0) ? 0 : +(t === "pct" ? calc.gross * Math.min(100, v) / 100 : Math.min(calc.gross, v)).toFixed(priceDec());
  const applyOrderDisc = (list: { set: any; value: number }[] | null) => { setDiscPicks((list || []).map(z => ({ id: setIdOf(z.set), val: z.value, ...(z.set.coupon ? { coupon: z.set.coupon, name: z.set.name } : {}) }))); setDiscType("pct"); setDisc(0); setDiscName(""); setDlg(""); };
  const applyItemDisc = (rs: { idx: number; disc?: number; discPct?: number; discs?: any[] }[]) => { setCart(c => c.map((y: any, j) => { const m = rs.find(z => z.idx === j); if (!m) return y; const n: any = { ...y }; delete n.disc; delete n.discPct; delete n.discs; if (m.discs?.length) n.discs = m.discs; if (m.disc != null) { n.disc = m.disc; if (m.discPct != null) n.discPct = m.discPct; } return reDisc(n); })); setDlg(""); };
  const oldDiscName = (() => { const l = dsSets.filter(d => !d.deleted && !d.open), m = l.find(d => discType === "pct" ? d.type !== "fixed" && +d.amount === +disc : d.type === "fixed" && +d.amount === +disc); return discName || m?.name || tr("Discount"); })();
  const setLineQty = (ix: number, q: number) => setCart(c => q <= 0 ? c.filter((_, j) => j !== ix) : c.map((x, j) => j === ix ? reDisc({ ...x, qty: q }) : x));
  const saveLineNote = (ix: number, note: string) => setCart(c => c.map((it, j) => { if (j !== ix) return it; const x: any = { ...it, note: note.trim() }; if (!x.note) delete x.note; x.mods = modLabel(baseMods(it.mods), x.note); if (!x.mods) delete x.mods; return reDisc(x); }));
  const hasOpts = (pid: string) => { const p = s.products.find(x => x.id === pid); return !!p && !!(p.combo || modSetup(p)); };
  return { s, D, o, locked, erWait, ro, cc, setCc, num, setNum, name, setName, type, setType, source, setSource, brand, setBrand, branch, setBranch, addr, setAddr, cart, setCart, cat, setCat, q, setQ,
    disc, discType, discPicks, chg, open, notes, setNotes, rnotes, setRNotes, cust, past, loy, addrIx, setAddrIx, prevO, setPrevO, busy, dlg, setDlg, tags, line, setLine, discSel, setDiscSel,
    lineOn, setLineOn, phone, custShown, custCancel, snapV, tz, picked, picks, discOff, hasDisc, promo, calc, reprice, delMiss, editLine, addProduct, save, changed, reorderPast, delAddr, setStatus,
    cats, shown, reasons, sendReady, couponCheck, hasCoupons, ccCanDisc, custOk, typeLocked, stLabel, iNm, oNm, clearCart, cancelDraft, sendVoid, sendCancel, tagsNow, saveTags, itemSets, orderSets,
    offOf, saveOf, applyOrderDisc, applyItemDisc, oldDiscName, setLineQty, saveLineNote, hasOpts, setChg, setOpen, brOpen, ccLabel, dlvSt, lineNet, baseMods, hist, setHist, snap, dsSets };
}
