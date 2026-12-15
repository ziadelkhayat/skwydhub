// The sale screen, laid out like the current POS (cart on the left, menu on the right, 5×4 square tiles,
// search above the menu, square action buttons, bottom navigation with names) in the TailAdmin look.
// The action buttons and the bottom bar are the current POS's: Print, Kitchen, Void, Hold, Retrieve, Discount, Charges, Tags, Notes;
// Functions, Orders, Tables, Pickup & Delivery, New.
import { cloneElement, isValidElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, View, type TextStyle } from "react-native";
import { useScreen } from "../lib/screen";
import { giftTypes, can, comboGroups, comboOk, isCombo, DEC, rnd, orderDisc, pinsOn, chg2, CUR2, fullyBack, num2, type Disc, addrJoin, addrParts, retLeft, custMissing, posSources, type Cust, allowedTypes, newId, openShift, orderFields, saleBlock, kidsOf, lineKey, lineNet, menu, modData, modLabel, money, money2, prodOos, prodPrice, tilePrice, totals, type Ctx, type Line, type OType, lineDiscs, dsAll, dsHere } from "../lib/pos";
import { ComboPicker, LineExtras, ModPicker, NumberAsk, Sheet, VariantPicker, type ComboPicked, type LineEdit, type Picked } from "./Pickers";
import { ChangeShown, PayDialog, type Paid } from "./Pay";
import { TillDialog } from "./Till";
import { EndDayDialog, endDayBlock } from "./EndDay";
import { SwipeRow } from "./SwipeRow";
import { VoidReturnDialog } from "./VoidReturn";
import { TablesDialog, tblLbl } from "./Tables";
import { DriverPick, DriversDialog } from "./Drivers";
import { SplitDialog } from "./Split";
import { TagsPop, orderTags, tagDoc } from "./Tags";
import { PrintersDialog } from "./Printers";
import { ReportsDialog } from "./Reports";
import { ordRef } from "./Orders";
import { CustomerDialog } from "./Customer";
import { appSet, kitchenText, printJob, printerHas, receiptText } from "../lib/print";
import { Bubble, note, notify, touched } from "./Bubble";
import { extraSt, OrdersList, PDBoard } from "./Boards";
import { GiftSell, ReasonAsk, type Held } from "./Extras";
import type { Row } from "../lib/db";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useStore } from "../lib/store";
import { C, R, getTheme, isDark, setTheme, themeVersion, type PosTheme } from "../lib/theme";
import { DuoIcon, Icon } from "./Icon";
import { ChargesPop, DiscountPop, HeldPop, NotesPop, Popover, ItemDiscWin, FREE, forItems, type CouponCheck, type LineDiscRes } from "./Pops";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { onAlertOpen, pendingCount, setSound, takeOrderNo, useSound } from "./Alert";
import { Btn, Callout, Card, Count, Divider, IconBtn, Input, MenuItem, Pill, Radio, Stepper, T, menuSurface, tileSurface } from "./kit";

const TYPE_LBL: Record<OType, string> = { dinein: "In Store", takeaway: "Pickup", delivery: "Delivery" };
const GAP = 12, PADX = 16, TG = 10, AG = 8;   // CART_W: the cart card is 360 wide, like the call center's   // TG: the gap between menu tiles (5 across, 4 down)

