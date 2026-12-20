"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The sale screen, from Tremor: the cart on the left (a third of the screen), the menu on the right (action buttons, search, 6×3 tiles),
// the bottom bar: Functions, Orders, Tables, Pickup & Delivery, New. Same rules as the Android POS it replaces.
import { ArchiveArrowUp, Clock3, LayoutGrid, Plus, BadgePercent, Ban, ChefHat, CircleDollarSign, CirclePause, Printer, StickyNote, Tags, Undo2 } from "lucide-react";
import { RiAddLine, RiCheckLine, RiTimeLine, RiArrowDownSLine, RiArrowLeftSLine, RiBarChartBoxLine, RiCloseLine, RiComputerLine, RiDeleteBinLine, RiEBike2Line, RiLogoutBoxRLine, RiMoonLine, RiPriceTag3Line, RiRefreshLine, RiRestaurant2Line, RiRouteLine, RiGiftLine, RiSafe2Line, RiShoppingBasket2Line, RiShoppingBagLine, RiStickyNoteLine, RiStore2Line, RiSubtractLine, RiSunLine, RiVolumeMuteLine, RiVolumeUpLine, RiListCheck3 } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { RadioCardGroup, RadioCardIndicator, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { Card } from "@/components/tremor/Card";
import { Callout } from "@/components/tremor/Callout";
import { Input } from "@/components/tremor/Input";
import { cx } from "@/components/tremor/utils";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Row } from "../lib/db";
import kv from "../lib/kv";
import { isNet } from "../lib/db";
import { rd, DEC, dsAll, orderDisc, comboGroups, comboOk, isCombo, addrJoin, addrParts, allowedTypes, retLeft, can, chg2, CUR2, custMissing, fullyBack, kidsOf, lineKey, lineNet, menu, modData, modLabel, money, money2, newId, num2, openShift, orderFields, posSources, prodOos, prodPrice, saleBlock, tilePrice, totals, pinsOn, type Ctx, type Cust, type Disc, type Line, type OType, lineDiscs, giftTypes, openDay } from "../lib/pos";
import { appSet, kitchenText, printerHas, printJob, receiptText } from "../lib/print";
import { useStore } from "../lib/store-lib";
import { onAlertOpen, pendingCount, takeOrderNo } from "./alert-lib";
import { OrdersList, PDBoard } from "./Boards";
import { chName, srcName } from "@/lib/channel";
import { CustomerDialog } from "./Customer";
import { DriverPick, DriversDialog } from "./Drivers";
import { PrintersDialog, ReportsDialog, VoidReturnDialog } from "./Manage";
import { banner, bar, note, notify } from "./notify";
import { Availability } from "./Availability";
import { ChangeShown, EndDayDialog, PayDialog, SplitDialog, TillDialog, type Paid } from "./Pay";
import { endDayBlock } from "./pay-lib";
import { ComboPicker, LineExtras, ModPicker, NumberAsk, Sheet, STEP_BTN, VariantPicker, type ComboPicked, type LineEdit, type Picked } from "./Pickers";
import { ChargesPop, DiscountPop, HeldPop, NotesPop, ReasonAsk, TagsPop, type Held, GiftSell, type GiftSold } from "./Pops";
import { posPunch, tcOpen } from "../lib/timeclock";
import { loyaltyRewardOf, orderTags, tagDoc, type CouponCheck } from "./pops-lib";
import { TablesDialog } from "./Tables";
import { useCdsSend, type CdsState } from "../lib/cds";
import { tblLbl } from "./tables-lib";
import { Keyboard, Panel, PICK_GRID, SwipeRow } from "./Touch";
import { dropAt, dropEl } from "./touch-lib";
import { DropMenu } from "./DropMenu";
import { AreaCtx, FnBack, pageBg } from "./touch-lib";
import { getTheme, setTheme } from "../lib/theme";
import { extraSt, stCol } from "./status-lib";
import { ordRef } from "./boards-lib";
import { askYes } from "@/skwyd/ui/confirm-lib";
// a delivery order's status follows the driver: Preparing, Driver Assigned / Accepted / Declined, Dispatched, On the Way, Delivered
const DLV_ST: Record<string, [string, string]> = { delivered: ["Delivered", "bg-emerald-500"], picked: ["On the Way", "bg-blue-600"], accepted: ["Driver Accepted", "bg-blue-600"], assigned: ["Driver Assigned", "bg-amber-500"], declined: ["Driver Declined", "bg-red-500"], dispatched: ["Dispatched", "bg-blue-600"], preparing: ["Preparing", "bg-blue-600"] };
const dlvSt = (o: any): [string, string] | null => !o || o.type !== "delivery" || !["active", "closed"].includes(o.status) ? null : DLV_ST[o.deliveredAt || o.driverStatus === "delivered" || o.status === "closed" ? "delivered" : o.driverStatus && DLV_ST[o.driverStatus] ? o.driverStatus : o.dispatchedAt ? "dispatched" : "preparing"];

const TYPE_LBL: Record<OType, string> = { dinein: "In Store", takeaway: "Pickup", delivery: "Delivery" };
const typeIcon = (k: string) => k === "delivery" ? RiEBike2Line : k === "dinein" ? RiStore2Line : RiShoppingBagLine;
const CART_W = "33%", ROWS = 3, TG = 10;
const CART0: Cust = { name: "", phone: "", source: "", addr: {} };

