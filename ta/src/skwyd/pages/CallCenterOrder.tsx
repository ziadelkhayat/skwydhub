import { Callout } from "@/components/tremor/Callout";
import { RiAddLine, RiArrowDownSLine, RiArrowLeftSLine, RiCloseLine, RiDeleteBinLine, RiEBike2Line, RiFileListLine, RiForbidLine, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line, RiRestaurantLine, RiShoppingBagLine, RiStickyNoteLine, RiUserLine, type RemixiconComponentType } from "@remixicon/react";
import { askYes } from "../ui/confirm-lib";
import { Card } from "@/components/tremor/Card";
import { SelectNative } from "@/components/tremor/SelectNative";
// Call Center order screen: customer (phone lookup, name, saved addresses), order type, source, brand and store, the call center menu
// with its prices, modifiers (the POS item windows, same as the POS), cart, discount, charges, notes and totals
// (taxes, charges and rounding as in the portal). Send / Save Draft / Accept / Decline / Cancel order behave as in the current portal.
// Orders the store already accepted are changed through the current portal (the store approves every change there).
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { chName, srcName } from "@/lib/channel";
import { useAuth } from "@/lib/auth-context";
import { newId, put, putTags, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { coSet, money, isoNow, priceDec } from "@/lib/util";
import { cx } from "@/components/tremor/utils";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { Panel, SwipeRow } from "./cc/cc-ui";
import { pageBg } from "@/pos/ui/touch-lib";
import { toast } from "../ui/toast-lib";
import { dsCalc, lineKey, modLabel, money2, promoBest } from "@/pos/lib/pos";
import { AREA, askPricePos as askPrice, closeItemWin, pickModsPos as pickMods, pickVariantPos as pickVariant } from "../ui/ModPickPos";   // the item windows (pages/cc/cc-items.tsx)
import { couponSet, forItems, forOrder, setIdOf, type CouponCheck } from "@/pos/ui/pops-lib";
import { histOf, splitPhone } from "@/pos/ui/customer-lib";
import { ChargesWin, DiscWin, HistoryGrid, ItemDiscWin, NotesPop, PhoneField, ReasonAsk, TagsPop, type DiscKept } from "./cc/cc-windows";
import { useNavigate, useSearchParams } from "react-router";
import { live, useS } from "../crud/crud-lib";
import { F } from "../ui/kit";
import { dmy, who } from "./em";
import { camel } from "./orders-lib";
import { bizDateOf, tzOf } from "../ui/date-lib";
import { extraSt, stCol } from "@/pos/ui/status-lib";
import { phoneCheck, phoneOk } from "@/lib/phone";
import { type Addr, addrJoin, addrSplit } from "./cc-addr";
import { hoursText, openAt } from "@/lib/hours";
import { ltr, arPage, nm, t as tr } from "@/lib/i18n";
// a delivery order's status follows the driver: Preparing, Driver Assigned / Accepted / Declined, Dispatched, On the Way, Delivered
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

// the menu swiping to the next or previous category: the same slide as on the POS
function CallCenterOrder({ order, onClose, init, onNav }: { order: any; onClose: () => void; init?: any; onNav: (to: string) => void }) {
  const menuBox = useRef<HTMLDivElement>(null);   // the menu's place, where windows open
  useEffect(() => { const h = document.documentElement; h.classList.add("pos-motion"); return () => h.classList.remove("pos-motion"); }, []);   // the POS motion here too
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
  const o1 = o || h0, [k0] = useState(() => JSON.stringify([cart, branch, type]));   // k0: the order's items, store and type as opened (its saved promotion stays while they do)
  const [discType, setDiscType] = useState(o1?.discountType === "amt" ? "amt" : "pct"), [disc, setDisc] = useState<number>(o1 && !o1.promo ? (o1.discountType === "amt" ? +o1.discount || 0 : +o1.discountPct || 0) : 0), [discName, setDiscName] = useState<string>(o?.discountName || "");   // the saved discount's name, shown in the cart as on the POS
  const [discPicks, setDiscPicks] = useState<DiscKept[]>(() => (Array.isArray(o?.discounts) ? o.discounts : []));   // the saved discounts picked for the whole order (several add up); an order reopened keeps its own, coupons too
  const [chg, setChg] = useState<Set<string> | null>(o1 ? new Set((o1.charges || []).map((c: any) => c.id)) : null), [open, setOpen] = useState<Record<string, number>>(() => Object.fromEntries((o1?.charges || []).filter((c: any) => c.type === "open").map((c: any) => [c.id, +c.amount || 0])));
  const [notes, setNotes] = useState(o?.notes || h0?.notes || ""), [rnotes, setRNotes] = useState(o?.receiptNotes || h0?.receiptNotes || ""), [cust, setCust] = useState<any>(null), [past, setPast] = useState<any[]>([]), [addrIx, setAddrIx] = useState<number | null>(null), [addrOpen, setAddrOpen] = useState(false), [prevO, setPrevO] = useState<any>(null), [hist, setHist] = useState(false), [loy, setLoy] = useState<any>(null);   // prevO: a past order shown in the cart (as on the POS): Reorder or clear
  const [sureClear, setSureClear] = useState(false);   // the bin clears the cart on the second tap
  const [busy, setBusy] = useState(false), [dlg, setDlg] = useState<"" | "cust" | "disc" | "chg" | "notes" | "reason" | "tags" | "void" | "cancel">(!order && !init ? "cust" : ""), [tags, setTags] = useState<string[] | null>(h0?.tags || null), [sig0, setSig0] = useState<string | null>(null), [line, setLine] = useState<number | null>(null), [typeOpen, setTypeOpen] = useState(false);
  const setErr = (m: string) => { if (m) toast(m, "error"); };   // a Tremor toast (each time, even the same message twice)
  const phone = num.trim() ? (num.trim().startsWith("+") ? num.replace(/[^0-9+]/g, "") : cc + num.replace(/\D/g, "").replace(/^0+/, "")) : "";
  // Customer Details: the cart shows the customer and source only once Save is pressed; X puts back what was there before the window opened
  const [discSel, setDiscSel] = useState<number[]>([]), [lineBar, setLineBar] = useState<number | null>(null), [lineOn, setLineOn] = useState<number | null>(null);   // lineOn: the line whose options are open (shown selected)   // bar: the cart line showing its buttons   // with Discount open, tapping cart lines picks them for an item discount (as on the POS)
  // lines added or removed: the buttons close; the last item removed from the cart: the order's kitchen and receipt notes go too
  const [nPrev, setNPrev] = useState(cart.length);
  if (cart.length !== nPrev) { setNPrev(cart.length); setLineBar(null); if (nPrev > 0 && !cart.length) { setNotes(""); setRNotes(""); } }
  // the details when the window opened: Save stays grey until something changes (and always once the order is sent or done)
  // the cart shows the customer as they were when Customer Details opened, until it is closed
  const shownNow = { name: name.trim(), phone, source, brand, branch };
  const [snap, setSnap] = useState<any>(null), [shownAtOpen, setShownAtOpen] = useState(shownNow), [seenDlg, setSeenDlg] = useState<typeof dlg | null>(null);
  if (dlg !== seenDlg) { setSeenDlg(dlg); if (dlg !== "disc") setDiscSel([]); if (dlg === "cust") { setSnap({ cc, num, name, source, brand, branch, addr, addrIx }); setShownAtOpen(shownNow); } }
  const snapV = snap ? JSON.stringify(snap) : "", custShown = dlg === "cust" ? shownAtOpen : shownNow;
  const custCancel = () => { const x = snap; if (x && !locked) { setCc(x.cc); setNum(x.num); setName(x.name); setSource(x.source); setBrand(x.brand); setBranch(x.branch); setAddr(x.addr); setAddrIx(x.addrIx); if (x.branch && x.branch !== branch) reprice(x.branch, type); } setDlg(""); };
  // the customer: looked up by phone (the same number written with or without the country code or a leading 0)
  // the number cleared: the name goes with it (only when there was a number before, so a name typed first stays)
  const hadNum = useRef(phone.length >= 6);
  useEffect(() => { const has = phone.length >= 6; if (hadNum.current && !has && !locked) setName(""); hadNum.current = has; }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [seenPhone, setSeenPhone] = useState<string | null>(null);
  if (phone !== seenPhone) { setSeenPhone(phone); if (phone.length < 6) { setCust(null); setPast([]); } }
  useEffect(() => { if (phone.length < 6) return; let off = false;
    const t = setTimeout(async () => { const m = CCS.slice().sort((a, b) => b.length - a.length).find(c => phone.startsWith(c)), n = m ? phone.slice(m.length) : "", vars = [...new Set([phone, ...(m ? [n, "0" + n, m + " " + n] : [])])];
      const { data, error } = await sb.from("customers").select("id,name,phone,addresses,blacklisted,notes,tags,created_at").in("phone", vars).limit(1); if (off) return;
      if (error) return toast(tr("Couldn't look up the customer. Check the connection."), "error");
      const c = data?.[0] || null; setCust(c); setLoy(null);
      if (!c) { setPast([]); return; }
      if (!locked && c.name) setName(c.name);   // a saved customer: their saved name replaces what was typed
      sb.rpc("skwyd_loyalty_info", { p_customer: c.id }).then(({ data: l }: any) => { if (!off) setLoy(l || null); });   // loyalty status and points
      const { data: p, error: pe } = await sb.from("orders").select("id,ref,no,invoice_no,channel,status,total,items,type,source,brand_id,branch_id,address,notes,receipt_notes,created_at").eq("customer_id", c.id).order("created_at", { ascending: false }).limit(100); if (off) return;
      if (pe) toast(tr("Couldn't load the customer's past orders."), "error"); else setPast(p || []); }, 300);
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
  // an order reopened with its items, store and type as saved keeps the promotion it was saved with (not worked out again on this clock); a change works it out again now
  const promo = hasDisc || !branch ? null : o?.promo && JSON.stringify([cart, branch, type]) === k0 ? { ...o.promo, amount: +o.discount || +o.promo.amount || 0 } : promoBest({ S: { ...s, settings: [...s.settings.filter(x => x.id !== "company"), { ...D.co, id: "company" }] } as any, device: { id: "", branchId: branch }, branch: null, otype: type as any }, cart as any, gross0);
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
    const cs = comboSetup(p); if (!cs.ok) { toast(tr(cs.links.length ? "{x} can't be ordered now: a choice is out of stock" : "{x} has no choices yet (Catalog → Combos)", { x: nm(p) }), "error"); return null; }
    const used = new Set<any>(), initial = it ? cs.links.map(l => { const gid = l.modifierId.split(":")[1], o = (it.options || []).find((x: any) => !used.has(x) && String(x.id).split(":")[0] === "cmb" && String(x.id).split(":")[1] === gid);
      if (!o) return null; used.add(o); return { id: "cmb:" + gid + ":" + o.productId, modifierId: l.modifierId }; }).filter(Boolean) as { id: string; modifierId: string }[] : [];
    const r = await pickMods({ name: p.name, basePrice: D.price(p), links: cs.links, groups: cs.groups, options: cs.opts, money, askNote: true,
      ...(it ? { edit: { initial, note: it.note || "", qty: +it.qty || 1, disc: it.discPct ? { kind: "pct" as const, v: String(+it.discPct) } : +it.disc ? { kind: "amt" as const, v: String(+it.disc) } : undefined } } : {}) });
    if (!r) return null; if (r.remove) return { remove: true as const };
    const options: any[] = [], used2 = new Set<any>();
    for (const o of r.options) {
      const pid = o.id.split(":").slice(2).join(":"), q = s!.products.find(x => x.id === pid), ms = q && modSetup(q); let so: any[] = [], lbl = "";
      if (q && ms) { const old = it && (it.options || []).find((x: any) => !used2.has(x) && x.productId === pid && (x.id === o.id || String(x.id).startsWith(o.id + ":"))); if (old) used2.add(old);
        const links = old ? ms.links.map((l: any) => ({ ...l, defaults: (old.options || []).filter((y: any) => y.modifierId === l.modifierId).map((y: any) => y.id) })) : ms.links;
        const c = await pickMods({ name: p.name + " · " + q.name, basePrice: 0, links, groups: ms.groups, options: ms.opts, money }); if (!c) return null;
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
    const M = await loadMods(), r = await pickMods({ name: it.name, basePrice: base, links: ms.links, groups: ms.groups, options: ms.opts, money, edit: { initial: it.options || [], note: it.note || "", qty: +it.qty || 1, disc: it.discPct ? { kind: "pct", v: String(+it.discPct) } : +it.disc ? { kind: "amt", v: String(+it.disc) } : undefined } });
    if (!r) return;
    if (r.remove) return setCart(c => c.filter((_, j) => j !== ix));   // Remove item
    setCart(c => c.map((x, j) => { if (j !== ix) return x; const y: any = { ...x, price: r.unitPrice, options: r.options, mods: M.label(r.mods, r.note || ""), note: r.note || "", ...(r.qty ? { qty: r.qty } : {}) };
      if (!y.options.length) delete y.options; if (!y.note) delete y.note; if (!y.mods) delete y.mods; delete y.disc; delete y.discPct;
      const d = r.disc!; if (d.v > 0) { if (d.kind === "pct") y.discPct = Math.min(100, d.v); else y.disc = +Math.min(d.v, y.price * (+y.qty || 1)).toFixed(priceDec()); }
      return reDisc(y); }));
  }
  async function addProduct(p: Row) {
    if (prevO) setPrevO(null);   // a past order shown in the cart: adding an item clears it and goes on with this order
    if (D.oosOf(p)) return toast(tr("{x} is out of stock", { x: nm(p) }), "error");   // out of stock at this store (as on the POS)
    try {
      const M0 = await loadMods(), M = { ...M0, pick: pickMods, variant: pickVariant };
      if (p.combo) { const c = await comboPick(p); if (!c || "remove" in c) return;
        return setCart(cl => [...cl, { productId: p.id, name: p.name, price: c.price, qty: c.qty, options: c.options, ...(c.note ? { note: c.note } : {}), mods: M.label(c.mods, c.note) }]); }
      // variants: an out-of-stock one is greyed out and can't be picked
      const kids = D.kidsOf(p);
      if (kids.length && M.variant) { const vs = s!.variant_sets.find(x => x.id === p.variantSetId && live(x)); const v = await M.variant({ name: p.name, setName: vs?.name || (p.variants || []).find((x: any) => x.group)?.group || tr("Variant"), variants: kids.map(k => ({ name: k.name, price: D.price(k.p), id: k.p.id, oos: D.oosOf(k.p) })), money }); if (!v) return; return addProduct(kids.find(k => k.p.id === v.id)!.p); }
      let price = D.price(p), options: any[] = [], mods = "", note = "", qty = 1;
      // an open-price item: its price asked first, then its options (as on the POS)
      if (p.pricingMethod === "open") { const v = await askPrice({ name: p.name, money }); if (v == null) return; price = v; }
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
    } catch (e: any) { toast(e.message || tr("Couldn't add the item."), "error"); }
  }
  async function save(status: string, extra?: any) {
    setErr("");
    if (!phone) return setErr(tr("Enter the customer's phone number.")); if (phoneCheck(phone)) return setErr(phoneCheck(phone) + "."); if (!name.trim()) return setErr(tr("Enter the customer's name."));
    if (!source) return setErr(tr("Choose the order source.")); if (!type) return setErr(tr("Choose the order type: delivery or pickup."));
    const bs: any = D.brandSet(brand || s!.branches.find(b => b.id === branch)?.brandId || "");
    if ((bs.ccInactiveTypes || []).includes(type)) return setErr(tr(type === "delivery" ? "Delivery orders aren't taken by the call center for this brand." : "Pickup orders aren't taken by the call center for this brand."));
    const sent = status !== "draft";
    // a new order, a draft or an online order waiting for the call center is only sent to a store that is open now
    if ((extra?.status ?? status) === "pending" && (!o || o.status === "draft" || o.status === "review")) { const bb = s!.branches.find(x => x.id === branch); if (bb && !brOpen(bb, tz)) { const hh = brHours(bb, tz); return setErr(tr("{x} is closed now", { x: nm(bb) }) + (hh ? " (" + hh + ")" : "") + ". " + (o?.status === "review" ? tr("Accept it when the store opens, or decline it.") : tr("Save it as a draft and send it when the store opens."))); } }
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
        try { await putTags("order", o.id, tags); toast(tr("Tags saved")); onClose(); } catch { setErr(tr("Couldn't save the tags.")); } finally { setBusy(false); } return; }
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
        let tagMsg = ""; if (tags) { try { await putTags("order", o.id, tags); tagMsg = " · " + tr("tags saved"); } catch { toast(tr("Couldn't save the tags."), "error"); } }
        toast(tr("Changes sent to {x} for approval", { x: nm(s!.branches.find(b => b.id === o.branchId)) || tr("the store") }) + tagMsg); onClose(); }
      catch { setErr(tr("Couldn't send the changes.")); } finally { setBusy(false); }
      return;
    }
    setBusy(true);
    const oid = o?.id || newId("ord");
    try { await put("orders", oid, data);
      if (tags) await putTags("order", oid, tags);
      const bn = nm(s!.branches.find(b => b.id === (o?.branchId || branch))) || tr("the store");
      toast(o && o.status !== "draft" ? tr("Order {n} updated · {x} sees the changes", { n: ccLabel(o), x: bn }) : status === "pending" ? tr("Order sent to {x}", { x: bn }) : tr("Draft saved")); onClose(); }
    catch { setErr(tr("Couldn't save the order.")); } finally { setBusy(false); }
  }
  // what was changed since the order opened; the tags apart (they are saved without the store's approval)
  const sigCore = JSON.stringify([type, source, cart, discType, disc, discPicks, chg ? [...chg].sort() : null, open, notes, rnotes, addrJoin(addr)]), sig = JSON.stringify([sigCore, tags]);
  if (sig0 == null) setSig0(sig); const changed = sig0 != null && sig !== sig0, core0 = sig0 != null ? JSON.parse(sig0)[0] : sigCore;
  // as the POS reorder: only items still on the menu and in stock at the order's store, without their discounts
  const reorderOf = (r: any) => { const b = r.branchId ?? r.branch_id ?? "", t = r.type || type;
    const all = (r.items || []).filter((i: any) => !i.voided), ok = all.filter((i: any) => { const p = s!.products.find(q => q.id === i.productId);
      return p && live(p) && p.active !== false && !offAt(p.inactiveBranchIds, b, "callcenter") && !typeOff(p.inactiveBranchIds, b, "callcenter", t) && !(p.outOfStockBranchIds || []).includes(b); });
    if (!ok.length) return toast(tr("These items aren't on the menu now"), "error");
    if (ok.length < all.length) toast(tr("Some items aren't on the menu now"), "error");
    const x = { phone: r.phone ?? phone, customerName: r.customerName ?? r.customer_name ?? name, type: r.type, source: r.source, brandId: r.brandId ?? r.brand_id, branchId: b, address: r.address,
      items: ok.map((i: any) => ({ productId: i.productId, name: i.name, price: +i.price || 0, qty: +i.qty || 1, ...(i.options?.length ? { options: i.options } : {}), ...(i.note ? { note: i.note } : {}), ...(i.mods ? { mods: i.mods } : {}) })), notes: r.notes, receiptNotes: r.receiptNotes ?? r.receipt_notes };
    try { sessionStorage.setItem("skwydCcInit", JSON.stringify(x)); } catch { /* */ } onNav("/call-center-order?held=re&t=" + Date.now()); };
  // a past order of this customer, put into a new order (the current cart is replaced, so ask first when it has items)
  const reorderPast = async (r: any) => { if (cart.length && !await askYes(tr("Replace the items in this order with order {n}?", { n: r.ref || r.no || "" }))) return; reorderOf({ ...r, phone, customerName: name.trim() || cust?.name }); };
  // a saved address taken off the customer
  const delAddr = async (i: number) => { const a = cust.addresses[i], x = addrSplit(a.address); if (!await askYes(tr("Delete the saved address {x}?", { x: x.label || x.street || tr("Address {n}", { n: i + 1 }) }), tr("Delete"), true)) return;
    const list = cust.addresses.filter((_: any, k: number) => k !== i), { error } = await sb.from("customers").update({ addresses: list }).eq("id", cust.id);
    if (error) return setErr(tr("Couldn't delete the address.")); setCust({ ...cust, addresses: list }); setAddrIx(null); setAddr(addrSplit("")); toast(tr("Address deleted")); };
  async function setStatus(st: string, why?: string) {
    setBusy(true);
    try { if (st === "pending") await save("keep" as any, { status: "pending", agent: by });
      else { await put("orders", o.id, { status: st, voidReason: why, doneAt: isoNow(), handledBy: by }); toast(tr(o.status === "review" ? "Order declined" : "Order cancelled")); onClose(); } }
    catch { setErr(tr("Couldn't update the order.")); } finally { setBusy(false); }
  }
  const cats = D.cats.filter(c => D.prods.some(p => D.inCat(c, p)));
  const swipeCat = (d: 1 | -1) => { if (q.trim() || !cats.length) return; const n = cats.length, i = cats.findIndex(c => c.id === cat); setCat(cats[i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n].id); };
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
  return (
    <>
      <FitArea box={menuBox} />
      {/* laid out like the POS register: the cart on the left, the menu on the right; windows open over the menu */}
      <div className="fixed inset-0 z-10 flex bg-gray-50 dark:bg-gray-950">
        <aside className="@container flex h-full flex-col bg-white shadow-xs dark:bg-gray-950" style={{ width: CC_AREA.cartW }}>
          {/* a fixed height: the cart doesn't move when the order's details show or go */}
          <div className="flex h-[58px] shrink-0 items-start gap-2 overflow-hidden px-4 pt-3 text-base">
            <Button type="button" variant="ghost" aria-label={tr("Back to Call Center")} onClick={onClose} className="-ms-1.5 -mt-1 shrink-0 p-2 text-gray-500 dark:text-gray-400"><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" aria-hidden="true" /></Button>
            {(prevO ? prevO.type : type) === "delivery" ? <RiEBike2Line className="mt-0.5 size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /> : <RiShoppingBagLine className="mt-0.5 size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />}
            <div className="flex min-w-0 flex-1 flex-col items-start overflow-hidden">{/* the order type, with the order's status under it */}
            <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5">
              {/* the order type: Pickup or Delivery */}
              {prevO ? <><span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{prevO.type === "delivery" ? tr("Delivery") : prevO.type === "dinein" ? tr("In Store") : tr("Pickup")}</span></>
                : typeLocked ? <span className="text-lg font-semibold text-gray-900 dark:text-gray-50">{type === "delivery" ? tr("Delivery") : tr("Pickup")}</span>
                : <Popover open={typeOpen} onOpenChange={setTypeOpen}>
                  <PopoverTrigger asChild><Button type="button" variant="ghost" className="-my-1.5 h-9 gap-1 px-2 text-lg font-semibold -outline-offset-2">{type === "delivery" ? tr("Delivery") : tr("Pickup")}<RiArrowDownSLine className="size-4 text-gray-500 dark:text-gray-400" aria-hidden="true" /></Button></PopoverTrigger>
                  <PopoverContent align="start" sideOffset={6} className="w-48 space-y-0.5 p-1">{([["pickup", tr("Pickup"), RiShoppingBagLine], ["delivery", tr("Delivery"), RiEBike2Line]] as const).map(([k, t, Ic]) => <Button key={k} type="button" variant="ghost" onClick={() => { setTypeOpen(false); if (k !== type) { setType(k); reprice(branch, k); } if (k === "delivery") setDlg("cust"); }}
                    className={cx("h-9 w-full justify-start gap-2 px-2.5", k === type && "bg-blue-50 text-blue-600 hover:bg-blue-50 dark:bg-blue-400/10 dark:text-blue-500 hover:dark:bg-blue-400/10")}>
                    <Ic className="size-4" aria-hidden="true" />{t}</Button>)}</PopoverContent></Popover>}
            </div>
              {prevO ? <span className="flex items-center gap-2 ps-[3px] text-sm font-medium leading-4 text-gray-600 dark:text-gray-400"><span className="size-2 shrink-0 rounded-full bg-gray-400 ring-[3px] ring-gray-400/25" />{tr("Past order")}</span> : null}{/* a past order shown in the cart: said under the order type, like a status */}
              {o && !prevO ? <span className="flex max-w-full items-center gap-2 ps-[3px] text-sm font-medium leading-4 text-gray-600 dark:text-gray-400"><span className={cx("size-2 shrink-0 rounded-full ring-[3px]", stCol(extraSt(o) || dlvSt(o)?.[0] || stLabel))} /><span className="truncate">{extraSt(o) || dlvSt(o)?.[0] || stLabel}</span></span> : null}
            </div>
            {/* as on the POS: the sales channel with the order source, then the reference (number) with the check; a past order shown in the cart shows its own */}
            {/* the brand with the store under it (the order's own, or what Customer Details saved) */}
            {(() => { const bId = prevO ? prevO.brand_id ?? prevO.brandId : o ? o.brandId : brand, sId = prevO ? prevO.branch_id ?? prevO.branchId : o ? o.branchId : branch;
              const bn = nm(s.brands.find(b => b.id === bId)), sn = nm(s.branches.find(b => b.id === sId));
              return <div className="hidden min-w-0 max-w-[30%] text-end @sm:block"><p className="truncate font-semibold text-gray-900 dark:text-gray-50">{bn || "-"}</p><p className="truncate text-sm text-gray-500 dark:text-gray-400">{sn || "-"}</p></div>; })()}
            {(() => { const so = prevO || o || { channel: "callcenter", source: custShown.source }; return <div className="hidden text-end @lg:block"><p className="whitespace-nowrap font-semibold text-gray-900 dark:text-gray-50">{tr(chName(so))}</p><p className="whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{srcName(so) || "-"}</p></div>; })()}
            {prevO ? <div className="text-end"><p className="whitespace-nowrap font-semibold text-gray-900 dark:text-gray-50">{prevO.ref || "—"} <span className="font-semibold text-gray-700 dark:text-gray-300">({prevO.status === "declined" || !prevO.no ? "-" : prevO.no})</span></p>
              <p className="text-sm text-gray-500 dark:text-gray-400">Check {prevO.invoice_no ? String(prevO.invoice_no).padStart(6, "0") : "-"}</p></div>
              : o ? <div className="text-end"><p className="whitespace-nowrap font-semibold text-gray-900 dark:text-gray-50">{o.ref || "—"} <span className="font-semibold text-gray-700 dark:text-gray-300">({o.status === "declined" || !o.no ? "-" : o.no})</span></p>
              <p className="text-sm text-gray-500 dark:text-gray-400">Check {o.invoiceNo ? String(o.invoiceNo).padStart(6, "0") : "-"}</p></div>
              : <div aria-hidden="true" className="invisible text-end"><p className="font-semibold">000000 (0)</p><p className="text-sm">{tr("Check 000000")}</p></div>}
          </div>
          {/* the customer: their name and phone; a tap opens their details (phone, name, source, brand and store, address, history) */}
          <div className="flex h-[68px] shrink-0 items-center border-b border-gray-200 px-4 dark:border-gray-800">
            <Button type="button" variant="secondary" onClick={() => setDlg("cust")} className="h-12 w-full justify-start gap-3 px-3 text-start">
              <RiUserLine className="size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              {custShown.name || custShown.phone ? <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-blue-600 dark:text-blue-500">{custShown.name || ltr(custShown.phone)}</span>{custShown.name && custShown.phone ? <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{ltr(custShown.phone)}</span> : null}</span>
                : <span className="text-sm text-gray-500 dark:text-gray-400">{tr("Add customer")}</span>}
            </Button>
          </div>
          {/* the cart: tap an item for its options, note and discount; − and + change the quantity */}
          <div data-cart className="min-h-0 flex-1 overflow-y-auto">{prevO ? <>
            {(prevO.items || []).map((i: any, ix: number) => <div key={ix} className="flex min-h-[64px] items-center gap-3 border-b border-gray-100 px-4 py-2.5 dark:border-gray-900">
              <span className="w-8 shrink-0 text-base font-semibold text-blue-600 dark:text-blue-500">{+i.qty || 1}×</span>
              <span className="min-w-0 flex-1"><span className="line-clamp-2 text-base font-medium text-gray-900 dark:text-gray-50">{iNm(i)}</span>
                {(i.options || []).length ? <span className="block truncate text-sm text-gray-500 dark:text-gray-400">{(i.options as any[]).map(oNm).join(", ")}</span> : baseMods(i.mods) ? <span className="block truncate text-sm text-gray-500 dark:text-gray-400">{baseMods(i.mods)}</span> : null}
                {i.note ? <span className="block truncate text-sm italic text-gray-500 dark:text-gray-400">{i.note}</span> : null}</span>
              <span className="w-20 shrink-0 text-end text-base font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(lineNet(i))}</span>
            </div>)}</> : !cart.length ? null : cart.map((i, ix) => (
            <SwipeRow key={ix} enabled={!ro} onDelete={() => setCart(c => c.filter((_, j) => j !== ix))} onPlus={() => setCart(c => c.map((x, j) => j === ix ? reDisc({ ...x, qty: +x.qty + 1 }) : x))} onTap={() => {}} menu={lineBar === ix} onMenu={v => setLineBar(v ? ix : null)}
              actions={ro ? undefined : [
                // a tap on a line shows its buttons: Discount (this item only) and Note, and Edit for an item with options; each opens in the menu's place
                ...(ccCanDisc ? [{ label: tr("Discount"), onClick: () => { setLine(null); closeItemWin(); setDiscSel([ix]); setDlg("disc"); } }] : []),
                { label: tr("Note"), onClick: () => { closeItemWin(); setDlg(""); setLine(ix); } },
                ...((p => p && (p.combo || modSetup(p)))(s!.products.find(x => x.id === i.productId)) ? [{ label: tr("Edit"), onClick: async () => { setLine(null); setDlg(""); setLineOn(ix); try { await editLine(ix); } finally { setLineOn(null); } } }] : [])]}
              className={cx("flex min-h-[64px] flex-wrap items-center gap-x-3 gap-y-1.5 bg-white dark:bg-gray-950 border-b border-gray-100 px-4 py-2.5 dark:border-gray-900",
                /* the selected item (its Discount, Note or Edit open): light blue */ (lineOn === ix || line === ix || (dlg === "disc" && discSel.includes(ix))) && "bg-blue-50 dark:bg-blue-400/10")}>
              <Button type="button" variant="ghost" disabled={ro} onClick={() => { if (dlg === "disc") setDlg(""); setLineBar(b => (b === ix ? null : ix)); }} className={cx("-my-2.5 -ms-4 flex h-auto min-w-0 flex-1 flex-col items-stretch justify-center self-stretch whitespace-normal rounded-none border-0 py-2.5 pe-0 ps-4 text-start font-normal", (lineOn === ix || line === ix || (dlg === "disc" && discSel.includes(ix))) ? "hover:bg-transparent dark:hover:bg-transparent" : "hover:bg-gray-50 dark:hover:bg-gray-900")}>
                <span className="line-clamp-2 text-base font-medium text-gray-900 dark:text-gray-50">{iNm(i)}</span>
                {(i.options || []).length ? <span className="block truncate text-sm text-gray-500 dark:text-gray-400">{(i.options as any[]).map(oNm).join(", ")}</span> : baseMods(i.mods) ? <span className="block truncate text-sm text-gray-500 dark:text-gray-400">{baseMods(i.mods)}</span> : null}
                                {i.note ? <span className="block truncate text-sm italic text-gray-500 dark:text-gray-400">{i.note}</span> : null}
              </Button>
              {!ro ? <div className="flex shrink-0 items-center gap-2">{/* spaced like every − n + */}
                <Button type="button" variant="secondary" aria-label={+i.qty <= 1 ? tr("Remove {x}", { x: iNm(i) }) : tr("Less")} onClick={() => setCart(c => +i.qty <= 1 ? c.filter((_, j) => j !== ix) : c.map((x, j) => j === ix ? reDisc({ ...x, qty: +x.qty - 1 }) : x))}
                  className={cx("size-8 p-0 text-base", +i.qty <= 1 && "text-red-600 dark:text-red-500")}>{+i.qty <= 1 ? <RiDeleteBinLine className="size-4" aria-hidden="true" /> : "−"}</Button>
                <span className="min-w-7 text-center text-base font-semibold tabular-nums text-gray-900 dark:text-gray-50">{i.qty}</span>
                <Button type="button" variant="secondary" aria-label={tr("More")} onClick={() => setCart(c => c.map((x, j) => j === ix ? reDisc({ ...x, qty: +x.qty + 1 }) : x))} className="size-8 p-0 text-base">+</Button>
              </div> : <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">{i.qty}</span>}
              <span className="w-20 shrink-0 text-end text-base font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money((+i.discs?.length || +i.disc > 0) ? (+i.price || 0) * (+i.qty || 1) : lineNet(i))}</span>
              {/* as on the POS: the item's discounts across the row (name left, amount right), then the item's total */}
              {(() => { const f = (+i.price || 0) * (+i.qty || 1);
                const rows: [string, number][] = (i.discs || []).length ? i.discs.map((d: any) => [d.name + (d.pct || d.rate ? ` (${d.pct || d.rate}%)` : ""), d.pct ? f * d.pct / 100 : +(d.amt || 0)]) : +i.disc > 0 ? [[tr("Discount") + (i.discPct ? ` (${+i.discPct}%)` : ""), +i.disc]] : [];
                if (!rows.length) return null;
                return <div className="basis-full space-y-0.5 ps-1">{rows.map(([n, a], k) => <div key={k} className="flex justify-between gap-2 text-sm text-emerald-600"><span className="truncate">{n}</span><span className="shrink-0 tabular-nums">−{money(a)}</span></div>)}
                  <div className="flex justify-between gap-2 text-sm font-semibold text-gray-900 dark:text-gray-50"><span>{tr("Total")}</span><span className="tabular-nums">{money(lineNet(i))}</span></div></div>; })()}
            </SwipeRow>))}</div>
          <div className="space-y-1 border-t border-gray-200 px-4 pt-3 pb-4 text-sm dark:border-gray-800">
            {prevO ? <div className="flex justify-between text-base font-semibold text-gray-900 dark:text-gray-50"><span>{tr("Total")}</span><span className="tabular-nums">{money(+prevO.total || 0)}</span></div> : <div className="flex justify-between text-gray-500 dark:text-gray-400"><span>{tr("Subtotal")}</span><span>{money(calc.gross)}</span></div>}
            {/* the picked order discounts: each on its own line with what it takes off now; one that doesn't fit the cart says why */}
            {!prevO && picks.map(p => <div key={p.z.coupon ? "c" + p.z.coupon.id : p.z.id} className="flex justify-between gap-2 text-gray-500 dark:text-gray-400"><span className="truncate">{p.name}{p.pct ? ` (${p.pct}%)` : ""}</span>
              {p.why ? <span className="shrink-0 text-amber-600 dark:text-amber-500">{p.why}</span> : <span className="shrink-0">−{money(p.a)}</span>}</div>)}
            <Say msg={discOff} />
            {!prevO && promo && calc.disc > 0 && <div className="flex justify-between text-gray-500 dark:text-gray-400"><span>{promo.name}</span><span>−{money(calc.disc)}</span></div>}
            {!prevO && !promo && !picks.length && calc.disc > 0 && <div className="flex justify-between text-gray-500 dark:text-gray-400"><span>{(discName || (() => { const l = ((((s.settings.find(x => x.id === "discounts") || {}) as any).list || []) as any[]).filter(d => !d.deleted && !d.open), m = l.find(d => discType === "pct" ? d.type !== "fixed" && +d.amount === +disc : d.type === "fixed" && +d.amount === +disc); return m?.name; })() || tr("Discount")) + (discType === "pct" ? ` (${disc}%)` : "")}</span><span>−{money(calc.disc)}</span></div>}
            {!prevO && calc.charges.map(c => <div key={c.id} className="flex justify-between text-gray-500 dark:text-gray-400"><span>{c.name}</span><span>{money(c.amount)}</span></div>)}
            {!prevO && <div className="flex justify-between text-gray-500 dark:text-gray-400"><span>{tr("Tax")}</span><span>{money(calc.tax)}</span></div>}
            {!prevO && calc.rounding !== 0 && <div className="flex justify-between text-gray-500 dark:text-gray-400"><span>{tr("Rounding")}</span><span>{money(calc.rounding)}</span></div>}
            {!prevO && cart.length && money2({ settings: s.settings } as any, calc.total) ? <div data-noroll className="flex justify-end text-gray-500 dark:text-gray-400">≈ {money2({ settings: s.settings } as any, calc.total)}</div> : null}{/* as on the POS: the total in the second currency */}

            <div className="pt-2">
                <div className="flex gap-2 [&>button]:h-10">
                  {/* a past order in the cart: clear it, or reorder it */}
                  {prevO && <><Button type="button" variant="secondary" aria-label={tr("Clear cart")} className="gap-2 w-10 shrink-0 p-0 text-red-600 dark:text-red-500" onClick={() => setPrevO(null)}><RiDeleteBinLine className="size-5" aria-hidden="true" /></Button>
                    {!o && <Button type="button" className="gap-2 flex-1 justify-between px-4" onClick={async () => { const r = prevO; setPrevO(null); setHist(false); setDlg(""); await reorderPast(r); }}><span>{tr("Reorder")}</span><span className="tabular-nums">{money(+prevO.total || 0)}</span></Button>}</>}
                  {!prevO && (!o || o.status === "draft") && <>{cart.length ? <Button type="button" variant={sureClear ? "destructive" : "secondary"} aria-label={sureClear ? tr("Tap again to clear the cart") : tr("Clear cart")} onClick={() => { if (!sureClear) { setSureClear(true); setTimeout(() => setSureClear(false), 3000); return; } setCart([]); setSureClear(false);
                      // as the POS clear: the order discount, charges and tags go too; the customer, address, store, type and source stay (the same call)
                      setDisc(0); setDiscType("pct"); setDiscName(""); setDiscPicks([]); setChg(null); setOpen({}); setTags(o ? [] : null); }}
                      className={cx("shrink-0", sureClear ? "w-24" : "w-10 p-0 text-red-600 dark:text-red-500")}>{sureClear ? tr("Clear?") : <RiDeleteBinLine className="size-5" aria-hidden="true" />}</Button> : null}
                    <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={() => save("draft")}>{tr("Save Draft")}</Button>
                    <Button type="button" className="gap-2 flex-[2] justify-between px-4" disabled={busy || !cart.length || !sendReady} onClick={() => save("pending")}><span>{busy ? tr("Sending…") : tr("Send Order")}</span><span className="tabular-nums">{money(calc.total)}</span></Button></>}
                  {!prevO && o?.status === "draft" && <Button type="button" variant="destructive" disabled={busy} onClick={async () => { setBusy(true); try { const { data, error } = await sb.from("orders").delete().eq("id", o.id).eq("status", "draft").select("id"); if (error) throw error; if (!data?.length) return toast(tr("This order isn't a draft anymore."), "error"); toast(tr("Draft cancelled")); onClose(); } catch { toast(tr("Couldn't cancel the draft."), "error"); } finally { setBusy(false); } }}>{tr("Cancel Draft")}</Button>}
                  {!prevO && o?.status === "review" && <><Button type="button" variant="destructive" disabled={busy} onClick={() => setDlg("reason")}>{tr("Decline")}</Button><Button type="button" className="flex-1" disabled={busy} onClick={() => setStatus("pending")}>{tr("Accept")}</Button></>}
                  {!prevO && o?.status === "active" && (erWait ? <p className="w-full text-sm text-amber-600">{tr("The last change is waiting for the store to approve it.")}</p>
                    : <Button type="button" className="flex-1" disabled={busy || !changed} onClick={() => save("keep" as any)}>{busy ? tr("Sending…") : tr("Send Changes")}</Button>)}
                  {!prevO && o?.status === "pending" && (erWait ? <p className="w-full text-sm text-amber-600">{tr("The last change is waiting for the store to approve it.")}</p>
                    : <Button type="button" className="flex-1" disabled={busy || !changed} onClick={() => save("keep" as any)}>{busy ? tr("Sending…") : tr("Send Changes")}</Button>)}
                </div>
            </div>
          </div>
        </aside>
        <main className="flex h-full min-w-0 flex-1 flex-col gap-3 px-4 pt-3 pb-4">
          {/* the top buttons: square, 8 across, as on the POS */}
          {/* as on the POS (same colour and order): Void when accepted / Cancel when sent, then Discount, Charges, Notes, Tags; a done order (or one waiting for the store): Tags only */}
          {/* every top button always shows in the same place: Void (Cancel on a pending order), Discount, Charges, Notes, Tags; the ones that can't be used now are greyed out */}
          <div className="flex items-center gap-2">{([[o?.status === "pending" ? "cancel" : "void", o?.status === "pending" ? tr("Cancel") : tr("Void"), RiForbidLine, false, !ro && ["active", "pending"].includes(o?.status)],
              ["disc", tr("Discount"), RiPercentLine, hasDisc, !ro && ccCanDisc], ["chg", tr("Charges"), RiMoneyDollarCircleLine, !!chg?.size, !ro && cart.length > 0], ["notes", tr("Notes"), RiStickyNoteLine, !!(notes || rnotes), !ro && cart.length > 0], ["tags", tr("Tags"), RiPriceTag3Line, !!tags?.length, true]] as [typeof dlg, string, RemixiconComponentType, boolean, boolean][]).filter(z => z[4]).map(([k, t, Ic, on, can]) =>   // only the buttons that can be pressed now show
            <Button key={k} type="button" variant="secondary" disabled={busy || !can} onClick={() => { if (k === "disc" && !cart.length && !hasDisc) { setErr(tr("Add items to the cart first.")); return; } setLine(null); closeItemWin(); setLineBar(null); if (k === "disc") setDiscSel([]); setDlg(k); }} className={cx("gap-1.5", on && can && "border-blue-500 text-blue-600 dark:border-blue-500 dark:text-blue-400")}>
              <Ic className="size-4" aria-hidden="true" />{t}</Button>)}
            {/* the brand and the store, chosen here (top right, stacked in the last two columns) */}
            <div className="ms-auto flex w-[min(28rem,45%)] gap-2">
              {D.brands.length > 0 ? <SelectNative aria-label={tr("Brand")} className="min-w-0 flex-1" disabled={locked} value={brand} onChange={e => { setBrand(e.target.value); setBranch(""); setCat(""); }}><option value="">{tr("Choose brand…")}</option>{D.brands.map(b => <option key={b.id} value={b.id}>{nm(b)}</option>)}</SelectNative> : <span />}
              <SelectNative aria-label={tr("Store")} className="min-w-0 flex-1" disabled={locked} value={branch} onChange={e => { const v = e.target.value; setBranch(v); setCat(""); if (v) reprice(v, type); }}><option value="">{tr("Choose store…")}</option>{D.branches.map(b => <option key={b.id} value={b.id}>{nm(b)}{brOpen(b, tz) ? "" : " · " + tr("closed now")}</option>)}</SelectNative>
            </div></div>
          <div ref={menuBox} className="flex min-h-0 flex-1 flex-col">
              {!branch || (D.brands.length && !brand) ? <Callout className="m-auto" title={tr("Choose the brand and the store at the top right to see the menu")} /> : ro ? <p className="m-auto text-center text-sm text-gray-500 dark:text-gray-400">{tr("This order can't be changed here.")}</p> : <>
              <div className="mb-2.5 flex gap-2.5"><Input type="search" className="flex-1" placeholder={tr("Search items")} aria-label={tr("Search items")} value={q} onChange={e => setQ(e.target.value)} />
                {q ? <Button type="button" variant="secondary" className="gap-1.5" onClick={() => setQ("")}><RiCloseLine className="size-4" aria-hidden="true" />{tr("Close")}</Button> : null}</div>
              {/* categories as tiles; a category opens its items with Back (search shows matching items from every category) */}
              {!q.trim() && !cat ? <TileGrid onSwipe={swipeCat}>{cats.map(c => { return (
                <MenuTile key={c.id} img={c.imageUrl} name={nm(c)} sub="" onClick={() => setCat(c.id)} />); })}
                {!cats.length && <p className="col-span-full py-10 text-center text-sm text-gray-500 dark:text-gray-400">{tr("No categories on this menu.")}</p>}</TileGrid> :
              <TileGrid onSwipe={swipeCat}>{!q.trim() && cat && <Card asChild className="flex h-full min-h-0 snap-start flex-col items-center justify-center gap-1.5 rounded-md p-0 text-sm font-medium text-blue-600 hover:bg-gray-50 dark:text-blue-500 dark:hover:bg-gray-900"><button type="button" onClick={() => setCat("")}><RiArrowLeftSLine className="size-6 rtl:-scale-x-100" aria-hidden="true" />{tr("Back")}</button></Card>}
                {shown.map(p => { const oos = D.oosOf(p);
                  return <MenuTile key={p.id} img={p.imageUrl} name={nm(p)} disabled={oos} sub={oos ? "Out" : (p.variants || []).length ? tr("Choose") : money(D.price(p))} onClick={() => addProduct(p)} />; })}
                {!shown.length && <p className="col-span-full py-10 text-center text-sm text-gray-500 dark:text-gray-400">{tr("No items here.")}</p>}</TileGrid>}
            </>}
          </div>
        </main>
      </div>
      {dlg === "cust" && <Panel area={CC_AREA} cartOpen icon={RiUserLine} title={tr("Customer Details")} onClose={custCancel} action={<Button disabled={!custOk || locked || !snapV || JSON.stringify({ cc, num, name, source, brand, branch, addr, addrIx }) === snapV} onClick={() => setDlg("")} className="shrink-0 gap-2">{tr("Save")}</Button>}>
        <div className="grid grid-cols-2 gap-4">
              {/* the customer's phone and name, then the order source, brand and store; the delivery address is under both boxes */}
              <Card className="space-y-3 p-4">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Customer")}</h3>
              {/* the POS phone field: the country code (with the country) in its own dropdown, the number beside it */}
              <PhoneField value={num ? cc + num : ""} onChange={v => { const x = splitPhone(v); setCc(x.cc); setNum(x.n); }} disabled={locked} autoFocus={!o} />
              <F l={tr("Customer Name")} req><Input disabled={locked} value={name} onChange={e => setName(e.target.value)} /></F>
              <F l={tr("Order Source")} req><SelectNative disabled={ro || (!!o && !["callcenter", "pos"].includes(o.channel))} value={source} onChange={e => setSource(e.target.value)}><option value="">{tr("Choose…")}</option>{D.sources.map(x => <option key={x}>{x}</option>)}</SelectNative></F>
              </Card>
              {/* what we know about the customer: their card and past orders */}
              <Card className="space-y-3 p-4">
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Insights")}</h3>
              {/* what we know about the customer, as on the POS: returning / blacklisted, their notes and tags, orders, spent, average, last order, what they usually order */}
              {cust && (() => { const done = past.filter(x => x.status === "closed"), sp = done.reduce((a, x) => a + (+x.total || 0), 0), black = !!cust.blacklisted;
                return <Card className="p-4">
                  <div className="flex items-center gap-3"><span className="flex size-12 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">{((name || cust.name || "?").trim()[0] || "?").toUpperCase()}</span>
                    <div className="min-w-0"><p className="truncate text-lg font-semibold text-gray-900 dark:text-gray-50">{name || cust.name || tr("Customer")}</p>
                      <p className={cx("text-sm", black ? "font-semibold text-red-700 dark:text-red-400" : "text-gray-600 dark:text-gray-400")}>{(black ? tr("Blacklisted · ") : "") + (cust.created_at ? tr("Customer since ") + dmy(bizDateOf(cust.created_at, tz)) : tr("Returning customer"))}</p></div></div>
                  {cust.notes ? <p className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">{cust.notes}</p> : null}
                  {(cust.tags || []).length > 0 && <div className="mt-3 flex flex-wrap gap-1">{cust.tags.map((t: string) => <Badge key={t}>{t}</Badge>)}</div>}
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {[[tr("Orders"), String(done.length)], [tr("Spent"), money(sp)], [tr("Average"), done.length ? money(sp / done.length) : "—"]].map(([l, v]) => <div key={l} className="rounded-md bg-gray-50 py-2.5 dark:bg-gray-900"><p className="text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</p><p className="text-sm text-gray-500 dark:text-gray-400">{l}</p></div>)}</div>
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-md bg-gray-50 px-3 py-2.5 text-sm dark:bg-gray-900"><span className="text-gray-600 dark:text-gray-400">{tr("Loyalty")}</span><span className="text-end font-semibold text-gray-900 dark:text-gray-50">{(!loy || !loy.found ? "—" : !loy.on ? tr("Off") : tr("Active · ") + tr(loy.method === "punches" ? "{n} punches" : "{n} points", { n: +loy.points || 0 }) + (+loy.pending > 0 ? " " + tr("(+{n} pending)", { n: +loy.pending }) : "") + ((loy.rewards || []).length ? " · " + tr((loy.rewards || []).length === 1 ? "{n} reward" : "{n} rewards", { n: loy.rewards.length }) : ""))}</span></div>
                </Card>; })()}
              {/* past orders, as on the POS: tap one to see it in the cart, with Reorder and a bin to clear it */}
              {/* every past order of this customer: a button opens Orders History (tiles); a tap shows the order in the cart */}
              {cust && histOf(past).length > 0 && <Button variant="secondary" type="button" className="gap-2 w-full justify-between" onClick={() => setHist(true)}><span className="flex items-center gap-2"><RiFileListLine className="size-4" aria-hidden="true" />{tr("Orders History")}</span><span className="text-gray-500 dark:text-gray-400">{histOf(past).length}</span></Button>}
              {!cust && <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Type the customer's phone to see their orders and details.")}</p>}
              </Card>
              {type === "delivery" && <Card className="col-span-2 space-y-3 p-4">
              
              <h3 className="text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Delivery Address")}<span className="text-red-600"> *</span></h3>
                {/* the customer's saved addresses in a dropdown, as on the POS: tap one to use it, the bin deletes it, or a new address */}
                {!!(cust?.addresses || []).length && !(locked && o?.address) && <Popover open={addrOpen} onOpenChange={setAddrOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" variant="secondary" className="min-h-12 w-full justify-start gap-3 px-3 py-1.5 text-start font-normal">
                      {addrIx == null ? <span className="flex flex-1 items-center gap-2 text-sm font-medium text-blue-600 dark:text-blue-500"><RiAddLine className="size-4" aria-hidden="true" />{tr("New address")}</span>
                        : (() => { const x = addrSplit(cust.addresses[addrIx]?.address); return <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{x.label || tr("Address {n}", { n: addrIx + 1 })}</span><span className="block truncate text-xs text-gray-500 dark:text-gray-400">{addrJoin({ ...x, label: "" })}</span></span>; })()}
                      <RiArrowDownSLine className="size-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" sideOffset={6} className="w-[var(--radix-popover-trigger-width)] space-y-0.5 p-1">
                    {cust.addresses.map((a: any, i: number) => { const x = addrSplit(a.address);
                      return <div key={i} className={cx("flex items-center gap-1.5 rounded p-1", addrIx === i ? "bg-blue-50 dark:bg-blue-400/10" : "")}>
                        <Button type="button" variant="ghost" className="h-auto min-w-0 flex-1 flex-col items-start rounded px-2 py-1 text-start font-normal" onClick={() => { setAddrIx(i); setAddr(x); setAddrOpen(false); }}>
                          <span className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{x.label || tr("Address {n}", { n: i + 1 })}</span>
                          <span className="block w-full truncate text-xs text-gray-500 dark:text-gray-400">{addrJoin({ ...x, label: "" })}</span></Button>
                        {!ro && <Button variant="secondary" type="button" aria-label={tr("Delete address")} className="gap-2 shrink-0 p-2 text-red-600 dark:text-red-500" onClick={() => { setAddrOpen(false); void delAddr(i); }}><RiDeleteBinLine className="size-4" aria-hidden="true" /></Button>}
                      </div>; })}
                    <Button type="button" variant="ghost" onClick={() => { setAddrIx(null); setAddr(addrSplit("")); setAddrOpen(false); }} className="h-9 w-full justify-start gap-2 px-2.5 text-blue-600 dark:text-blue-500"><RiAddLine className="size-4" aria-hidden="true" />{tr("New address")}</Button>
                  </PopoverContent>
                </Popover>}
                {/* the address lines: labels inside the boxes, required ones with a red star (and a red border while empty) */}
                <div className="grid grid-cols-3 gap-2.5">{([["label", tr("Address type"), 0], ["street", tr("Area / street"), 1], ["building", tr("Building name / no."), 1], ["floor", tr("Floor / Apartment"), 1], ["door", tr("Door / name on intercom"), 0], ["extra", tr("Instructions"), 0]] as const).map(([k, l, rq]) =>
                  <F key={k} l={l} req={!!rq}><Input disabled={ro || (locked && !!o?.address)} value={addr[k]} onChange={e => { setAddr({ ...addr, [k]: e.target.value }); setAddrIx(null); }} /></F>)}</div>
                {D.zc && <p className="text-xs text-gray-500 dark:text-gray-400">Delivery charge: {D.zc.name} ({money(+D.zc.value || 0)})</p>}
              </Card>}
        </div></Panel>}
      {/* Orders History: every past order of the customer in tiles, full screen over the menu (the cart stays in view), with Back; a tap shows the order in the cart */}
      {hist && <Panel area={CC_AREA} cartOpen back="Back" icon={RiFileListLine} title={tr("Orders History")} onClose={() => setHist(false)}>
        <HistoryGrid list={past} money={money} onPick={r => setPrevO(r)} on={prevO?.id} top={r => [s!.branches.find(b => b.id === r.branch_id)?.name || "", s!.brands.find(b => b.id === r.brand_id)?.name || ""]} /></Panel>}
        {line != null && cart[line] && <LineDlg it={cart[line]} name={iNm(cart[line])} onClose={() => setLine(null)} onRemove={() => { setCart(c => c.filter((_, j) => j !== line)); setLine(null); }} onSave={x => { setCart(c => c.map((y, j) => j === line ? reDisc(x) : y)); setLine(null); }} />}
        {/* the POS windows over the menu (the cart stays in view): Discount, Charges, Notes */}
        {dlg === "disc" && discSel.length > 0 && <ItemDiscWin cur={money} area={CC_AREA} coupon={hasCoupons ? couponCheck : undefined} sets={((((s.settings.find(x => x.id === "discounts") || {}) as any).list || []) as any[]).filter(d => !d.deleted && forItems(d) && (!(d.branchIds || []).length || d.branchIds.includes(branch)) && (!(d.orderTypes || []).length || d.orderTypes.includes(type)))} onClose={() => setDlg("")}
          lines={discSel.map(ix => ({ idx: ix, name: cart[ix].name, qty: +cart[ix].qty || 1, price: +cart[ix].price || 0, disc: +cart[ix].disc || undefined, discPct: +cart[ix].discPct || undefined, discs: cart[ix].discs }))}
          onLineDone={rs => { setCart(c => c.map((y: any, j) => { const m = rs.find(z => z.idx === j); if (!m) return y; const n: any = { ...y }; delete n.disc; delete n.discPct; delete n.discs; if (m.discs?.length) n.discs = m.discs; if (m.disc != null) { n.disc = m.disc; if (m.discPct != null) n.discPct = m.discPct; } return reDisc(n); })); setDlg(""); }} />}
        {dlg === "disc" && !(discSel.length > 0) && (() => {
          // the saved discounts for this store and order type for the whole order, ones limited to some items too (they take off from those items, as on the POS)
          const sets = dsList.filter(d => !d.deleted && forOrder(d) && dsHereOk(d));
          // what each takes off and why one can't be picked: the POS rules on this cart (dsCalc)
          const offOf = (d: any) => { if (d.open || !cart.length) return ""; const c = dsCalc(dx, cart, d, 0); return c.amt > 0 ? "" : c.why || tr("Not for this order"); };
          const saveOf = (d: any, t: "pct" | "amt", v: number) => d ? dsCalc(dx, cart, d, v).amt : !(v > 0) ? 0 : +(t === "pct" ? calc.gross * Math.min(100, v) / 100 : Math.min(calc.gross, v)).toFixed(priceDec());
          return <DiscWin sym={String(coSet().currencySymbol || "").trim() || "$"} cur={money} sub={calc.gross} sets={sets} saveOf={saveOf} offOf={offOf} init={disc && !discPicks.length ? { type: discType === "amt" ? "amt" : "pct", value: disc } : null} area={CC_AREA}
            initList={discPicks} every={dsList} coupon={hasCoupons ? couponCheck : undefined}
            onDone={d => { if (d !== undefined) {
              // kept as picked (the discount, an open one's value, a coupon's ref): what they take off is worked out again on every cart change; Remove takes any discount off
              setDiscPicks((d?.list || []).map(z => ({ id: setIdOf(z.set), val: z.value, ...(z.set.coupon ? { coupon: z.set.coupon, name: z.set.name } : {}) })));
              setDiscType("pct"); setDisc(0); setDiscName(""); }
              setDlg(""); }} />; })()}
        {dlg === "chg" && <ChargesWin list={D.chList} cur={money} picked={picked.map(c => c.id)} open={open} area={CC_AREA}
          onDone={v => { if (v) { setChg(new Set(v.picked)); setOpen(v.open); } setDlg(""); }} />}
        {dlg === "tags" && (() => { const td: any = s.settings.find(x => x.id === "tags") || {}, cur = tags ?? (o ? ((td.on || {}).order || {})[o.id] || [] : []);
          return <TagsPop S={{ settings: s.settings } as any} init={cur} area={CC_AREA} onDone={async ids => { if (ids) { setTags(ids); if (ro && o) { try { await putTags("order", o.id, ids); toast(tr("Tags saved")); } catch { toast(tr("Couldn't save the tags."), "error"); } } } setDlg(""); }} />; })()}   {/* the POS tags window */}
        {dlg === "notes" && <NotesPop init={{ kitchen: notes, receipt: rnotes }} area={CC_AREA} onDone={v => { if (v) { setNotes(v.kitchen); setRNotes(v.receipt); } setDlg(""); }} />}
        {/* voiding an accepted order: sent to the store, which approves it on the POS (the order stays as it is until then) */}
        {dlg === "void" && <ReasonDlg title="Void order: reason" reasons={reasons} onClose={() => setDlg("")} onGo={async why => { setDlg(""); setBusy(true); const now = new Date().toISOString(), sa = (s.settings.find(x => x.id === "app") as any)?.stockAction;
          try { await put("orders", o.id, { editRequest: { id: newId("er"), status: "pending", at: now, by, data: { status: "void", voidReason: why, voidedAt: now, voidedBy: by, ...(sa ? { stockAction: sa } : {}) }, summary: { voidAll: true, reason: why } } });
            toast(tr("Void sent to {x} for approval", { x: nm(s.branches.find(b => b.id === o.branchId)) || tr("the store") })); onClose(); } catch { setErr(tr("Couldn't send the void.")); } finally { setBusy(false); } }} />}
        {/* cancelling an order already sent to the store: the store approves or declines it (the order stays until then) */}
        {dlg === "cancel" && <ReasonDlg title="Cancel order: reason" reasons={reasons} onClose={() => setDlg("")} onGo={async why => { setDlg(""); setBusy(true); const now = new Date().toISOString();
          try { await put("orders", o.id, { editRequest: { id: newId("er"), status: "pending", at: now, by, data: { status: "declined", voidReason: why, doneAt: now, handledBy: by }, summary: { voidAll: true, cancel: true, reason: why } } });
            toast(tr("Cancellation sent to {x} for approval", { x: nm(s.branches.find(b => b.id === o.branchId)) || tr("the store") })); onClose(); } catch { setErr(tr("Couldn't send the cancellation.")); } finally { setBusy(false); } }} />}
        {dlg === "reason" && <ReasonDlg title={o?.status === "review" ? "Decline order: reason" : "Cancel order: reason"} reasons={reasons} onClose={() => setDlg("")} onGo={why => { setDlg(""); void setStatus("declined", why); }} />}
    </>);
}
// one cart line: its note (printed on the kitchen ticket) and its discount
// an item in the cart, as on the POS: over the menu, the note at the top with the quantity on its right; Remove item and Save (with the line total)
function LineDlg({ it, name, onClose, onSave, onRemove }: { it: any; name: string; onClose: () => void; onSave: (x: any) => void; onRemove: () => void }) {
  const [note, setNote] = useState(it.note || ""), q = +it.qty || 1, line = (+it.price || 0) * q;   // the quantity is changed in the cart (− n +), not here
  const same = q === (+it.qty || 1) && note.trim() === (it.note || "").trim();
  return <Panel area={CC_AREA} cartOpen icon={RiRestaurantLine} title={name} onClose={onClose}
    action={<><Button type="button" variant="destructive" className="shrink-0 gap-2" onClick={onRemove}><RiDeleteBinLine className="size-4" aria-hidden="true" />{tr("Remove item")}</Button>
      <Button disabled={same} onClick={() => { const x: any = { ...it, qty: q, note: note.trim() }; if (!x.note) delete x.note;
        // the note reaches the kitchen ticket through mods, as on the POS: the options text (an old note taken out), then the new note
        x.mods = modLabel(baseMods(it.mods), x.note); if (!x.mods) delete x.mods; onSave(x); }} className="shrink-0 gap-2">Save · {money(line)}</Button></>}>
    <div className="flex items-center gap-3">
      <Input value={note} onChange={e => setNote(e.target.value)} placeholder={tr("Note for this item")} aria-label={tr("Item note")} autoFocus className="min-w-0 flex-1" />
    </div>
  </Panel>;
}
// a message said once each time it changes (a picked discount that stops fitting the cart)
function Say({ msg }: { msg: string }) { useEffect(() => { if (msg) toast(msg, "error"); }, [msg]); return null; }
// the windows (discount, charges, notes, reasons) open over the menu, as on the POS
// the menu's place (under the top buttons): every window opens there, so the top buttons stay in view; top and bottom are measured on screen
const CC_AREA = AREA;
// the POS reason window (tiles, the button at the top right), in the menu's place
function ReasonDlg({ title, reasons, onClose, onGo }: { title: string; reasons: string[]; onClose: () => void; onGo: (why: string) => void }) {
  return <ReasonAsk title={tr(title)} reasons={reasons} area={CC_AREA} ok={title.startsWith("Decline") ? tr("Decline Order") : title.startsWith("Void") ? tr("Void Order") : tr("Cancel Order")} onDone={r => r == null ? onClose() : onGo(r)} />;
}

// as on the POS: 6 tiles across and 3 down filling the menu area; more scroll a page at a time
function TileGrid({ children, onSwipe }: { children: React.ReactNode; onSwipe?: (d: 1 | -1) => void }) {
  const sw = useRef<{ x: number; y: number } | null>(null), swd = useRef(false);   // a sideways swipe: the next or previous category
  const ref = useRef<HTMLDivElement>(null), [h, setH] = useState(200);
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => { const v = Math.max(140, Math.floor((el.clientHeight - 2 * 12) / 3)); setH(o => (o === v ? o : v)); }); ro.observe(el); return () => ro.disconnect(); }, []);
  return <div ref={ref} onPointerDown={e => { sw.current = { x: e.clientX, y: e.clientY }; }}
    onPointerUp={e => { const a = sw.current; sw.current = null; if (!a || !onSwipe) return; const dx = e.clientX - a.x, dy = e.clientY - a.y; if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return; swd.current = true; setTimeout(() => { swd.current = false; }, 350); onSwipe((dx < 0) !== (document.documentElement.dir === "rtl") ? 1 : -1); }}
    onClickCapture={e => { if (swd.current) { e.stopPropagation(); e.preventDefault(); } }} className="custom-scrollbar grid min-h-0 flex-1 snap-y snap-mandatory content-start gap-3 overflow-y-auto" style={{ gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gridAutoRows: h + "px", touchAction: "pan-y" }}>{children}</div>;
}
// a menu tile as on the POS: the photo (or a bowl) on top, the name centred under it (3 lines at most), the price in blue
function MenuTile({ img, name, sub, disabled, onClick }: { img?: string; name: string; sub: string; disabled?: boolean; onClick: () => void }) {
  return <Card asChild className="flex h-full min-h-0 snap-start flex-col overflow-hidden rounded-md p-0 text-center transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-gray-900"><button type="button" disabled={disabled} onClick={onClick} aria-label={name + (sub ? ", " + sub : "")}>
    <span className="flex min-h-0 w-full flex-1 items-center justify-center bg-gray-50 dark:bg-gray-900">{img ? <img src={img} alt="" className="size-full object-cover" /> : <RiRestaurantLine className="size-6 text-gray-500 dark:text-gray-400" aria-hidden="true" />}</span>
    <span className={cx("flex shrink-0 flex-col justify-between px-2 pb-2 pt-1.5", sub ? "h-[88px]" : "h-[68px]")}>
      <span className="line-clamp-3 text-sm font-medium leading-[18px] text-gray-900 dark:text-gray-50">{name}</span>
      {sub ? <span className={cx("truncate text-sm font-semibold", sub === "Out" ? "text-red-600" : "text-blue-600 dark:text-blue-500")}>{sub === "Out" ? tr("Out of stock") : sub}</span> : null}</span>
  </button></Card>;
}
// the page (route /call-center-order, ?id= an existing order): new, draft, waiting and pending call center orders
export function CallCenterOrderPage() {
  const [sp] = useSearchParams(), id = sp.get("id") || "", nav = useNavigate(), [o, setO] = useState<any>(id ? undefined : null), [err, setErr] = useState<[string, string] | null>(null);
  // an order that can't be loaded shows why (never an empty new order in its place)
  const [seenId, setSeenId] = useState(id);
  if (id !== seenId) { setSeenId(id); if (!id) setO(null); }   // no order in the address: a new one
  useEffect(() => { if (!id) return; let off = false;
    sb.from("orders").select("*").eq("id", id).maybeSingle().then(({ data, error }) => { if (off) return; if (error || !data) setErr([id, error ? tr("Couldn't load this order. Check your connection and try again.") : tr("This order isn't there anymore.")]); else setO(camel(data)); });
    return () => { off = true; }; }, [id]);
  const k = sp.toString(), init = useMemo(() => { if (!sp.get("held")) return null; try { const v = JSON.parse(sessionStorage.getItem("skwydCcInit") || "null"); sessionStorage.removeItem("skwydCcInit"); return v; } catch { return null; } }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  if (id && err?.[0] === id) return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center"><p className="text-sm text-gray-600 dark:text-gray-400">{err[1]}</p><Button type="button" variant="secondary" onClick={() => nav("/call-center")}>{tr("Back to Call Center")}</Button></div>;
  if (o === undefined) return null;
  return <CallCenterOrder key={k || "new"} order={o} init={init} onNav={to => nav(to)} onClose={() => { if (window.history.length <= 1) window.close(); else void nav("/call-center"); }} />;
}

// keeps CC_AREA on the menu's place as the window resizes (layout px, so it matches the windows' own position)
function FitArea({ box }: { box: React.RefObject<HTMLDivElement | null> }) {
  const [, setN] = useState(0);
  useLayoutEffect(() => {
    const y = (el: HTMLElement | null) => { let n = 0; for (let e: any = el; e; e = e.offsetParent) n += e.offsetTop; return n; };
    const fit = () => { const a = box.current, m = a?.parentElement; if (!a || !m) return;
      const top = y(m) + (parseFloat(getComputedStyle(m).paddingTop) || 0), bottom = y(m) + m.offsetHeight - (y(a) + a.offsetHeight);   // windows open full, over the top buttons too
      const bg = pageBg(m); if (top !== CC_AREA.top || bottom !== CC_AREA.bottom || bg !== CC_AREA.bg) { CC_AREA.top = top; CC_AREA.bottom = bottom; CC_AREA.bg = bg; setN(n => n + 1); } };
    fit(); const ro = new ResizeObserver(fit); if (box.current?.parentElement) ro.observe(box.current.parentElement); return () => ro.disconnect();
  });   // every render: the menu shows only once the data is in
  return null;
}
