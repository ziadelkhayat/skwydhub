// Call center order screen, rebuilt on the Tremor Dashboard frame (/call-center/order, ?id= an order, ?held= a new one with the
// phone typed on the board or a reorder). The menu on the left (brand and store, search, categories, items), the order on the
// right (customer, cart, totals, Send / Save draft / Accept / Decline / Send changes). How it works is unchanged (cc-lib.tsx);
// the windows are the template's dialogs and drawers (cc-ui.tsx).
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { RiArchive2Line, RiArrowLeftLine, RiCloseLine, RiDeleteBinLine, RiEBike2Line, RiFileList3Line, RiForbidLine, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line,
  RiRestaurant2Line, RiStickyNoteLine, RiUserLine } from "@remixicon/react";
import { sb } from "@/lib/supabase";
import { coSet, money } from "@/lib/util";
import { chName, srcName } from "@/lib/channel";
import { nm } from "@/lib/i18n";
import { money2 } from "@/pos/lib/pos";
import { CC, histOf } from "@/pos/ui/customer-lib";
import { extraSt } from "@/pos/ui/status-lib";
import { addrJoin, addrSplit } from "@/skwyd/pages/cc-addr";
import { dayOf, dmy, hm } from "@/skwyd/pages/em";
import { bizDateOf } from "@/skwyd/ui/date-lib";
import { camel } from "@/skwyd/pages/orders-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Divider } from "@/portal/dashboard/src/components/Divider";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { dropNote, useCcOrder, useNotes, type PickIn, type PickOut, type Ui } from "../cc-lib";
import { ChargesDrawer, ConfirmDialog, HistoryDrawer, ItemDiscDrawer, ModsDialog, NotesDrawer, OrderDiscDrawer, PriceDialog, ReasonDialog, TagsDrawer, VariantDialog } from "./cc-ui";

type Ask = { k: "mods"; o: PickIn; done: (r: PickOut | null) => void }
  | { k: "var"; name: string; setName: string; list: { name: string; price: number; id: string; oos?: boolean }[]; money: (n: number) => string; done: (id: string | null) => void }
  | { k: "price"; name: string; money: (n: number) => string; done: (v: number | null) => void }
  | { k: "yes"; text: string; ok: string; danger?: boolean; done: (v: boolean) => void };
type C = NonNullable<ReturnType<typeof useCcOrder>>;
const DOT: Record<string, Parameters<typeof Badge>[0]["variant"]> = { "bg-emerald-500": "success", "bg-blue-500": "default", "bg-amber-500": "warning", "bg-red-500": "error" };

