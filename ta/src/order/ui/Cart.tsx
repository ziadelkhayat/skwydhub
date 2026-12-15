// The basket (step 1), Your details (step 2) with placing the order, and "Your customizations" for an item with choices.
import { RiAddLine, RiCalendarLine, RiCheckLine, RiDeleteBinLine, RiFlashlightLine, RiMoneyDollarCircleLine, RiBankCardLine, RiShoppingCart2Line, RiSubtractLine, RiImageLine, RiMapPin2Line } from "@remixicon/react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Divider } from "@/components/tremor/Divider";
import { Input } from "@/components/tremor/Input";
import { ProgressBar } from "@/components/tremor/ProgressBar";
import { RadioCardGroup, RadioCardIndicator, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { SelectNative } from "@/components/tremor/SelectNative";
import { Textarea } from "@/components/tremor/Textarea";
import { cx, focusRing } from "@/components/tremor/utils";
import { sb } from "@/lib/supabase";
import { PREVIEW } from "../lib/data";
import { addrJoin, bcfg, brHoursToday, hrsLbl, brOpenNow, dayEn, dayLbl, isMine, lineNm, minOrder, modLines, payList, rnd, slots, timeEn, timeLbl, totals, typeKey, zoneAt } from "../lib/logic";
import { useOrder } from "../lib/store";
import type { Addr, CartLine } from "../lib/types";
import { Err, Field, Note, PhoneField, Sec } from "./Fields";
import { Sheet } from "./Sheet";
import { isoNow, nowMs, setRef } from "@/lib/util";
import { lbl, nm, t as tr } from "../lib/i18n";

const stepBtn = "size-8 rounded-full border-0 p-0 text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900 [&>svg]:size-4";
function Qty({ q, onChange, name }: { q: number; onChange: (d: 1 | -1) => void; name: string }) {
  return <span className="flex items-center gap-0.5 rounded-full bg-gray-100 p-0.5 dark:bg-gray-900">
    <Button variant="ghost" type="button" className={stepBtn} onClick={e => { e.stopPropagation(); onChange(-1); }} aria-label={(q > 1 ? tr("One less") : tr("Remove")) + " " + name}>{q > 1 ? <RiSubtractLine /> : <RiDeleteBinLine />}</Button>
    <b className="w-5 text-center text-sm font-semibold tabular-nums">{q}</b>
    <Button variant="ghost" type="button" className={stepBtn} onClick={e => { e.stopPropagation(); onChange(1); }} aria-label={tr("One more") + " " + name}><RiAddLine /></Button></span>;
}
const ModList = ({ i }: { i: CartLine }) => { const l = modLines(i, useOrder().m); return l.length ? <ul className="mt-0.5 space-y-0.5 text-xs text-gray-500 dark:text-gray-400">{l.map((x, k) => <li key={k} className={x.startsWith(tr("Note: ")) ? "italic" : ""}>{x}</li>)}</ul> : null; };
/** Basket → Your details: the two checkout steps on a Tremor ProgressBar */
const Steps = ({ n }: { n: 1 | 2 }) => (
  <div className="mb-4">
    <div className="mb-2 flex justify-between text-sm font-medium">
      <span className="inline-flex items-center gap-1 text-gray-900 dark:text-gray-50">{n === 2 && <RiCheckLine className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />}1. Basket</span>
      <span className={n === 2 ? "text-gray-900 dark:text-gray-50" : "text-gray-500 dark:text-gray-400"}>2. Your details</span>
    </div>
    <ProgressBar value={n} max={2} showAnimation aria-label={tr("Step {n} of 2: {x}", { n, x: n === 1 ? tr("Basket") : tr("Your details") })} />
  </div>
);
const Line = ({ l, r, strong, accent }: { l: ReactNode; r: ReactNode; strong?: boolean; accent?: boolean }) =>
  <div className={cx("flex justify-between gap-3 text-sm", strong ? "pt-2 text-base font-semibold text-gray-900 dark:text-gray-50" : "text-gray-600 dark:text-gray-400", accent && "text-emerald-700 dark:text-emerald-500")}><span>{l}</span><span className="tabular-nums">{r}</span></div>;

function Totals() {
  const { at, cart, zoneId, mode, usd, usd2, show } = useOrder(), t = totals(at, cart, zoneId), g2 = show.cur2 === true ? usd2(t.grand) : "";
  return <div className="mt-1 space-y-1.5">
    <Divider className="my-3" />
    <Line l={tr("Subtotal")} r={usd(t.subShown)} />
    {mode === "delivery" && <Line l={tr("Delivery")} r={zoneId ? usd(t.fee) : "—"} />}
    {t.promo && <Line accent l={t.promo.name || tr("Promotion")} r={"−" + usd(t.promo.amount)} />}
    <Line strong l={tr("Total")} r={usd(t.grand)} />
    {g2 && <Line l={"In " + String(g2).split(" ")[0]} r={g2} />}
  </div>;
}
const btnTotal = (o: ReturnType<typeof useOrder>, v: number) => { const t = o.show.cur2 === true ? o.usd2(v) : ""; return <span className="flex flex-col items-end leading-tight tabular-nums">{o.usd(v)}{t && <small className="text-xs opacity-80">{t}</small>}</span>; };

export function BasketSheet() {
  const o = useOrder(), { cart, at, zoneId, curBranch, mode, usd, show, usd2 } = o, open = o.sheet?.k === "basket", min = minOrder(at, zoneId, curBranch), t = totals(at, cart, zoneId), low = !!min && t.sub < min;
  const step = (ix: number, d: 1 | -1) => o.setCart(c => c.flatMap((x, i) => (i !== ix ? [x] : x.qty + d < 1 ? [] : [{ ...x, qty: x.qty + d }])));
  const edit = (ix: number) => { const it = cart[ix], par = o.m.products.find(p => (p.variants || []).some(v => v.productId === it.productId)) || o.m.products.find(p => p.id === it.productId); if (!par) return; o.setSheet(null); o.setItem({ p: par, edit: ix }); };
  if (open && !cart.length) return (
    <Sheet open onClose={() => o.setSheet(null)} title={tr("Your basket")} footer={<Button className="gap-1.5 h-11 w-full" onClick={() => o.setSheet(null)}><RiAddLine className="size-5" />{tr("Add items")}</Button>}>
      <div className="py-10 text-center"><RiShoppingCart2Line className="mx-auto size-10 text-gray-300 dark:text-gray-700" /><b className="mt-3 block text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Your basket is empty")}</b><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{tr("Add items from the menu to start your order.")}</p></div>
    </Sheet>
  );
  return (
    <Sheet open={open} onClose={() => o.setSheet(null)} title={tr("Your basket")}
      footer={<div className="space-y-2"><Button variant="secondary" className="gap-1.5 h-11 w-full" onClick={() => o.setSheet(null)}><RiAddLine className="size-5" />{tr("Add more items")}</Button>
        <Button className="h-11 w-full justify-between px-4" disabled={low} onClick={() => o.openCart("details")}><span>{tr("Continue")}</span>{btnTotal(o, t.grand)}</Button></div>}>
      <Steps n={1} />
      <ul className="divide-y divide-gray-200 dark:divide-gray-800">{cart.map((i, ix) => (
        <li key={ix}><div className="flex items-start gap-3 py-3"><Button type="button" variant="ghost" onClick={() => edit(ix)} aria-label={tr("Edit ") + lineNm(o.m, i)} className="flex min-w-0 flex-1 cursor-pointer items-start justify-start gap-3 h-auto whitespace-normal rounded-none border-0 p-0 text-start text-[length:inherit] font-normal text-inherit shadow-none transition-none hover:bg-transparent dark:text-inherit dark:hover:bg-transparent">
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-gray-100 text-xs font-semibold tabular-nums text-gray-700 dark:bg-gray-900 dark:text-gray-300">{i.qty}</span>
          <div className="min-w-0 flex-1"><b className="block text-sm font-medium text-gray-900 dark:text-gray-50">{lineNm(o.m, i)}</b><ModList i={i} />
            <span className="mt-1 block text-sm font-semibold text-gray-900 tabular-nums dark:text-gray-50">{usd(i.price * i.qty)}{show.cur2 === true && usd2(i.price * i.qty) && <small className="ms-2 text-xs font-normal text-gray-500 dark:text-gray-400">{usd2(i.price * i.qty)}</small>}</span></div></Button>
          <Qty q={i.qty} name={lineNm(o.m, i)} onChange={d => step(ix, d)} /></div></li>))}</ul>
      <Totals />
      {low && <Note variant="warning">{(mode === "delivery" ? tr("Minimum order for this area is {x}.", { x: usd(min) }) : tr("Minimum order is {x}.", { x: usd(min) }))}</Note>}
    </Sheet>
  );
}