export function Register() {
  const { S, device, branch, online, cashier, setCashier, write, pending, failed, retry, reload, sb } = useStore();
  const types = allowedTypes(S, device!.branchId);
  const [otype, setOtype] = useState<OType>(types[0] || "dinein");
  const [cart, setCart0] = useState<Line[]>([]), [table, setTable] = useState(""), [eo, setEo] = useState<Row | null>(null), [cust, setCust] = useState<Cust>(CART0);   // eo: the order opened from Orders
  const [cat, setCat] = useState(""), [q, setQ] = useState("");
  const [disc, setDisc] = useState<Disc>(null), [picked, setPicked] = useState<string[]>([]), [openCh, setOpenCh] = useState<Record<string, number>>({}), [notes, setNotes] = useState({ receipt: "", kitchen: "" }), [tags, setTags] = useState<string[] | null>(null), [guests, setGuests] = useState(0);
  const x: Ctx = { S, device: device!, branch, otype };
  // every cart line gets its own id (uid) when it goes in, so a line is found again after a window or an animation even if the lines moved
  const setCart = (v: Line[] | ((c: Line[]) => Line[])) => setCart0(c => { const n = typeof v === "function" ? v(c) : v; return n.some(l => !l.uid) ? n.map(l => (l.uid ? l : { ...l, uid: newId("ln") })) : n; });
  const live_eo = eo ? S.orders.find(o => o.id === eo.id) || eo : null, ro = !!live_eo && !["active", "pending"].includes(live_eo.status);
  const m = useMemo(() => menu(x), [S, otype, device]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = cat && m.cats.some(c => c.id === cat) ? cat : "";   // "" = the category tiles
  const t = totals(x, cart, disc, picked, openCh, live_eo && otype === "delivery" ? +live_eo.deliveryFee || 0 : 0);   // a web or call-center delivery keeps its delivery fee
  // the customer display following this register (Manage → Devices → a Display): the cart and totals as they are now, "pay" while the payment window is open, then the thank-you
  const [cdsPay, setCdsPay] = useState(false), [cdsDone, setCdsDone] = useState<{ total: number; change: number } | null>(null);
  useEffect(() => { if (!cdsDone) return; const h = setTimeout(() => setCdsDone(null), 12000); return () => clearTimeout(h); }, [cdsDone]);
  const taxAdded = Math.max(0, rd(t.total - t.rnd - (t.sub - t.disc + t.chT) - (live_eo && otype === "delivery" ? +live_eo.deliveryFee || 0 : 0), DEC(S)));
  const cds: CdsState = cart.length ? { st: cdsPay ? "pay" : "cart", lines: cart.map(i => ({ n: i.name, q: +i.qty || 1, a: rd(lineNet(i), DEC(S)), ...(i.mods ? { m: i.mods } : {}) })), sub: t.sub, disc: t.disc,
      ...(t.promo ? { discName: t.promo.name } : {}), charges: t.charges.map(c => ({ n: c.name, a: c.amount })), tax: taxAdded, taxIn: Math.max(0, rd(t.tax - taxAdded, DEC(S))), total: t.total, name: cust.name || "", brandId: branch?.brandId, at: 0 }
    : cdsDone ? { st: "done", lines: [], sub: 0, disc: 0, charges: [], tax: 0, total: cdsDone.total, change: cdsDone.change, brandId: branch?.brandId, at: 0 }
    : { st: "idle", lines: [], sub: 0, disc: 0, charges: [], tax: 0, total: 0, brandId: branch?.brandId, at: 0 };
  useCdsSend(sb, S, device, cds);
  // every window opens in the menu's place, between the top buttons and the bottom bar: both stay in view
  const area = useMemo(() => ({ cartW: CART_W, top: 0, bottom: 0, bg: "" }), []);
  const winTop = useRef<HTMLDivElement>(null), navRef = useRef<HTMLElement>(null), [, setFit] = useState(0);
  useLayoutEffect(() => {
    const y = (el: HTMLElement | null) => { let n = 0; for (let e: any = el; e; e = e.offsetParent) n += e.offsetTop; return n; };   // layout px, the same as the window's own
    const fit = () => { const a = winTop.current, b = navRef.current; if (!a || !b) return;
      const top = y(a.parentElement!) + (parseFloat(getComputedStyle(a.parentElement!).paddingTop) || 0), main = b.parentElement!,   // windows open full: over the top buttons too, down to the bottom bar
       bottom = y(main) + main.offsetHeight - y(b) + 12;   // from the bottom bar down, plus the gap
      const bg = pageBg(main); if (top !== area.top || bottom !== area.bottom || bg !== area.bg) { area.top = top; area.bottom = bottom; area.bg = bg; setFit(n => n + 1); } };
    fit(); const ro = new ResizeObserver(fit); if (winTop.current?.parentElement) ro.observe(winTop.current.parentElement); return () => ro.disconnect();
  }, [area]);
  const [fromFn, setFromFn] = useState(false);   // the window open came from Functions: Back goes there
  const [kb, setKb] = useState(false), [vrSel, setVrSel] = useState<number[]>([]);
  // the on-screen keyboard covers the bottom bar: when Tab takes focus away from the search row and the keyboard, close it (the search stays); taps don't close it
  useEffect(() => {
    if (!kb) return;
    const onTab = (e: KeyboardEvent) => { if (e.key !== "Tab") return;
      setTimeout(() => { const a = document.activeElement; if (a instanceof HTMLElement && !winTop.current?.contains(a) && !a.closest(".pos-kb")) setKb(false); }); };
    document.addEventListener("keydown", onTab); return () => document.removeEventListener("keydown", onTab);
  }, [kb]);
  const typeBtn = useRef<HTMLButtonElement>(null);
  const [typeOpen, setTypeOpen] = useState(false), [pop, setPop] = useState<string | null>(null), [discLines, setDiscLines] = useState<number[]>([]), [lineBar, setLineBar] = useState<number | null>(null), [lineOn, setLineOn] = useState<number | null>(null);   // lineOn: the line whose Note or Edit is open (shown selected)   // bar: the cart line showing its buttons
  const say = (s: string) => notify(s);
  const done = (s?: string) => { if (s) note(s); };   // what a window finished, as the Android POS shows it ("Till closed · drawer balanced")
  const fnRef = useRef<() => void>(() => {});   // the latest Home page opener (it reads the current settings)
  const closePop = () => { setPop(null); setVrSel([]); setDiscLines([]); };
  // Discount (as Foodics): a small menu first (Amount, Percent, Predefined, Clear), then the keypad or the saved discounts
  const [discStep, setDiscStep] = useState<"menu" | "amt" | "pct" | "pre">("menu");
  useEffect(() => { if (pop !== "Discount") setDiscStep("menu"); }, [pop]);   // closed: the next one starts at the menu
  const lineDone = (rs: { idx: number; disc?: number; discPct?: number; discs?: any[] }[]) => {
    setCart(c => c.map((y, j) => { const r = rs.find(z => z.idx === j); if (!r) return y; const z: Line = { ...y }; delete z.disc; delete z.discPct; delete z.discs; if (r.discs?.length) z.discs = r.discs; if (r.disc) z.disc = r.disc; if (r.discPct) z.discPct = r.discPct; return reDisc(z); }));
    setPop(null); setDiscLines([]); };
  useEffect(() => { setLineBar(null); }, [cart.length]);   // lines added or removed: the buttons close
  // the last item removed from a new order: its kitchen and receipt notes go too
  const nPrev = useRef(0); useEffect(() => { if (nPrev.current > 0 && !cart.length && !eo) setNotes({ receipt: "", kitchen: "" }); nPrev.current = cart.length; }, [cart.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // what was done is confirmed in a short green message, as on the Android POS (saved, sent to the kitchen, printed, sale complete…); problems in say()

  // a window over the sale (variant, modifiers, open price…) that answers once
  const [dlg, setDlg] = useState<ReactNode>(null);
  const ask = <V,>(make: (done: (v: V) => void) => ReactNode) => new Promise<V>(res => setDlg(make(v => { setDlg(null); res(v); })));
  const cur = (n: number) => money(S, n);

  // variant first, then open price, then modifiers and the item note; the same item again joins its line
  // courses (dine in, as Foodics): every new item goes into the course picked in the cart (Course 1 at first; Add Course starts the next);
  // the kitchen ticket lists the items course by course
  const [course, setCourse] = useState(1);
  const cNow = () => (otype === "dinein" ? course : 1);
  // a course after the first is held: its items wait (not printed, not on the kitchen screen) until the waiter fires it (Fire on its heading)
  const firedC = (n: number, c: Line[] = cart) => n <= 1 || c.some(l => (l.course || 1) === n && !l.held);
  const heldNew = () => otype === "dinein" && cNow() > 1 && !firedC(cNow());
  // seats (dine in, as Foodics): a line can be for one seat (Seat 1, 2…) or the whole table; Add Seat adds the next one
  const seatFor = async (i: number) => { const l = cart[i]; if (!l) return;
    const n0 = Math.max(guests || 0, ...cart.map(z => z.seat || 0));
    const v = await ask<number | null>(done => <SeatPick n={n0} cur={l.seat || 0} onDone={done} />); if (v == null) return;
    setCart(c => c.map((y, j) => (j !== i ? y : v ? { ...y, seat: v } : (({ seat: _s, ...z }) => z)(y)))); };
  // a timed hold on an item (as Foodics): it goes to the kitchen so many minutes from now (the ticket prints then on the tablet that
  // took the order, and the kitchen screen shows it then); 0 takes the hold off
  const holdFor = async (i: number) => { const l = cart[i]; if (!l) return;
    const left = l.holdUntil ? Math.max(0, Math.ceil((+new Date(l.holdUntil) - Date.now()) / 60000)) : 0;
    const v = await ask<number | null>(done => <NumberAsk title={"Hold " + l.name + " (minutes)"} initial={left ? String(left) : ""} onDone={done} />); if (v == null) return;
    setCart(c => c.map((y, j) => (j !== i ? y : v > 0 ? { ...y, holdUntil: new Date(Date.now() + Math.round(v) * 60000).toISOString() } : (({ holdUntil: _h, ...z }) => z)(y)))); };
  // Fire: the course's items go to the kitchen now (its ticket prints, the kitchen screen shows them); on a saved order it is saved at once
  const fire = async (n: number) => {
    const c2 = cart.map(l => ((l.course || 1) === n && l.held ? (({ held: _h, ...z }) => z)(l) : l)), fired = cart.filter(l => (l.course || 1) === n && l.held);
    setCart(c2); if (!live_eo) return done("Course " + n + " fired: it goes to the kitchen with the order");
    const upd = { items: c2.map(({ saved: _s, uid: _u, ...i }) => i), updatedAt: new Date().toISOString() }; write("orders", live_eo.id, upd);
    const its = fired.filter(l => l.saved).map(({ saved, uid: _u, held: _h, ...l }) => ({ ...l, qty: saved || l.qty }));
    const o: any = { ...live_eo, items: its };
    const r = its.length ? await printJob(device!, "kitchen", pr => { const l = its.filter((i: any) => printerHas(S, pr, i)); return l.length ? kitchenText({ ...o, items: l }, S, branch?.brandId) : null; }) : null;
    done("Course " + n + " fired" + (r && r.bad.length ? " · printing failed" : "")); };
  const add = async (p: any): Promise<void> => {
    if (preview) unpreview();   // a past order shown in the cart: adding an item clears it and starts the new order
    if (ro) reset();   // a done order shown in the cart: adding an item clears it and starts a new order
    else if (live_eo?.status === "pending") return say("Accept the order first");
    if (prodOos(x, p)) return say(p.name + " is out of stock");
    if (isCombo(p)) { const l = await comboLine(p); if (l) setCart(c => [...c, { ...l, course: cNow(), ...(heldNew() ? { held: true } : {}) }]); return; }   // a combo is always its own line
    const kids = kidsOf(x, p);
    if (kids.length) {
      const id = await ask<string | null>(done => <VariantPicker name={p.name} setName={(p.variants || []).find((v: any) => v.group)?.group} money={cur}
        list={kids.map(k => ({ name: k.name, price: prodPrice(x, k.p), id: k.p.id, oos: prodOos(x, k.p) }))} onDone={done} />);
      if (id) return add(kids.find(k => k.p.id === id)!.p);
      return;
    }
    let price = prodPrice(x, p);
    if (p.pricingMethod === "open") { const v = await ask<number | null>(done => <NumberAsk title={"Price for " + p.name} money={cur} onDone={done} />); if (v == null) return; price = v; }
    let r: Picked | null = { options: [], unitPrice: price, mods: "", note: "" };
    const md = modData(x, p);
    if (md.links.length) { r = await ask<Picked | null>(done => <ModPicker name={p.name} basePrice={price} data={md} money={cur} area={area} onDone={done} />); if (!r) return; }
    const pk = r;
    setCart(c => {
      // the same item (same options, same price) joins its line, as on the Android POS; a line with a note or a discount, or already sent, stays as it is
      const k = lineKey(p.id, pk.options), i = pk.note ? -1 : c.findIndex(l => (l.course || 1) === cNow() && !l.note && !l.saved && !(+(l.disc || 0) > 0) && !l.discPct && !(l.discs || []).length && lineKey(l.productId, l.options) === k && l.price === pk.unitPrice);
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: l.qty + (pk.qty || 1) } : l));
      return [...c, { productId: p.id, name: p.name, price: pk.unitPrice, qty: pk.qty || 1, course: cNow(), ...(heldNew() ? { held: true } : {}), ...(pk.options.length ? { options: pk.options } : {}), ...(pk.note ? { note: pk.note } : {}), ...(pk.options.length || pk.note ? { mods: modLabel(pk.mods, pk.note) } : {}) }];
    });
  };
  // a combo (Catalog → Combos), as on the Android POS: its choices, then the modifiers of each item picked that has them; each pick is kept on the line as an
  // option (id cmb:group:item[:its options][:note id], its item, the extra and the item's own options' price), so the cart, kitchen and receipt show them as options,
  // and the server takes each item picked off stock. was: the combo line being changed (its picks start picked)
  const comboLine = async (p: any, was?: Line): Promise<Line | null> => {
    const gs = comboGroups(x, p); if (!comboOk(gs)) { say(p.name + (gs.length ? " can't be sold now: a choice is out of stock" : " has no choices yet (Catalog → Combos)")); return null; }
    const base = prodPrice(x, p), dec = DEC(S), more = gs.some(g => g.items.some(i => { const q = S.products.find(y => y.id === i.productId); return !!q && modData(x, q).links.length > 0; }));
    const r = await ask<ComboPicked | null>(done => <ComboPicker name={p.name} basePrice={base} groups={gs} money={cur} area={area} more={more} onDone={done}
      {...(was ? { onRemove: () => { done(null); setCart(c => c.filter(y => y.uid !== was.uid)); } } : {})}
      edit={was ? { picks: (was.options || []).filter((o: any) => String(o.id).startsWith("cmb:")).map((o: any) => ({ groupId: String(o.id).split(":")[1], productId: o.productId })), note: was.note, qty: was.qty } : undefined} />);
    if (!r) return null;
    const opts: any[] = [], usedOld = new Set<any>();
    for (const k of r.picks) {
      const q = S.products.find(y => y.id === k.productId), md = q ? modData(x, q) : null; let sub: Picked | null = null;
      if (md && md.links.length) { const old = was?.options?.find((o: any) => String(o.id).startsWith("cmb:" + k.groupId + ":" + k.productId) && !usedOld.has(o)); if (old) usedOld.add(old);   // editing: the item's options as they were
        sub = await ask<Picked | null>(done => <ModPicker name={p.name + " · " + k.name} basePrice={0} data={md} money={cur} area={area} step edit={old ? { options: old.options || [], note: old.note } : undefined} onDone={done} />); if (!sub) return null; }
      const so = sub?.options || [], lbl = modLabel(sub?.mods || "", sub?.note);
      opts.push({ id: "cmb:" + k.groupId + ":" + k.productId + (so.length ? ":" + so.map(o => o.id).sort().join(".") : "") + (sub?.note ? ":" + newId("n") : ""),
        name: k.name + (lbl ? " (" + lbl + ")" : ""), price: rd(k.extra + (sub?.unitPrice || 0), dec), productId: k.productId, ...(so.length ? { options: so } : {}), ...(sub?.note ? { note: sub.note } : {}) });
    }
    const names = optRows(opts).map(o => (o.n > 1 ? o.n + "× " : "") + o.name).join(", ");
    return { ...(was || {}), productId: p.id, name: p.name, price: rd(base + opts.reduce((a, o) => a + o.price, 0), dec), qty: r.qty || 1, options: opts, mods: modLabel(names, r.note), ...(r.note ? { note: r.note } : {}) } as Line;
  };
  // a combo line changed (Edit): the same line (its id), its discounts follow the new price
  const editCombo = async (i: number, p: any) => { const l = cart[i], n = await comboLine(p, l); if (!n) return; if (!n.note) delete n.note;
    setCart(c => c.map(y => (y.uid === l.uid ? reDisc(n) : y))); };
  // Functions → Sell Gift Card: the card goes into the cart as its own line (no tax, one card per code); it is issued when the sale is paid
  const sellGift = async () => {
    if (preview) unpreview(); if (ro) reset(); else if (live_eo) return say("Sell a gift card in a new order");
    const r = await ask<GiftSold | null>(done => <GiftSell types={giftTypes(S)} money={cur} onDone={done} check={async c => {
      if (cart.some(l => l.giftCard?.code === c)) return "This code is already in the order.";
      if (!sb) return "Selling a gift card needs a connection.";
      const { data, error } = await sb.rpc("skwyd_gift_info", { p_code: c }); if (error) return "Couldn't check the code. Check the connection.";
      return data?.found ? "This gift card code is already used." : null; }} />);
    if (r) setCart(c => [...c, { productId: "gift:" + r.type.id, name: r.type.name + " · " + r.code, price: r.amount, qty: 1, giftCard: { id: r.type.id, code: r.code } }]);
  };
  const takeNo = () => takeOrderNo(x);   // the store's next call number (Alert.tsx: one at a time, kept on the tablet)
  const reset = () => { setCourse(1); setOtype(types[0] || "dinein"); setCart([]); setTable(""); setQ(""); setEo(null); setCust(CART0); setDisc(null); setPicked([]); setOpenCh({}); setNotes({ receipt: "", kitchen: "" }); setTags(null); setGuests(0);
    before.current = null; setPreview(false); setPvO(null); custWas.current = null; };   // a past order shown from the customer window is dropped too
  // an order from Orders: its lines (already sent ones marked), type and table
  // an open order changed without new items (discount, charges, notes, table, guests or tags): Save shows, as for new items.
  // What the cashier set is compared with how it was when the order was opened (or saved and kept open)
  const inputs = () => JSON.stringify([disc, [...picked].sort(), openCh, notes, table, guests, tags && [...tags].sort()]);
  const openedAs = useRef("");
  useEffect(() => { openedAs.current = inputs(); }, [eo]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opened order, after its state is set
  const edited = () => !!live_eo && !ro && inputs() !== openedAs.current;
  // opening another order (Orders, Tables, Pickup & Delivery, Drivers) never throws away items not yet saved
  const unsaved = () => cart.some(l => l.qty > (l.saved || 0));
  // items in the cart that aren't saved: asked first; Clear and Open drops them and opens the order (the Orders page stays open)
  const openFrom = async (o: Row, keep = false) => { if (unsaved()) { if (!(await askYes("The cart has items that aren't saved. Clear the cart and open order " + ordRef(o) + "?", "Clear and Open", true))) return; reset(); } openOrder(o, keep); };
  const openOrder = (o: Row, keep = false) => { if (!keep) setDlg(null);   // keep: the Orders page stays open while the order shows in the cart
    setEo(o); setNotes({ receipt: o.receiptNotes || "", kitchen: o.notes || "" }); setPicked((o.charges || []).map((c: any) => c.id)); setOpenCh(Object.fromEntries((o.charges || []).filter((c: any) => c.type === "open").map((c: any) => [c.id, +c.amount])));
    // a saved discount (or several) comes back as it was picked; a promotion is worked out again on the cart
    setGuests(+o.guests || 0); setDisc(orderDisc(o)); setCart((o.items || []).map((i: any) => ({ ...i, saved: +i.qty || 1 }))); setCourse(Math.max(1, ...(o.items || []).map((i: any) => +i.course || 1))); setTable(String(o.table || "")); setOtype(o.type === "pickup" ? "takeaway" : o.type === "delivery" ? "delivery" : "dinein"); };
  // an existing order keeps its customer, address, source and channel
  const fields = (paid = false) => { const f: any = orderFields(x, paid ? cart.map(l => (l.held ? (({ held: _h, ...z }) => z)(l) : l)) : cart, t, { table, guests, customerName: cust.name, phone: cust.phone, disc, receiptNotes: notes.receipt, notes: notes.kitchen });
    if (otype !== "dinein") { f.address = otype === "delivery" ? addrJoin(cust.addr) : ""; if (cust.source) f.source = cust.source; }
    if (live_eo) { delete f.customerName; delete f.phone; delete f.address; delete f.source; } return f; };
  // back: opened from Pickup & Delivery, its Back button returns there
  // a past order tapped in the customer window shows its items in the cart (only that order's); Reorder at the bottom takes the customer
  // window's choices (Pickup / Delivery, customer) and keeps the items; the bin, or leaving the window, puts the cart back as it was
  const [pvO, setPvO] = useState<Row | null>(null);   // the past order shown in the cart (its details show in the header)
  const [preview, setPreview] = useState(false), before = useRef<Line[] | null>(null), goRef = useRef<(() => void) | null>(null), undoRef = useRef<(() => void) | null>(null);
  const reorder = (items: any[], src?: any) => { if (ro) { reset(); before.current = []; }   // a done order shown in the cart: cleared, the past order goes in its place
    const ok = (items || []).filter((i: any) => { const p = S.products.find((q: any) => q.id === i.productId); return p && !p.deleted && !prodOos(x, p); });
    if (!ok.length) return say("These items aren't on the menu now");
    if (before.current === null) before.current = cart;
    setCart([...before.current, ...ok.map((i: any): Line => ({ productId: i.productId, name: i.name, price: +i.price || 0, qty: +i.qty || 1, ...(i.options?.length ? { options: i.options } : {}), ...(i.note ? { note: i.note } : {}), ...(i.mods ? { mods: i.mods } : {}) }))]);
    setPvO(src ? { ...src, invoiceNo: src.invoiceNo ?? src.invoice_no, createdAt: src.createdAt ?? src.created_at } : null); setPreview(true); if (ok.length < items.length) say("Some items aren't on the menu now"); };
  const unpreview = () => { if (before.current !== null) setCart(before.current); before.current = null; setPreview(false); setPvO(null); undoRef.current?.(); };
  // a saved order's customer: their details, address and history, to look at only
  const viewCust = () => { const o = live_eo!; setDlg(<CustomerDialog view type={o.type === "pickup" ? "takeaway" : (o.type as OType)} types={types} init={{ name: o.customerName || "", phone: o.phone || "", source: o.source || "", addr: addrParts(o.address || "") }} area={area} onDone={() => setDlg(null)} />); };
  // the cart shows the type picked in the customer window at once; leaving the window puts the old type back
  const custWas = useRef<OType | null>(null);   // the type before the customer window opened (kept when the dropdown changes it while open)
  // live: the newest reorder / type switch, for the customer window and for after it answers (the cart may change while it is open)
  const live = useRef({ reorder, switchType: (k: OType) => switchType(k), unpreview }); live.current = { reorder, switchType: (k: OType) => switchType(k), unpreview };
  const custEl = useRef<ReactNode>(null);   // the customer window while it is open
  const askCust = async (tp: OType, back?: () => void) => { if (custWas.current === null) custWas.current = otype;
    const r = await new Promise<{ type: OType; cust: Cust } | null>(res => { const el = <CustomerDialog type={tp} types={types} init={cust} area={area} back={back ? "Back" : undefined} onDone={v => { custEl.current = null; setDlg(null); res(v); }} onReorder={(a, b) => live.current.reorder(a, b)} goRef={goRef} undoRef={undoRef} onType={k => live.current.switchType(k)} />; custEl.current = el; setDlg(el); });
    const was = custWas.current || otype; custWas.current = null; goRef.current = null; undoRef.current = null; if (r) { before.current = null; setPreview(false); setPvO(null); setCust(r.cust); live.current.switchType(r.type); } else { live.current.unpreview(); live.current.switchType(was); back?.(); } };
  // the customer window closed another way (New, another page): it never answers, so what it left is cleared here
  useEffect(() => { if (custEl.current && dlg !== custEl.current) { custEl.current = null; if (before.current !== null) setCart(before.current); before.current = null; setPreview(false); setPvO(null); custWas.current = null; goRef.current = null; undoRef.current = null; } }, [dlg]);
  const who = () => cashier?.name || device!.name;
  const appSetOf = () => appSet(S, branch?.brandId);
  // incoming orders are received only with the till open
  const accept = async () => { if (!openShift(x)) { say("Open the till before receiving orders"); tillDlg(); return; } const o = live_eo!, now = new Date().toISOString();
    write("orders", o.id, { status: "active", updatedAt: now, acceptedAt: o.acceptedAt || now, handledBy: who(), ...(o.no ? {} : { no: await takeNo(), deviceId: device!.id }) }); done("Order accepted"); reset(); };
  const lines = (v: any, def: string) => String(v ?? def).split("\n").map(r => r.trim()).filter(Boolean);
  const decline = async () => { const reason = await ask<string | null>(done => <ReasonAsk title="Decline order: reason" ok="Decline" reasons={lines(appSetOf().rejectReasons, "Item not available\nStore too busy\nOrder already prepared")} onDone={done} />); if (!reason) return;
    const now = new Date().toISOString(); write("orders", live_eo!.id, { status: "declined", updatedAt: now, doneAt: now, voidReason: reason, handledBy: who() }); done("Order declined"); reset(); };
  // the call center asked to change an open order: approve (the change goes to the kitchen) or decline with a reason
  const erPending = (o: Row | null) => !!(o && o.editRequest && o.editRequest.status === "pending");
  const erDecide = async (yes: boolean) => { const o = live_eo!, er = o.editRequest, now = new Date().toISOString(), by = who();
    if (yes && !["active", "pending"].includes(o.status)) { write("orders", o.id, { editRequest: { ...er, status: "rejected", reason: "Order already closed", decidedAt: now, decidedBy: by } }); say("This order is not editable"); return reset(); }
    if (!yes) { const reason = await ask<string | null>(done => <ReasonAsk title="Decline order edit: reason" reasons={lines(appSetOf().editRejectReasons, "Order already prepared\nItem not available\nAlready out for delivery")} onDone={done} />); if (!reason) return;
      write("orders", o.id, { editRequest: { ...er, status: "rejected", reason, decidedAt: now, decidedBy: by } }); done("Order edit declined"); return reset(); }
    const d = er.data || {}, sm = er.summary || {};
    write("orders", o.id, { ...d, ...(sm.voidAll ? { approvedBy: by } : {}), updatedAt: now, editRequest: { ...er, status: "approved", decidedAt: now, decidedBy: by } });
    const kitchen = (its: any[]) => printJob(device!, "kitchen", pr => { const l = its.filter(i => printerHas(S, pr, i)); return l.length ? kitchenText({ ...o, ...d, items: l }, S, branch?.brandId) : null; });
    // kitchen tickets only for an order already accepted (a pending one hasn't gone to the kitchen yet)
    // a ticket that didn't print stays on screen (as on the Android POS)
    const rs: { bad: string[] }[] = [];
    if (o.status === "active") { if (sm.voidAll) rs.push(await kitchen((o.items || []).map((i: any) => ({ ...i, name: "VOID " + i.name }))));
      else { if ((sm.added || []).length) rs.push(await kitchen(sm.added)); if ((sm.voided || []).length) rs.push(await kitchen(sm.voided.map((i: any) => ({ ...i, name: "VOID " + i.name })))); } }
    done(sm.cancel ? "Order cancelled" : sm.voidAll ? "Order voided" : "Order edit approved"); reset();
    const bad = [...new Set(rs.flatMap(r => r.bad))]; if (bad.length) setDlg(<Sheet title="Printing failed" width={460} onClose={() => setDlg(null)}><p className="whitespace-pre-line text-sm text-red-600 dark:text-red-500">{bad.join("\n")}</p></Sheet>); };
  // the checks before an order is saved or paid
  const tillDlg = () => setDlg(<TillDialog x={x} onDone={m => { setDlg(null); done(m); }} />);
  const ready = (paying: boolean) => {
    const blk = saleBlock(x); if (blk) { say(blk); return false; }
    if (pinsOn(S) && cashier && online && !tcOpen(S, cashier.id)) { say("Clock in to make sales: Home → Clock In"); return false; }
    if (!openShift(x)) { say(paying ? "Open the till before taking payments" : "Open till"); tillDlg(); return false; }
    if (otype !== "dinein" && !live_eo && custMissing(otype, cust, posSources(S).length > 0)) { say("Add the customer first"); void askCust(otype); return false; }
    return true;
  };
  const base = (no: string) => ({ no, channel: "pos", source: "", brandId: branch?.brandId || null, branchId: device!.branchId, deviceId: device!.id, shiftId: openShift(x)?.id || null, agent: cashier?.name || device!.name });
  // the order's tags are kept in settings "tags": on.order[orderId] = [tagIds]. Only this order's key is written, merged into the
  // document as the server has it when it's sent (deep; null removes it), so tags saved meanwhile on other orders or registers stay
  const saveTags = (oid: string, ids: string[] | null = tags) => { if (ids == null) return; write("settings", "tags", { on: { order: { [oid]: ids.length ? ids : null } } }, "update", true); };
  // Save: the order goes to the kitchen open (active), billed later from Orders. keep: Kitchen saves it but leaves it in the cart;
  // print: Kitchen's ticket, printed once the order passed the checks and is saved, with the number it was saved with
  // saving: a second tap on Save or Kitchen while the order is being saved does nothing (no second order, no second ticket)
  const saving = useRef(false);
  const saveOrder = async (keep = false, print = false) => { if (saving.current || paying.current) return; saving.current = true; try { await saveOrder1(keep, print); } finally { saving.current = false; } };
  const saveOrder1 = async (keep: boolean, print: boolean) => {
    if (!cart.length || !ready(false)) return;
    if (cart.some(l => l.giftCard)) return say("A gift card is paid for at once: take the payment");
    if (live_eo) { const upd = { ...fields(), updatedAt: new Date().toISOString() }; write("orders", live_eo.id, upd); saveTags(live_eo.id);
      done((keep ? "Sent to the kitchen · order " : "Saved · order ") + ordRef(live_eo)); if (keep) openOrder({ ...live_eo, ...upd }); else reset(); if (print) await doPrint("kitchen"); return; }
    if (otype === "dinein" && !table.trim()) return say("Pick a table to save this order, or take the payment");
    const no = await takeNo(), now = new Date().toISOString();
    const nid = newId("pos"), row = { ...base(no), ...fields(), status: "active", createdAt: now, updatedAt: now }; write("orders", nid, row, "set"); saveTags(nid);
    done(keep ? `Order #${no} sent to the kitchen` : `Order #${no} saved`); if (keep) openOrder({ id: nid, ...row } as Row); else reset();
    if (print) await doPrint("kitchen", no);
  };
  // a second tap on TOTAL while a payment is being taken does nothing
  const paying = useRef(false);
  const pay = async () => { if (paying.current || saving.current) return; paying.current = true; try { await pay1(); } finally { paying.current = false; } };
  const pay1 = async () => {
    if (!cart.length || !ready(true)) return;
    const oid = live_eo ? live_eo.id : newId("pos"); let no: string = live_eo?.no || "";
    // House Account: the charge is made before the sale is completed; if it fails the payment window stays open and nothing is saved
    const house = async (haId: string) => { if (!sb) return "The house account needs a connection.";
      no ||= await takeNo(); const { error } = await sb.from("house_account_txns").insert({ customer_id: haId, kind: "charge", amount: rd(t.total, DEC(S)), method: "House Account", order_id: oid, order_ref: String(no), branch_id: device!.branchId, created_by: who() });
      return error ? "The house account charge failed: " + error.message : null; };
    // Gift cards: the cards sold in this sale are issued (their balance starts) before it is saved, and a Gift Card payment takes the amount
    // off the card. Both need a connection; on an error the payment window stays open and nothing is saved. Each is kept once per order,
    // so trying again doesn't issue or charge a card twice
    const gifts = cart.filter(l => l.giftCard);
    const issue = gifts.length ? async () => { if (!sb) return "Selling a gift card needs a connection.";
      for (const l of gifts) { const { error } = await sb.rpc("skwyd_gift_issue", { p_code: l.giftCard!.code, p_gift_card_id: l.giftCard!.id, p_name: l.name.replace(/ · [A-Z0-9]+$/, ""), p_amount: rd(l.price * l.qty, DEC(S)), p_order: oid, p_branch: device!.branchId, p_customer: null });
        if (error) return `Gift card ${l.giftCard!.code} wasn't issued: ${error.message}`; }
      return null; } : undefined;
    const redeem = (key: string, amount: number) => async (code: string) => { if (!sb) return "The gift card needs a connection.";
      const { error } = await sb.rpc("skwyd_gift_redeem", { p_code: code, p_amount: rd(amount, DEC(S)), p_order: key }); return error ? error.message : null; };
    setCdsPay(true);
    const p = await ask<Paid | null | "split">(done => <PayDialog x={x} total={t.total} phone={live_eo?.phone || cust.phone} onHouse={house} onGift={redeem(oid, t.total)} onPaid={issue} onDone={done}
      onSplit={gifts.length ? undefined : () => done("split")} />);
    if (p !== "split") setCdsPay(false);
    if (!p) return;
    const now = new Date().toISOString(), total = t.total, dec = DEC(S);
    // split check: every part is its own sale, linked by payment.split; each carries its share of the items
    if (p === "split") {
      const parts = await ask<number[] | null>(done => <SplitDialog x={x} total={total} cur={cur} onDone={done} />); setCdsPay(false); if (!parts) return;
      const paid: Paid[] = [];
      for (let i = 0; i < parts.length; i++) {
        const r = await ask<Paid | null>(done => <PayDialog x={x} total={parts[i]} title={`Part ${i + 1} of ${parts.length}`} onGift={redeem(oid + "-" + (i + 1), parts[i])} onDone={done} />);
        if (!r) {
          if (!i) return say("Split cancelled");
          // parts already paid are never thrown away: pay this part after all, or save the paid parts and keep the rest as an open order
          const stop = await ask<boolean>(done => <Sheet title={`Part ${i + 1} not paid`} width={460} onClose={() => done(false)} footer={<><Button variant="secondary" onClick={() => done(false)}>Pay this part</Button><Button onClick={() => done(true)}>Save paid parts</Button></>}>
            <p className="text-base text-gray-700 dark:text-gray-300">{i === 1 ? "Part 1 is" : `Parts 1–${i} are`} paid. Save {i === 1 ? "it" : "them"} and keep the rest ({money(S, parts.slice(i).reduce((a, b) => a + b, 0))}) as an open order?</p></Sheet>);
          if (stop) break; i--; continue;
        }
        paid.push(r.giftCode ? { ...r, giftRef: oid + "-" + (i + 1) } : r);   // giftRef: the key the gift card was charged under (a void or return gives it back)
        if (r.type === "cash" && i < parts.length - 1) await ask<void>(done => <ChangeShown amount={r.change} title={`Part ${i + 1} paid`} money={cur} onClose={() => done()} />);
      }
      const f0 = fields(true), grp = newId("spl"), T = total || 1, all = paid.length === parts.length; no ||= await takeNo();
      const share = (amount: number) => { const f = amount / T, sc = (v: any) => rd((+v || 0) * f, dec);
        return { ...f0, items: f0.items.map((it: any) => ({ ...it, qty: +((+it.qty || 1) * f).toFixed(3), ...(+it.disc ? { disc: sc(it.disc) } : {}) })), subtotal: sc(f0.subtotal), discount: sc(f0.discount),
          charges: (f0.charges || []).map((c: any) => ({ ...c, amount: sc(c.amount) })), chargesTotal: sc(f0.chargesTotal), tax: sc(f0.tax), total: rd(amount, dec) }; };
      paid.forEach((pd, i) => { const po = { ...share(parts[i]), status: "closed", updatedAt: now, closedAt: now, payment: { ...pd, split: { part: i + 1, of: parts.length, group: grp }, ...(i === 0 && loyaltyRewardOf(disc) ? { loyalty: { rewardId: loyaltyRewardOf(disc) } } : {}) } };
        if (i === 0 && live_eo && all) write("orders", live_eo.id, { ...po, no, shiftId: openShift(x)?.id || null, handledBy: who() });
        else write("orders", newId("pos") + "_" + (i + 1), { ...base(no), ...po, createdAt: live_eo?.createdAt || now }, "set"); });
      // not all paid: what's left stays open with the same number (the order itself when it was saved), to be paid later from Orders
      if (!all) { const rest = { ...share(total - parts.slice(0, paid.length).reduce((a, b) => a + b, 0)), updatedAt: now };
        if (live_eo) { write("orders", live_eo.id, { ...rest, ...(live_eo.no ? {} : { no }) }); saveTags(live_eo.id); }
        else { const rid = newId("pos"); write("orders", rid, { ...base(no), ...rest, status: "active", createdAt: now }, "set"); saveTags(rid); } }
      reset();
      const last = paid[paid.length - 1]; if (all) setCdsDone({ total, change: last.type === "cash" ? +last.change || 0 : 0 });
      if (!all) { note(`${paid.length} of ${parts.length} parts paid · the rest is open as order #${no}`); return; }
      if (last.type === "cash") await ask<void>(done => <ChangeShown amount={last.change} title={`Sale complete · ${parts.length} checks`} money={cur} onClose={() => done()} />); else note(`Sale complete · ${money(S, total)} · ${parts.length} checks`);
      if (device!.settings?.lockAfterSale && pinsOn(S)) setCashier(null);
      return;
    }
    const rw = loyaltyRewardOf(disc);   // a loyalty reward used as the discount: the server marks it used by this sale
    const payment = { ...p, ...(p.giftCode ? { giftRef: oid } : {}), ...(t.rnd ? { rounding: t.rnd } : {}), ...(rw ? { loyalty: { rewardId: rw } } : {}) }; no ||= await takeNo();
    if (live_eo) write("orders", live_eo.id, { ...fields(true), ...(live_eo.no ? {} : { no }), shiftId: openShift(x)?.id || null, handledBy: who(), status: "closed", updatedAt: now, closedAt: now, payment });   // billing an open order: it keeps its number and channel
    else write("orders", oid, { ...base(no), ...fields(true), status: "closed", createdAt: now, updatedAt: now, closedAt: now, payment }, "set");
    saveTags(oid);
    reset(); setCdsDone({ total, change: p.type === "cash" ? +(p as any).change || 0 : 0 });
    if (p.type === "cash") await ask<void>(done => <ChangeShown amount={p.change} title={"Sale complete · " + money(S, total)} money={cur} second={CUR2(S) ? CUR2(S)!.code + " " + num2(chg2(S, p.change), CUR2(S)!.dec) : ""} onClose={() => done()} />);
    else note("Sale complete · " + money(S, total));
    if (device!.settings?.lockAfterSale && pinsOn(S)) setTimeout(() => setCashier(null), p.type === "cash" ? 0 : 1500);   // Device settings: log out after each sale
  };

  // Hold: the cart is put aside on this register (H1, H2…) and retrieved later
  const HK = "skwyd_held_" + device!.id;
  const heldList = async (): Promise<Held[]> => { try { return JSON.parse((await kv.getItem(HK)) || "[]"); } catch { return []; } };
  const hold = async (name = "") => { setPop(null); if (!cart.length || live_eo) return say(live_eo ? "Save the open order instead" : "Nothing to hold");
    const l = await heldList(), n = Math.max(0, ...l.map(h => h.n)) + 1;
    await kv.setItem(HK, JSON.stringify([...l, { id: newId("h"), n, at: new Date().toISOString(), total: t.total, data: { cart, otype, table, cust, disc, picked, openCh, notes, guests, tags, ...(name ? { name } : {}) } }]));
    done("Order held as H" + n); reset(); };
  const [held, setHeld] = useState<Held[]>([]), [heldN, setHeldN] = useState(0);
  const [tagInit, setTagInit] = useState<string[]>([]);
  const tagsDone = (r: string[] | null) => { setPop(null); if (r) { setTags(r); if (live_eo && ro) saveTags(live_eo.id, r); } };
  const heldLabel = (h: Held) => { const d = h.data || {}; if (d.name) return d.name; return d.table ? tblLbl(d.table) : [TYPE_LBL[d.otype as OType] || d.otype, d.cust?.name].filter(Boolean).join(" · "); };
  const delHeld = async (h: Held) => { const l = (await heldList()).filter(y => y.id !== h.id); await kv.setItem(HK, JSON.stringify(l)); setHeld(l); setHeldN(l.length); if (!l.length && pop === "Retrieve") setPop(null); };
  const retrieve = async (h: Held) => { setPop(null); const l = await heldList();
    if (cart.length) return say("Finish or hold the current order first");
    const d = h.data; setCart(d.cart); setOtype(d.otype); setTable(d.table); setCust(d.cust); setDisc(d.disc); setPicked(d.picked); setOpenCh(d.openCh); setNotes(d.notes); setGuests(+d.guests || 0); setTags(d.tags ?? null);   // an order held by an older version has no guests or tags
    await kv.setItem(HK, JSON.stringify(l.filter(y => y.id !== h.id))); setHeldN(l.length - 1); };
  useEffect(() => { void heldList().then(l => setHeldN(l.length)); }, [cart.length, dlg]); // eslint-disable-line react-hooks/exhaustive-deps

  const action = async (a: string) => {
    if (a === "Void" || a === "Return") { // a saved open order is voided, a done one returned
      if (!live_eo) return say("Open an order from Orders to " + a.toLowerCase() + " it");
      if (a === "Void" && live_eo.status === "closed") return say("This order is done. Use Return.");
      if (a === "Return" && live_eo.status !== "closed") return say("Only done orders can be returned");
      if (live_eo.status === "closed" && fullyBack(live_eo)) return say("Nothing left to return on this order");
      if (!["active", "pending", "closed"].includes(live_eo.status)) return say("This order can't be voided");
      setVrSel([]); return setPop("VR"); }
    if (ro && a !== "Print" && a !== "Tags") return;   // a done order: nothing happens (no message)
    if (a === "Discount") { if (!allowPct && !allowAmt) return say("Your role doesn't allow discounts."); if (!cart.length && !disc) return say("Add items to the cart first."); setDiscLines([]); return setPop(a); }
    if (a === "Charges") { if (!can(S, cashier, "pos_charges")) return say("Your role doesn't allow charges."); return setPop(a); }
    if (a === "Notes") return setPop(a);
    if (a === "Print") return doPrint("receipt");
    // Kitchen sends what wasn't sent yet and saves the order at the same time
    if (a === "Kitchen") { if (!cart.some(l => l.qty > (l.saved || 0))) return say("Nothing new to send"); return saveOrder(true, true); }
    if (a === "Tags") { setTagInit(tags ?? (live_eo ? tagDoc(S).on?.order?.[live_eo.id] || [] : [])); return setPop(a); }
    if (a === "Hold") return hold(table ? tblLbl(table) : cust.name || "");   // holds at once (named by its table or customer)
    if (a === "Retrieve") { if (cart.length) return say("Finish or hold the current order first"); setHeld(await heldList()); return setPop(a); }
  };
  // Print: the bill of this order (or its receipt when done); Kitchen: the ticket of what wasn't sent yet (all of it on a new order)
  const doPrint = async (kind: "receipt" | "kitchen", no?: string) => {   // no: a new order's number, taken just before
    if (!cart.length && !live_eo) return say("Nothing to print");
    if (kind === "receipt" && !can(S, cashier, live_eo?.status === "closed" ? "pos_reprint" : "pos_print_check")) return say("Your role doesn't allow printing this.");
    const now = new Date().toISOString(), o: any = live_eo && ro ? live_eo : { ...(live_eo || { no: "", createdAt: now }), ...(no ? { no } : {}), ...fields(), ...(live_eo ? { customerName: live_eo.customerName, phone: live_eo.phone } : {}), rounding: t.rnd };
    const items = (kind === "kitchen" && live_eo && !ro ? cart.filter(l => l.qty > (l.saved || 0)).map(({ saved, uid: _u, ...l }) => ({ ...l, qty: +(l.qty - (saved || 0)).toFixed(3) })) : o.items)
      .filter((i: any) => kind !== "kitchen" || (!i.held && !(i.holdUntil && +new Date(i.holdUntil) > Date.now())));   // a held course goes to the kitchen when it's fired, a timed hold when its time comes
    const r = await printJob(device!, kind, pr => { if (kind === "receipt") return receiptText(S, branch, o); const its = items.filter((i: any) => printerHas(S, pr, i)); return its.length ? kitchenText({ ...o, items: its }, S, branch?.brandId) : null; });
    if (r.preview != null) return setDlg(<Sheet title={kind === "receipt" ? "Receipt (preview)" : "Kitchen ticket (preview)"} width={440} onClose={() => setDlg(null)}><pre className="whitespace-pre-wrap font-mono text-xs text-gray-900 dark:text-gray-50">{r.preview}</pre></Sheet>);
    if (r.bad.length) setDlg(<Sheet title="Printing failed" width={460} onClose={() => setDlg(null)}><p className="whitespace-pre-line text-sm text-red-600 dark:text-red-500">{r.bad.join("\n")}</p></Sheet>);
    else if (r.none) say("No printer prints these items"); else done(r.n > 1 ? `Sent to ${r.n} printers` : "Printed");
  };
  // Pickup & Delivery: today's pickup and delivery orders, a new one, and the drivers
  const pdBoard = () => setDlg(<PDBoard x={x} area={area} onOpen={openFrom} onClose={() => setDlg(null)}
    onDriver={o => setDlg(<DriverPick x={x} o={o} onDone={m => { pdBoard(); if (m) done(m); }} />)}
    onNew={() => { if (unsaved()) return say("Save, hold or clear the current order first"); setDlg(null); reset(); void askCust(types.find(k => k !== "dinein") || "takeaway"); }}
    {...(types.includes("delivery") ? { onDrivers: () => setDlg(<DriversDialog x={x} area={area} onOpen={openFrom} onClose={() => pdBoard()} />) } : {})} />);
  const swipe = useRef<{ x: number; y: number } | null>(null), swiped = useRef(false);   // swiping the menu sideways changes category
  const pdBoardRef = useRef(pdBoard); pdBoardRef.current = pdBoard;   // the banner opens the latest one
  // Tables; a free table asks its guests (Back returns to Tables)
  const tablesPage = () => setDlg(<TablesDialog x={x} area={area} onClose={() => setDlg(null)} onOpen={openFrom} onFree={async n => { setDlg(null); if (live_eo && unsaved()) return say("Save, hold or clear the current order first");
    const g = await ask<number | null>(done => <NumberAsk title={"Guests at " + tblLbl(n)} back="Back" onDone={done} />); if (g == null) return tablesPage();
    if (live_eo) reset(); setTable(n); if (otype !== "dinein") switchType("dinein"); setGuests(Math.max(0, Math.round(g))); }}
    /* a booking arrives: a dine-in order on its tables (or the one picked), with its guests and name; the booking is marked seated */
    onSeat={(r, n) => { setDlg(null); if (live_eo && unsaved()) return say("Save, hold or clear the current order first");
      if (live_eo) reset(); if (otype !== "dinein") switchType("dinein"); setTable(n || (r.tables || []).join("+")); setGuests(Math.max(0, +r.party || 0));
      if (r.customerName || r.phone) setCust({ ...CART0, name: r.customerName || "", phone: r.phone || "" });
      write("reservations", r.id, { status: "seated", seatedAt: new Date().toISOString(), ...(n ? { tables: [n] } : {}) }); }} />);
  // Functions: a full page of big tiles in groups (Shift, Orders, Device)
  // the theme: Light, Dark, or System (the tablet's own setting); kept on this device
  const themePage = () => setDlg(<Panel area={area} icon={RiSunLine} title="Theme" onClose={fnPage}><RadioCardGroup aria-label="Theme" value={getTheme()} onValueChange={k => { setTheme(k as "light" | "dark" | "system"); themePage(); }} className={PICK_GRID}>
    {([["light", "Light", RiSunLine], ["dark", "Dark", RiMoonLine], ["system", "System", RiComputerLine]] as const).map(([k, l, Ic]) => <RadioCardItem key={k} value={k} className="flex h-full items-center gap-3 px-4 py-0"><RadioCardIndicator />
      <Ic className="size-6 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="text-base font-semibold text-gray-900 dark:text-gray-50">{l}</span></RadioCardItem>)}</RadioCardGroup></Panel>);
  // Home → Clock In / Clock Out: the signed-in cashier's punch (the same time clock as the Welcome screen and the Team app)
  const clock = async () => { const inNow = !tcOpen(S, cashier!.id), r = await posPunch(sb, cashier!, inNow);
    if ("error" in r) return say(r.error); reload(); done(inNow ? "Clocked in" : "Clocked out"); };
  const fnPage = () => { setFromFn(false); const close = () => setDlg(null), go = (f: () => void) => () => { setFromFn(true); f(); };
    const till = () => { if (!can(S, cashier, "pos_shift")) return say("Your role doesn't allow opening or closing the till."); tillDlg(); };
    const endDay = () => { if (!can(S, cashier, "pos_endday")) return say("Your role doesn't allow ending the day."); const b = endDayBlock(x); if (b) return say(b); setDlg(<EndDayDialog x={x} onDone={m => { setDlg(null); done(m); }} />); };
    const avail = () => setDlg(<Availability x={x} area={area} say={say} onClose={() => setDlg(null)} />);
    const reports = () => { if (!can(S, cashier, "pos_reports") && !can(S, cashier, "pos_endday")) return say("Your role doesn't allow POS reports."); setDlg(<ReportsDialog x={x} say={say} onClose={() => setDlg(null)} />); };
    const gift = () => { setDlg(null); void sellGift(); };
    const printers = () => { if (!can(S, cashier, "pos_settings")) return say("Your role doesn't allow device settings."); setDlg(<PrintersDialog x={x} onClose={() => setDlg(null)} />); };
    setDlg(<HomeMenu at={homeAt.current} title="Home" who={[[(S.brands || []).find((b: any) => b.id === branch?.brandId)?.name || "Brand", branch?.name || "—"], ["Device", device!.name], ["User", cashier?.name || "—"], ["Till", openShift(x) ? "Open" : "Closed"]]} onClose={close} groups={[
      { title: "Shift", items: [...(pinsOn(S) && cashier ? [{ icon: RiTimeLine, label: tcOpen(S, cashier.id) ? "Clock Out" : "Clock In", onClick: () => { close(); void clock(); } }] : []), { icon: RiSafe2Line, label: openShift(x) ? "Close Till" : "Open Till", onClick: go(till) }, { icon: RiMoonLine, label: "End of Day (" + openDay(x).split("-").reverse().join("-") + ")", onClick: go(endDay) }, ...(giftTypes(S).length ? [{ icon: RiGiftLine, label: "Sell Gift Card", onClick: gift }] : []), ...(types.includes("delivery") ? [{ icon: RiEBike2Line, label: "Drivers", onClick: go(() => setDlg(<DriversDialog x={x} area={area} onOpen={openFrom} onClose={fnPage} />)) }] : [])] },
      { title: "Device", items: [{ icon: RiListCheck3, label: "Items Availability", onClick: go(avail) }, { icon: RiBarChartBoxLine, label: "Reports", onClick: go(reports) }, { icon: RiComputerLine, label: "Printers & Devices", onClick: go(printers) },
        { icon: sound ? RiVolumeUpLine : RiVolumeMuteLine, label: sound ? "Sound On" : "Sound Off", onClick: () => { const v = !sound; setSound(v); void kv.setItem("skwyd_sound", v ? "on" : "off").then(() => window.dispatchEvent(new Event("skwyd-sound")));   /* a ring already playing stops or starts at once */ setTimeout(() => fnRef.current()); }   /* Home stays open, its tile shows the new setting */ },
        { icon: RiRefreshLine, label: "Sync Now", onClick: () => { reload(); close(); say(online ? "Syncing…" : "No connection"); } },
        { icon: getTheme() === "dark" ? RiMoonLine : getTheme() === "system" ? RiComputerLine : RiSunLine, label: "Theme · " + ({ light: "Light", dark: "Dark", system: "System" } as const)[getTheme()], onClick: go(themePage) }] },
      { title: "", items: [{ icon: RiLogoutBoxRLine, label: "Sign Out", bad: true, onClick: () => { close(); reset(); setCashier(null); } }] },
    ]} />); };
  const homeAt = useRef<HTMLElement | null>(null);   // the Home button: its menu opens above it
  // Functions → Sound On / Off (kept on the tablet)
  const [sound, setSound] = useState(true);
  useEffect(() => { void kv.getItem("skwyd_sound").then(v => setSound(v !== "off")); }, []);
  useEffect(() => onAlertOpen(() => pdBoardRef.current()), []);   // a tap on the new-order banner opens Pickup & Delivery, where the order waits
  // auto accept (Device settings) runs in AutoAccept (Alert.tsx), also while the register is locked
  // signed out after a few idle minutes (Device settings: lock minutes, else the brand's logout minutes)
  const lastTouch = useRef(Date.now());
  useEffect(() => { const mins = +(device!.settings?.lockMinutes ?? appSetOf().logoutMinutes ?? 10); if (!(mins > 0) || !pinsOn(S)) return;
    const h = setInterval(() => { if (Date.now() - lastTouch.current > mins * 60000 && !cart.length) setCashier(null); }, 15000); return () => clearInterval(h); }, [cart.length, S.users]); // eslint-disable-line react-hooks/exhaustive-deps

  // with Discount open, a tap on a cart line discounts that item
  // a second tap on the same item goes back to the whole order; items of an open (active) order can be discounted too
  // with Void / Return open, a tap on an item picks it (all of it) or takes it off; none picked = the whole check
  const pickVr = (i: number) => { const o = live_eo; if (!o || i >= (o.items || []).length) return; const mx = o.status === "closed" ? retLeft(o, i) : +o.items[i].qty || 0; if (!mx) return;   // nothing left to return on this item: it just doesn't get picked (no message)
    setVrSel(q => { const n = [...q]; n[i] = n[i] ? 0 : mx; return n; }); };
  const qty = (i: number, d: number) => { const l = cart[i];
    if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    if (d < 0 && l?.saved && l.qty - 1 < l.saved) return action("Void");   // an item already sent is voided, with a manager's approval
    if (d > 0 && l?.giftCard) return say("One card per code: sell another gift card for a second one");
    setCart(c => c.flatMap((y, j) => (j !== i ? [y] : y.qty + d <= 0 ? [] : [reDisc({ ...y, qty: +(y.qty + d).toFixed(3) })]))); };
  // a line swiped away: what wasn't sent yet goes (found by its id: the swipe finishes after its animation)
  const dropLine = (uid?: string) => { if (ro || live_eo?.status === "pending") return; setCart(c => c.flatMap(y => (y.uid !== uid ? [y] : y.saved ? [reDisc({ ...y, qty: y.saved })] : []))); };
  const reDisc = (l: Line): Line => { const dec = DEC(S); return l.discs?.length ? { ...l, disc: lineDiscs(l, dec) } : l.discPct ? { ...l, disc: rd(l.price * l.qty * Math.min(100, l.discPct) / 100, dec) } : l.disc ? { ...l, disc: Math.min(l.disc, rd(l.price * l.qty, dec)) } : l; };
  // a tap on a cart line picks it: the top buttons become its own (LINE_BTNS) and TOTAL a big DONE; a second tap lets it go.
  // The Discount button at the top is for the whole order only.
  const tapLine = (i: number) => { if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    if (pop === "Discount") closePop(); setLineBar(b => (b === i ? null : i)); };
  const editMods = async (i: number, p: any, md: ReturnType<typeof modData>) => { const l = cart[i], base = p.pricingMethod === "open" ? rd(l.price - (l.options || []).reduce((a: number, o: any) => a + (+o.price || 0), 0), DEC(S)) : prodPrice(x, p);
    const r = await ask<Picked | null>(done => <ModPicker name={l.name} basePrice={base} data={md} money={cur} area={area} edit={{ options: l.options || [], note: l.note, qty: l.qty }} onRemove={() => { done(null); setCart(c => c.filter(y => y.uid !== l.uid)); }} onDone={done} />); if (!r) return;
    setCart(c => c.map(y => { if (y.uid !== l.uid) return y; const z: Line = { ...y, price: r.unitPrice, qty: r.qty || y.qty }; delete z.options; delete z.note; delete z.mods;
      if (r.options.length) z.options = r.options; if (r.note) z.note = r.note; if (r.options.length || r.note) z.mods = modLabel(r.mods, r.note); return reDisc(z); })); };
  const lineExtras = async (i: number, part?: "note" | "disc") => { const l = cart[i]; if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    const r = await ask<LineEdit | null>(done => <LineExtras name={l.name} unit={l.price} qty={l.qty} note={l.note} disc={l.disc} discPct={l.discPct} money={cur} dec={DEC(S)} canPct={allowPct} canAmt={allowAmt} area={area} minQty={l.saved || 0} part={part} noDisc={!part} onDone={done} />); if (!r) return;
    if (r.remove) return setCart(c => c.filter(y => y.uid !== l.uid));
    // the discount changes only when the window had it (a note alone keeps the line's discounts as they are)
    setCart(c => c.map(y => { if (y.uid !== l.uid) return y; const z: Line = { ...y };
      if ("disc" in r || "discPct" in r) { delete z.disc; delete z.discPct; if (!(y.discs?.length && r.disc === y.disc && !r.discPct)) delete z.discs;   /* several discounts stay unless the discount itself was changed here */ if (r.disc) z.disc = r.disc; if (r.discPct) z.discPct = r.discPct; }
      if (r.qty) z.qty = r.qty;
      if (r.note) z.note = r.note; else delete z.note; z.mods = modLabel((y.options || []).length ? optRows(y.options!).map(o => (o.n > 1 ? o.n + "× " : "") + o.name).join(", ") : "", r.note); if (!z.mods) delete z.mods; return reDisc(z); })); };
  // a coupon code, checked by the server for this order's customer (a coupon with a limit per customer needs one), as on the Android POS;
  // offline it can't be checked (thrown: the window says coupons need a connection); the server's refusal comes back with its message
  const couponCheck: CouponCheck = async code => { if (!sb) throw new Error("offline");
    const { data, error } = await sb.rpc("skwyd_coupon_check", { p_code: code, p_phone: (live_eo?.phone || cust.phone || "").trim() || null });
    if (error) { if (isNet(error)) throw error; return { ok: false, msg: "Couldn't check the coupon: " + error.message }; }
    return data as any; };
  const switchType = (k: OType) => { setOtype(k); const y = { ...x, otype: k }; setCart(c => c.map(l => { const p = S.products.find(z => z.id === l.productId); return p && p.pricingMethod !== "open" ? reDisc({ ...l, price: rd(prodPrice(y, p) + (l.options || []).reduce((a: number, o: any) => a + (+o.price || 0), 0), DEC(S)) }) : l; })); };   // the new price: a % line discount follows it

  // the categories as tiles; a tile opens its sub-categories and items, the Back tile goes up
  const items = q.trim() ? m.search(q) : top ? [...m.subsOf(top).map(c => ({ sub: c })), ...m.itemsOf(top)] : m.tops.map(c => ({ sub: c }));
  const tiles: any[] = [...(top && !q.trim() ? [{ back: true }] : []), ...items];
  // the menu grid: 6 across, 3 down, filling the space exactly; more tiles scroll a page (3 rows) at a time
  const gridRef = useRef<HTMLDivElement>(null), [gh, setGh] = useState(0), [gw, setGw] = useState(0);
  useEffect(() => { const el = gridRef.current; if (!el) return; const ro2 = new ResizeObserver(() => { setGh(el.clientHeight); setGw(el.clientWidth); }); ro2.observe(el); return () => ro2.disconnect(); }, []);
  // square tiles that fill the menu edge to edge both ways, with the same gap: of 5 to 7 columns, the one whose rows (sized to fill the
  // height) come out closest to square. The keyboard draws over the screen: the tiles keep their size
  const { cols: COLS, rows } = (() => { let best = { cols: 6, rows: ROWS, d: Infinity }; if (!gh || !gw) return best;
    for (let c = 5; c <= 7; c++) { const w = (gw - TG * (c - 1)) / c, r = Math.max(2, Math.round((gh + TG) / (w + TG))), h = (gh - TG * (r - 1)) / r, d = Math.abs(h / w - 1); if (d < best.d) best = { cols: c, rows: r, d }; }
    return best; })();
  const tileH = gh ? (gh - TG * (rows - 1)) / rows : 160;
  useEffect(() => { gridRef.current?.scrollTo({ top: 0 }); }, [top, q]);

  // the top buttons follow the order: new, saved (open), done, or returned / voided
  const st = live_eo?.status, unsent = cart.some(l => l.qty > (l.saved || 0)), noTable = otype === "dinein" && !table.trim();
  // the top buttons' icons: thin-line icons (lucide) as on the Foodics Cashier app, which Remix doesn't have (a chef's hat, two tags)
  const BTN: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number | string; "aria-hidden"?: boolean | "true" | "false" }>> = { Print: Printer, Kitchen: ChefHat, Hold: CirclePause, Retrieve: ArchiveArrowUp, Discount: BadgePercent, Charges: CircleDollarSign, Notes: StickyNote, Tags: Tags, Void: Ban, Return: Undo2 };
  const allowPct = can(S, cashier, "pos_disc_pct") || can(S, cashier, "pos_discount"), allowAmt = can(S, cashier, "pos_disc_amount") || can(S, cashier, "pos_discount");
  // Discount shows only when it can be used: the role allows it, a discount is set for this store and order type, and there are items (or one is already on)
  const canDisc = (allowPct || allowAmt) && (cart.length > 0 || !!disc);   // a custom % / amount is always there for a role that allows it, as on the Android POS
  const acts0: string[] = !live_eo ? (!cart.length ? [...(heldN ? ["Retrieve"] : []), "Discount", "Charges", "Notes", "Tags"]
      : [...(noTable ? [] : ["Print", "Kitchen"]), "Hold", ...(heldN ? ["Retrieve"] : []), "Discount", "Charges", "Notes", "Tags"])
    : ["active", "pending"].includes(st) ? ["Print", ...(unsent ? ["Kitchen"] : []), "Void", "Discount", "Charges", "Notes", "Tags"]
    : st === "closed" ? ["Print", ...(fullyBack(live_eo) ? [] : ["Return"]), "Tags"] : ["Print", "Tags"];
  // every top button always shows, in the same place; the ones that can't be used now are greyed out. Void and Return share a place (Return on a done order)
  const vr = st === "closed" ? "Return" : "Void";
  const MAIN = ["Print", "Kitchen", "Hold", "Retrieve", vr, "Discount", "Charges", "Notes", "Tags"];
  // a picked cart line (after the Foodics Cashier app): the top buttons become the line's own (Edit, Void, Discount, Notes, Delete, −, +)
  // and the TOTAL button a big DONE that puts them back
  const pickedL = lineBar != null && !ro && !preview ? cart[lineBar] : undefined;
  const LINE_BTNS = (() => { if (!pickedL) return []; const i = lineBar!, l = pickedL, sentL = !!l.saved && l.qty <= (l.saved || 0), p = S.products.find(z => z.id === l.productId), md = p ? modData(x, p) : null, intQ = Number.isInteger(+l.qty);
    const off = () => setLineBar(null);
    return [
      { k: "Edit", on: !l.saved && !!p && (isCombo(p) || !!(md && md.links.length)), go: async () => { closePop(); setLineOn(i); try { await (isCombo(p) ? editCombo(i, p) : editMods(i, p, md!)); } finally { setLineOn(null); } } },
      { k: "Void", on: !!l.saved, go: () => { off(); void action("Void"); } },
      { k: "Discount", on: canDisc, go: () => { setDlg(null); setVrSel([]); setDiscLines([i]); setPop("Discount"); } },
      { k: "Notes", on: !l.saved, go: async () => { closePop(); setLineOn(i); try { await lineExtras(i); } finally { setLineOn(null); } } },
      { k: "Delete", on: !sentL, go: () => { off(); dropLine(l.uid); } },
      { k: "Seat", on: otype === "dinein", go: () => { void seatFor(i); } },
      { k: "Hold", on: !sentL, go: () => { void holdFor(i); } },
      { k: "−", big: true, on: intQ && (l.qty > 1 || !sentL), go: () => { if (l.qty <= 1 && !l.saved) off(); void qty(i, -1); } },
      { k: "+", big: true, on: intQ && !l.giftCard, go: () => qty(i, 1) },
    ]; })();
  const actOn = (a: string) => acts0.includes(a) && (a !== "Discount" || canDisc) && (a !== "Charges" || cart.length > 0) && (a !== "Notes" || cart.length > 0);   // charges and notes need items in the cart
  const pdN = pendingCount(S, device!.branchId);
  // a new order waiting: a banner drops in at the top (tap opens Pickup & Delivery, swipe up dismisses)
  const pdPrev = useRef(pdN);
  useEffect(() => { if (pdN > pdPrev.current) banner(pdN === 1 ? "New order waiting" : pdN + " orders waiting", () => pdBoardRef.current()); pdPrev.current = pdN; }, [pdN]);
  // the connection: said over the bottom bar when it changes
  const onPrev = useRef(online);
  useEffect(() => { if (online !== onPrev.current) bar(online ? "Back online" : "Offline: orders are kept on this tablet"); onPrev.current = online; }, [online]);
  const sym = String(S.settings.find(z => z.id === "company")?.currencySymbol || "$");
  const c = live_eo ? { name: live_eo.customerName, phone: live_eo.phone, addr: live_eo.address } : { name: cust.name, phone: cust.phone, addr: otype === "delivery" ? addrJoin(cust.addr) : "" };
  const STL: Record<string, [string, "success" | "error" | "warning" | "default"]> = { active: ["Active", "default"], closed: ["Done", "success"], void: ["Void", "error"], returned: ["Returned", "error"], refund: ["Returned", "error"], declined: ["Declined", "error"], merged: ["Merged", "warning"], pending: ["Waiting for you", "warning"] };
  const tg = (tags ?? (live_eo ? tagDoc(S).on?.order?.[live_eo.id] : null) ?? []).map((id: string) => orderTags(S).find(z => z.id === id)?.name).filter(Boolean) as string[];

  // one cart line (Register's cart: grouped by course on a dine-in order)
  const row = (l: Line, i: number) => { const sent = !!l.saved && l.qty <= (l.saved || 0);
            const gone = st === "void";   // only voided items are struck out (they leave the check); returned ones stay as they were (the return is its own check)
            const tag = live_eo ? (st === "void" ? ["Void", "text-red-600"] : st === "returned" || st === "refund" ? ["Returned", "text-red-600"] : sent && ["active", "pending"].includes(st) ? ["Sent", "text-emerald-600"] : null) : null;
            const left = l.qty - (l.saved || 0);
            // an unsent line: − n + beside the price, as in the Call Center (the bin at 1); otherwise "n×" before the name
            const step = false;   // − / + are in the top bar once the line is picked (as Foodics), not on the line
            // swipe an unsent line left to delete it; − stops at 1
            return <SwipeRow key={l.uid || i} enabled={!ro && !sent && !preview} onDelete={() => dropLine(l.uid)} onPlus={() => qty(i, 1)} onTap={() => preview ? undefined : pop === "VR" ? pickVr(i) : tapLine(i)} menu={false} onMenu={() => {}} actions={undefined} className={cx("flex min-h-[64px] flex-wrap items-center gap-x-3 gap-y-1 border-b border-s-4 border-b-gray-100 py-2.5 pe-4 ps-3 dark:border-b-gray-900",
                /* a red mark down the side of an item not sent to the kitchen yet (as Foodics) */ !sent && !ro && !preview ? "border-s-red-500" : "border-s-transparent",
                /* the selected item: light blue with a blue outline, as a picked tile */ lineOn === i || lineBar === i || (pop === "Discount" && discLines.includes(i)) || (pop === "VR" && vrSel[i]) ? "bg-blue-50 ring-2 ring-inset ring-blue-500 dark:bg-blue-500/10" : "bg-white dark:bg-[#090E1A]")}>
              {/* the quantity before the item (3×); tap the item to change it */}
              {step ? null : <span className={cx("shrink-0 text-base tabular-nums", gone ? "text-gray-500 dark:text-gray-400 line-through" : "text-gray-700 dark:text-gray-300")}>{l.qty} x</span>}
              <Button type="button" variant="ghost" aria-label={l.name} className="block min-w-0 flex-1 h-auto whitespace-normal rounded-none border-0 p-0 text-left text-[length:inherit] font-normal text-inherit shadow-none transition-none hover:bg-transparent dark:text-inherit dark:hover:bg-transparent">
                <span className="line-clamp-2 text-base font-normal text-gray-900 dark:text-gray-50"><span className={gone ? "text-gray-500 dark:text-gray-400 line-through" : ""}>{l.name}</span>{tag ? <Tag t={tag} /> : null}</span>
                {otype === "dinein" && (l.seat || cart.some(z => z.seat)) ? <span className="mt-0.5 block"><span className="rounded bg-gray-200 px-1.5 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300">{l.seat ? "Seat " + l.seat : "Table"}</span></span> : null}
                {l.holdUntil && +new Date(l.holdUntil) > Date.now() ? <span className="mt-0.5 block"><span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-400">On hold until {new Date(l.holdUntil).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span></span> : null}
                {/* the modifiers one under the other, each with its price on the right */}
                {(l.options || []).length ? optRows(l.options!).map((o, k) => <span key={k} className="flex gap-2 ps-3 text-xs text-gray-500 dark:text-gray-400"><span className="flex-1 truncate">{"+ " + (o.n > 1 ? o.n + " x " : "") + o.name}</span>{o.price ? <span>+{money(S, o.price)}</span> : null}</span>)
                  : l.mods && !l.note ? <span className="block ps-3 text-xs text-gray-500 dark:text-gray-400">{l.mods}</span> : null}
                {/* the item's note is the last line under the item */}
                {l.note ? <span className="block text-xs italic text-gray-500 dark:text-gray-400">Note: {l.note}</span> : null}
              </Button>
              {step ? <div className="flex shrink-0 items-center gap-2" onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
                <Button type="button" variant="secondary" aria-label={l.qty <= 1 ? "Remove " + l.name : "One less"} onClick={() => qty(i, l.qty <= 1 ? -left : -1)} className={cx(STEP_BTN, l.qty <= 1 && "bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-500 hover:dark:bg-red-500/20")}>{l.qty <= 1 ? <RiDeleteBinLine className="size-6" aria-hidden="true" /> : <RiSubtractLine className="size-6" aria-hidden="true" />}</Button>
                <span className="min-w-10 text-center text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{l.qty}</span>
                <Button type="button" variant="secondary" aria-label="One more" onClick={() => qty(i, 1)} className={STEP_BTN}><RiAddLine className="size-6" aria-hidden="true" /></Button></div> : null}
              <span className={cx("w-20 text-right text-base font-normal tabular-nums",  gone ? "text-gray-500 dark:text-gray-400 line-through" : "text-gray-900 dark:text-gray-50")}>{money(S, +(l.disc || 0) && !gone ? (+l.price || 0) * (+l.qty || 0) : lineNet(l))}</span>
              {/* the item's discounts, each on its own line across the row (name left, amount right), then the item's total */}
              {(() => { const f = (+l.price || 0) * (+l.qty || 0);
                const rows = l.discs?.length ? l.discs.map(d => [d.name + (d.pct || d.rate ? ` (${d.pct || d.rate}%)` : ""), d.pct ? f * d.pct / 100 : +(d.amt || 0)] as [string, number]) : l.disc ? [["Discount" + (l.discPct ? ` (${l.discPct}%)` : ""), +(l.disc || 0)] as [string, number]] : [];
                if (!rows.length || gone) return null;
                return <div className="basis-full space-y-0.5 ps-1">{rows.map(([n, a], k) => <div key={k} className="flex justify-between gap-2 text-xs text-emerald-600"><span className="truncate">{n}</span><span className="shrink-0 tabular-nums">−{money(S, a)}</span></div>)}
                  <div className="flex justify-between gap-2 text-sm font-semibold text-gray-900 dark:text-gray-50"><span>Total</span><span className="tabular-nums">{money(S, lineNet(l))}</span></div></div>; })()}
            </SwipeRow>;
  };
  // timed holds: every 20 seconds, the items of this tablet's open orders whose hold time has come print in the kitchen and lose the hold
  useEffect(() => { const t0 = setInterval(() => { const now = Date.now();
    for (const o of S.orders) { if (o.deviceId !== device!.id || o.status !== "active" || o.deleted) continue;
      const due = (o.items || []).filter((i: any) => i.holdUntil && +new Date(i.holdUntil) <= now); if (!due.length) continue;
      write("orders", o.id, { items: (o.items || []).map((i: any) => (i.holdUntil && +new Date(i.holdUntil) <= now ? (({ holdUntil: _h, ...z }) => z)(i) : i)), updatedAt: new Date().toISOString() });
      const its = due.filter((i: any) => !i.held).map(({ holdUntil: _h, ...i }: any) => i);
      if (its.length) void printJob(device!, "kitchen", pr => { const l = its.filter((i: any) => printerHas(S, pr, i)); return l.length ? kitchenText({ ...o, items: l }, S, branch?.brandId) : null; }); }
  }, 20000); return () => clearInterval(t0); }, [S, device, branch, write]);
  fnRef.current = fnPage;
  return (
    <AreaCtx.Provider value={area}>
    <div className="flex h-full bg-gray-100 dark:bg-gray-950" onPointerDownCapture={() => { lastTouch.current = Date.now(); }}>
      {/* ---------- cart: the full height on the left ---------- */}
      <aside className="relative z-[1] h-full py-2 ps-2" style={{ width: CART_W }}>{/* the cart floats on the grey floor as a white panel */}
        <div className="relative flex h-full flex-col overflow-hidden rounded-lg bg-white shadow-sm dark:bg-[#090E1A] dark:ring-1 dark:ring-gray-900">
        {/* the head (after the Foodics Cashier app): row 1 the order number (the check and channel beside it) and the status;
            row 2 the order type (and the table) and the customer: ADD CUSTOMER, or their name */}
        <div className="shrink-0 border-b border-gray-200 px-4 pb-1 pt-2 dark:border-gray-800">
          <div className="flex h-8 items-center gap-2">
            {(() => { const ho = live_eo || (preview ? pvO : null), so = live_eo || (preview && pvO) || { channel: "pos", source: cust.source };
              return <p className="flex min-w-0 flex-1 items-baseline gap-2 truncate">
                <span className="text-base font-bold tabular-nums text-gray-900 dark:text-gray-50">{ho ? `${ho.ref || "—"} (${ho.status === "declined" || !ho.no ? "-" : ho.no})` : "New order"}</span>
                <span className="truncate text-xs text-gray-500 dark:text-gray-400">{[ho?.invoiceNo ? "Check " + String(ho.invoiceNo).padStart(6, "0") : "", chName(so), srcName(so)].filter(Boolean).join(" · ")}</span></p>; })()}
            {!online || pending ? <Badge variant="warning">{!online ? (pending ? `Offline · ${pending}` : "Offline") : `Syncing ${pending}`}</Badge> : null}
            {/* writes the server refused: kept on the tablet and still shown; Retry sends them again */}
            {failed ? <Button type="button" variant="ghost" onClick={() => { retry(); note("Sending again…"); }} className="shrink-0 p-0 hover:bg-transparent hover:dark:bg-transparent"><Badge variant="error">{failed} not synced · Retry</Badge></Button> : null}
            {(() => { const s0 = live_eo ? extraSt(live_eo) || dlvSt(live_eo)?.[0] || STL[st]?.[0] : preview && pvO ? "Past order" : "New";
              return s0 ? <span className={cx("flex shrink-0 items-center gap-2 text-sm font-bold uppercase tracking-wide", live_eo ? "text-gray-900 dark:text-gray-50" : "text-gray-500 dark:text-gray-400")}>
                {live_eo ? <span className={cx("size-2 shrink-0 rounded-full ring-[3px]", stCol(s0))} /> : null}{s0}</span> : null; })()}
          </div>
          <div className="flex h-10 min-w-0 flex-nowrap items-center gap-1.5">
            {/* the order type: a dropdown on a new order (Pickup / Delivery open the customer window) */}
            {!live_eo && types.length > 1 ? <>
              <Button ref={typeBtn} type="button" variant="ghost" onClick={() => setTypeOpen(v => !v)} aria-expanded={typeOpen} className="-ms-2 h-9 shrink-0 gap-1.5 px-2 text-sm font-bold uppercase tracking-wide">
                {(() => { const TI = typeIcon(otype); return <TI className="size-5 text-blue-600 dark:text-blue-500" aria-hidden="true" />; })()}{TYPE_LBL[otype] || otype}<RiArrowDownSLine className="size-5 text-gray-500 dark:text-gray-400" aria-hidden="true" /></Button>
              {/* under the selection, with its arrow (the same menu as Discount and Notes) */}
              {typeOpen ? <DropMenu at={typeBtn.current} width={240} dense onClose={() => setTypeOpen(false)} items={types.map(k => ({ label: TYPE_LBL[k], icon: typeIcon(k),
                value: k === otype ? <RiCheckLine className="size-5 text-blue-600 dark:text-blue-500" aria-hidden="true" /> : undefined,
                go: () => { setTypeOpen(false); if (k === otype) return; if (k === "dinein" && custWas.current === null) switchType("dinein"); else void askCust(k); } }))} /> : null}</>
                : <span className="shrink-0 whitespace-nowrap text-sm font-bold uppercase tracking-wide text-gray-900 dark:text-gray-50">{TYPE_LBL[otype] || otype}</span>}
            {/* the table: tap to change it, ✕ to take the order off the table */}
            {otype === "dinein" && table ? <span className="flex h-9 min-w-0 items-center rounded-md">
              <Button type="button" variant="ghost" disabled={!!live_eo} onClick={tablesPage} className="h-9 min-w-0 flex-col items-start rounded-e-none py-0 pe-1 ps-2 text-left text-base font-semibold leading-[18px] disabled:text-gray-900 dark:disabled:text-gray-50" aria-label="Change table"><span className="truncate">{/* the table, the guests under it */}{(() => { const m = live_eo ? [...new Set(S.orders.filter(z => z.mergedInto === live_eo.id).flatMap(z => String(z.table || "").split("+")).map(v => v.trim()).filter(v => v && !String(table).split("+").map(w => w.trim()).includes(v)))] : [];   // tables merged into this order: Table 1+2 (Merged)
                return m.length ? "Table " + [table, ...m].join("+") + " (Merged)" : tblLbl(table); })()}</span>{guests ? <span className="truncate text-xs font-normal leading-[14px] text-gray-500 dark:text-gray-400">{guests} {guests === 1 ? "guest" : "guests"}</span> : null}</Button>
              {!ro && !live_eo ? <Button type="button" variant="ghost" aria-label="Remove table" className="size-9 shrink-0 rounded-s-none p-0 text-red-600 hover:bg-red-50 dark:text-red-500 hover:dark:bg-red-500/10" onClick={() => { setTable(""); setGuests(0); }}><RiCloseLine className="size-5" aria-hidden="true" /></Button> : <span className="w-3" />}</span> : null}
            <span className="flex-1" />
            {/* the customer: tap to add or see them; ✕ takes them off (a pickup or delivery order becomes In Store) */}
            <Button type="button" variant="ghost" disabled={!!live_eo && !(c.name || c.phone)} onClick={() => (live_eo ? viewCust() : askCust(otype))}
              className="-me-2 h-9 min-w-0 shrink gap-1.5 px-2 text-sm font-bold uppercase tracking-wide text-blue-600 disabled:text-gray-400 dark:text-blue-500">
              <span className="truncate">{c.name || c.phone || "Add customer"}</span></Button>
            {(cust.name || cust.phone) && !live_eo ? <Button variant="ghost" aria-label="Remove customer" className="size-9 shrink-0 p-0" onClick={() => { setCust(CART0); if (otype !== "dinein") switchType("dinein"); }}><RiCloseLine className="size-5 text-red-600" aria-hidden="true" /></Button> : null}
          </div>
        </div>
        {/* the order's tags and notes, at the top of the cart under the customer */}
        {tg.length || notes.kitchen || notes.receipt ? <div className="space-y-1.5 border-b border-gray-100 px-4 py-2 dark:border-gray-900">
          {tg.length ? <div className="flex flex-wrap gap-1.5">{tg.map(n => <Badge key={n} className="gap-1"><RiPriceTag3Line className="size-3" aria-hidden="true" />{n}</Badge>)}</div> : null}
          {notes.kitchen ? <p className="flex gap-1.5 text-xs text-gray-700 dark:text-gray-300"><RiRestaurant2Line className="size-3.5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="line-clamp-2">{notes.kitchen}</span></p> : null}
          {notes.receipt ? <p className="flex gap-1.5 text-xs text-gray-700 dark:text-gray-300"><RiStickyNoteLine className="size-3.5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="line-clamp-2">{notes.receipt}</span></p> : null}
        </div> : null}
        {erPending(live_eo) ? <Callout className="mx-4 mt-2" variant="warning" title="The call center asked to change this order">
          {(() => { const sm = live_eo!.editRequest?.summary || {}; return sm.voidAll ? <p>{sm.cancel ? "Cancel the order" : "Void whole order"}{sm.reason ? ": " + sm.reason : ""}</p> : <>{(sm.added || []).map((i: any, k: number) => <p key={"a" + k}>+ {i.qty} × {i.name}</p>)}{(sm.voided || []).map((i: any, k: number) => <p key={"v" + k}>Void {i.qty} × {i.name}</p>)}{(sm.changes || []).map((c: string, k: number) => <p key={"c" + k}>{c}</p>)}</>; })()}
        </Callout> : null}
        <div data-cart className="peer min-h-0 flex-1 overflow-y-auto empty:hidden">
          {(() => { const dine = otype === "dinein", maxC = Math.max(course, ...cart.map(l => l.course || 1)), heads = dine && maxC > 1;
            const order = cart.map((_, i) => i).sort((a, b) => (cart[a].course || 1) - (cart[b].course || 1) || a - b);
            const head = (n: number) => <Button key={"c" + n} type="button" variant="ghost" disabled={ro || !!preview} onClick={() => setCourse(n)}
              className={cx("flex h-10 w-full justify-start rounded-none border-b border-gray-100 px-4 text-sm font-bold uppercase tracking-wide disabled:text-gray-500 dark:border-gray-900", cart.some(l => (l.course || 1) === n && l.held) && "pe-20", n === course ? "bg-gray-100 text-gray-900 dark:bg-gray-900 dark:text-gray-50" : "bg-gray-50 text-gray-500 dark:bg-gray-950 dark:text-gray-400")}>
              Course {n}{cart.some(l => (l.course || 1) === n && l.held) ? <Badge variant="warning" className="ms-2 normal-case tracking-normal">Held</Badge> : null}
              {n === course && !ro && !preview ? <span className="ms-auto text-xs font-medium normal-case tracking-normal text-blue-600 dark:text-blue-500">New items go here</span> : null}</Button>;
            // a held course: Fire beside its heading sends it to the kitchen
            const fireB = (n: number) => cart.some(l => (l.course || 1) === n && l.held) && !ro && !preview
              ? <Button key={"f" + n} type="button" onClick={() => { void fire(n); }} className="absolute end-3 top-1.5 h-7 px-3 text-xs font-bold uppercase tracking-wide">Fire</Button> : null;
            const out: React.ReactNode[] = []; let last = 0;
            const headF = (n: number) => <div key={"h" + n} className="relative">{head(n)}{fireB(n)}</div>;
            order.forEach(i => { const l = cart[i], c = l.course || 1; if (heads) while (last < c) { last++; out.push(headF(last)); } out.push(row(l, i)); });
            if (heads) while (last < maxC) { last++; out.push(headF(last)); }
            if (dine && !ro && !preview && cart.length) out.push(<Button key="addc" type="button" variant="ghost" onClick={() => { setCourse(maxC + (cart.some(l => (l.course || 1) === maxC) ? 1 : 0)); }}
              className="flex h-11 w-full justify-start rounded-none border-b border-gray-100 bg-gray-50 px-4 text-sm font-semibold text-gray-600 dark:border-gray-900 dark:bg-gray-950 dark:text-gray-400">Add Course</Button>);
            return out; })()}
          
          {/* items voided from this order: struck out under the others */}
          {live_eo && st !== "void" ? (live_eo.voidedItems || []).map((l: any, k: number) => <div key={"v" + k} className="flex min-h-[60px] items-center gap-3 border-b border-gray-100 bg-white px-4 py-2.5 dark:border-gray-900 dark:bg-gray-950">
            <span className="min-w-9 text-base font-semibold tabular-nums text-gray-500 dark:text-gray-400 line-through">{l.qty}×</span>
            <span className="min-w-0 flex-1 text-base font-medium"><span className="text-gray-500 dark:text-gray-400 line-through">{l.name}</span><Tag t={["Void", "text-red-600"]} /></span>
            <span className="w-20 text-right text-base font-semibold tabular-nums text-gray-500 dark:text-gray-400 line-through">{money(S, lineNet(l))}</span></div>) : null}
        </div>
        {/* an empty cart: a quiet placeholder (CSS only, shown while the list above has no rows) */}
        <div aria-hidden="true" className="hidden min-h-0 flex-1 items-center justify-center p-4 peer-empty:flex"><span className="flex size-full items-center justify-center rounded-lg border border-dashed border-gray-200 dark:border-gray-800"><span className="flex size-14 items-center justify-center rounded-full bg-gray-50 text-gray-500 dark:bg-gray-900 dark:text-gray-400"><RiShoppingBasket2Line className="size-7" /></span></span></div>
        <div className="space-y-1 border-t border-gray-200 px-4 py-2.5 text-sm text-gray-500 dark:text-gray-400 dark:border-gray-800">
          {t.discs ? t.discs.map((z, k) => <Sum key={"d" + k} l={z.name + (z.pct ? ` (${z.pct}%)` : "")} r={"−" + money(S, z.amount)} />) : t.disc ? <Sum l={t.promo ? t.promo.name : (() => { if (!disc) return "Discount"; const st = disc.setId ? dsAll(S).find(d => d.id === disc.setId) : null, isP = st ? st.type !== "fixed" : disc.type === "pct", v = st ? (st.open ? +(disc.setVal || 0) : +st.amount || 0) : +disc.value || 0;   // "Discount" and its % or amount
            return (st?.name || disc.name || "Discount") + (isP ? ` (${v}%)` : ""); })()} r={"−" + money(S, t.disc)} /> : null}
          {t.charges.map(ch => <Sum key={ch.id} l={ch.name} r={money(S, ch.amount)} />)}
          <Sum l="Subtotal" r={money(S, t.net)} />
          <Sum l="Taxes" r={money(S, t.tax)} />
          {t.rnd ? <Sum l="Rounding" r={money(S, t.rnd)} /> : null}
          {money2(S, t.total) ? <div data-noroll><Sum l="" r={"≈ " + money2(S, t.total)} /></div> : null}{/* the second currency doesn't roll: it shows the exact amount at once */}
        </div>
        <div className="flex gap-2.5 px-4 pb-4 pt-0.5">
          {pickedL ? <Button className="h-[60px] flex-1 rounded-lg text-lg font-bold uppercase tracking-wide" onClick={() => { closePop(); setLineBar(null); }}>Done</Button>
          : erPending(live_eo) ? <>
            <Button variant="destructive" className="h-[60px] flex-1 rounded-lg text-base" onClick={() => erDecide(false)}>Decline Changes</Button>
            <Button className="h-[60px] flex-[2] rounded-lg text-base" onClick={() => erDecide(true)}>Accept Changes</Button>
          </> : st === "pending" ? <>
            <Button variant="destructive" className="h-[60px] flex-1 rounded-lg text-base" onClick={decline}>Decline</Button>
            <Button className="h-[60px] flex-[2] rounded-lg text-base" onClick={accept}>Accept</Button>
          </> : ro ? <div className={cx("flex h-[60px] flex-1 items-center justify-between gap-3 rounded-md border px-4", st === "closed" ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-400" : st === "void" || st === "merged" ? "border-gray-200 bg-gray-100 text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300" : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-500/10 dark:text-red-400")}>
              <span className="truncate text-sm font-medium">{st === "closed" ? ["Paid", live_eo!.payment?.method || live_eo!.payment?.type].filter(Boolean).join(" · ") : st === "void" ? ["Voided", live_eo!.voidReason, live_eo!.handledBy ? "by " + live_eo!.handledBy : ""].filter(Boolean).join(" · ") : st === "merged" ? "Merged into " + (S.orders.find(y => y.id === live_eo!.mergedInto)?.ref || "another order") : [st === "declined" ? "Declined" : "Returned", live_eo!.voidReason].filter(Boolean).join(" · ")}</span>
              <span className={cx("text-lg font-semibold tabular-nums", (st === "void" || st === "declined" || st === "merged") && "line-through")}>{(st === "closed" || st === "void" || st === "declined" || st === "merged" ? "" : "−") + money(S, t.total)}</span></div>
          : preview ? <>
            <Button className="h-[60px] flex-1 justify-between rounded-lg px-6 text-lg" onClick={() => goRef.current?.()}><span>Reorder</span><span className="tabular-nums">{money(S, t.total)}</span></Button>
          </> : <>
            {/* Save: keeps the order open and starts a new one (an In Store order needs a table); Kitchen saves too but leaves the order in the cart */}
            {/* an open order with new items: only Save; a delivery is paid (TOTAL) once it's dispatched */}
            {(() => { const dirty = !!live_eo && (cart.some(l => l.qty > (l.saved || 0)) || edited()), payOk = dirty || !(live_eo && otype === "delivery" && !live_eo.dispatchedAt);
              return <>
                {live_eo ? (dirty ? <Button variant="secondary" className="h-[60px] flex-1 rounded-lg text-base" onClick={() => saveOrder()}>Save</Button>
                  : !payOk ? <>{/* a delivery not dispatched yet: pick its driver, then send it out */}
                    <Button variant="secondary" className="h-[60px] min-w-0 flex-1 truncate rounded-lg text-base" onClick={() => setDlg(<DriverPick x={x} o={live_eo} onDone={() => setDlg(null)} />)}>{live_eo.driverName ? "Driver: " + live_eo.driverName : "Assign Driver"}</Button>
                    <Button className="h-[60px] flex-1 rounded-lg text-base" onClick={() => { const now = new Date().toISOString(); write("orders", live_eo.id, { dispatchedAt: now, updatedAt: now }); }}>Dispatch</Button></> : null)
                  : !noTable ? <Button variant="secondary" className="h-[60px] flex-1 rounded-lg text-base" disabled={!cart.length} onClick={() => saveOrder()}>Save</Button> : null}
                {payOk ? <Button className="h-[60px] flex-[2] justify-between rounded-lg px-6 text-lg font-bold shadow-xs" disabled={!cart.length} onClick={pay}><span>TOTAL</span><span className="tabular-nums">{money(S, t.total)}</span></Button> : null}
              </>; })()}
          </>}
        </div>
        </div>
      </aside>

      {/* ---------- menu ---------- */}
      <main className="flex h-full min-w-0 flex-1 flex-col gap-3 px-4 pt-3">
        {/* the top buttons and, beside them, the category buttons; search opens in their place */}
        {/* the top buttons (after the Foodics Cashier app, in Tremor blue): solid squares across the menu, always in the same places,
            faded when they can't be used now */}
        <div className="grid grid-cols-9 gap-2">
          {/* only the buttons that can be used now are shown, filling from the left */}
          {pickedL ? LINE_BTNS.filter(b => b.on).map(b => <Button key={b.k} variant="primary" disabled={!b.on} onClick={e => { dropAt.current = e.currentTarget.getBoundingClientRect(); dropEl.current = e.currentTarget; const r: unknown = b.go(); if (r instanceof Promise) void r; }}
              className="aspect-square h-auto w-full rounded-lg p-1 text-xs font-bold uppercase leading-tight tracking-wide disabled:opacity-40">{b.big ? <span className="text-3xl font-normal leading-none">{b.k}</span> : b.k}</Button>)
          : MAIN.filter(a => actOn(a)).map(a => <Button key={a} variant="primary" className={cx("relative aspect-square h-auto w-full flex-col gap-1 rounded-lg p-0 text-sm font-bold disabled:opacity-40", pop === a && "ring-[3px] ring-blue-300 dark:ring-blue-700")} disabled={!actOn(a)} onClick={e => { dropAt.current = e.currentTarget.getBoundingClientRect(); dropEl.current = e.currentTarget; setDlg(null); setFromFn(false); void action(a); }}>
            {(() => { const BI = BTN[a]; return <BI aria-hidden="true" strokeWidth={1.5} className="size-9" />; })()}{a}
            {a === "Retrieve" && heldN ? <Badge variant="error" className="absolute -right-1.5 -top-1.5 min-w-6 justify-center tabular-nums">{heldN}</Badge> : null}</Button>)}
        </div>
        {/* search: a tap opens the keyboard under it; Close hides it */}
        <div ref={winTop} className="flex gap-2.5">
          <Input type="search" inputMode="none" value={q} onFocus={() => setKb(true)} onClick={() => setKb(true)} onChange={e => setQ(e.target.value)} placeholder="Search items" aria-label="Search items" className="flex-1" inputClassName="h-[52px] border-0 bg-white text-base shadow-xs dark:bg-gray-900" />
          {kb || q ? <Button variant="secondary" className="h-[52px] gap-1.5 rounded-md px-5 text-base" onClick={() => { setKb(false); setQ(""); }}><RiCloseLine className="size-5" aria-hidden="true" />Close</Button> : null}
        </div>
        {kb ? <Keyboard onKey={k => setQ(v => k === "\b" ? v.slice(0, -1) : k === "\n" ? v : v + k)} /> : null}
        <div ref={gridRef} className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto" style={{ touchAction: "pan-y" }}
          onPointerDown={e => { swipe.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={e => { const s0 = swipe.current; swipe.current = null; if (!s0 || q.trim() || !m.tops.length) return; const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
            if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;   // a sideways swipe: the next or previous category
            swiped.current = true; setTimeout(() => { swiped.current = false; }, 350);
            const i = m.tops.findIndex((c: any) => c.id === top), n = m.tops.length, j = i < 0 ? (dx < 0 ? 0 : n - 1) : (i + (dx < 0 ? 1 : -1) + n) % n; setCat(m.tops[j].id); gridRef.current?.scrollTo({ top: 0 }); }}
          onClickCapture={e => { if (swiped.current) { e.stopPropagation(); e.preventDefault(); } }}>
          {!m.tops.length ? <p className="p-5 text-gray-500 dark:text-gray-400">No POS menu at this store.</p> : null}
          {q.trim() && !items.length ? <p className="p-5 text-gray-500 dark:text-gray-400">No items match.</p> : null}
          <div className="grid" style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`, gap: TG, gridAutoRows: tileH }}>
            {tiles.map((it: any, k: number) => it.back
              ? <Button key="back" variant="secondary" className="h-full snap-start flex-col gap-1.5 rounded-lg text-base font-medium text-gray-700 active:bg-gray-50 dark:text-gray-300 dark:active:bg-gray-900" onClick={() => setCat(m.parentOf(top))}><RiArrowLeftSLine className="size-7" aria-hidden="true" />Back</Button>
              : it.sub ? <Tile key={it.sub.id} name={it.sub.name} img={it.sub.imageUrl} snap={k % (COLS * rows) < COLS} onClick={() => { setQ(""); setCat(it.sub.id); }} />
              : <Tile key={it.id + k} name={it.name} img={it.imageUrl} oos={prodOos(x, it)} snap={k % (COLS * rows) < COLS} sub={it.pricingMethod === "open" ? "Open price" : (kidsOf(x, it).length ? "From " : "") + money(S, tilePrice(x, it))} onClick={() => add(it)} />)}
          </div>
        </div>
        <Card asChild className="mb-2 box-border flex h-[60px] shrink-0 gap-1.5 overflow-hidden rounded-lg border-0 p-1 shadow-xs dark:ring-1 dark:ring-gray-900"><nav ref={navRef} data-bottom-bar>
          <NavB pre={closePop} icon={HomeMark} label="Home" at={r => { homeAt.current = r; }} onClick={fnPage} />
          <NavB pre={closePop} icon={Clock3} label="Orders" onClick={() => setDlg(<OrdersList x={x} area={area} onOpen={o => openFrom(o, true)} onClose={() => setDlg(null)} />)} />
          <NavB pre={closePop} icon={LayoutGrid} label="Tables" onClick={tablesPage} />
          <NavB pre={closePop} icon={RiRouteLine} label="Pickup & Delivery" onClick={pdBoard} n={pdN} />
          <NavB pre={closePop} icon={Plus} label="New" onClick={() => { setDlg(null); setFromFn(false); setKb(false); setCat(""); reset(); }} />{/* New: every page closes, back to the menu */}
        </nav></Card>
      </main>
      {pop === "Tags" ? <TagsPop S={S} init={tagInit} area={area} onDone={tagsDone} />
        : pop === "Retrieve" || pop === "Hold" ? <HeldPop held={held} cur={cur} label={heldLabel} area={area} onPick={retrieve} onDelete={delHeld} onClose={() => setPop(null)}
          {...(pop === "Hold" ? { onHold: (nm: string) => hold(nm), defName: table ? tblLbl(table) : cust.name || "" } : {})} />
        : pop === "VR" && live_eo ? <VoidReturnDialog x={x} o={live_eo} area={area} sel={vrSel} setSel={f => setVrSel(q => f(q))} onDone={msg => { setPop(null); setVrSel([]); if (msg) { done(msg); reset(); } }} />
        : pop === "Discount" && discStep === "menu" ? <DropMenu onClose={() => { setPop(null); setDiscLines([]); }} items={[
            ...(allowAmt ? [{ label: "Amount", go: () => setDiscStep("amt") }] : []),
            ...(allowPct ? [{ label: "Percent", go: () => setDiscStep("pct") }] : []),
            { label: "Predefined", more: true, go: () => setDiscStep("pre") },
            ...((discLines.length ? discLines.some(i => cart[i]?.disc || cart[i]?.discs?.length) : !!disc) ? [{ label: "Clear", red: true, go: () => {
              if (discLines.length) lineDone(discLines.map(i => ({ idx: i, disc: 0, discs: [] }))); else { setDisc(null); setPop(null); } } }] : [])]} />
        : pop === "Discount" && (discStep === "amt" || discStep === "pct") ? <NumberAsk title={discStep === "pct" ? "Enter discount percent" : "Enter discount amount"} money={discStep === "amt" ? cur : undefined}
            onDone={v => { if (v == null || v <= 0) { setPop(null); setDiscLines([]); return; } const pct = discStep === "pct", val = pct ? Math.min(100, v) : v;
              if (discLines.length) lineDone(discLines.filter(i => cart[i]).map(i => { const F = cart[i].price * cart[i].qty, d = +(pct ? F * val / 100 : Math.min(val, F)).toFixed(3);
                return { idx: i, disc: d, discs: [pct ? { name: "Discount", pct: val } : { name: "Discount", amt: d }] }; }));
              else { setDisc({ type: pct ? "pct" : "amt", value: val, name: "Discount" }); setPop(null); } }} />
        : pop === "Discount" ? <DiscountPop x={x} cart={cart} cur={cur} sym={sym} allowPct={allowPct} allowAmt={allowAmt} init={disc} area={area} coupon={couponCheck} phone={live_eo?.phone || cust.phone}
          lines={discLines.filter(i => cart[i] && !cart[i].giftCard).map(i => ({ idx: i, name: cart[i].name, qty: cart[i].qty, price: cart[i].price, disc: cart[i].disc, discPct: cart[i].discPct, discs: cart[i].discs }))}
          onLineDone={lineDone}
          onDone={d => { setPop(null); setDiscLines([]); if (d !== undefined) setDisc(d); }} />
        : pop === "Charges" ? <ChargesPop x={x} cur={cur} picked={picked} open={openCh} area={area} onDone={r => { setPop(null); if (r) { setPicked(r.picked); setOpenCh(r.open); } }} />
        : pop === "Notes" ? <NotesPop init={notes} area={area} onDone={r => { setPop(null); if (r) setNotes(r); }} /> : null}
      <FnBack.Provider value={fromFn ? fnPage : null}>{dlg}</FnBack.Provider>
    </div>
    </AreaCtx.Provider>
  );
}

const Sum = ({ l, r }: { l: string; r: string }) => <div className="flex justify-between"><span>{l}</span><span className="tabular-nums">{r}</span></div>;
// a button of the bottom bar: the icon over its label, 68px high
// a bottom bar button (after the Foodics Cashier app): the icon in Tremor blue, the label in small bold capitals
const NavB = ({ icon: Ic, label, onClick, n, pre, at }: { at?: (r: HTMLElement) => void; icon: React.ComponentType<{ className?: string; strokeWidth?: number | string; "aria-hidden"?: boolean | "true" | "false" }>; label: string; onClick: () => void; n?: number; pre?: () => void }) => (
  <Button type="button" variant="ghost" onClick={e => { at?.(e.currentTarget); pre?.(); onClick(); }} className="relative h-full flex-auto gap-2.5 px-2 text-sm font-bold uppercase tracking-wide text-gray-800 dark:text-gray-200">
    <Ic className="size-6 shrink-0 text-blue-600 dark:text-blue-500" strokeWidth={2.25} aria-hidden="true" />{label}
    {n ? <Badge variant="error" className="absolute right-3 top-1.5 min-w-6 justify-center tabular-nums">{n}</Badge> : null}</Button>);
// Home: a bold blue "S" for skwyd, where the Foodics Cashier app puts its own mark
const HomeMark = ({ className }: { className?: string }) => <span aria-hidden="true" className={cx("flex items-center justify-center text-[26px] font-bold leading-none text-blue-600 dark:text-blue-500", className)}>S</span>;

// a menu tile: a Tremor card with the photo across its top (cropped to fit), the name on up to 3 lines and the price in blue;
// without a photo: a small tinted initial, the name larger and the price under it (same size, so the grid and motion stay put)
// preview of the tile options (removed once one is chosen)
const TOPT = (() => { try { return localStorage.getItem("tileopt") || "a"; } catch { return "a"; } })();
function Tile({ name, img, sub, oos, snap, onClick }: { name: string; img?: string; sub?: string; oos?: boolean; snap?: boolean; onClick: () => void }) {
  // a white square card: the photo on top, the name and the price (Tremor blue) under it; without a photo, the name in the middle
  const price = sub ? <span className={cx("truncate text-sm font-semibold tabular-nums", oos ? "text-red-600 dark:text-red-500" : "text-blue-600 dark:text-blue-500")}>{oos ? "Out of stock" : sub}</span> : null;
  return (
    <Card asChild className={cx("flex h-full flex-col overflow-hidden rounded-lg p-0 text-left active:bg-gray-50 disabled:opacity-50 dark:border-gray-800 dark:active:bg-gray-900", snap && "snap-start")}><button type="button" disabled={oos} onClick={onClick} aria-label={name + (sub ? ", " + sub : "")}>
      {img && TOPT === "b" ? <span className="relative flex min-h-0 w-full flex-1 flex-col justify-end">
        <img src={img} alt="" className="absolute inset-0 size-full object-cover" />
        <span className="relative flex flex-col gap-0.5 bg-white/90 px-2.5 pb-2 pt-1.5 dark:bg-gray-950/90"><span className="line-clamp-2 min-h-10 text-sm font-medium leading-5 text-gray-900 dark:text-gray-50">{name}</span>{price}</span>
      </span> : img ? <>
        <span className={cx("flex min-h-0 w-full flex-1 items-center justify-center bg-white dark:bg-gray-900", TOPT === "c" && "p-2")}><img src={img} alt="" className={cx("size-full", TOPT === "c" ? "object-contain" : "object-cover")} /></span>
        <span className="flex shrink-0 flex-col gap-0.5 px-2.5 pb-2 pt-1">
          <span className="line-clamp-2 min-h-10 text-sm font-medium leading-5 text-gray-900 dark:text-gray-50">{name}</span>{price}</span>
      </> : <span className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-1 p-2.5 text-center">
        <span className="line-clamp-3 text-sm font-medium leading-5 text-gray-900 dark:text-gray-50">{name}</span>{price}
      </span>}
    </button></Card>);
}
// a line's options, the same ones counted together: [{ name, n, price }]
const optRows = (opts: { name: string; price?: number }[]) => { const r: { name: string; n: number; price: number }[] = [];
  opts.forEach(o => { const z = r.find(y => y.name === o.name); if (z) { z.n++; z.price += +(o.price || 0); } else r.push({ name: o.name, n: 1, price: +(o.price || 0) }); }); return r; };

// the red or green label after an item's name (Void, Returned, Sent)
const Tag = ({ t }: { t: string[] | null }) => t ? <span className={cx("ms-2 rounded-md px-1.5 py-0.5 text-xs font-semibold no-underline", t[1], t[1].includes("red") ? "bg-red-50 dark:bg-red-500/10" : "bg-emerald-50 dark:bg-emerald-500/10")}>{t[0]}</span> : null;

// Seat: the whole table or one seat; Add Seat adds the next number (a box in the middle, as Foodics)
function SeatPick({ n, cur, onDone }: { n: number; cur: number; onDone: (v: number | null) => void }) {
  const [count, setCount] = useState(Math.max(n, cur, 1));
  const area = useContext(AreaCtx);
  return <Panel area={area!} box={520} title="Assign Seat" onClose={() => onDone(null)} action={<Button onClick={() => setCount(c => c + 1)}>Add Seat</Button>}>
    <div className="grid grid-cols-4 gap-3">
      {[0, ...Array.from({ length: count }, (_, k) => k + 1)].map(v => <Button key={v} variant={v === cur ? "primary" : "secondary"} onClick={() => onDone(v)} className="h-16 rounded-lg text-base font-semibold">{v ? "Seat " + v : "Table"}</Button>)}
    </div></Panel>;
}

// Home (as Foodics): a menu above the Home button, one row per function (icon in blue, Sign Out in red); the store, device and user on top
function HomeMenu({ groups, onClose, at }: { title: string; who: [string, string][]; groups: { title: string; items: { icon: any; label: string; onClick: () => void; bad?: boolean }[] }[]; onClose: () => void; area?: unknown; at: HTMLElement | null }) {
  return <DropMenu side="top" width={340} dense at={at} onClose={onClose}
    items={groups.flatMap(g => g.items).map(it => ({ label: it.label, icon: it.icon, red: !!it.bad, go: it.onClick }))} />;
}
