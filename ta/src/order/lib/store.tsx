// The ordering page's state: order type, where to (delivery address or store), the basket, the customer, which sheet is open, order tracking.
// The same steps and rules as the old order.html; the screens read it with useOrder().
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { toast as tremorToast } from "@/components/tremor/lib/useToast";
import { sb } from "@/lib/supabase";
import { PREVIEW, lsGet, lsSet, qrBranch, qrTable } from "./data";
import { fitCart, isMine, lineKey, modeOn, oos, tkLive, tkStep, tkSteps, tkTitle, TBAD, visible, zoneAt, zoneList, type At } from "./logic";
import { money, money2 } from "./money";
import type { Addr, CartLine, Menu, Mode, PastOrder, Product, Profile } from "./types";
import { t } from "./i18n";

export interface Draft extends Partial<Addr> { forNew?: boolean; edit?: boolean; back?: boolean }
export type Sheet =
  | { k: "type" } | { k: "umenu" } | { k: "basket" } | { k: "checkout" } | { k: "favs" } | { k: "orders" } | { k: "book" } | { k: "bookings" }
  | { k: "loc"; view: "main" | "map" | "form"; draft?: Draft; ret?: "checkout" | "acct" | "" }
  | { k: "auth"; view: "in" | "code" | "up"; msg?: string }
  | { k: "acct"; view: "home" | "profile" | "addrs" | "loyal"; msg?: string }
  | { k: "cust"; pid: string };
export interface ItemOpen { p: Product; edit?: number }