/** tr("Your customizations"): every basket line of an item with choices, each with − qty +, and tr("Add new customization") */
export function CustSheet() {
  const o = useOrder(), s = o.sheet, p = s?.k === "cust" ? o.m.products.find(x => x.id === s.pid) : undefined;
  const lines = p ? o.cart.map((i, ix) => [i, ix] as const).filter(([i]) => isMine(p, i)) : [];
  const step = (ix: number, d: 1 | -1) => { const next = o.cart.flatMap((x, i) => (i !== ix ? [x] : x.qty + d < 1 ? [] : [{ ...x, qty: x.qty + d }])); o.setCart(next);
    if (p && !next.some(i => isMine(p, i))) o.setSheet(null); };
  return (
    <Sheet open={!!p && lines.length > 0} onClose={() => o.setSheet(null)} title={tr("Your customizations")}
      footer={<Button variant="secondary" className="h-11 w-full" onClick={() => { o.setSheet(null); if (p) o.setItem({ p }); }}>{tr("Add new customization")}</Button>}>
      <ul className="divide-y divide-gray-200 dark:divide-gray-800">{lines.map(([i, ix]) => (
        <li key={ix} className="flex items-start gap-3 py-3">
          {p?.image_url ? <img src={p.image_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-300 dark:bg-gray-900 dark:text-gray-700"><RiImageLine className="size-6" /></span>}
          <div className="min-w-0 flex-1"><b className="block text-sm font-medium text-gray-900 dark:text-gray-50">{lineNm(o.m, i)}</b><ModList i={i} /><span className="mt-1 block text-sm font-semibold tabular-nums">{o.usd(i.price * i.qty)}</span></div>
          <Qty q={i.qty} name={lineNm(o.m, i)} onChange={d => step(ix, d)} /></li>))}</ul>
    </Sheet>
  );
}

/** the ordering rules the database checks (2026-12-13): their messages are written for the customer */
const RULE = /^(Online ordering is turned off|This store|This order is below|The store isn't open|An item in this order|An option in this order|Choose where to deliver|Sign in to place|You've just placed)/;

const AF: [keyof Addr, string, boolean, string?][] = [["label", "Address name", false, "Home, Work…"], ["street", "Area / street *", true], ["building", "Building name / no. *", true], ["floor", "Floor / Apartment no. *", true], ["door", "Door details / Name on intercom", false], ["extra", "Instructions", false, "Apartment, landmark, directions"]];

function Details() {
  const o = useOrder(), { m, cart, at, mode, zoneId, curBranch, addr, addrs, user, prof, usd, co, tableNo } = o, t = totals(at, cart, zoneId), min = minOrder(at, zoneId, curBranch), low = !!min && t.sub < min;
  const b = m.branches.find(x => x.id === curBranch), canNow = !b || brOpenNow(b, mode, new Date(o.now)), sl = co.schedule && b ? slots(m, b, mode) : [], em = co.email || "off", pays = payList(m, mode);
  const [when, setWhen] = useState<"now" | "later">(canNow ? "now" : "later"), [day, setDay] = useState(0), [time, setTime] = useState(() => String(sl[0]?.ts[0]?.getTime() || ""));
  const [name, setName] = useState(o.fullName()), [phone, setPhone] = useState(prof?.phone || ""), [email, setEmail] = useState(user?.email || ""), [note, setNote] = useState(""), [pay, setPay] = useState(pays[0][0]);
  const own = (a: Addr | null) => (a && !["gps", "pin"].includes(a.id) ? a : null);
  const fromAddr = (a: Addr | null) => ({ label: own(a)?.label || "", street: a?.street || "", building: a?.building || "", floor: a?.floor || "", door: a?.door || "", extra: a?.extra || "" });
  const [af, setAf] = useState(() => fromAddr(addr)), [afFor, setAfFor] = useState(addr?.id);
  if (afFor !== addr?.id) { setAfFor(addr?.id); setAf(fromAddr(addr)); }
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), n = cart.reduce((a, i) => a + i.qty, 0);
  const PI = { Cash: <RiMoneyDollarCircleLine />, Card: <RiBankCardLine /> } as Record<string, ReactNode>;
  const radioItem = cx("flex flex-1 cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm shadow-none [&>svg]:size-5 [&>svg]:shrink-0 [&_small]:text-gray-600 dark:[&_small]:text-gray-400 data-[state=unchecked]:hover:bg-gray-50 dark:data-[state=unchecked]:hover:bg-gray-900", focusRing)   // focusRing: the picked card's ring hides Tremor's focus ring, and Tab always lands on the picked card
    + " data-disabled:cursor-not-allowed data-disabled:opacity-50";

  async function place(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const bid = curBranch;
    if (!bid) { setErr(mode === "delivery" ? (addr ? tr("We don't deliver to this location. Change it from the top of the page.") : tr("Set your delivery location first.")) : tr("Choose a store first.")); setTimeout(() => o.setSheet({ k: "loc", view: "main" }), 900); return; }
    const later = when === "later" && !!co.schedule && !!b, atT = later ? new Date(+time) : null;
    if (bcfg(m, bid).paused) return setErr(tr("{x} isn't taking web orders right now.", { x: nm(b) || tr("This store") }));
    if (!later && b && !brOpenNow(b, mode)) { const hh = brHoursToday(b); return setErr(tr("{x} is closed now", { x: nm(b) }) + (hh && !hh.endsWith("closed today") ? " · " + tr("opening hours today") + " " + hrsLbl(hh) : "") + ". " + (co.schedule ? tr("Schedule your order instead.") : tr("Please order when it's open."))); }
    if (later && !(atT && +atT)) return setErr(tr("Pick a time for your order."));
    const need: [string, string][] = [["cName", name], ["cPhone", phone], ...(mode === "delivery" ? [["cA_street", af.street], ["cA_building", af.building], ["cA_floor", af.floor]] as [string, string][] : [])];
    for (const [id, v] of need) if (!String(v || "").trim()) { document.getElementById(id)?.focus(); return setErr(tr("Please fill in the required fields.")); }
    if (phone.replace(/\D/g, "").length < 8) return setErr(tr("Enter a valid phone number."));
    const mail = email.trim(); if (em !== "off" && mail && !/^\S+@\S+\.\S+$/.test(mail)) return setErr(tr("Enter a valid email, or leave it empty."));
    const extra = [later && atT ? `Scheduled for ${dayEn(atT)} ${timeEn(atT)}` : "", pays.length > 1 ? `Pay by ${pay}` : ""].filter(Boolean);
    if (t.promo) extra.push(`Promotion: ${t.promo.name} (−${usd(t.promo.amount)})`);
    const notes = [note.trim(), ...extra].filter(Boolean).join(" · ");
    if (PREVIEW) return setErr(tr("This is a preview. Orders can't be placed here."));
    if (!user) return o.openAuth(tr("Sign in or create an account to place your order."), () => o.openCart());
    setBusy(true);
    const pin = addr ? [addr.lat, addr.lng] : null, type = typeKey(mode);
    const row = { brand_id: m.brand.id, channel: "online", status: "pending", source: "API", type, branch_id: bid, zone_id: mode === "delivery" ? zoneId : null, table_no: mode === "dinein" ? tableNo || null : null,
      lat: mode === "delivery" && pin ? pin[0] : null, lng: mode === "delivery" && pin ? pin[1] : null, customer_name: name.trim(), phone, address: mode === "delivery" ? addrJoin(af) : null, notes: notes || null,
      items: cart, subtotal: rnd(at.m, t.sub), delivery_fee: t.fee, discount: t.disc, tax: t.tax, total: t.grand, scheduled_at: later && atT ? atT.toISOString() : null, customer_user_id: user.id };
    const { error } = await sb.from("orders").insert(row);
    if (error) { console.error(error); setBusy(false); return setErr(RULE.test(error.message || "") ? error.message + "." : tr("We couldn't place your order. Please try again or call us.")); }
    if (mode === "delivery" && addr) {   // keep the delivery address for next time
      const ow = own(addr), v = (k: keyof typeof af) => String(af[k] || "").trim();
      const sa: Addr = { id: ow ? ow.id : "a" + nowMs().toString(36), label: v("label") || (ow ? ow.label : "Address"), street: v("street"), building: v("building"), floor: v("floor"), door: v("door"), extra: v("extra"), lat: addr.lat, lng: addr.lng };
      const list = ow ? addrs.map(x => (x.id === sa.id ? sa : x)) : [sa, ...addrs]; void o.saveAddrs(list); o.setAddr(sa, list);
    }
    const wa = String(bcfg(m, bid).whatsapp || m.cfg.social?.whatsapp || "").replace(/[^\d]/g, "");
    const waText = encodeURIComponent(`Hi ${m.brand.name}! I just placed an order on your website.\n${cart.map(i => `${i.qty} × ${i.name}`).join("\n")}\nTotal: ${usd(t.grand)}\nName: ${row.customer_name}`);
    o.placed({ id: "_new", status: "pending", type, branch_id: bid, created_at: isoNow(), items: JSON.parse(JSON.stringify(cart)), total: row.total, scheduled_at: row.scheduled_at }, co.whatsapp && wa ? `https://wa.me/${wa}?text=${waText}` : "");
  }

  return (
    <form id="co" noValidate onSubmit={place}>
      <Steps n={2} />
      <Card className="flex items-center justify-between px-3.5 py-3">
        <span className="text-sm text-gray-900 dark:text-gray-50">{n} item{n === 1 ? "" : "s"}<small className="block text-xs text-gray-500 dark:text-gray-400">{mode === "delivery" ? (zoneId ? tr("Delivery {x} included", { x: usd(t.fee) }) : tr("Delivery")) : mode === "takeaway" ? tr("Pickup") : tr("In-Store")}</small></span>
        <b className="text-base font-semibold tabular-nums">{usd(t.grand)}</b></Card>
      {low && <Note variant="warning">{(mode === "delivery" ? tr("Minimum order for this area is {x}.", { x: usd(min) }) : tr("Minimum order is {x}.", { x: usd(min) }))}</Note>}

      {co.schedule && b && <><Sec>{tr("When")}</Sec>
        <RadioCardGroup name="when" value={when} onValueChange={v => setWhen(v as "now" | "later")} className="flex gap-2">
          <RadioCardItem value="now" disabled={!canNow} className={radioItem}><RiFlashlightLine /><span>{tr("As soon as possible")}{!canNow && <small className="block text-xs text-gray-500 dark:text-gray-400">{tr("Closed now")}</small>}</span></RadioCardItem>
          <RadioCardItem value="later" disabled={!sl.length} className={radioItem}><RiCalendarLine /><span>{tr("Schedule")}<small className="block text-xs text-gray-500 dark:text-gray-400">{sl.length ? tr("Pick a time") : tr("No times available")}</small></span></RadioCardItem>
        </RadioCardGroup>
        {when === "later" && <div className="mt-3 grid grid-cols-2 gap-3">
          <Field id="sDay" label={tr("Day")}><SelectNative id="sDay" value={day} onChange={e => { const d = +e.target.value; setDay(d); setTime(String(sl[d]?.ts[0]?.getTime() || "")); }}>{sl.map((s, i) => <option key={i} value={i}>{dayLbl(s.day)}</option>)}</SelectNative></Field>
          <Field id="sTime" label={tr("Time")}><SelectNative id="sTime" value={time} onChange={e => setTime(e.target.value)}>{(sl[day]?.ts || []).map(x => <option key={x.getTime()} value={x.getTime()}>{timeLbl(x)}</option>)}</SelectNative></Field></div>}</>}

      <Sec>{tr("Your details")}</Sec>
      <div className="space-y-3">
        <Field id="cName" label={tr("Name *")}><Input id="cName" required autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>
        <PhoneField id="cPhone" label={tr("Phone *")} value={phone} pub={m.pub} onChange={setPhone} />
        {em !== "off" && <Field id="cEmail" label={tr("Email (optional)")}><Input id="cEmail" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>}
      </div>

      {mode === "delivery" && <><Sec>{tr("Address details")}</Sec>
        {user && <div className="mb-3 space-y-2">
          {addrs.length > 0 && <RadioCardGroup name="addr" aria-label={tr("Delivery address")} value={addr && addrs.some(a => a.id === addr.id) ? addr.id : ""} onValueChange={id => { const a = addrs.find(x => x.id === id); if (a && a.id !== addr?.id) { setRef(o.goCart, false); o.setAddr(a); } }}>
            {addrs.map(a => { const inZ = !!zoneAt(m, a.lat, a.lng);
              return <RadioCardItem key={a.id} value={a.id} disabled={!inZ} className={cx(radioItem, "w-full")}><RadioCardIndicator />
                <span className="min-w-0"><b className="block font-medium text-gray-900 dark:text-gray-50">{lbl(a.label) || tr("Address")}</b><small className="block truncate text-xs text-gray-500 dark:text-gray-400">{[a.street, a.building].filter(Boolean).join(", ") || tr("Pinned location")}{inZ ? "" : " · Outside the delivery area"}</small></span></RadioCardItem>; })}
          </RadioCardGroup>}
          <Button variant="secondary" type="button" className="gap-1.5 h-11 w-full border-dashed" onClick={() => o.setSheet({ k: "loc", view: "map", draft: { forNew: true }, ret: "checkout" })}><RiMapPin2Line className="size-5 text-blue-600 dark:text-blue-400" />{tr("Add new address")}</Button></div>}
        <div className="grid grid-cols-2 gap-3">{AF.map(([k, l, req, ph]) => <Field key={k} id={"cA_" + k} label={tr(l)} className={k === "building" || k === "floor" ? "" : "col-span-2"}>
          <Input id={"cA_" + k} required={req} placeholder={ph && tr(ph)} autoComplete={k === "street" ? "street-address" : undefined} value={String(af[k as keyof typeof af] || "")} onChange={e => setAf({ ...af, [k]: e.target.value })} /></Field>)}</div></>}

      {co.notes !== false && <Field id="cNote" label={tr("Notes for the kitchen")} className="mt-3"><Textarea id="cNote" rows={2} placeholder={tr("e.g. extra spicy")} value={note} onChange={e => setNote(e.target.value)} /></Field>}

      <Sec>{tr("Payment")}</Sec>
      <RadioCardGroup name="pay" value={pay} onValueChange={setPay} className="flex flex-col gap-2 sm:flex-row">{pays.map(([tt, s, ic]) => <RadioCardItem key={tt} value={tt} className={radioItem}>{PI[ic === "card" ? "Card" : "Cash"]}<span>{tr(tt)}{s && <small className="block text-xs text-gray-500 dark:text-gray-400">{tr(s)}</small>}</span></RadioCardItem>)}</RadioCardGroup>
      {co.terms && <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">{co.terms}</p>}
      <Err>{err}</Err>
      <PlaceBtn busy={busy} low={low} total={t.grand} />
    </form>
  );
}
function PlaceBtn({ busy, low, total }: { busy: boolean; low: boolean; total: number }) {
  const o = useOrder();
  return <div className="sticky bottom-0 -mx-4 mt-4 border-t border-gray-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-gray-800 dark:bg-gray-950">
    <Button type="submit" form="co" id="place" className="h-11 w-full justify-between px-4" disabled={busy || low} isLoading={busy} loadingText={tr("Placing your order…")}><span>{tr("Place order")}</span>{btnTotal(o, total)}</Button></div>;
}

export function CheckoutSheet() {
  const o = useOrder(), open = o.sheet?.k === "checkout";
  return <Sheet open={open && !!o.cart.length} onClose={() => o.setSheet(null)} title={tr("Your details")} back={() => o.openCart("basket")} bodyClass="pb-0 scroll-pb-20">{open && <Details />}</Sheet>;
}