// Functions → Theme: a page with Light, Dark and System (the tablet's own setting), as the web POS's Home → Theme; a pick applies at once
const THEME_LBL: Record<PosTheme, string> = { light: "Light", dark: "Dark", system: "System" };
const THEME_ICON: Record<PosTheme, string> = { light: "sun", dark: "moon", system: "device" };
function ThemeDialog({ onClose }: { onClose: () => void }) {
  const cur = getTheme();
  return <Sheet title="Theme" width={640} onClose={onClose}>
    <View style={{ flexDirection: "row", gap: 10 }}>{(["light", "dark", "system"] as PosTheme[]).map(k => { const on = k === cur;
      return <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={THEME_LBL[k]} onPress={() => setTheme(k)}
        style={({ pressed }) => [tileSurface(pressed, on), { flex: 1, height: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 }]}>
        <Radio on={on} size={18} />
        <Icon name={THEME_ICON[k]} size={24} color={C.brand} /><T w="s" size={16}>{THEME_LBL[k]}</T>
      </Pressable>; })}</View>
  </Sheet>;
}
export function Register() {
  const { S, device, branch, online, cashier, setCashier, write, pending, failed, retry, reload, sb } = useStore();
  const { width: W, height: H } = useScreen();
  const types = allowedTypes(S, device!.branchId);
  const [otype, setOtype] = useState<OType>(types[0] || "dinein");
  const [cart, setCart] = useState<Line[]>([]), [table, setTable] = useState(""), [eo, setEo] = useState<Row | null>(null), [cust, setCust] = useState<Cust>({ name: "", phone: "", source: "", addr: {} });   // eo: the order opened from Orders
  const [cat, setCat] = useState(""), [q, setQ] = useState(""), [more, setMore] = useState(false);
  const [disc, setDisc] = useState<Disc>(null), [picked, setPicked] = useState<string[]>([]), [openCh, setOpenCh] = useState<Record<string, number>>({}), [notes, setNotes] = useState({ receipt: "", kitchen: "" }), [tags, setTags] = useState<string[] | null>(null), [guests, setGuests] = useState(0);
  const x: Ctx = { S, device: device!, branch, otype };
  const live_eo = eo ? S.orders.find(o => o.id === eo.id) || eo : null, ro = !!live_eo && !["active", "pending"].includes(live_eo.status);
  const m = useMemo(() => menu(x), [S, otype, device]);
  const top = cat && m.cats.some(c => c.id === cat) ? cat : "";   // "" = the category tiles; a tile opens its items, Back goes up
  const t = totals(x, cart, disc, picked, openCh, live_eo && otype === "delivery" ? +live_eo.deliveryFee || 0 : 0);   // a web or call-center delivery keeps its delivery fee

  // the cart takes a third of the screen; the menu the rest. The 8 top buttons are squares filling the menu's width
  const insTop = useSafeAreaInsets().top, CART_W = Math.round(W * 0.33), menuW = W - CART_W, ab = Math.floor((menuW - PADX * 2 - AG * 7) / 8);
  const modArea = { left: CART_W, top: insTop, width: menuW, cover: CART_W };   // the modifier options open in the menu's place (option W)
  const panelArea = { left: CART_W, top: insTop };   // windows in the menu's place with the cart in view (customer, void / return), as the web POS
  const [grid, setGrid] = useState({ w: 0, h: 0 }), fit = fitTiles(grid.w, grid.h);
  const [pop, setPop0] = useState<null | { k: string; ax: number }>(null), [page, setPage] = useState(0);
  // Void / Return (as the web POS): a window in the menu's place; a tap on a cart item picks it (all of it) or takes it off; none picked = the whole check
  const [vr, setVr] = useState(false), [vrSel, setVrSel] = useState<number[]>([]);
  const setPop = (v: null | { k: string; ax: number }) => { setPop0(v); if (v) { setVr(false); setVrSel([]); } };   // another top window replaces Void / Return
  const closePop = () => { setPop0(null); setVr(false); setVrSel([]); };
  // messages: a bubble pointing at the button just pressed (Bubble.tsx)
  const say = (s: string) => notify(s);
  const done = (s?: string) => { if (s) note(s); };   // what was done, confirmed in green (as the web POS); problems in say()

  // a window over the sale (variant, modifiers, open price) that answers once
  const [dlg, setDlg] = useState<ReactNode>(null);
  // the open window is kept as an element, which React would not draw again by itself: after a theme change it is drawn again in the new colours (not remounted)
  const tv = themeVersion(), dlgShown = useMemo(() => (tv && isValidElement(dlg) ? cloneElement(dlg) : dlg), [dlg, tv]);
  const ask = <V,>(make: (done: (v: V) => void) => ReactNode) => new Promise<V>(res => setDlg(make(v => { setDlg(null); res(v); })));
  const cur = (n: number) => money(S, n);

  // as in pos.html addProduct: variant first, then open price, then modifiers and the item note; the same item again joins its line
  const add = async (p: any): Promise<void> => {
    if (preview) unpreview();   // a past order shown in the cart: adding an item clears it and starts the new order
    if (ro) reset();   // a done order shown in the cart: adding an item clears it and starts a new order
    else if (live_eo?.status === "pending") return say("Accept the order first");
    if (prodOos(x, p)) return say(p.name + " is out of stock");
    if (isCombo(p)) { const l = await comboLine(p); if (l) setCart(c => [...c, l]); return; }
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
    if (md.links.length) { r = await ask<Picked | null>(done => <ModPicker name={p.name} basePrice={price} data={md} money={cur} area={modArea} onDone={done} />); if (!r) return; }
    const pk = r;
    setCart(c => {
      // the same item (same options, same price) joins its line; a line with a note or a discount, or already sent, stays as it is
      const k = lineKey(p.id, pk.options), i = pk.note ? -1 : c.findIndex(l => !l.note && !l.saved && !(+(l.disc || 0) > 0) && !l.discPct && !(l.discs || []).length && lineKey(l.productId, l.options) === k && l.price === pk.unitPrice);
      if (i >= 0) return c.map((l, j) => (j === i ? reDisc({ ...l, qty: l.qty + (pk.qty || 1) }) : l));
      return [...c, { productId: p.id, name: p.name, price: pk.unitPrice, qty: pk.qty || 1, ...(pk.options.length ? { options: pk.options } : {}), ...(pk.note ? { note: pk.note } : {}), ...(pk.options.length || pk.note ? { mods: modLabel(pk.mods, pk.note) } : {}) }];
    });
  };
  // Functions → Sell Gift Card: the card goes into the cart as its own line (no tax, one card per code); it is issued when the sale is paid
  const sellGift = async () => {
    if (preview) unpreview(); if (ro) reset(); else if (live_eo) return say("Sell a gift card in a new order");
    const r = await ask<{ type: any; code: string; amount: number } | null>(done => <GiftSell types={giftTypes(S)} money={cur} onDone={done} check={async c => {
      if (cart.some(l => l.giftCard?.code === c)) return "This code is already in the order.";
      if (!sb) return "Selling a gift card needs a connection.";
      const { data, error } = await sb.rpc("skwyd_gift_info", { p_code: c }); if (error) return "Couldn't check the code. Check the connection.";
      return data?.found ? "This gift card code is already used." : null; }} />);
    if (r) setCart(c => [...c, { productId: "gift:" + r.type.id, name: r.type.name + " · " + r.code, price: r.amount, qty: 1, giftCard: { id: r.type.id, code: r.code } }]);
  };
  // a combo (Catalog → Combos): its choices, then the modifiers of each item picked that has them; each pick is kept on the line as an
  // option (id cmb:…, its item, the extra and the item's own options' price), so the cart, kitchen and receipt show them as options,
  // and the server takes each item picked off stock. was: the combo line being changed (its picks start picked)
  const comboLine = async (p: any, was?: Line): Promise<Line | null> => {
    const gs = comboGroups(x, p); if (!comboOk(gs)) { say(p.name + (gs.length ? " can't be sold now: a choice is out of stock" : " has no choices yet (Catalog → Combos)")); return null; }
    const base = prodPrice(x, p), dec = DEC(S), more = gs.some(g => g.items.some(i => { const q = S.products.find(y => y.id === i.productId); return !!q && modData(x, q).links.length > 0; }));
    const r = await ask<ComboPicked | null>(done => <ComboPicker name={p.name} basePrice={base} groups={gs} money={cur} area={modArea} more={more} onDone={done}
      edit={was ? { picks: (was.options || []).filter((o: any) => String(o.id).startsWith("cmb:")).map((o: any) => ({ groupId: String(o.id).split(":")[1], productId: o.productId })), note: was.note, qty: was.qty } : undefined} />);
    if (!r) return null;
    const opts: any[] = [], usedOld = new Set<any>();
    for (const k of r.picks) {
      const q = S.products.find(y => y.id === k.productId), md = q ? modData(x, q) : null; let sub: Picked | null = null;
      if (md && md.links.length) { const old = was?.options?.find((o: any) => String(o.id).startsWith("cmb:" + k.groupId + ":" + k.productId) && !usedOld.has(o)); if (old) usedOld.add(old);
        sub = await ask<Picked | null>(done => <ModPicker name={p.name + " · " + k.name} basePrice={0} data={md} money={cur} area={modArea} step edit={old ? { options: old.options || [], note: old.note } : undefined} onDone={done} />); if (!sub) return null; }
      const so = sub?.options || [], lbl = modLabel(sub?.mods || "", sub?.note);
      opts.push({ id: "cmb:" + k.groupId + ":" + k.productId + (so.length ? ":" + so.map(o => o.id).sort().join(".") : "") + (sub?.note ? ":" + newId("n") : ""),
        name: k.name + (lbl ? " (" + lbl + ")" : ""), price: rnd(k.extra + (sub?.unitPrice || 0), dec), productId: k.productId, ...(so.length ? { options: so } : {}), ...(sub?.note ? { note: sub.note } : {}) });
    }
    const names = optRows(opts).map(o => (o.n > 1 ? o.n + "× " : "") + o.name).join(", ");
    return { ...(was || {}), productId: p.id, name: p.name, price: rnd(base + opts.reduce((a, o) => a + o.price, 0), dec), qty: r.qty || 1, options: opts, mods: modLabel(names, r.note), ...(r.note ? { note: r.note } : {}) } as Line;
  };
  // the store's next call number, one at a time (shared with auto accept, Alert.tsx), so two orders never get the same number
  const takeNo = () => takeOrderNo(x);
  const reset = () => { setOtype(types[0] || "dinein"); setCart([]); setTable(""); setQ(""); setEo(null); setCust({ name: "", phone: "", source: "", addr: {} }); setDisc(null); setPicked([]); setOpenCh({}); setNotes({ receipt: "", kitchen: "" }); setTags(null); setGuests(0);
    before.current = null; setPreview(false); setPvO(null); custWas.current = null; };   // a past order shown from the customer window is dropped too
  // an order from Orders: its lines (already sent ones marked), type and table; saved discounts (one or several) reopen as they were picked, a promotion is worked out again
  // keep: the Orders list stays open while the order shows in the cart
  const openOrder = (o: Row, keep = false) => { if (!keep) setDlg(null); setEo(o); setNotes({ receipt: o.receiptNotes || "", kitchen: o.notes || "" }); setPicked((o.charges || []).map((c: any) => c.id)); setOpenCh(Object.fromEntries((o.charges || []).filter((c: any) => c.type === "open").map((c: any) => [c.id, +c.amount])));
    setGuests(+o.guests || 0); setDisc(orderDisc(o)); setCart((o.items || []).map((i: any) => ({ ...i, saved: +i.qty || 1 }))); setTable(String(o.table || "")); setOtype(o.type === "pickup" ? "takeaway" : o.type === "delivery" ? "delivery" : "dinein"); };
  // an open order changed without new items (discount, charges, notes, table, guests or tags): Save shows, as for new items.
  // What the cashier set is compared with how it was when the order was opened (or saved and kept open)
  const inputs = () => JSON.stringify([disc, [...picked].sort(), openCh, notes, table, guests, tags && [...tags].sort()]);
  const openedAs = useRef("");
  useEffect(() => { openedAs.current = inputs(); }, [eo]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opened order, after its state is set
  const edited = () => !!live_eo && !ro && inputs() !== openedAs.current;
  // opening another order from a list: lines not saved yet would be lost, so they're saved, held or cleared first
  const unsaved = () => cart.some(l => l.qty > (l.saved || 0));
  // items in the cart that aren't saved: asked first (over the open window); Clear and Open drops them and opens the order (Orders stays open), as the web POS
  const [sure, setSure] = useState<{ text: string; ok: string; go: () => void } | null>(null);   // "Are you sure?" over whatever is open (web POS: askYes)
  const openFrom = (o: Row, keep = false) => { if (!unsaved()) return openOrder(o, keep);
    setSure({ text: "The cart has items that aren't saved. Clear the cart and open order " + ordRef(o) + "?", ok: "Clear and Open", go: () => { reset(); openOrder(o, keep); } }); };
  // an existing order keeps its customer, address, source and channel
  const fields = () => { const f: any = orderFields(x, cart, t, { table, guests, customerName: cust.name, phone: cust.phone, disc, receiptNotes: notes.receipt, notes: notes.kitchen });
    if (otype !== "dinein") { f.address = otype === "delivery" ? addrJoin(cust.addr) : ""; if (cust.source) f.source = cust.source; }
    if (live_eo) { delete f.customerName; delete f.phone; delete f.address; delete f.source; } return f; };
  // a past order tapped in the customer window shows its items in the cart (only that order's); Reorder at the bottom takes the customer
  // window's choices (Pickup / Delivery, customer) and keeps the items; the bin, or leaving the window, puts the cart back as it was
  const [pvO, setPvO] = useState<Row | null>(null);   // the past order shown in the cart (its number shows in the header)
  const [preview, setPreview] = useState(false), before = useRef<Line[] | null>(null), goRef = useRef<(() => void) | null>(null), undoRef = useRef<(() => void) | null>(null);
  const reorder = (items: any[], src?: any) => { if (ro) { reset(); before.current = []; }   // a done order shown in the cart: cleared, the past order goes in its place
    const ok = (items || []).filter((i: any) => { const p = S.products.find((q: any) => q.id === i.productId); return p && !p.deleted && !prodOos(x, p); });
    if (!ok.length) return say("These items aren't on the menu now");
    if (before.current === null) before.current = cart;
    setCart([...before.current, ...ok.map((i: any): Line => ({ productId: i.productId, name: i.name, price: +i.price || 0, qty: +i.qty || 1, ...(i.options?.length ? { options: i.options } : {}), ...(i.note ? { note: i.note } : {}), ...(i.mods ? { mods: i.mods } : {}) }))]);
    setPvO(src ? { ...src, invoiceNo: src.invoiceNo ?? src.invoice_no, createdAt: src.createdAt ?? src.created_at } : null); setPreview(true); if (ok.length < items.length) say("Some items aren't on the menu now"); };
  const unpreview = () => { if (before.current !== null) setCart(before.current); before.current = null; setPreview(false); setPvO(null); undoRef.current?.(); };
  // a saved order's customer: their details, address and history, to look at only
  const viewCust = () => { const o = live_eo!; setDlg(<CustomerDialog view type={o.type === "pickup" ? "takeaway" : (o.type as OType)} types={types} init={{ name: o.customerName || "", phone: o.phone || "", source: o.source || "", addr: addrParts(o.address || "") }} area={panelArea} onDone={() => setDlg(null)} />); };
  // the cart shows the type picked in the customer window at once; leaving the window puts the old type back
  const custWas = useRef<OType | null>(null);   // the type before the customer window opened
  // live: the newest reorder / type switch, for the customer window and for after it answers (the cart may change while it is open)
  const live = useRef({ reorder, switchType: (k: OType) => switchType(k), unpreview }); live.current = { reorder, switchType: (k: OType) => switchType(k), unpreview };
  const custEl = useRef<ReactNode>(null);   // the customer window while it is open
  const askCust = async (tp: OType) => { if (custWas.current === null) custWas.current = otype;
    const r = await new Promise<{ type: OType; cust: Cust } | null>(res => { const el = <CustomerDialog type={tp} types={types} init={cust} area={panelArea} onDone={v => { custEl.current = null; setDlg(null); res(v); }} onReorder={(a, b) => live.current.reorder(a, b)} goRef={goRef} undoRef={undoRef} onType={k => live.current.switchType(k)} />; custEl.current = el; setDlg(el); });
    const was = custWas.current || otype; custWas.current = null; goRef.current = null; undoRef.current = null; if (r) { before.current = null; setPreview(false); setPvO(null); setCust(r.cust); live.current.switchType(r.type); } else { live.current.unpreview(); live.current.switchType(was); } };
  // the customer window closed another way (New, another page): it never answers, so what it left is cleared here
  useEffect(() => { if (custEl.current && dlg !== custEl.current) { custEl.current = null; if (before.current !== null) setCart(before.current); before.current = null; setPreview(false); setPvO(null); custWas.current = null; goRef.current = null; undoRef.current = null; } }, [dlg]); // eslint-disable-line react-hooks/exhaustive-deps
  const who = () => cashier?.name || device!.name;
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
    const rs = [];   // the tickets one after the other; a printer that failed is shown
    // kitchen tickets only for an order already accepted (a pending one hasn't gone to the kitchen yet)
    if (o.status === "active") { if (sm.voidAll) rs.push(await kitchen((o.items || []).map((i: any) => ({ ...i, name: "VOID " + i.name }))));
      else { if ((sm.added || []).length) rs.push(await kitchen(sm.added)); if ((sm.voided || []).length) rs.push(await kitchen(sm.voided.map((i: any) => ({ ...i, name: "VOID " + i.name })))); } }
    reset(); done(sm.cancel ? "Order cancelled" : sm.voidAll ? "Order voided" : "Order edit approved");
    const bad = [...new Set(rs.flatMap(r => r.bad))]; if (bad.length) printFailed(bad); };
  // the checks before an order is saved or paid (pos.html saleBlock, openShift, orderInfoOk)
  const ready = (paying: boolean) => {
    const blk = saleBlock(x); if (blk) { say(blk); return false; }
    if (!openShift(x)) { say(paying ? "Open the till before taking payments" : "Open till"); tillDlg(); return false; }
    if (otype !== "dinein" && !live_eo && custMissing(otype, cust, posSources(S).length > 0)) { say("Add the customer first"); askCust(otype); return false; }
    return true;
  };
  const base = (no: string) => ({ no, channel: "pos", source: "", brandId: branch?.brandId || null, branchId: device!.branchId, deviceId: device!.id, shiftId: openShift(x)?.id || null, agent: cashier?.name || device!.name });
  // Save: the order goes to the kitchen open (active), to be billed later from Orders
  // keep: Kitchen saves the order but leaves it open in the cart (the lines now count as sent); Save saves it and starts a new order.
  // Returns the saved order (null when it wasn't saved). busy: a second tap while a sale is being saved does nothing
  const busy = useRef(false);
  const saveOrder = async (keep = false): Promise<Row | null> => {
    if (busy.current || !cart.length || !ready(false)) return null;
    if (cart.some(l => l.giftCard)) { say("A gift card is paid for at once: take the payment"); return null; }
    busy.current = true;
    try {
      if (live_eo) { const upd = { ...fields(), updatedAt: new Date().toISOString() }, o = { ...live_eo, ...upd }; write("orders", live_eo.id, upd); saveTags(live_eo.id);
        if (keep) { openOrder(o); done("Sent to the kitchen · order " + ordRef(live_eo)); return o; }
        done("Saved · order " + ordRef(live_eo)); reset(); return o; }
      if (otype === "dinein" && !table.trim()) { say("Pick a table to save this order, or take the payment"); return null; }
      const no = await takeNo(), now = new Date().toISOString();
      const nid = newId("pos"), row = { ...base(no), ...fields(), status: "active", createdAt: now, updatedAt: now }; write("orders", nid, row, "set"); saveTags(nid);
      if (keep) { openOrder({ id: nid, ...row } as Row); done(`Order #${no} sent to the kitchen`); return { id: nid, ...row } as Row; }
      reset(); done(`Order #${no} saved`); return { id: nid, ...row } as Row;
    } finally { busy.current = false; }
  };
  const pay = async () => {
    if (busy.current || !cart.length || !ready(true)) return;
    const oid = live_eo ? live_eo.id : newId("pos"); let no: string = live_eo?.no || "", charged = false;
    // House Account: the charge is made before the sale is saved; if it fails the payment window stays open with the error and nothing is saved
    const house = async (haId: string) => { if (!sb) return "The house account needs a connection.";
      no ||= await takeNo(); const { error } = await sb.from("house_account_txns").insert({ customer_id: haId, kind: "charge", amount: rnd(t.total, DEC(S)), method: "House Account", order_id: oid, order_ref: String(no), branch_id: device!.branchId, created_by: who() });
      if (error) return "The house account charge failed: " + error.message; charged = true; return null; };
    // Gift cards: the cards sold in this sale are issued (their balance starts) before it is saved, and a Gift Card payment takes the amount
    // off the card. Both need a connection; on an error the payment window stays open and nothing is saved. Each is kept once per order,
    // so trying again doesn't issue or charge a card twice
    const gifts = cart.filter(l => l.giftCard);
    const issue = gifts.length ? async () => { if (!sb) return "Selling a gift card needs a connection.";
      for (const l of gifts) { const { error } = await sb.rpc("skwyd_gift_issue", { p_code: l.giftCard!.code, p_gift_card_id: l.giftCard!.id, p_name: l.name.replace(/ · [A-Z0-9]+$/, ""), p_amount: rnd(l.price * l.qty, DEC(S)), p_order: oid, p_branch: device!.branchId, p_customer: null });
        if (error) return `Gift card ${l.giftCard!.code} wasn't issued: ${error.message}`; }
      return null; } : undefined;
    const redeem = (key: string, amount: number) => async (code: string) => { if (!sb) return "The gift card needs a connection.";
      const { error } = await sb.rpc("skwyd_gift_redeem", { p_code: code, p_amount: rnd(amount, DEC(S)), p_order: key }); if (error) return error.message; charged = true; return null; };
    const p = await ask<Paid | null | "split">(done => <PayDialog x={x} total={t.total} phone={live_eo?.phone || cust.phone} onHouse={house} onGift={redeem(oid, t.total)} onPaid={issue} onDone={done}
      onSplit={gifts.length ? undefined : () => done("split")} />);
    if (!p) return;
    if (busy.current && !charged) return say("Still saving the last sale. Try again.");   // a charged house account or gift card is always saved
    const now = new Date().toISOString(), total = t.total, dec = DEC(S);
    // split check (pos.html): every part is its own sale with its own number from the server, linked by payment.split; each carries its share of the items
    // (kq: the full quantity, so the kitchen shows the order once: part 1, or the rest when it stays open, kds-lib)
    if (p === "split") {
      const parts = await ask<number[] | null>(done => <SplitDialog x={x} total={total} cur={cur} onDone={done} />); if (!parts) return;
      const paid: Paid[] = [];
      for (let i = 0; i < parts.length; i++) {
        const r = await ask<Paid | null>(done => <PayDialog x={x} total={parts[i]} title={`Part ${i + 1} of ${parts.length}`} onGift={redeem(oid + "-" + (i + 1), parts[i])} onDone={done} />);
        if (!r) {
          if (!i) return say("Split cancelled");
          // parts already paid are never thrown away: pay this part after all, or save the paid parts and keep the rest as an open order
          const stop = await ask<boolean>(done => <Live>{() => <Sheet title={`Part ${i + 1} not paid`} width={460} onClose={() => done(false)} footer={<><View style={{ flex: 1 }} />
            <Btn label="Pay this part" height={48} onPress={() => done(false)} /><Btn kind="primary" height={48} label="Save paid parts" onPress={() => done(true)} /></>}>
            <T style={{ lineHeight: 22 }}>{i === 1 ? "Part 1 is" : `Parts 1–${i} are`} paid. Save {i === 1 ? "it" : "them"} and keep the rest ({money(S, parts.slice(i).reduce((a, b) => a + b, 0))}) as an open order?</T></Sheet>}</Live>);
          if (stop) break; i--; continue;
        }
        paid.push(r.giftCode ? { ...r, giftRef: oid + "-" + (i + 1) } : r);   // giftRef: the key the gift card was charged under (a void or return gives it back)
        if (r.type === "cash" && i < parts.length - 1) await ask<void>(done => <ChangeShown amount={r.change} title={`Part ${i + 1} paid`} money={cur} onClose={() => done()} />);
      }
      if (busy.current && !charged) return say("Still saving the last sale. Try again.");   // parts paid by gift card are always saved
      busy.current = true; const all = paid.length === parts.length;
      try {
        const f0 = fields(), grp = newId("spl"), T = total || 1; no ||= await takeNo();
        const share = (amount: number) => { const f = amount / T, sc = (v: any) => rnd((+v || 0) * f, dec);
          return { ...f0, items: f0.items.map((it: any) => ({ ...it, qty: +((+it.qty || 1) * f).toFixed(3), kq: +it.kq || +it.qty || 1, ...(+it.disc ? { disc: sc(it.disc) } : {}) })), subtotal: sc(f0.subtotal), discount: sc(f0.discount),
            charges: (f0.charges || []).map((c: any) => ({ ...c, amount: sc(c.amount) })), chargesTotal: sc(f0.chargesTotal), tax: sc(f0.tax), total: rnd(amount, dec) }; };
        paid.forEach((pd, i) => { const po = { ...share(parts[i]), status: "closed", updatedAt: now, closedAt: now, payment: { ...pd, split: { part: i + 1, of: parts.length, group: grp, ...(all ? {} : { rest: true }) } } };
          if (i === 0 && live_eo && all) write("orders", live_eo.id, { ...po, no, shiftId: openShift(x)?.id || null, handledBy: who() });
          else write("orders", newId("pos") + "_" + (i + 1), { ...base(no), ...po, createdAt: live_eo?.createdAt || now }, "set"); });
        // not all paid: what's left stays open with the same number (the order itself when it was saved), to be paid later from Orders
        if (!all) { const rest = { ...share(total - parts.slice(0, paid.length).reduce((a, b) => a + b, 0)), updatedAt: now };
          if (live_eo) { write("orders", live_eo.id, { ...rest, ...(live_eo.no ? {} : { no }) }); saveTags(live_eo.id); }
          else { const rid = newId("pos"); write("orders", rid, { ...base(no), ...rest, status: "active", createdAt: now }, "set"); saveTags(rid); } }
        reset();
      } finally { busy.current = false; }
      const last = paid[paid.length - 1];
      if (!all) note(`${paid.length} of ${parts.length} parts paid · the rest is open as order #${no}`);
      else if (last.type === "cash") await ask<void>(done => <ChangeShown amount={last.change} title={`Sale complete · ${parts.length} checks`} money={cur} onClose={() => done()} />); else note(`Sale complete · ${money(S, total)} · ${parts.length} checks`);
      if (device!.settings?.lockAfterSale && pinsOn(S)) setCashier(null);
      return;
    }
    busy.current = true;
    const payment = { ...p, ...(p.giftCode ? { giftRef: oid } : {}), ...(t.rnd ? { rounding: t.rnd } : {}) };
    try {
      no ||= await takeNo();
      if (live_eo) write("orders", live_eo.id, { ...fields(), ...(live_eo.no ? {} : { no }), shiftId: openShift(x)?.id || null, handledBy: who(), status: "closed", updatedAt: now, closedAt: now, payment });   // billing an open order: it keeps its number and channel
      else write("orders", oid, { ...base(no), ...fields(), status: "closed", createdAt: now, updatedAt: now, closedAt: now, payment }, "set");
      saveTags(oid);
      reset();
    } finally { busy.current = false; }
    if (p.type === "cash") await ask<void>(done => <ChangeShown amount={p.change} title={"Sale complete · " + money(S, total)} money={cur} second={CUR2(S) ? CUR2(S)!.code + " " + num2(chg2(S, p.change), CUR2(S)!.dec) : ""} onClose={() => done()} />);
    else note("Sale complete · " + money(S, total));
    if (device!.settings?.lockAfterSale && pinsOn(S)) setTimeout(() => setCashier(null), p.type === "cash" ? 0 : 1500);   // Device settings: log out after each sale
  };

  // Hold: the cart is put aside on this register (H1, H2…) and retrieved later
  const HK = "skwyd_held_" + device!.id;
  const heldList = async (): Promise<Held[]> => { try { return JSON.parse((await AsyncStorage.getItem(HK)) || "[]"); } catch { return []; } };
  // held at once, named by its table or customer (no naming window)
  const hold = async (name = "") => { if (!cart.length || live_eo) return say(live_eo ? "Save the open order instead" : "Nothing to hold");
    const l = await heldList(), n = Math.max(0, ...l.map(h => h.n)) + 1;
    await AsyncStorage.setItem(HK, JSON.stringify([...l, { id: newId("h"), n, at: new Date().toISOString(), total: t.total, data: { cart, otype, table, cust, disc, picked, openCh, notes, guests, tags, ...(name ? { name } : {}) } }]));
    reset(); done("Order held as H" + n); };
  const [held, setHeld] = useState<Held[]>([]);
  const [tagInit, setTagInit] = useState<string[]>([]);
  const tagsDone = (r: string[] | null) => { setPop(null); if (r) { setTags(r); if (live_eo && ro) saveTags(live_eo.id, r); } };
  const heldLabel = (h: Held) => { const d = h.data || {}; if (d.name) return d.name; return d.table ? tblLbl(d.table) : [TYPE_LBL[d.otype as OType] || d.otype, d.cust?.name].filter(Boolean).join(" · "); };
  const delHeld = async (h: Held) => { const l = (await heldList()).filter(y => y.id !== h.id); await AsyncStorage.setItem(HK, JSON.stringify(l)); setHeld(l); setHeldN(l.length); if (!l.length) setPop(null); };
  const retrieve = async (h: Held) => { setPop(null); const l = await heldList();
    if (cart.length) return say("Finish or hold the current order first");
    const d = h.data; setCart(d.cart); setOtype(d.otype); setTable(d.table); setCust(d.cust); setDisc(d.disc); setPicked(d.picked); setOpenCh(d.openCh); setNotes(d.notes); setGuests(+d.guests || 0); setTags(d.tags ?? null);   // an order held by an older version has no guests or tags
    await AsyncStorage.setItem(HK, JSON.stringify(l.filter(y => y.id !== h.id))); setHeldN(l.length - 1); };
  const [heldN, setHeldN] = useState(0);
  useEffect(() => { heldList().then(l => setHeldN(l.length)); }, [cart.length, dlg]); // eslint-disable-line react-hooks/exhaustive-deps
  const action = async (a: string, ax = 0) => {
    if (a === "Void" || a === "Return") { // a saved open order is voided, a done one returned
      if (!live_eo) return say("Open an order from Orders to " + a.toLowerCase() + " it");
      if (a === "Void" && live_eo.status === "closed") return say("This order is done. Use Return.");
      if (a === "Return" && live_eo.status !== "closed") return say("Only done orders can be returned");
      if (live_eo.status === "closed" && fullyBack(live_eo)) return say("Nothing left to return on this order");
      if (!["active", "pending", "closed"].includes(live_eo.status)) return say("This order can't be voided");
      setDlg(null); setPop(null); setVrSel([]); return setVr(true); }   // it opens in the menu's place; items are picked by tapping them in the cart
    if (ro && a !== "Print" && a !== "Tags") return;   // a done order still takes tags (saved at once) and prints; anything else: nothing happens (no message)
    if (a === "Discount") { const p = can(S, cashier, "pos_disc_pct") || can(S, cashier, "pos_discount"), am = can(S, cashier, "pos_disc_amount") || can(S, cashier, "pos_discount");
      if (!p && !am) return say("Your role doesn't allow discounts."); if (!cart.length && !disc) return say("Add items to the cart first."); return setPop({ k: a, ax }); }
    if (a === "Charges") { if (!can(S, cashier, "pos_charges")) return say("Your role doesn't allow charges."); return setPop({ k: a, ax }); }
    if (a === "Notes") return setPop({ k: a, ax });
    if (a === "Print") return doPrint("receipt");
    // Kitchen saves the order first (checked like Save), then prints what wasn't sent yet on the saved order (with its number)
    if (a === "Kitchen") { const fresh = cart.filter(l => l.qty > (l.saved || 0)).map(({ saved, ...l }) => ({ ...l, qty: +(l.qty - (saved || 0)).toFixed(3) })); if (!fresh.length) return say("Nothing new to send");
      const o = await saveOrder(true); if (!o) return;
      return printOut("kitchen", o, fresh); }
    if (a === "Tags") { setTagInit(tags ?? (live_eo ? tagDoc(S).on?.order?.[live_eo.id] || [] : [])); return setPop({ k: a, ax }); }
    if (a === "Hold") return hold(table ? tblLbl(table) : cust.name || "");
    if (a === "Retrieve") { if (cart.length) return say("Finish or hold the current order first"); setHeld(await heldList()); return setPop({ k: a, ax }); }
  };
  // Print: the bill of this order (or its receipt when done)
  const doPrint = async (kind: "receipt" | "kitchen") => {
    if (!cart.length && !live_eo) return say("Nothing to print");
    if (kind === "receipt" && !can(S, cashier, live_eo?.status === "closed" ? "pos_reprint" : "pos_print_check") ) return say("Your role doesn't allow printing this.");
    const now = new Date().toISOString(), o: any = live_eo && ro ? live_eo : { ...(live_eo || { no: "", createdAt: now }), ...fields(), ...(live_eo ? { customerName: live_eo.customerName, phone: live_eo.phone } : {}), items: cart.map(({ saved, ...i }) => i), rounding: t.rnd };
    return printOut(kind, o, o.items);
  };
  const printFailed = (bad: string[]) => setDlg(<Live>{() => <Sheet title="Printing failed" width={460} onClose={() => setDlg(null)}><T color={C.bad} style={{ lineHeight: 22 }}>{bad.join("\n")}</T></Sheet>}</Live>);
  // the receipt of o, or the kitchen ticket of these items of o; a problem stays on screen until closed
  const printOut = async (kind: "receipt" | "kitchen", o: any, items: any[]) => {
    const r = await printJob(device!, kind, pr => { if (kind === "receipt") return receiptText(S, branch, o); const its = items.filter((i: any) => printerHas(S, pr, i)); return its.length ? kitchenText({ ...o, items: its }, S, branch?.brandId) : null; });
    if (r.preview != null) return setDlg(<Live>{() => <Sheet title={kind === "receipt" ? "Receipt (preview)" : "Kitchen ticket (preview)"} width={420} onClose={() => setDlg(null)}>
      {/* the preview stays black on white, as the paper (in the dark theme too) */}
      <View style={isDark() ? { backgroundColor: "#fff", padding: 12, borderRadius: R.sm } : undefined}><T color="#101828" style={{ fontFamily: "monospace", fontSize: 13 }}>{r.preview}</T></View></Sheet>}</Live>);
    if (r.bad.length) return printFailed(r.bad);
    if (r.none) say("No printer prints these items"); else done(r.n > 1 ? `Sent to ${r.n} printers` : "Printed");
  };
  // Pickup & Delivery: today's pickup and delivery orders, a new one, and the drivers
  const pdBoard = () => setDlg(<PDBoard x={x} onOpen={openFrom} onClose={() => setDlg(null)}
    onNew={() => { if (unsaved()) return say("Save, hold or clear the current order first"); setDlg(null); reset(); askCust(types.find(k => k !== "dinein") || "takeaway"); }}
    {...(types.includes("delivery") ? { onDrivers: () => setDlg(<DriversDialog x={x} onOpen={openFrom} onClose={() => pdBoard()} />) } : {})} />);
  const pdRef = useRef(pdBoard); pdRef.current = pdBoard;   // the banner opens the latest one
  // Orders (as the web POS): in the menu's place above the bottom bar, the cart in view; a tapped order shows in the cart and the list stays open.
  // A touch on the cart closes it (the touch still does what was under it)
  const openFromRef = useRef(openFrom); openFromRef.current = openFrom;
  const ordersEl = useRef<ReactNode>(null);
  const ordersPage = () => { const el = <OrdersList x={x} area={{ left: CART_W, top: insTop, bottom: 16 + 56 + GAP }} onOpen={o => openFromRef.current(o, true)} onClose={() => setDlg(null)} />; ordersEl.current = el; setDlg(el); };
  // Tables; a free table asks its guests first (Cancel returns to Tables); an open order with unsaved items stays
  const tablesPage = () => setDlg(<TablesDialog x={x} onClose={() => setDlg(null)} onOpen={openFrom} onFree={async n => { setDlg(null); if (live_eo && unsaved()) return say("Save, hold or clear the current order first");
    const g = await ask<number | null>(done => <NumberAsk title={"Guests at " + tblLbl(n)} onDone={done} />); if (g == null) return tablesPage();
    if (live_eo) reset(); setTable(n); if (live_eo || otype !== "dinein") switchType("dinein"); setGuests(Math.max(0, Math.round(g))); }} />);
  // new web and call center orders: a banner to open them (pos.html incoming, Alert.tsx); auto accept runs there too (AutoAccept), also under the PIN screen
  const sound = useSound();
  useEffect(() => onAlertOpen(() => pdRef.current()), []);   // a tap on the new-order banner opens Pickup & Delivery, where the order waits
  // logged out after a few idle minutes (Device settings: lock minutes, else the brand's logout minutes)
  const lastTouch = useRef(Date.now());
  useEffect(() => { const mins = +(device!.settings?.lockMinutes ?? appSetOf().logoutMinutes ?? 10); if (!(mins > 0) || !pinsOn(S)) return;
    const t = setInterval(() => { if (Date.now() - lastTouch.current > mins * 60000 && !cart.length) setCashier(null); }, 15000); return () => clearInterval(t); }, [cart.length, S.users]);
  const appSetOf = () => appSet(S, branch?.brandId);
  // the order's tags are kept in settings "tags": on.order[orderId] = [tagIds]. Only this order's key is written, merged into the
  // document as the server has it when it's sent (deep; null removes it), so tags saved meanwhile on other orders or registers stay
  const saveTags = (oid: string, ids: string[] | null = tags) => { if (ids == null) return; write("settings", "tags", { on: { order: { [oid]: ids.length ? ids : null } } }, "update", true); };
  const tillDlg = () => setDlg(<TillDialog x={x} onDone={m => { setDlg(null); done(m); }} />);

  const qty = (i: number, d: number) => { const l = cart[i];
    if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    if (d < 0 && l?.saved && l.qty - 1 < l.saved) return action("Void");   // an item already sent is voided, with a manager's approval
    if (d > 0 && l?.giftCard) return say("One card per code: sell another gift card for a second one");
    setQty(i, d); };
  // the line taken off (swipe, the bin at 1, Remove item): what wasn't sent yet goes; units already sent stay (they're voided from Void)
  const dropLine = (i: number) => { const l = cart[i]; if (l) qty(i, -(l.qty - (l.saved || 0))); };
  const setQty = (i: number, d: number) => setCart(c => c.flatMap((l, j) => (j !== i ? [l] : l.qty + d <= 0 ? [] : [reDisc({ ...l, qty: +(l.qty + d).toFixed(3) })])));
  const reDisc = (l: Line): Line => { const dec = DEC(S); return l.discs?.length ? { ...l, disc: lineDiscs(l, dec) } : l.discPct ? { ...l, disc: rnd(l.price * l.qty * Math.min(100, l.discPct) / 100, dec) } : l.disc ? { ...l, disc: Math.min(l.disc, rnd(l.price * l.qty, dec)) } : l; };
  // a tap on a cart line: an item with modifiers opens its window again to change them
  const editLine = async (i: number) => { const l = cart[i], p = S.products.find(z => z.id === l.productId); if (!p) return;
    if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    if (l.saved) return say("This item was sent to the kitchen. Void it to change it.");
    if (isCombo(p)) { const n = await comboLine(p, l); if (!n) return; if (!n.note) delete n.note; setCart(c => c.map(y => (y === l ? reDisc(n) : y))); return; }   // the same line, found again after the window (not by its place)
    const md = modData(x, p); if (!md.links.length) return lineExtras(i);   // no modifiers: a tap edits the item's note
    const base = p.pricingMethod === "open" ? rnd(l.price - (l.options || []).reduce((a: number, o: any) => a + (+o.price || 0), 0), DEC(S)) : prodPrice(x, p);
    const r = await ask<Picked | null>(done => <ModPicker name={l.name} basePrice={base} data={md} money={cur} area={modArea} edit={{ options: l.options || [], note: l.note, qty: l.qty }}
      onRemove={l.saved ? undefined : () => { done(null); dropLine(i); }} onDone={done} />); if (!r) return;
    setCart(c => c.map(y => { if (y !== l) return y; const z: Line = { ...y, price: r.unitPrice, mods: modLabel(r.mods, r.note), ...(r.qty ? { qty: r.qty } : {}) }; if (r.options.length) z.options = r.options; else delete z.options; if (r.note) z.note = r.note; else delete z.note; if (!z.mods) delete z.mods; return reDisc(z); })); };
  // a tap on an item without modifiers (or its Note button): the item's note; the cart column turns into the note editor
  const lineExtras = async (i: number) => { const l = cart[i]; if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    const r = await ask<LineEdit | null>(done => <LineExtras name={l.name} unit={l.price} note={l.note} money={cur} area={{ top: insTop, width: CART_W }} canRemove={!l.saved} onDone={done} />); if (!r) return;
    if (r.remove) return dropLine(i);
    setCart(c => c.map(y => { if (y !== l) return y; const z: Line = { ...y };
      if (r.note) z.note = r.note; else delete z.note; z.mods = modLabel((y.options || []).length ? optRows(y.options!).map(o => (o.n > 1 ? o.n + "× " : "") + o.name).join(", ") : "", r.note); if (!z.mods) delete z.mods; return reDisc(z); })); };
  // a coupon code, checked by the server for this order's customer (a coupon with a limit per customer needs one); offline it can't be checked
  const couponCheck: CouponCheck = async code => { if (!sb) throw new Error("offline");
    const { data, error } = await sb.rpc("skwyd_coupon_check", { p_code: code, p_phone: (live_eo?.phone || cust.phone || "").trim() || null });
    if (error) { if (/fetch|network|timeout|abort|offline/i.test(error.message)) throw error; return { ok: false, msg: "Couldn't check the coupon: " + error.message }; }
    return data as any; };
  // a long press on a cart line: the item discount window (as the web POS's line Discount): custom % / amount and the saved item discounts, several add up
  const discLine = async (i: number) => { const l = cart[i]; if (!l) return; if (ro || live_eo?.status === "pending") return say(live_eo?.status === "pending" ? "Accept the order first" : "This order is done");
    if (!allowPct && !allowAmt) return say("Your role doesn't allow discounts.");
    if (l.giftCard) return say("A gift card is sold at its full amount");
    const rs = await ask<LineDiscRes[] | null>(done => <ItemDiscWin lines={[{ idx: i, name: l.name, qty: l.qty, price: l.price, disc: l.disc, discPct: l.discPct, discs: l.discs }]} sets={[...FREE(allowPct, allowAmt), ...dsHere(x).filter(forItems)]} coupon={couponCheck} cur={cur} sym={sym} dec={DEC(S)} onClose={() => done(null)} onLineDone={done} />); if (!rs) return;
    setCart(c => c.map((y, j) => { const r = rs.find(z => z.idx === j); if (!r) return y; const z: Line = { ...y }; delete z.disc; delete z.discPct; delete z.discs; if (r.discs?.length) z.discs = r.discs; if (r.disc) z.disc = r.disc; if (r.discPct) z.discPct = r.discPct; return reDisc(z); })); };
  // a tap on a cart line shows its buttons over it: Discount, Note, and Edit for an item with options (a long press still opens its discount)
  const [lineBar, setLineBar] = useState<number | null>(null);
  useEffect(() => { setLineBar(null); }, [cart.length]);   // lines added or removed: the buttons close
  const canDisc = () => (allowPct || allowAmt) && (cart.length > 0 || !!disc);   // read at the tap (the role's rights are worked out further down)
  const tapLine = (i: number) => { if (ro || live_eo?.status === "pending") return live_eo?.status === "pending" ? say("Accept the order first") : undefined;   // a done order: no message
    const l = cart[i]; if (l?.saved && !canDisc()) return editLine(i);   // a sent line without a discount to give: says it was sent
    setLineBar(b => (b === i ? null : i)); };
  const pickVr = (i: number) => { const o = live_eo; if (!o || i >= (o.items || []).length) return; const mx = o.status === "closed" ? retLeft(o, i) : +o.items[i].qty || 0; if (!mx) return;   // nothing left to return on this item: it just doesn't get picked (no message)
    setVrSel(q => { const n = [...q]; n[i] = n[i] ? 0 : mx; return n; }); };
  const lineActs = (i: number) => { const l = cart[i]; if (!l) return []; const a: { label: string; onPress: () => void }[] = [];
    const p = S.products.find(z => z.id === l.productId), md = p ? modData(x, p) : null;
    if (canDisc()) a.push({ label: "Discount", onPress: () => discLine(i) });
    if (!l.saved) a.push({ label: "Note", onPress: () => lineExtras(i) });
    if (!l.saved && ((md && md.links.length) || isCombo(p))) a.push({ label: "Edit", onPress: () => editLine(i) });
    return a; };
  // the type dropdown (a new order): In Store at once; Pickup / Delivery open the customer window (a customer is needed), which re-prices the lines as it switches.
  // With the customer window open, any pick goes to it (as the web POS)
  const [typeOpen, setTypeOpen] = useState(false);
  const pickType = (k: OType) => { setTypeOpen(false); if (k === otype || live_eo) return; if (k === "dinein" && custWas.current === null) switchType("dinein"); else askCust(k); };
  const switchType = (k: OType) => { setOtype(k); const y = { ...x, otype: k }; setCart(c => c.map(l => { const p = S.products.find(z => z.id === l.productId); return p && p.pricingMethod !== "open" ? reDisc({ ...l, price: rnd(prodPrice(y, p) + (l.options || []).reduce((a: number, o: any) => a + (+o.price || 0), 0), DEC(S)) }) : l; })); };

  const items = q.trim() ? m.search(q) : top ? [...m.subsOf(top).map(c => ({ sub: c })), ...m.itemsOf(top)] : m.tops.map(c => ({ sub: c }));
  const tiles: any[] = [...(top && !q.trim() ? [{ back: true }] : []), ...items], per = fit.cols * fit.rows, pages = Math.max(1, Math.ceil(tiles.length / Math.max(1, per)));
  useEffect(() => setPage(0), [top, q]);

  // the top buttons follow the order: new, saved (open), done, or returned / voided
  const st = live_eo?.status, unsent = cart.some(l => l.qty > (l.saved || 0)), noTable = otype === "dinein" && !table.trim();
  const allowPct = can(S, cashier, "pos_disc_pct") || can(S, cashier, "pos_discount"), allowAmt = can(S, cashier, "pos_disc_amount") || can(S, cashier, "pos_discount");
  const BTN: Record<string, string> = { Print: "print", Kitchen: "chef", Hold: "pause", Retrieve: "ret", Discount: "pct", Charges: "dollar", Notes: "note", Tags: "tag", Void: "void", Return: "ret" };
  const acts: string[] = (!live_eo ? (!cart.length ? [...(heldN ? ["Retrieve"] : []), "Discount", "Charges", "Notes", "Tags"]
      : [...(noTable ? [] : ["Print", "Kitchen"]), "Hold", ...(heldN ? ["Retrieve"] : []), "Discount", "Charges", "Notes", "Tags"])
    : ["active", "pending"].includes(st) ? ["Print", ...(unsent ? ["Kitchen"] : []), "Void", "Discount", "Charges", "Notes", "Tags"]
    : st === "closed" ? ["Print", ...(fullyBack(live_eo) ? [] : ["Return"]), "Tags"] : ["Print", "Tags"])
    // as the web POS: Discount only when the role can give one (and there are items, or one is on); Charges and Notes once the cart has items
    .filter(a => (a !== "Discount" || canDisc()) && ((a !== "Charges" && a !== "Notes") || cart.length > 0));
  const pdN = pendingCount(S, device!.branchId);
  const sym = String(S.settings.find(z => z.id === "company")?.currencySymbol || "$");
  const c = live_eo ? { name: live_eo.customerName, phone: live_eo.phone, addr: live_eo.address } : { name: cust.name, phone: cust.phone, addr: otype === "delivery" ? addrJoin(cust.addr) : "" };
  const STL: Record<string, [string, "ok" | "bad" | "warn" | "brand" | "gray"]> = { active: ["Active", "brand"], closed: ["Done", "ok"], void: ["Void", "bad"], returned: ["Returned", "bad"], refund: ["Returned", "bad"], declined: ["Declined", "bad"], merged: ["Merged", "gray"], pending: ["Waiting for you", "warn"] };
  // the order's status under its type: Scheduled, a delivery's progress (Preparing, Driver Assigned…, Dispatched, On the Way, Delivered), else its status
  const DLV_ST: Record<string, [string, "ok" | "brand" | "warn" | "bad"]> = { delivered: ["Delivered", "ok"], picked: ["On the Way", "brand"], accepted: ["Driver Accepted", "brand"], assigned: ["Driver Assigned", "warn"], declined: ["Driver Declined", "bad"], dispatched: ["Dispatched", "brand"], preparing: ["Preparing", "brand"] };
  const dlvSt = (o: any) => !o || o.type !== "delivery" || !["active", "closed"].includes(o.status) ? null : DLV_ST[o.deliveredAt || o.driverStatus === "delivered" || o.status === "closed" ? "delivered" : o.driverStatus && DLV_ST[o.driverStatus] ? o.driverStatus : o.dispatchedAt ? "dispatched" : "preparing"];
  const stShown: [string, "ok" | "bad" | "warn" | "brand" | "gray"] | null = !live_eo ? null : extraSt(live_eo) ? [extraSt(live_eo), "gray"] : dlvSt(live_eo) || STL[st] || null;
  // tables merged into this order: Table 1+2 (Merged)
  const mergedT = live_eo ? [...new Set(S.orders.filter(z => z.mergedInto === live_eo.id).flatMap(z => String(z.table || "").split("+")).map(v => v.trim()).filter(v => v && !String(table).split("+").map(w => w.trim()).includes(v)))] : [];
  
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: C.menuBg, paddingTop: insTop }} onTouchStart={(e: any) => { lastTouch.current = Date.now(); touched(e); }} onPointerDown={(e: any) => { lastTouch.current = Date.now(); touched(e); }}>
      {/* ---------- cart: the full height on the left ---------- */}
      <View style={{ width: CART_W, backgroundColor: C.card, borderRightWidth: 1, borderColor: C.line }} onTouchStart={() => { if (dlg && dlg === ordersEl.current) setDlg(null); }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
          {stShown ? <Pill text={stShown[0]} tone={stShown[1]} /> : !live_eo && preview && pvO ? <Pill text="Past order" tone="gray" /> : null}
          <Icon name={otype === "delivery" ? "scooter" : otype === "dinein" ? "store" : "bag"} size={20} color={C.brand600} />
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {/* the order type: a dropdown on a new order (Pickup / Delivery open the customer window, as the web POS); a saved one shows it */}
            {!live_eo && types.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={"Order type: " + (TYPE_LBL[otype] || otype) + ". Change"} onPress={() => setTypeOpen(true)} hitSlop={8}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, marginVertical: -6, paddingVertical: 6, paddingHorizontal: 6, marginLeft: -6, borderRadius: R.sm, backgroundColor: pressed || typeOpen ? C.line2 : "transparent" })}>
                <T w="s" size={16}>{TYPE_LBL[otype] || otype}</T><Icon name="down" size={18} color={C.mut} /></Pressable>
              : <T w="s" size={16}>{TYPE_LBL[otype] || otype}</T>}
            {otype === "dinein" && table ? <Pressable accessibilityRole="button" accessibilityLabel="Change table" disabled={!!live_eo} onPress={tablesPage} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <T w="s" size={16} color={C.brand}>· {mergedT.length ? "Table " + [table, ...mergedT].join("+") + " (Merged)" : tblLbl(table)}</T>{guests ? <T size={13} color={C.mut}>{guests} {guests === 1 ? "guest" : "guests"}</T> : null}</Pressable> : null}
            {otype === "dinein" && table && !live_eo ? <IconBtn kind="ghost" icon="x" label="Remove table" size={24} iconSize={15} color={C.bad} hitSlop={{ top: 12, bottom: 12, left: 6, right: 12 }} onPress={() => { setTable(""); setGuests(0); }} /> : null}
          </View>
          {!online || pending ? <Pill text={!online ? (pending ? `Offline · ${pending}` : "Offline") : `Syncing ${pending}`} tone="warn" /> : null}
          {failed ? <Pressable accessibilityRole="button" accessibilityLabel={`${failed} changes not synced. Retry`} onPress={() => { retry(); note("Sending again…"); }}><Pill text={`${failed} not synced · Retry`} tone="bad" /></Pressable> : null}
          {(() => { const ho = live_eo || (preview ? pvO : null); return <>   {/* a past order shown in the cart: its number and reference, as an opened order's */}
            <View style={{ alignItems: "flex-end" }}><T size={11} color={C.mut}>Order</T><T w="s" size={15}>{ho ? (ho.status === "declined" || !ho.no ? "-" : ho.no) : "New"}</T></View>
            {ho?.ref ? <View style={{ alignItems: "flex-end", marginLeft: 8 }}><T size={11} color={C.mut}>Reference</T><T w="s" size={15}>{ho.ref}</T></View> : null}</>; })()}
        </View>
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, borderBottomWidth: 1, borderColor: C.line }}>
          {/* no "Add table" box: the table is picked from Tables below; once set it shows next to the order type */}
          <Btn height={46} disabled={!!live_eo && !(c.name || c.phone)} onPress={() => (live_eo ? viewCust() : askCust(otype))} style={{ flex: 1, flexDirection: "row", justifyContent: "flex-start", gap: 8, paddingHorizontal: 12, opacity: 1 }}>
            <Icon name="user" size={18} color={C.ink2} />
            <View style={{ flex: 1, minWidth: 0 }}>{c.name || c.phone ? <><T w="s" size={14} numberOfLines={1}>{c.name || c.phone}</T>{c.name && c.phone ? <T size={11.5} color={C.mut} numberOfLines={1}>{c.phone}</T> : null}</> : <T size={14} color={C.mut}>Add customer</T>}</View>
          </Btn>
          {/* ✕ takes the customer off the order; a pickup or delivery order becomes In Store */}
          {(cust.name || cust.phone) && !live_eo ? <IconBtn kind="ghost" icon="x" label="Remove customer" size={46} iconSize={18} color={C.bad} onPress={() => { setCust({ name: "", phone: "", source: "", addr: {} }); if (otype !== "dinein") switchType("dinein"); }} /> : null}
        </View>
        {c.addr ? <T size={12.5} color={C.mut} numberOfLines={2} style={{ paddingHorizontal: 16, paddingTop: 8 }}>{c.addr}</T> : null}
        {/* the order's tags and notes, at the top of the cart under the customer */}
        {(() => { const tg = (tags ?? (live_eo ? tagDoc(S).on?.order?.[live_eo.id] : null) ?? []).map((id: string) => orderTags(S).find(z => z.id === id)?.name).filter(Boolean) as string[];
          if (!tg.length && !notes.kitchen && !notes.receipt) return null;
          return <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 6, borderBottomWidth: 1, borderColor: C.line2 }}>
            {tg.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{tg.map(n => <Pill key={n} text={n} tone="brand" icon="tag" />)}</View> : null}
            {notes.kitchen ? <View style={{ flexDirection: "row", gap: 6 }}><Icon name="chef" size={14} color={C.mut} /><T size={12.5} color={C.ink2} style={{ flex: 1 }} numberOfLines={2}>{notes.kitchen}</T></View> : null}
            {notes.receipt ? <View style={{ flexDirection: "row", gap: 6 }}><Icon name="note" size={14} color={C.mut} /><T size={12.5} color={C.ink2} style={{ flex: 1 }} numberOfLines={2}>{notes.receipt}</T></View> : null}
          </View>; })()}
        {erPending(live_eo) ? <Callout tone="warn" title="The call center asked to change this order" style={{ marginHorizontal: 16, marginTop: 8, padding: 10 }}>
          {(() => { const sm = live_eo!.editRequest?.summary || {}; return sm.voidAll ? [<T key="v" size={13}>{sm.cancel ? "Cancel the order" : "Void whole order"}{sm.reason ? ": " + sm.reason : ""}</T>] : [...(sm.added || []).map((i: any, k: number) => <T key={"a" + k} size={13}>+ {i.qty} × {i.name}</T>), ...(sm.voided || []).map((i: any, k: number) => <T key={"v" + k} size={13}>Void {i.qty} × {i.name}</T>), ...(sm.changes || []).map((ch: string, k: number) => <T key={"c" + k} size={13}>{ch}</T>)]; })()}
        </Callout> : null}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
          {!cart.length ? <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1, padding: 16 }}>{/* an empty cart: a quiet placeholder */}
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: R.tile, borderWidth: 1, borderStyle: "dashed", borderColor: C.line }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.bg2, alignItems: "center", justifyContent: "center" }}><Icon name="basket" size={28} color={C.mut2} /></View></View></View>
            : cart.map((l, i) => { const sent = !!l.saved && l.qty <= (l.saved || 0), tag = live_eo ? (st === "void" ? ["Void", C.bad] : st === "returned" || st === "refund" ? ["Returned", C.bad] : sent && ["active", "pending"].includes(st) ? ["Sent", C.ok] : null) : null;
              // swipe an unsent line left to delete it; at 1, − turns into a red bin that removes it (as the web POS). A past order shown (preview): its lines can't be changed.
              // Void / Return open: a tap picks the item (shown selected) or takes it off
              const step = !ro && !sent && !preview && !vr, on = vr && !!vrSel[i];
              return <SwipeRow key={i} enabled={!ro && !sent && !preview} onDelete={() => dropLine(i)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: on ? 14 : 16, paddingVertical: on ? 9 : 11, borderBottomWidth: on ? 2 : 1, borderColor: on ? C.brand500 : C.line2, ...(on ? { borderWidth: 2 } : {}), backgroundColor: on ? C.brand50 : live_eo && !l.saved && !ro ? C.brand50 : C.card }}>
                {step ? null : <T size={14} color={C.mut} style={{ minWidth: 26 }}>{l.qty}×</T>}
                <Pressable accessibilityRole="button" accessibilityLabel={l.name} accessibilityState={vr ? { selected: on } : undefined} onPress={() => (preview ? undefined : vr ? pickVr(i) : tapLine(i))} onLongPress={preview || vr ? undefined : () => discLine(i)} delayLongPress={450} style={{ flex: 1, minWidth: 0 }}>
                  <T w="m" size={14.5} numberOfLines={2}>{l.name}{tag ? <T w="s" size={11} color={tag[1] as string}>{"  " + tag[0]}</T> : null}</T>
                  {/* the modifiers one under the other, pushed in under the name, each with its price on the right */}
                  {(l.options || []).length ? optRows(l.options!).map((o, k) => <View key={k} style={{ flexDirection: "row", gap: 8, paddingLeft: 12 }}>
                      <T size={12.5} color={C.mut} style={{ flex: 1 }} numberOfLines={1}>{(o.n > 1 ? o.n + "× " : "") + o.name}</T>{o.price ? <T size={12.5} color={C.mut}>+{money(S, o.price)}</T> : null}</View>)
                    : l.mods && !l.note ? <T size={12.5} color={C.mut} style={{ paddingLeft: 12 }}>{l.mods}</T> : null}
                  {/* the item's discounts, each on its own line (name left, amount right), then the item's total (as the web POS) */}
                  {(() => { const f = (+l.price || 0) * (+l.qty || 0), rows = l.discs?.length ? l.discs.map(d => [d.name + (d.pct || d.rate ? ` (${d.pct || d.rate}%)` : ""), d.pct ? f * d.pct / 100 : +(d.amt || 0)] as [string, number]) : l.disc ? [["Discount" + (l.discPct ? ` (${l.discPct}%)` : ""), +(l.disc || 0)] as [string, number]] : [];
                    return rows.length ? <>{rows.map(([n, a], k) => <View key={"d" + k} style={{ flexDirection: "row", gap: 8 }}><T size={12.5} color={C.ok} style={{ flex: 1 }} numberOfLines={1}>{n}</T><T size={12.5} color={C.ok}>−{money(S, a)}</T></View>)}
                      <View style={{ flexDirection: "row", gap: 8 }}><T w="s" size={13} style={{ flex: 1 }}>Total</T><T w="s" size={13}>{money(S, lineNet(l))}</T></View></> : null; })()}
                  {/* the item's note is the last line under the item */}
                  {l.note ? <T size={12.5} color={C.mut} style={{ fontStyle: "italic" }}>Note: {l.note}</T> : null}</Pressable>
                {!step ? null : <Stepper value={l.qty - (l.saved || 0)} lessBin={l.qty - (l.saved || 0) <= 1} onLess={() => (l.qty - (l.saved || 0) <= 1 ? dropLine(i) : qty(i, -1))} onMore={() => qty(i, 1)} lessLabel={(l.qty - (l.saved || 0) <= 1 ? "Remove " : "Less ") + l.name} moreLabel={"More " + l.name} h={38} />}
                <T w="m" size={14.5} style={{ width: 72, textAlign: "right" }}>{money(S, +(l.disc || 0) ? (+l.price || 0) * (+l.qty || 0) : lineNet(l))}</T>
                {/* the line's buttons, over it: each one opens its window; ✕ closes them */}
                {lineBar === i && !ro && !preview && !vr ? (() => { const acts = lineActs(i); return acts.length ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, backgroundColor: C.card }}>
                  {acts.map(a => <Btn key={a.label} height={46} style={{ flex: 1 }} label={a.label} onPress={() => { setLineBar(null); a.onPress(); }} />)}
                  <IconBtn kind="ghost" icon="x" label="Close" onPress={() => setLineBar(null)} /></View> : null; })() : null}
              </SwipeRow>; })}
        </ScrollView>
        <View style={{ paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: C.line, gap: 4 }}>
          {/* several order discounts: one line each; one: its name and its % (as the web POS) */}
          {t.discs ? t.discs.map((z, k) => <Row key={"d" + k} l={z.name + (z.pct ? ` (${z.pct}%)` : "")} r={"−" + money(S, z.amount)} muted />) : t.disc ? <Row l={t.promo ? t.promo.name : (() => { if (!disc) return "Discount"; const st = disc.setId ? dsAll(S).find(d => d.id === disc.setId) : null, isP = st ? st.type !== "fixed" : disc.type === "pct", v = st ? (st.open ? +(disc.setVal || 0) : +st.amount || 0) : +disc.value || 0;
            return (st?.name || disc.name || "Discount") + (isP ? ` (${v}%)` : ""); })()} r={"−" + money(S, t.disc)} muted /> : null}
          {t.charges.map(ch => <Row key={ch.id} l={ch.name} r={money(S, ch.amount)} muted />)}
          <Row l="Subtotal" r={money(S, t.net)} muted />
          <Row l="Tax" r={money(S, t.tax)} muted />
          {t.rnd ? <Row l="Rounding" r={money(S, t.rnd)} muted /> : null}
          {money2(S, t.total) ? <Row l="" r={"≈ " + money2(S, t.total)} muted /> : null}
        </View>
        <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 2 }}>
          {erPending(live_eo) ? <>
            <Btn kind="danger" height={56} style={{ flex: 1 }} label="Decline Changes" onPress={() => erDecide(false)} />
            <Btn kind="primary" height={56} style={{ flex: 2 }} label="Accept Changes" onPress={() => erDecide(true)} />
          </> : st === "pending" ? <>
            <Btn kind="danger" height={56} style={{ flex: 1 }} label="Decline" onPress={decline} />
            <Btn kind="primary" height={56} style={{ flex: 2 }} label="Accept" onPress={accept} />
          </> : ro ? <Callout tone={st === "closed" ? "ok" : st === "void" || st === "merged" ? "gray" : "bad"} style={{ flex: 1, height: 56, paddingVertical: 0, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <T w="m" size={14} numberOfLines={1} style={{ flex: 1 }} color={st === "closed" ? C.ok : st === "void" || st === "merged" ? C.ink2 : C.bad800}>
              {st === "closed" ? ["Paid", live_eo!.payment?.method || live_eo!.payment?.type].filter(Boolean).join(" · ") : st === "void" ? ["Voided", live_eo!.voidReason, live_eo!.handledBy ? "by " + live_eo!.handledBy : ""].filter(Boolean).join(" · ")
                : st === "merged" ? "Merged into " + (S.orders.find(y => y.id === live_eo!.mergedInto)?.ref || "another order") : [st === "declined" ? "Declined" : "Returned", live_eo!.voidReason].filter(Boolean).join(" · ")}</T>
            <T w="s" size={17} color={st === "closed" ? C.ok : st === "void" || st === "merged" ? C.ink2 : C.bad800} style={st === "void" || st === "declined" || st === "merged" ? { textDecorationLine: "line-through" } : undefined}>{(st === "closed" || st === "void" || st === "declined" || st === "merged" ? "" : "−") + money(S, t.total)}</T></Callout>
          : preview ? <>{/* a past order shown from the customer window: the bin puts the cart back; Reorder saves the customer window and keeps the items */}
            <IconBtn icon="trash" label="Clear cart" size={56} iconSize={22} color={C.bad} onPress={unpreview} />
            <Btn kind="primary" height={56} onPress={() => goRef.current?.()} style={{ flex: 1, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 18 }}>
              <T w="s" size={17} color={C.onBrand}>Reorder</T><T w="s" size={17} color={C.onBrand}>{money(S, t.total)}</T></Btn></>
          : (() => { // an open order with changes: Save; a delivery is paid (TOTAL) once it's dispatched: until then its driver and Dispatch
            const dirty = !!live_eo && (unsent || edited()), payOk = dirty || !(live_eo && otype === "delivery" && !live_eo.dispatchedAt);
            return <>
            {/* Save: keeps the order open and starts a new one (an In-Store order needs a table); Kitchen saves too but leaves the order in the cart */}
            {/* Clear: a tap asks first, then empties a new order's cart (as the web POS and the call center) */}
            {!live_eo && cart.length ? <IconBtn icon="trash" label="Clear cart" size={56} iconSize={22} color={C.bad} onPress={() => setSure({ text: "Clear the cart? Its items are removed.", ok: "Clear", go: reset })} /> : null}
            {live_eo ? (dirty ? <Btn height={56} style={{ flex: 1 }} label="Save" onPress={() => saveOrder()} />
              : !payOk ? <>
                <Btn height={56} style={{ flex: 1 }} label={live_eo.driverName ? "Driver: " + live_eo.driverName : "Assign Driver"} onPress={() => setDlg(<DriverPick x={x} o={live_eo} onDone={() => setDlg(null)} />)} />
                <Btn kind="primary" height={56} style={{ flex: 1 }} label="Dispatch" onPress={() => { const now = new Date().toISOString(); write("orders", live_eo.id, { dispatchedAt: now, updatedAt: now }); }} /></> : null)
              : !noTable ? <Btn height={56} style={{ flex: 1 }} label="Save" disabled={!cart.length} onPress={() => saveOrder()} /> : null}
            {payOk ? <Btn kind="primary" height={56} disabled={!cart.length} onPress={pay} style={{ flex: 2, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 18 }}>
              <T w="s" size={17} color={C.onBrand}>TOTAL</T><T w="s" size={17} color={C.onBrand}>{money(S, t.total)}</T></Btn> : null}
          </>; })()}
        </View>
      </View>

      {/* ---------- menu ---------- */}
      <View style={{ width: menuW, paddingHorizontal: PADX, paddingTop: 12, gap: GAP }}>
        <View style={{ flexDirection: "row", gap: AG }}>
          {acts.map((a, i) => (
            <Btn key={a} kind="primary" height={ab} onPress={() => action(a, CART_W + PADX + i * (ab + AG) + ab / 2)}
              style={[{ width: ab, borderRadius: R.tile, gap: 7, paddingHorizontal: 0 }, pop?.k === a ? { borderWidth: 3, borderColor: C.onBrandRing } : null]}>{/* the open one: a blue-300 ring */}
              <DuoIcon name={BTN[a]} size={26} color={C.onBrand} /><T w="m" size={13} color={C.onBrand}>{a}</T>
              {a === "Retrieve" && heldN ? <Count n={heldN} edge={C.bg2} style={{ position: "absolute", top: -6, right: -6 }} /> : null}
            </Btn>))}
        </View>
        <Input icon="search" value={q} onChangeText={setQ} onClear={() => setQ("")} placeholder="Search items" accessibilityLabel="Search items" height={44} />
        <View style={{ flex: 1 }} onLayout={e => setGrid({ w: Math.floor(e.nativeEvent.layout.width), h: Math.floor(e.nativeEvent.layout.height) })}>
          {!m.tops.length ? <T color={C.mut} style={{ padding: 20 }}>No POS menu at this store.</T> : null}
          {q.trim() && !items.length ? <T color={C.mut} style={{ padding: 20 }}>No items match.</T> : null}
          {grid.w ? <ScrollView pagingEnabled={false} snapToInterval={fit.h * fit.rows + TG * fit.rows} decelerationRate="fast" showsVerticalScrollIndicator={false}
            onMomentumScrollEnd={e => setPage(Math.round(e.nativeEvent.contentOffset.y / (fit.h * fit.rows + TG * fit.rows)))}
            contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", columnGap: TG, rowGap: TG }}>
            {tiles.map((it: any, k: number) => it.back
              ? <Pressable key="back" accessibilityRole="button" accessibilityLabel="Back" onPress={() => setCat(m.parentOf(top))}
                  style={({ pressed }) => [tileSurface(pressed), { width: fit.w, height: fit.h, alignItems: "center", justifyContent: "center", gap: 4 }]}>
                  <Icon name="back" size={26} color={C.ink2} /><T w="m" size={14} color={C.ink2}>Back</T></Pressable>
              : it.sub ? <Tile key={it.sub.id} w={fit.w} h={fit.h} name={it.sub.name} img={it.sub.imageUrl} onPress={() => { setQ(""); setCat(it.sub.id); }} />
              : <Tile key={it.id + k} w={fit.w} h={fit.h} name={it.name} img={it.imageUrl} oos={prodOos(x, it)} sub={it.pricingMethod === "open" ? "Open price" : (kidsOf(x, it).length ? "From " : "") + money(S, tilePrice(x, it))}
                  onPress={() => add(it)} />)}
          </ScrollView> : null}
        </View>
        {pages > 1 ? <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: -6 }}>{Array.from({ length: pages }, (_, i) => <View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === page ? C.brand600 : C.line }} />)}</View> : null}
        <Card style={{ flexDirection: "row", height: 56, marginBottom: 16, justifyContent: "space-evenly", alignItems: "center" }}>{/* one white box, black text */}
          {([["grid", "Functions"], ["list", "Orders"], ["table", "Tables"], ["scooter", "Pickup & Delivery"], ["plus", "New"]] as const).map(([ic, l]) => (
            <Btn key={l} kind="ghost" height={46} onPress={() => { closePop(); if (l === "New") { setDlg(null); setCat(""); reset(); } else if (l === "Orders") ordersPage(); else if (l === "Functions") setMore(v => !v);   // New: every window closes, back to the menu
                else if (l === "Tables") tablesPage(); else pdBoard(); }}
              style={{ flexDirection: "row", gap: 8, paddingHorizontal: 10 }}>
              <DuoIcon name={ic} size={22} /><T w="m" size={14.5} color={C.ink} numberOfLines={1}>{l}</T>
              {l === "Pickup & Delivery" && pdN ? <Count n={pdN} edge={C.card} style={{ position: "absolute", top: -2, right: -8 }} /> : null}
            </Btn>))}
        </Card>
      </View>

      {pop ? <Popover ax={pop.ax} top={insTop + 12 + ab} width={pop.k === "Discount" ? 540 : pop.k === "Retrieve" ? 580 : pop.k === "Tags" || pop.k === "Charges" ? 400 : 370} maxX={W} onClose={() => setPop(null)}>
        {pop.k === "Tags" ? <TagsPop S={S} init={tagInit} maxH={H - (insTop + 12 + ab + 8) - 140} onDone={tagsDone} />
          : pop.k === "Retrieve" ? <HeldPop held={held} cur={cur} label={heldLabel} maxH={H - (insTop + 12 + ab + 8) - 80} onPick={retrieve} onDelete={delHeld} onClose={() => setPop(null)} />
          : pop.k === "Discount" ? <DiscountPop x={x} cart={cart} cur={cur} sym={sym} allowPct={allowPct} allowAmt={allowAmt} init={disc} coupon={couponCheck} onDone={d => { setPop(null); if (d !== undefined) setDisc(d); }} />
          : pop.k === "Charges" ? <ChargesPop x={x} cur={cur} picked={picked} open={openCh} onDone={r => { setPop(null); if (r) { setPicked(r.picked); setOpenCh(r.open); } }} />
          : <NotesPop init={notes} onDone={r => { setPop(null); if (r) setNotes(r); }} />}
      </Popover> : null}

      {typeOpen ? <Pressable accessibilityRole="button" accessibilityLabel="Close" style={{ position: "absolute", inset: 0, zIndex: 40 } as any} onPress={() => setTypeOpen(false)}>
        <View style={[menuSurface(), { position: "absolute", left: 40, top: insTop + 46, width: 230, padding: 6 }]}>
          {types.map(k => <MenuItem key={k} selected={k === otype} onPress={() => pickType(k)} style={k === otype ? { backgroundColor: C.brand50 } : undefined}>
            <Icon name={k === "delivery" ? "scooter" : k === "dinein" ? "store" : "bag"} size={20} color={k === otype ? C.brand600 : C.ink2} /><T w="m" size={15} color={k === otype ? C.brand600 : C.ink}>{TYPE_LBL[k]}</T></MenuItem>)}
        </View></Pressable> : null}
      {more && (
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={{ position: "absolute", inset: 0 } as any} onPress={() => setMore(false)}>
          <View style={[menuSurface(), { position: "absolute", left: CART_W + PADX, bottom: 80, width: 280, padding: 6 }]}>
            <View style={{ paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line2, marginBottom: 4 }}><T w="s" size={15}>{cashier?.name || device!.name}</T><T size={12.5} color={C.mut}>{[branch?.name, device!.name].filter(Boolean).join(" · ")}</T></View>
            <MenuItem icon="till" label={openShift(x) ? "Close Till" : "Open Till"} onPress={() => { setMore(false); if (!can(S, cashier, "pos_shift")) return say("Your role doesn't allow opening or closing the till."); tillDlg(); }} />
            <MenuItem icon="dayend" label="End of Day" onPress={() => { setMore(false); if (!can(S, cashier, "pos_endday")) return say("Your role doesn't allow ending the day."); const b = endDayBlock(x); if (b) return say(b); setDlg(<EndDayDialog x={x} onDone={m => { setDlg(null); done(m); }} />); }} />
            {giftTypes(S).length ? <MenuItem icon="tag" label="Sell Gift Card" onPress={() => { setMore(false); void sellGift(); }} /> : null}
            {types.includes("delivery") ? <MenuItem icon="scooter" label="Drivers" onPress={() => { setMore(false); setDlg(<DriversDialog x={x} onOpen={openFrom} onClose={() => setDlg(null)} />); }} /> : null}
            <MenuItem icon="chart" label="Reports" onPress={() => { setMore(false); if (!can(S, cashier, "pos_reports") && !can(S, cashier, "pos_endday")) return say("Your role doesn't allow POS reports."); setDlg(<ReportsDialog x={x} say={say} onClose={() => setDlg(null)} />); }} />
            <MenuItem icon="device" label="Printers & Devices" onPress={() => { setMore(false); if (!can(S, cashier, "pos_settings")) return say("Your role doesn't allow device settings."); setDlg(<PrintersDialog x={x} onClose={() => setDlg(null)} />); }} />
            <MenuItem icon={sound ? "sound" : "mute"} label={sound ? "Sound On" : "Sound Off"} onPress={() => setSound(!sound)} />
            <MenuItem icon="sync" label="Sync Now" onPress={() => { setMore(false); reload(); say(online ? "Syncing…" : "No connection"); }} />
            <MenuItem icon={getTheme() === "dark" ? "moon" : getTheme() === "system" ? "device" : "sun"} label={"Theme · " + THEME_LBL[getTheme()]} onPress={() => { setMore(false); setDlg(<ThemeDialog onClose={() => { setDlg(null); setMore(true); }} />); }} />{/* a page with the three choices, as the web POS; closing it goes back to Functions */}
            <Divider style={{ marginVertical: 4, marginHorizontal: 8 }} />
            <MenuItem icon="logout" label="Sign Out" danger onPress={() => { setMore(false); reset(); setCashier(null); }} />
          </View>
        </Pressable>)}
      {vr && live_eo ? <VoidReturnDialog x={x} o={live_eo} area={panelArea} sel={vrSel} setSel={f => setVrSel(q => f(q))} onDone={msg => { setVr(false); setVrSel([]); if (msg) { done(msg); reset(); } }} /> : null}
      {dlgShown}
      {sure ? <Sheet title="Are you sure?" width={480} onClose={() => setSure(null)} footer={<><View style={{ flex: 1 }} />
        <Btn label="Cancel" height={48} onPress={() => setSure(null)} />
        <Btn kind="danger" height={48} label={sure.ok} onPress={() => { const g = sure.go; setSure(null); g(); }} /></>}>
        <T size={15} color={C.ink2}>{sure.text}</T>
      </Sheet> : null}
      <Bubble />
    </View>
  );
}