export function useOrderState(m: Menu) {   // m changes only in the back office's preview (the settings being edited)
  const m0 = m;
  const AK = "skwyd_addr_" + m.brand.id;
  const [mode, setModeS] = useState<Mode>(() => (qrBranch ? "dinein" : modeOn(m0, "delivery") ? "delivery" : modeOn(m0, "takeaway") ? "takeaway" : "dinein"));
  const [branchId, setBranchId] = useState(qrBranch), [tableNo, setTableNo] = useState(qrTable);
  const [addrs, setAddrs] = useState<Addr[]>(() => lsGet<Addr[]>(AK, []));
  const [addr, setAddrS] = useState<Addr | null>(() => { const s = lsGet<string | { temp: Addr } | null>(AK + "_sel", null); return typeof s === "string" ? lsGet<Addr[]>(AK, []).find(a => a.id === s) || null : s?.temp || null; });
  const [cart, setCart] = useState<CartLine[]>([]);
  const [q, setQ] = useState(""), [view, setViewS] = useState<"list" | "grid">(() => (lsGet<string>("skwyd_view", "") === "grid" ? "grid" : "list"));
  const [user, setUserS] = useState<User | null>(null), [prof, setProfS] = useState<Profile | null>(null);
  // the signed-in customer as it is now (steps that run after signing in read it before the page redraws)
  const live = useRef<{ user: User | null; prof: Profile | null }>({ user: null, prof: null });
  const setUser = (u: User | null) => { live.current.user = u; setUserS(u); };
  const setProf = (p: Profile | null) => { live.current.prof = p; setProfS(p); };
  const [sheet, setSheet] = useState<Sheet | null>(null), [item, setItem] = useState<ItemOpen | null>(null);
  const [now, setNow] = useState(() => Date.now());   // the clock, moved on every minute so open / closed shows right while the page stays open
  useEffect(() => { const x = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(x); }, []);
  const goCart = useRef(false), authThen = useRef<(() => void) | null>(null), acctThen = useRef<(() => void) | null>(null);

  // where the order goes: the delivery zone the address is in, else the store picked
  const zone = mode === "delivery" && addr ? zoneAt(m, addr.lat, addr.lng) : undefined, zoneId = zone?.id || "";
  const curBranch = mode === "delivery" ? zone?.branch_id || "" : branchId;
  const at: At = { m, mode, branch: curBranch };
  const usd = money(m.pub), usd2 = money2(m.pub);
  const show = m.cfg.show || {}, co = m.cfg.checkout || {};

  /** a short message: Tremor's Toast (the Toaster is on the page) */
  const toast = (t: string, variant: "success" | "info" | "warning" | "error" = "success") => { tremorToast({ title: t, variant, duration: 2400 }); };
  // the menu is reloaded every few minutes while the page is open: the basket follows it (items no longer sold leave, prices are the new ones)
  const [mSeen, setMSeen] = useState(m);
  if (mSeen !== m) { setMSeen(m); const f = fitCart(at, cart);
    if (f.length !== cart.length || f.some((x, i) => x.price !== cart[i].price)) { setCart(f); if (f.length < cart.length) setTimeout(() => toast(t("Some items in your basket aren't available anymore"), "warning"), 0); } }

  /** the basket follows the order type and store: items not sold there leave, prices are that store's */
  const refit = (mo: Mode, b: string) => setCart(c => fitCart({ m, mode: mo, branch: b }, c));
  const branchFor = (mo: Mode, a: Addr | null, b: string) => (mo === "delivery" ? (a ? zoneAt(m, a.lat, a.lng)?.branch_id || "" : "") : b);
  function setMode(mo: Mode) { setModeS(mo); refit(mo, branchFor(mo, addr, branchId)); setSheet(null); }
  function pickBranch(id: string) { setBranchId(id); refit(mode, branchFor(mode, addr, id)); if (goCart.current && cart.length) { goCart.current = false; setSheet({ k: "basket" }); } else setSheet(null); }
  function setAddr(a: Addr | null, list = addrs) {
    setAddrS(a); lsSet(AK + "_sel", !a ? null : list.some(x => x.id === a.id) ? a.id : { temp: a }); refit(mode, branchFor(mode, a, branchId));
  }
  /** after a delivery address is picked: back to the basket when that's where the customer was going, else close */
  function addrDone(a: Addr | null, list = addrs) { setAddr(a, list); if (a && goCart.current && cart.length) { goCart.current = false; setSheet({ k: "basket" }); } else setSheet(null); }
  const setView = (v: "list" | "grid") => { setViewS(v); lsSet("skwyd_view", v); };

  // ---------- the customer: phone sign-in (Supabase Auth); name, birthday, email, addresses and favorites in web_customers ----------
  async function loadProf(u: User | null) {
    if (!u) { setProf(null); return null; }
    let r = await sb.from("web_customers").select("*").eq("id", u.id).maybeSingle();
    if (!r.error && !r.data) { const md = (u.user_metadata || {}) as Record<string, string | undefined>;
      r = await sb.from("web_customers").insert({ id: u.id, first_name: md.first_name || null, last_name: md.last_name || null, nickname: md.nickname || null, dob: md.dob || null, phone: md.phone || (u.phone ? "+" + u.phone : null), email: u.email || null, addresses: lsGet(AK, []) }).select().single(); }
    if (r.error) console.warn(r.error);
    const p = ((r.data || { id: u.id, email: u.email, addresses: [] }) as Profile); if (!Array.isArray(p.addresses)) p.addresses = [];
    const up: Partial<Profile> = {};
    if (!p.addresses.length && lsGet<Addr[]>(AK, []).length) up.addresses = p.addresses = lsGet<Addr[]>(AK, []);   // addresses saved on this device before signing in
    if (u.email && p.email !== u.email) up.email = p.email = u.email;   // the sign-in email changed (confirmed)
    if (Object.keys(up).length) sb.from("web_customers").update(up).eq("id", u.id).then(x => x.error && console.warn(x.error));
    setProf(p); setAddrs(p.addresses);
    const s = lsGet<string | null>(AK + "_sel", null), f = typeof s === "string" && p.addresses.find(a => a.id === s); if (f) setAddrS(f);
    return p;
  }
  useEffect(() => {
    void sb.auth.getSession().then(({ data }) => { const u = data?.session?.user || null; setUser(u); if (u) void loadProf(u); });
    const { data } = sb.auth.onAuthStateChange((ev, s) => { if (s?.user) setUser(s.user); if (ev === "SIGNED_OUT") { setUser(null); setProf(null); } });
    return () => data.subscription.unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  async function saveAddrs(list: Addr[]) {
    setAddrs(list); const { user: u, prof: pf } = live.current; if (!u || !pf) return;   // addresses are only saved to a signed-in account
    setProf({ ...pf, addresses: list });
    const { error } = await sb.from("web_customers").update({ addresses: list, updated_at: new Date().toISOString() }).eq("id", u.id); if (error) console.warn(error);
  }
  const fullName = () => [prof?.first_name, prof?.last_name].filter(Boolean).join(" ");
  const inits = () => ((((prof?.first_name || "")[0] || "") + ((prof?.last_name || "")[0] || "")) || (user?.email || "?")[0]).toUpperCase();
  function openAuth(msg = "", then: (() => void) | null = null) { authThen.current = then; setSheet({ k: "auth", view: "in", msg }); }
  async function afterAuth(u: User) { setUser(u); await loadProf(u); const t = authThen.current; authThen.current = null; if (t) t(); else setSheet({ k: "acct", view: "home" }); }
  async function signOut() { await sb.auth.signOut(); setUser(null); setProf(null); setAddrs([]); lsSet(AK, []); if (addr && !["gps", "pin"].includes(addr.id)) setAddr(null, []); setSheet(null); }
  const openAcct = (view: "home" | "profile" | "addrs" | "loyal" = "home", msg = "") => (live.current.user ? setSheet({ k: "acct", view, msg }) : openAuth());

  // ---------- favorites: kept on the account (and on this device) ----------
  const FAVK = () => "skwyd_fav_" + m.brand.id + "_" + (live.current.user?.id || "");
  const favs = (): string[] => { const { user: u, prof: pf } = live.current; return !u ? [] : Array.isArray(pf?.favorites) ? pf!.favorites! : lsGet<string[]>(FAVK(), []); };
  const isFav = (id: string) => favs().includes(id);
  function togFav(id: string) {
    const { user: u, prof: pf } = live.current; if (!u) return false; const on = !favs().includes(id), f = on ? [...favs(), id] : favs().filter(x => x !== id);
    lsSet(FAVK(), f);
    if (pf) { setProf({ ...pf, favorites: f }); sb.from("web_customers").update({ favorites: f }).eq("id", u.id).then(x => { if (x.error && live.current.prof) setProf({ ...live.current.prof, favorites: undefined }); }); }
    return on;
  }

  // ---------- basket and checkout ----------
  /** View basket: first where to (delivery address or store), then the basket; the details step needs an account with a name and phone */
  function openCart(step: "basket" | "details" = "basket") {
    if (!cart.length) return setSheet({ k: "basket" });
    if (!qrBranch && !PREVIEW && (mode === "delivery" ? !addr : !curBranch)) { goCart.current = true; return setSheet({ k: "loc", view: "main" }); }
    goCart.current = false;
    if (step === "basket") return setSheet({ k: "basket" });
    const { user: u, prof: pf } = live.current;
    if (!u && !PREVIEW) return openAuth(t("Sign in or create an account to place your order."), () => openCart("details"));
    if (u && pf && !PREVIEW && (!pf.first_name || String(pf.phone || "").replace(/\D/g, "").length < 8)) {
      acctThen.current = () => openCart("details"); return setSheet({ k: "acct", view: "profile", msg: t("Add your name and phone number to finish your profile before ordering.") }); }
    setSheet({ k: "checkout" });
  }
  const lineCount = (p: Product) => cart.filter(i => isMine(p, i)).reduce((a, i) => a + i.qty, 0);
  const buzz = () => { try { navigator.vibrate?.(30); } catch { /* no vibration */ } };

  // ---------- past orders and live tracking ----------
  const OHK = "skwyd_orders_" + m.brand.id;
  const [tk, setTk] = useState<{ id: string | null; list: PastOrder[]; placed?: string; wa?: string }>({ id: null, list: [] });
  const seen = useRef<Record<string, string>>(lsGet("skwyd_trk_" + m.brand.id, {}));
  const tkRef = useRef(tk); tkRef.current = tk;
  async function myOrders(): Promise<PastOrder[] | null> {
    const r = await sb.rpc("skwyd_my_orders", { p_brand: m.brand.id }).then(x => x, () => ({ error: true, data: null }));
    return !r.error && Array.isArray(r.data) ? (r.data as (PastOrder | string)[]).map(x => (typeof x === "string" ? JSON.parse(x) : x)) : null;
  }
  /** the orders from the server; the order just placed follows the real one once the server has it */
  async function tkFetch() {
    if (!live.current.user) return tkRef.current.list; const l = await myOrders(); if (!l) return tkRef.current.list;
    const cur = tkRef.current, tmp = cur.id === "_new" ? cur.list.find(x => x.id === "_new") : null; let id = cur.id, placed = cur.placed, list = l;
    if (tmp) { const x = l.find(o => Math.abs((+(o.total || 0) || 0) - (+(tmp.total || 0) || 0)) < 0.01 && Math.abs(+new Date(o.created_at) - +new Date(tmp.created_at)) < 6e5);
      if (x?.id) { id = x.id; placed = x.id; if (/^#track=/.test(location.hash) || cur.id === "_new") history.replaceState(null, "", "#track=" + x.id); } else list = [tmp, ...l]; }
    const n = { ...cur, id, placed, list }; setTk(n); tkRef.current = n; return list;
  }
  function tkNotify(o: PastOrder, title: string, body: string, tag: string) {
    try { navigator.vibrate?.([180, 90, 180]); } catch { /* none */ }
    try { const a = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(), g = a.createGain(); g.connect(a.destination);
      [880, 1175].forEach((f, i) => { const os = a.createOscillator(); os.frequency.value = f; os.connect(g); g.gain.setValueAtTime(0.08, a.currentTime); os.start(a.currentTime + i * 0.18); os.stop(a.currentTime + i * 0.18 + 0.15); }); } catch { /* no sound */ }
    toast(title + (o.no ? " · #" + o.no : ""), TBAD.includes(o.status || "") ? "error" : "info");
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const opt: NotificationOptions = { body, tag, icon: m.cfg.theme?.logo || undefined, data: { url: location.href.split("#")[0] + "#track=" + o.id } };
    (navigator.serviceWorker?.getRegistration?.() || Promise.resolve(null)).then(r => { if (r) return r.showNotification(m.brand.name + " · " + title, opt); new Notification(m.brand.name + " · " + title, opt); }).catch(() => { try { new Notification(m.brand.name + " · " + title, opt); } catch { /* blocked */ } });
  }
  const timer = useRef(0), busy = useRef(false);
  async function trkPoll() {
    clearTimeout(timer.current); if (!live.current.user || PREVIEW || busy.current) return;
    busy.current = true; let list; try { list = await tkFetch(); } finally { busy.current = false; }   // one check at a time: the one already running sets the next timer
    const day = Date.now() - 864e5, S = seen.current;
    list.forEach(o => { if (!o.id) return; const dk = o.id + ":d", dn = o.driver_status && o.driver_status !== "declined" ? o.driver_name || "" : "";
      if (dn && S[o.id] && S[dk] !== dn && o.type === "delivery" && tkLive(o) && +new Date(o.created_at) > day) tkNotify(o, t("Your driver is {x}", { x: dn }), (o.no ? t("Order {n}", { n: o.no }) + " · " : "") + t("Tap to track your order"), "skwyd-order-" + o.id + "-drv"); S[dk] = dn; });
    list.forEach(o => { if (!o.id) return; const was = S[o.id];
      if (was && was !== o.status && !(was === "review" && o.status === "pending") && +new Date(o.created_at) > day)
        tkNotify(o, tkTitle(o), (o.no ? t("Order {n}", { n: o.no }) + " · " : "") + (TBAD.includes(o.status || "") ? t("Please contact the restaurant for details.") : tkSteps(o)[Math.max(0, tkStep(o))][1]), "skwyd-order-" + o.id);
      S[o.id] = o.status || ""; });
    lsSet("skwyd_trk_" + m.brand.id, Object.fromEntries(Object.entries(S).slice(-60)));
    clearTimeout(timer.current); if (list.some(o => tkLive(o) && +new Date(o.created_at) > day) || tkRef.current.id) timer.current = window.setTimeout(trkPoll, document.hidden ? 30000 : 10000);
  }
  useEffect(() => { const h = location.hash.match(/^#track=(.+)$/); if (h) setTimeout(() => trkOpen(decodeURIComponent(h[1])), 300); else setTimeout(trkPoll, 800);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
    const v = () => { if (!document.hidden && live.current.user) void trkPoll(); }; document.addEventListener("visibilitychange", v); return () => { document.removeEventListener("visibilitychange", v); clearTimeout(timer.current); }; }, [user?.id]);
  function trkOpen(id: string) { setSheet(null); setTk(t => { const n = { ...t, id }; tkRef.current = n; return n; }); if (id !== "_new" && location.hash !== "#track=" + id) history.replaceState(null, "", "#track=" + id); setTimeout(trkPoll, 0); }
  function trkClose() { setTk(t => { const n = { ...t, id: null }; tkRef.current = n; return n; }); if (/^#track=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); }
  /** right after an order is placed: the status page from what was sent, then the real order once the server has it */
  function placed(o: PastOrder, wa: string) {
    const n = { ...tkRef.current, id: "_new", list: [o, ...tkRef.current.list.filter(x => x.id !== "_new")], wa }; setTk(n); tkRef.current = n;
    const h = lsGet<PastOrder[]>(OHK, []); h.unshift({ ...o, id: undefined, uid: live.current.user?.id }); lsSet(OHK, h.slice(0, 30));
    setSheet(null); setCart([]);
    setTimeout(async () => { const list = (await tkFetch()).filter(x => x.id !== "_new"), x = list.find(y => Math.abs((+(y.total || 0) || 0) - (+(o.total || 0) || 0)) < 0.01 && Date.now() - +new Date(y.created_at) < 6e5);
      if (x?.id) { seen.current[x.id] = x.status || ""; } void trkPoll(); }, 600);
    if ("Notification" in window && Notification.permission === "default") setTimeout(() => Notification.requestPermission().catch(() => {}), 1200);
  }
  /** Reorder: the same items back in the basket (those still on the menu here) */
  function reorder(o: PastOrder) {
    let skipped = 0; const next = [...cart.map(i => ({ ...i }))];
    (o.items || []).forEach(it => { const p = m.products.find(x => x.id === it.productId);
      if (!p || !visible(at).some(v => v.id === p.id) || oos(at, p)) { skipped++; return; }
      const k = (x: CartLine) => lineKey(x.productId, x.options, x.note), ex = next.find(i => k(i) === k(it));
      if (ex) ex.qty += +it.qty || 1; else next.push({ ...it, qty: +it.qty || 1 }); });
    const fitted = fitCart(at, next); setCart(fitted);
    if (!fitted.length) return toast(t("These items aren't available right now"), "warning");
    if (skipped) toast(skipped === 1 ? t("1 item isn't available and was left out") : t("{n} items aren't available and were left out", { n: skipped }), "warning");
    setSheet({ k: "basket" });
  }

  return { m, at, mode, setMode, branchId, pickBranch, tableNo, setTableNo, setBranchId, zone, zoneId, curBranch, addr, addrs, setAddr, addrDone, saveAddrs, setAddrs,
    cart, setCart, q, setQ, view, setView, user, setUser, prof, setProf, loadProf, fullName, inits, openAuth, afterAuth, signOut, openAcct, authThen, acctThen, goCart,
    favs, isFav, togFav, now, sheet, setSheet, item, setItem, openCart, lineCount, buzz, toast, usd, usd2, show, co,
    tk, trkOpen, trkClose, placed, reorder, myOrders, OHK, zoneList: () => zoneList(m), visibleIds: () => visible(at).map(p => p.id) };
}

type Order = ReturnType<typeof useOrderState>;
export const Ctx = createContext<Order | null>(null);
export const useOrder = () => useContext(Ctx)!;