/** the route: loads the order (?id) or starts a new one (?held: what the board or a reorder left in this tab) */
export default function CcOrderPage() {
  const [sp] = useSearchParams(), id = sp.get("id") || "", nav = useNavigate(), [o, setO] = useState<any>(id ? undefined : null), [err, setErr] = useState<[string, string] | null>(null);
  const [seenId, setSeenId] = useState(id);
  if (id !== seenId) { setSeenId(id); setO(id ? undefined : null); }
  useEffect(() => { if (!id) return; let off = false;
    void sb.from("orders").select("*").eq("id", id).maybeSingle().then(({ data, error }) => { if (off) return; if (error || !data) setErr([id, error ? "Couldn't load this order. Check your connection and try again." : "This order isn't there anymore."]); else setO(camel(data)); });
    return () => { off = true; }; }, [id]);
  const k = sp.toString(), init = useMemo(() => { if (!sp.get("held")) return null; try { const v = JSON.parse(sessionStorage.getItem("skwydCcInit") || "null"); sessionStorage.removeItem("skwydCcInit"); return v; } catch { return null; } }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  if (id && err?.[0] === id) return <div className="py-16 text-center"><p className="text-sm text-gray-500">{err[1]}</p><Button variant="secondary" className="mt-4" onClick={() => { void nav("/call-center"); }}>Back to Call center</Button></div>;
  if (o === undefined) return <p className="text-sm text-gray-500">Loading…</p>;
  return <Screen key={k || "new"} order={o} init={init} onNav={to => { void nav(to); }} onClose={() => { void nav("/call-center"); }} />;
}

function Screen({ order, init, onNav, onClose }: { order: any; init: any; onNav: (to: string) => void; onClose: () => void }) {
  const [ask, setAsk] = useState<Ask | null>(null), [lineIx, setLineIx] = useState<number | null>(null);
  const ui: Ui = {
    pickMods: o => new Promise(res => { const links = (o.links || []).filter(l => (o.options || []).some(x => x.modifierId === l.modifierId));
      if (!links.length && !o.askNote && !o.edit) return res({ options: [], unitPrice: +o.basePrice || 0, mods: "" });
      setAsk({ k: "mods", o, done: r => { setAsk(null); res(r); } }); }),
    pickVariant: o => new Promise(res => { const list = (o.variants || []).filter(v => v && v.name); if (list.length < 2) return res(list[0] && !list[0].oos ? list[0] : null);
      setAsk({ k: "var", name: o.name, setName: o.setName, money: o.money, list: list.map((v, i) => ({ name: v.name, price: +v.price || 0, id: String(v.id ?? i), oos: !!v.oos })),
        done: id => { setAsk(null); res(id == null ? null : list.find((v, i) => String(v.id ?? i) === id && !v.oos) || null); } }); }),
    askPrice: o => new Promise(res => setAsk({ k: "price", name: o.name, money: o.money, done: v => { setAsk(null); res(v); } })),
    confirm: (text, ok = "Confirm", danger = false) => new Promise(res => setAsk({ k: "yes", text, ok, danger, done: v => { setAsk(null); res(v); } })),
  };
  const C = useCcOrder({ order, init, onNav, onClose, ui });
  if (!C) return <p className="text-sm text-gray-500">Loading the menu…</p>;
  const { s, D, o } = C, sym = String(coSet().currencySymbol || "").trim() || "$";
  return (
    <>
      <Header C={C} onClose={onClose} />
      <div className="mt-5 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Menu C={C} />
        <OrderPanel C={C} onLine={setLineIx} />
      </div>

      {C.dlg === "cust" && <CustomerDrawer C={C} />}
      {C.hist && <HistoryDrawer list={C.past} money={money} when={t => dmy(dayOf(t, C.tz)) + " · " + hm(t, C.tz)} place={r => [nm(s.brands.find(b => b.id === r.brand_id)), nm(s.branches.find(b => b.id === r.branch_id))].filter(Boolean).join(" / ")}
        onPick={r => { C.setPrevO(r); C.setHist(false); C.setDlg(""); }} onClose={() => C.setHist(false)} />}
      {lineIx != null && C.cart[lineIx] && <LineDrawer C={C} ix={lineIx} onClose={() => setLineIx(null)} />}
      {C.dlg === "disc" && C.discSel.length > 0 && <ItemDiscDrawer sets={C.itemSets} money={money} sym={sym} coupon={C.hasCoupons ? C.couponCheck : undefined} onClose={() => C.setDlg("")}
        lines={C.discSel.map(ix => ({ idx: ix, name: C.iNm(C.cart[ix]), qty: +C.cart[ix].qty || 1, price: +C.cart[ix].price || 0, disc: +C.cart[ix].disc || undefined, discPct: +C.cart[ix].discPct || undefined, discs: C.cart[ix].discs }))}
        onDone={C.applyItemDisc} />}
      {C.dlg === "disc" && !C.discSel.length && <OrderDiscDrawer sets={C.orderSets} every={C.dsSets} initList={C.discPicks} sub={C.calc.gross} money={money} sym={sym} saveOf={C.saveOf} offOf={C.offOf}
        coupon={C.hasCoupons ? C.couponCheck : undefined} onDone={l => { if (l === undefined) C.setDlg(""); else C.applyOrderDisc(l); }} />}
      {C.dlg === "chg" && <ChargesDrawer list={D.chList} money={money} picked={C.picked.map(c => c.id)} open={C.open} onDone={v => { if (v) { C.setChg(new Set(v.picked)); C.setOpen(v.open); } C.setDlg(""); }} />}
      {C.dlg === "notes" && <NotesDrawer init={{ kitchen: C.notes, receipt: C.rnotes }} onDone={v => { if (v) { C.setNotes(v.kitchen); C.setRNotes(v.receipt); } C.setDlg(""); }} />}
      {C.dlg === "tags" && <TagsDrawer settings={s.settings} init={C.tagsNow} onDone={ids => { if (ids) void C.saveTags(ids); C.setDlg(""); }} />}
      {C.dlg === "void" && <ReasonDialog title="Void order" ok="Void order" reasons={C.reasons} onClose={() => C.setDlg("")} onGo={why => { void C.sendVoid(why); }} />}
      {C.dlg === "cancel" && <ReasonDialog title="Cancel order" ok="Cancel order" reasons={C.reasons} onClose={() => C.setDlg("")} onGo={why => { void C.sendCancel(why); }} />}
      {C.dlg === "reason" && <ReasonDialog title={o?.status === "review" ? "Decline order" : "Cancel order"} ok={o?.status === "review" ? "Decline order" : "Cancel order"} reasons={C.reasons}
        onClose={() => C.setDlg("")} onGo={why => { C.setDlg(""); void C.setStatus("declined", why); }} />}

      {ask?.k === "mods" && <ModsDialog o={ask.o} onDone={ask.done} />}
      {ask?.k === "var" && <VariantDialog name={ask.name} setName={ask.setName} list={ask.list} money={ask.money} onDone={ask.done} />}
      {ask?.k === "price" && <PriceDialog name={ask.name} money={ask.money} onDone={ask.done} />}
      {ask?.k === "yes" && <ConfirmDialog text={ask.text} ok={ask.ok} danger={ask.danger} onDone={ask.done} />}
      <Notes />
    </>
  );
}

/* ---------------- the top: back, the order, its status; the brand and store ---------------- */
function Header({ C, onClose }: { C: C; onClose: () => void }) {
  const { D, o } = C, st = o ? (extraSt(o) || C.dlvSt(o)?.[0] || C.stLabel) : "", dot = o ? (C.dlvSt(o)?.[1] || "") : "";
  return (
    <>
      <Link to="/call-center" onClick={e => { e.preventDefault(); onClose(); }} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiArrowLeftLine className="size-4" aria-hidden="true" />Call center</Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{o ? `Order ${C.ccLabel(o)}` : "New order"}</h1>
            {o && <Badge variant={DOT[dot] || (["declined", "void"].includes(o.status) ? "error" : o.status === "closed" ? "success" : ["draft"].includes(o.status) ? "neutral" : "warning")}>{st}</Badge>}
            {C.erWait && <Badge variant="warning">Change waiting for the store</Badge>}
          </div>
          <p className="mt-1 text-sm text-gray-500">{o ? `${chName(o)}${srcName(o) ? " · " + srcName(o) : ""}${o.agent ? " · taken by " + o.agent : ""}` : "Take the customer's order and send it to the store that prepares it."}</p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {D.brands.length > 0 && <Select value={C.brand} onValueChange={v => { C.setBrand(v); C.setBranch(""); C.setCat(""); }} disabled={C.locked}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Brand"><SelectValue placeholder="Choose brand…" /></SelectTrigger>
            <SelectContent>{D.brands.map(b => <SelectItem key={b.id} value={b.id}>{nm(b)}</SelectItem>)}</SelectContent></Select>}
          <Select value={C.branch} onValueChange={v => { C.setBranch(v); C.setCat(""); if (v) C.reprice(v, C.type); }} disabled={C.locked || (D.brands.length > 0 && !C.brand)}>
            <SelectTrigger className="w-full sm:w-56" aria-label="Store"><SelectValue placeholder="Choose store…" /></SelectTrigger>
            <SelectContent>{D.branches.map(b => <SelectItem key={b.id} value={b.id}>{nm(b)}{C.brOpen(b, C.tz) ? "" : " · closed now"}</SelectItem>)}</SelectContent></Select>
        </div>
      </div>
      {/* the order type and the order's windows */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-gray-200 p-0.5 dark:border-gray-800" role="radiogroup" aria-label="Order type">
          {([["pickup", "Pickup", RiArchive2Line], ["delivery", "Delivery", RiEBike2Line]] as const).map(([k, t, Ic]) => { const on = (C.prevO ? C.prevO.type : C.type) === k;
            return <button key={k} type="button" role="radio" aria-checked={on} disabled={C.typeLocked || !!C.prevO} onClick={() => { if (k !== C.type) { C.setType(k); C.reprice(C.branch, k); } if (k === "delivery") C.setDlg("cust"); }}
              className={cx("flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed", on ? "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-50" : "text-gray-500 hover:text-gray-900 disabled:hover:text-gray-500 dark:hover:text-gray-50")}>
              <Ic className="size-4" aria-hidden="true" />{t}</button>; })}
        </div>
        {([[o?.status === "pending" ? "cancel" : "void", o?.status === "pending" ? "Cancel order" : "Void", RiForbidLine, false, !C.ro && ["active", "pending"].includes(o?.status)],
          ["disc", "Discount", RiPercentLine, C.hasDisc, !C.ro && C.ccCanDisc], ["chg", "Charges", RiMoneyDollarCircleLine, !!C.chg?.size, !C.ro && C.cart.length > 0],
          ["notes", "Notes", RiStickyNoteLine, !!(C.notes || C.rnotes), !C.ro && C.cart.length > 0], ["tags", "Tags", RiPriceTag3Line, !!C.tags?.length, true]] as [any, string, typeof RiForbidLine, boolean, boolean][])
          .filter(z => z[0] !== "void" && z[0] !== "cancel" || z[4]).map(([k, t, Ic, on, can]) =>
            <Button key={k} variant="secondary" disabled={C.busy || !can} onClick={() => { if (k === "disc") C.setDiscSel([]); C.setDlg(k); }} className={cx("gap-1.5", (k === "void" || k === "cancel") && "text-red-600 dark:text-red-500", on && can && "border-blue-500 text-blue-600 dark:border-blue-500 dark:text-blue-500")}>
              <Ic className="-ml-0.5 size-4" aria-hidden="true" />{t}{on && can ? <span className="size-1.5 rounded-full bg-blue-500" aria-label="on" /> : null}</Button>)}
      </div>
      {C.discOff && <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">{C.discOff}.</p>}
    </>
  );
}

/* ---------------- the menu ---------------- */
function Menu({ C }: { C: C }) {
  const { D } = C;
  if (!C.branch || (D.brands.length && !C.brand)) return <Card className="flex min-h-80 flex-col items-center justify-center gap-2 text-center"><RiRestaurant2Line className="size-6 text-gray-400" aria-hidden="true" />
    <p className="font-medium text-gray-900 dark:text-gray-50">Choose the {D.brands.length && !C.brand ? "brand and the store" : "store"}</p><p className="max-w-sm text-sm text-gray-500">Pick them at the top right to see the call center menu and its prices.</p></Card>;
  if (C.ro) return <Card className="flex min-h-80 items-center justify-center text-sm text-gray-500">This order can't be changed here.</Card>;
  return (
    <Card className="min-w-0 p-0">
      <div className="flex flex-col gap-3 border-b border-gray-200 p-4 dark:border-gray-800">
        <div className="flex gap-2"><Searchbar type="search" placeholder="Search items..." aria-label="Search items" value={C.q} onChange={e => C.setQ(e.target.value)} className="w-full" />
          {C.q && <Button variant="ghost" className="gap-1" onClick={() => C.setQ("")}><RiCloseLine className="size-4" aria-hidden="true" />Clear</Button>}</div>
        {!C.q.trim() && <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categories">
          {[{ id: "", name: "All items" }, ...C.cats].map(c => <button key={c.id || "all"} type="button" role="tab" aria-selected={C.cat === c.id} onClick={() => C.setCat(c.id)}
            className={cx("shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-sm font-medium transition", C.cat === c.id ? "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-400" : "border-gray-200 text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-900")}>
            {c.id ? nm(c as any) : c.name}</button>)}
        </div>}
      </div>
      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
        {C.shown.map(p => { const oos = D.oosOf(p), many = (p.variants || []).length > 0;
          return (
            <Card key={p.id} asChild className="flex flex-col overflow-hidden p-0 text-left transition hover:border-blue-500 hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-50 dark:hover:border-blue-500">
              <button type="button" disabled={oos} onClick={() => { void C.addProduct(p); }} aria-label={nm(p) + ", " + (oos ? "out of stock" : many ? "choose a variant" : money(D.price(p)))}>
                <span className="flex aspect-[4/3] w-full items-center justify-center bg-gray-50 dark:bg-gray-900">{p.imageUrl ? <img src={p.imageUrl} alt="" className="size-full object-cover" /> : <RiRestaurant2Line className="size-6 text-gray-400" aria-hidden="true" />}</span>
                <span className="flex flex-1 flex-col justify-between gap-1 p-3">
                  <span className="line-clamp-2 text-sm font-medium text-gray-900 dark:text-gray-50">{nm(p)}</span>
                  <span className={cx("text-sm font-semibold tabular-nums", oos ? "text-red-600 dark:text-red-500" : "text-blue-600 dark:text-blue-500")}>{oos ? "Out of stock" : many ? "Choose" : money(D.price(p))}</span>
                </span>
              </button>
            </Card>); })}
        {!C.shown.length && <p className="col-span-full py-12 text-center text-sm text-gray-500">{C.q ? "No items match." : C.cats.length ? "No items here." : "This store's call center menu is empty. Add categories and items under Sales channels."}</p>}
      </div>
    </Card>
  );
}

/* ---------------- the order: customer, cart, totals, actions ---------------- */
function OrderPanel({ C, onLine }: { C: C; onLine: (ix: number) => void }) {
  const { s, calc, prevO } = C, cs = C.custShown;
  const second = C.cart.length ? money2({ settings: s.settings } as any, calc.total) : "";
  const lineRow = (i: any, ix: number, click?: () => void) => { const f = (+i.price || 0) * (+i.qty || 1), disc = (i.discs || []).length > 0 || +i.disc > 0;
    const body = <>
      <span className="w-7 shrink-0 text-sm font-semibold tabular-nums text-blue-600 dark:text-blue-500">{+i.qty || 1}×</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-gray-900 dark:text-gray-50">{C.iNm(i)}</span>
        {(i.options || []).length ? <span className="block text-xs text-gray-500">{(i.options as any[]).map(C.oNm).join(", ")}</span> : C.baseMods(i.mods) ? <span className="block text-xs text-gray-500">{C.baseMods(i.mods)}</span> : null}
        {i.note ? <span className="block text-xs italic text-gray-500">{i.note}</span> : null}
        {disc && <span className="block text-xs text-emerald-600 dark:text-emerald-500">{(i.discs || []).length ? i.discs.map((d: any) => d.name).join(" + ") : "Discount"} −{money(f - C.lineNet(i))}</span>}
      </span>
      <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(C.lineNet(i))}{disc && <span className="block text-xs font-normal text-gray-400 line-through">{money(f)}</span>}</span>
    </>;
    return click ? <li key={ix}><button type="button" onClick={click} className={cx("flex w-full items-start gap-2 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-900", C.lineOn === ix && "bg-blue-50 dark:bg-blue-500/10")}>{body}</button></li>
      : <li key={ix} className="flex items-start gap-2 px-4 py-3">{body}</li>; };
  const row = (l: React.ReactNode, v: React.ReactNode, cls = "") => <div className={cx("flex justify-between gap-3", cls)}><span className="truncate">{l}</span><span className="shrink-0 tabular-nums">{v}</span></div>;
  return (
    <Card className="flex min-w-0 flex-col p-0 xl:sticky xl:top-7 xl:max-h-[calc(100dvh-3.5rem)]">
      {/* the customer: a tap opens their details */}
      <button type="button" onClick={() => C.setDlg("cust")} className="flex items-center gap-3 border-b border-gray-200 px-4 py-3 text-left hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-sm text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">{cs.name ? cs.name.trim()[0]?.toUpperCase() : <RiUserLine className="size-4" aria-hidden="true" />}</span>
        <span className="min-w-0 flex-1">{cs.name || cs.phone ? <><span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-50">{cs.name || cs.phone}</span>
          <span className="block truncate text-xs text-gray-500">{[cs.name ? cs.phone : "", cs.source, C.type === "delivery" && addrJoin(C.addr) ? addrJoin({ ...C.addr, label: "" }) : ""].filter(Boolean).join(" · ") || "Add the details"}</span></>
          : <span className="text-sm font-medium text-blue-600 dark:text-blue-500">Add customer</span>}</span>
        {C.cust?.blacklisted && <Badge variant="error">Blacklisted</Badge>}
      </button>
      {prevO && <div className="flex items-center justify-between gap-2 bg-gray-50 px-4 py-2 text-xs text-gray-600 dark:bg-gray-900 dark:text-gray-400"><span>Past order {prevO.ref || ""} · {dmy(dayOf(prevO.created_at, C.tz))}</span>
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => C.setPrevO(null)}>Close</Button></div>}
      {/* the cart */}
      <ul className="min-h-24 flex-1 divide-y divide-gray-100 overflow-y-auto dark:divide-gray-900">
        {prevO ? (prevO.items || []).filter((i: any) => !i.voided).map((i: any, ix: number) => lineRow(i, ix))
          : !C.cart.length ? <li className="px-4 py-10 text-center text-sm text-gray-500">No items yet. Pick items from the menu.</li>
          : C.cart.map((i, ix) => lineRow(i, ix, C.ro ? undefined : () => onLine(ix)))}
      </ul>
      {/* totals */}
      <div className="border-t border-gray-200 px-4 py-3 text-sm text-gray-500 dark:border-gray-800">
        {prevO ? row("Total", money(+prevO.total || 0), "text-base font-semibold text-gray-900 dark:text-gray-50") : <div className="space-y-1">
          {row("Subtotal", money(calc.gross))}
          {C.picks.map(p => <div key={p.z.coupon ? "c" + p.z.coupon.id : p.z.id}>{row(p.name + (p.pct ? ` (${p.pct}%)` : ""), p.why ? <span className="text-amber-600 dark:text-amber-500">{p.why}</span> : "−" + money(p.a))}</div>)}
          {C.promo && calc.disc > 0 && row(C.promo.name, "−" + money(calc.disc), "text-emerald-600 dark:text-emerald-500")}
          {!C.promo && !C.picks.length && calc.disc > 0 && row(C.oldDiscName + (C.discType === "pct" ? ` (${C.disc}%)` : ""), "−" + money(calc.disc))}
          {calc.charges.map(c => <div key={c.id}>{row(c.name, money(c.amount))}</div>)}
          {row("Tax", money(calc.tax))}
          {calc.rounding !== 0 && row("Rounding", money(calc.rounding))}
          <Divider className="my-2" />
          {row("Total", money(calc.total), "text-base font-semibold text-gray-900 dark:text-gray-50")}
          {second && <p className="text-right text-xs">≈ {second}</p>}
        </div>}
      </div>
      <Actions C={C} />
    </Card>
  );
}

function Actions({ C }: { C: C }) {
  const { o, prevO, busy } = C;
  const clear = async () => { if (await askClear()) C.clearCart(); };
  const askClear = () => new Promise<boolean>(res => { void Promise.resolve(window.confirm("Clear the cart? The order's discount, charges and tags go too; the customer and store stay.")).then(res); });
  let body: React.ReactNode = null;
  if (prevO) body = <>{!o && <Button className="flex-1 justify-between" onClick={() => { const r = prevO; C.setPrevO(null); void C.reorderPast(r); }}><span>Reorder</span><span className="tabular-nums">{money(+prevO.total || 0)}</span></Button>}</>;
  else if (!o || o.status === "draft") body = <>
    {C.cart.length > 0 && <Button variant="secondary" className="px-2.5 text-red-600 dark:text-red-500" aria-label="Clear cart" onClick={() => { void clear(); }}><RiDeleteBinLine className="size-4" aria-hidden="true" /></Button>}
    {o?.status === "draft" && <Button variant="secondary" disabled={busy} onClick={() => { void C.cancelDraft(); }}>Cancel draft</Button>}
    <Button variant="secondary" disabled={busy} onClick={() => { void C.save("draft"); }}>Save draft</Button>
    <Button className="flex-1 justify-between gap-3" disabled={busy || !C.cart.length || !C.sendReady} isLoading={busy} onClick={() => { void C.save("pending"); }}><span>Send order</span><span className="tabular-nums">{money(C.calc.total)}</span></Button></>;
  else if (o.status === "review") body = <><Button variant="destructive" disabled={busy} onClick={() => C.setDlg("reason")}>Decline</Button><Button className="flex-1" disabled={busy} onClick={() => { void C.setStatus("pending"); }}>Accept</Button></>;
  else if (["active", "pending"].includes(o.status)) body = C.erWait ? <p className="text-sm text-amber-600 dark:text-amber-500">The last change is waiting for the store to approve it.</p>
    : <Button className="flex-1" disabled={busy || !C.changed} isLoading={busy} onClick={() => { void C.save("keep" as any); }}>Send changes</Button>;
  if (!body) return null;
  const hint = !prevO && (!o || o.status === "draft") && C.cart.length > 0 && !C.sendReady ? "To send: " + [!C.phone && "phone", !C.name.trim() && "name", !C.source && "order source", !C.branch && "store", C.type === "delivery" && C.delMiss.length && "delivery address"].filter(Boolean).join(", ") : "";
  return <div className="border-t border-gray-200 p-4 dark:border-gray-800"><div className="flex flex-wrap gap-2">{body}</div>{hint && <p className="mt-2 text-xs text-gray-500">{hint}</p>}</div>;
}

/* ---------------- customer details ---------------- */
function CustomerDrawer({ C }: { C: C }) {
  const { D, o, cust, past, loy } = C, black = !!cust?.blacklisted, done = past.filter(x => x.status === "closed"), spent = done.reduce((a, x) => a + (+x.total || 0), 0);
  const srcLocked = C.ro || (!!o && !["callcenter", "pos"].includes(o.channel)), addrLocked = C.ro || (C.locked && !!o?.address), nHist = histOf(past).length;
  const codes = [...new Set([C.cc, ...CC.map(c => c[0])])];
  return (
    <Drawer open onOpenChange={v => !v && C.custCancel()}>
      <DrawerContent className="sm:max-w-xl">
        <DrawerHeader><DrawerTitle>Customer details</DrawerTitle><DrawerDescription className="mt-1 text-sm">The customer is looked up by phone. Required: phone, name and order source{C.type === "delivery" ? ", and the delivery address" : ""}.</DrawerDescription></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-6 overflow-y-auto px-6">
          <div className="space-y-4">
            <div className="space-y-2"><Label htmlFor="cc-phone">Phone<span className="text-red-600"> *</span></Label>
              <div className="flex gap-2">
                <Select value={C.cc} onValueChange={C.setCc} disabled={C.locked}><SelectTrigger className="w-44 shrink-0" aria-label="Country code"><SelectValue /></SelectTrigger>
                  <SelectContent>{codes.map(k => <SelectItem key={k} value={k}>{k} {CC.find(c => c[0] === k)?.[1] || ""}</SelectItem>)}</SelectContent></Select>
                <Input id="cc-phone" type="tel" inputMode="tel" autoFocus={!o} disabled={C.locked} value={C.num} onChange={e => C.setNum(e.target.value.replace(/[^\d+ ]/g, ""))} hasError={!!C.num && !!C.phone && C.phone.length < 8} />
              </div></div>
            <div className="space-y-2"><Label htmlFor="cc-name">Name<span className="text-red-600"> *</span></Label><Input id="cc-name" disabled={C.locked} value={C.name} onChange={e => C.setName(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="cc-src">Order source<span className="text-red-600"> *</span></Label>
              <Select value={C.source} onValueChange={C.setSource} disabled={srcLocked}><SelectTrigger id="cc-src"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>{D.sources.map((x: string) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
          </div>

          {cust ? <Card className="space-y-4 p-4">
            <div className="flex items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gray-300 text-sm text-gray-700 dark:border-gray-800 dark:text-gray-300">{((C.name || cust.name || "?").trim()[0] || "?").toUpperCase()}</span>
              <div className="min-w-0"><p className="truncate font-semibold text-gray-900 dark:text-gray-50">{C.name || cust.name || "Customer"}</p>
                <p className={cx("text-xs", black ? "font-semibold text-red-600 dark:text-red-500" : "text-gray-500")}>{(black ? "Blacklisted · " : "") + (cust.created_at ? "Customer since " + dmy(bizDateOf(cust.created_at, C.tz)) : "Returning customer")}</p></div></div>
            {cust.notes && <p className="rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-gray-900 dark:text-gray-300">{cust.notes}</p>}
            {(cust.tags || []).length > 0 && <div className="flex flex-wrap gap-1">{cust.tags.map((t: string) => <Badge key={t} variant="neutral">{t}</Badge>)}</div>}
            <dl className="grid grid-cols-3 gap-2 text-center">{([["Orders", String(done.length)], ["Spent", money(spent)], ["Average", done.length ? money(spent / done.length) : "—"]] as const).map(([l, v]) =>
              <div key={l} className="rounded-md bg-gray-50 py-2 dark:bg-gray-900"><dd className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</dd><dt className="text-xs text-gray-500">{l}</dt></div>)}</dl>
            <div className="flex items-center justify-between gap-3 text-sm"><span className="text-gray-500">Loyalty</span><span className="text-right font-medium text-gray-900 dark:text-gray-50">{!loy || !loy.found ? "—" : !loy.on ? "Off"
              : `Active · ${+loy.points || 0} ${loy.method === "punches" ? "punches" : "points"}${+loy.pending > 0 ? ` (+${+loy.pending} pending)` : ""}${(loy.rewards || []).length ? ` · ${loy.rewards.length} reward${loy.rewards.length === 1 ? "" : "s"}` : ""}`}</span></div>
            {nHist > 0 && <Button variant="secondary" className="w-full justify-between" onClick={() => C.setHist(true)}><span className="flex items-center gap-2"><RiFileList3Line className="size-4" aria-hidden="true" />Orders history</span><span className="text-gray-500">{nHist}</span></Button>}
          </Card> : <p className="text-sm text-gray-500">{C.phone.length >= 6 ? "New customer: they're saved with this order." : "Type the customer's phone to see their details and past orders."}</p>}

          {C.type === "delivery" && <section className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">Delivery address<span className="text-red-600"> *</span></h3>
            {!!(cust?.addresses || []).length && !addrLocked && <div className="flex gap-2">
              <Select value={C.addrIx == null ? "new" : String(C.addrIx)} onValueChange={v => { if (v === "new") { C.setAddrIx(null); C.setAddr(addrSplit("")); } else { const i = +v; C.setAddrIx(i); C.setAddr(addrSplit(cust.addresses[i]?.address)); } }}>
                <SelectTrigger aria-label="Saved address"><SelectValue /></SelectTrigger>
                <SelectContent>{cust.addresses.map((a: any, i: number) => { const x = addrSplit(a.address); return <SelectItem key={i} value={String(i)}>{(x.label || `Address ${i + 1}`) + " · " + addrJoin({ ...x, label: "" })}</SelectItem>; })}
                  <SelectItem value="new">New address</SelectItem></SelectContent></Select>
              {C.addrIx != null && <Button variant="secondary" className="shrink-0 px-2.5 text-red-600 dark:text-red-500" aria-label="Delete this saved address" onClick={() => { void C.delAddr(C.addrIx!); }}><RiDeleteBinLine className="size-4" aria-hidden="true" /></Button>}
            </div>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{([["label", "Address type", 0, "e.g. Home"], ["street", "Area / street", 1, ""], ["building", "Building name / no.", 1, ""], ["floor", "Floor / apartment", 1, ""], ["door", "Door / name on intercom", 0, ""], ["extra", "Instructions", 0, ""]] as const).map(([k, l, rq, ph]) =>
              <div key={k} className="space-y-1.5"><Label htmlFor={"cc-a-" + k}>{l}{rq ? <span className="text-red-600"> *</span> : null}</Label>
                <Input id={"cc-a-" + k} disabled={addrLocked} placeholder={ph} value={C.addr[k]} hasError={!!rq && !C.addr[k]} onChange={e => { C.setAddr({ ...C.addr, [k]: e.target.value }); C.setAddrIx(null); }} /></div>)}</div>
            {D.zc && <p className="text-xs text-gray-500">Delivery charge: {D.zc.name} ({money(+D.zc.value || 0)})</p>}
          </section>}
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">
          <Button variant="secondary" onClick={C.custCancel}>Cancel</Button>
          <Button disabled={!C.custOk} onClick={() => C.setDlg("")}>Done</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

/* ---------------- one cart line: quantity, note, options, discount ---------------- */
function LineDrawer({ C, ix, onClose }: { C: C; ix: number; onClose: () => void }) {
  const it = C.cart[ix], [note, setNote] = useState(it.note || ""), opts = C.hasOpts(it.productId);
  const close = () => { if (note.trim() !== (it.note || "").trim()) C.saveLineNote(ix, note); onClose(); };
  return (
    <Drawer open onOpenChange={v => !v && close()}>
      <DrawerContent className="sm:max-w-md">
        <DrawerHeader><DrawerTitle>{C.iNm(it)}</DrawerTitle><DrawerDescription className="mt-1 text-sm">{money(+it.price || 0)} each{(it.options || []).length ? " · " + (it.options as any[]).map(C.oNm).join(", ") : ""}</DrawerDescription></DrawerHeader>
        <DrawerBody className="-mx-6 space-y-5 px-6">
          <div className="flex items-center justify-between"><span className="text-sm font-medium text-gray-900 dark:text-gray-50">Quantity</span>
            <div className="flex items-center gap-2"><Button variant="secondary" className="size-9 p-0" aria-label="Less" disabled={+it.qty <= 1} onClick={() => C.setLineQty(ix, +it.qty - 1)}>−</Button>
              <span className="min-w-8 text-center font-semibold tabular-nums">{it.qty}</span>
              <Button variant="secondary" className="size-9 p-0" aria-label="More" onClick={() => C.setLineQty(ix, +it.qty + 1)}>+</Button></div></div>
          <div className="space-y-2"><Label htmlFor="cc-line-note">Note for the kitchen</Label><Input id="cc-line-note" value={note} placeholder="e.g. extra spicy" onChange={e => setNote(e.target.value)} /></div>
          <div className="flex flex-col gap-2">
            {opts && <Button variant="secondary" className="justify-start gap-2" onClick={() => { if (note.trim() !== (it.note || "").trim()) C.saveLineNote(ix, note); onClose(); C.setLineOn(ix); void C.editLine(ix).finally(() => C.setLineOn(null)); }}>
              <RiRestaurant2Line className="size-4" aria-hidden="true" />Change options</Button>}
            {C.ccCanDisc && <Button variant="secondary" className="justify-start gap-2" onClick={() => { if (note.trim() !== (it.note || "").trim()) C.saveLineNote(ix, note); onClose(); C.setDiscSel([ix]); C.setDlg("disc"); }}>
              <RiPercentLine className="size-4" aria-hidden="true" />Discount on this item</Button>}
          </div>
          <div className="flex items-center justify-between rounded-md bg-gray-50 px-3 py-2 text-sm dark:bg-gray-900"><span className="text-gray-500">Line total</span><span className="font-semibold tabular-nums text-gray-900 dark:text-gray-50">{money(C.lineNet(it))}</span></div>
        </DrawerBody>
        <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">
          <Button variant="destructive" onClick={() => { C.setLineQty(ix, 0); onClose(); }}>Remove item</Button>
          <Button onClick={close}>Done</Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}

/* ---------------- short messages ---------------- */
function Notes() {
  const list = useNotes();
  return <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite">{list.map(n => (
    <Card key={n.id} role={n.kind === "error" ? "alert" : "status"} className={cx("pointer-events-auto flex items-start gap-3 p-3 text-sm shadow-lg", n.kind === "error" ? "border-red-200 dark:border-red-500/40" : "border-gray-200")}>
      <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", n.kind === "error" ? "bg-red-500" : "bg-emerald-500")} />
      <span className="flex-1 text-gray-900 dark:text-gray-50">{n.text}</span>
      <button type="button" aria-label="Close" onClick={() => dropNote(n.id)} className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"><RiCloseLine className="size-4" aria-hidden="true" /></button>
    </Card>))}</div>;
}