// a window written in place (not its own component): drawn from scratch each time, so a theme change reaches everything in it
const Live = ({ children }: { children: () => ReactNode }) => <>{children()}</>;
const Row = ({ l, r, muted }: { l: string; r: string; muted?: boolean }) =>
  <View style={{ flexDirection: "row", justifyContent: "space-between" }}><T size={muted ? 13 : 15} color={muted ? C.mut : C.ink}>{l}</T><T size={muted ? 13 : 15} color={muted ? C.mut : C.ink}>{r}</T></View>;

// menu tiles: always 6 across and 3 down, filling the menu exactly with the same gap across and down
function fitTiles(W: number, H: number, gap = TG) {
  const cols = 6, rows = 3;
  if (!W || !H) return { cols, rows, w: 100, h: 160 };
  return { cols, rows, w: (W - gap * (cols - 1)) / cols, h: (H - gap * (rows - 1)) / rows };
}
// a tile: the shared tile surface; the photo fills the whole width of the tile (cropped to fit) above a thin line, then the name on up to 3 lines and the price in blue;
// without a photo: a small tinted initial in the corner, the name larger (up to 3 lines) and the price under it (same tile size, so the grid stays put)
const TILE_TXT = 66;   // room under the photo: 3 lines of name + the price
const TAB: TextStyle = { fontVariant: ["tabular-nums"] };
function Tile({ w, h, name, img, sub, oos, onPress }: { w: number; h: number; name: string; img?: string; sub?: string; oos?: boolean; onPress: () => void }) {
  const ph = Math.max(10, Math.floor(Math.min(w, h - TILE_TXT)));
  const price = sub ? <T w="s" size={12.5} color={oos ? C.bad : C.brand} numberOfLines={1} style={TAB}>{oos ? "Out of stock" : sub}</T> : null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name + (sub ? ", " + sub : "")} disabled={oos} onPress={onPress}
      style={({ pressed }) => [tileSurface(pressed), { width: w, height: h, overflow: "hidden", opacity: oos ? 0.5 : 1 }]}>
      {img ? <>
        <View style={{ width: "100%", height: ph, backgroundColor: C.bg2, borderBottomWidth: 1, borderColor: C.line2, alignItems: "center", justifyContent: "center" }}>
          <Image source={{ uri: img }} style={{ width: "100%", height: ph }} resizeMode="cover" /></View>
        <View style={{ flex: 1, justifyContent: "space-between", paddingHorizontal: 10, paddingTop: 5, paddingBottom: 6 }}>
          <T w="m" size={12.5} numberOfLines={3} style={{ lineHeight: 15 }}>{name}</T>{price}</View>
      </> : <View style={{ flex: 1, justifyContent: "space-between", gap: 8, padding: 10 }}>
        <View style={{ width: 30, height: 30, borderRadius: R.md, backgroundColor: C.brand50, alignItems: "center", justifyContent: "center" }}>
          <T w="s" size={14} color={C.brand600}>{String(name || "").trim().charAt(0).toUpperCase()}</T></View>
        <View style={{ gap: 3 }}><T w="s" size={14.5} numberOfLines={3} style={{ lineHeight: 18 }}>{name}</T>{price}</View>
      </View>}
    </Pressable>
  );
}
// a line's options, the same ones counted together: [{ name, n, price }]
const optRows = (opts: { name: string; price?: number }[]) => { const r: { name: string; n: number; price: number }[] = [];
  opts.forEach(o => { const x = r.find(y => y.name === o.name); if (x) { x.n++; x.price += +(o.price || 0); } else r.push({ name: o.name, n: 1, price: +(o.price || 0) }); }); return r; };

