// Order status: a full page that follows the order live (the store's steps, the driver, the live map), and the "track your order" bar on the menu.
import { RiArrowRightSLine, RiCheckLine, RiCloseCircleLine, RiCloseLine, RiMegaphoneLine, RiPhoneLine, RiTimeLine, RiWhatsappLine } from "@remixicon/react";
import { useState } from "react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/tremor/Dialog";
import { Tracker } from "@/components/tremor/Tracker";
import { cx } from "@/components/tremor/utils";
import { bcfg, dmy, lineNm, timeLbl, tkLive, tkStep, tkSteps, tkTitle } from "../lib/logic";
import { useFocusBack } from "@/lib/focus-back";
import { useOrder } from "../lib/store";
import type { Mode } from "../lib/types";
import { MODE_ICON } from "./head-lib";
import { nm, t as tr } from "../lib/i18n";

const modeOf = (t?: string): Mode => (t === "pickup" ? "takeaway" : t === "dinein" ? "dinein" : "delivery");

function Body() {
  const o = useOrder(), { tk, m, usd } = o, x = tk.list.find(y => String(y.id) === String(tk.id)), [np, setNp] = useState("Notification" in window ? Notification.permission : "unsupported");
  if (!x) return <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">{o.user ? tr("Loading your order…") : tr("Sign in to track your order.")}</p>;
  const st = tkStep(x), bad = st < 0, steps = tkSteps(x), br = m.branches.find(b => b.id === x.branch_id), d = new Date(x.created_at), its = x.items || [];
  const ph = String(bcfg(m, x.branch_id).phone || br?.settings?.phone || m.cfg.social?.phone || "").replace(/[^\d+]/g, "");
  const ask = async () => { const r = await Notification.requestPermission(); if (r === "denied") o.toast(tr("Notifications are blocked in your browser settings")); setNp(r); };
  return <div className="space-y-4">
    <div className="text-center">
      <span aria-hidden="true" className={cx("mx-auto flex size-16 items-center justify-center rounded-full [&>svg]:size-8", bad ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-500" : st === 3 ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-500" : "bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400")}>
        {bad ? <RiCloseCircleLine /> : st === 3 ? <RiCheckLine /> : st === 0 ? <RiTimeLine /> : MODE_ICON[x.type === "delivery" && st === 2 ? "delivery" : "dinein"]}</span>
      <h2 className="mt-3 text-xl font-semibold text-gray-900 dark:text-gray-50">{tkTitle(x)}</h2>
      {x.type === "delivery" && x.driver_name && x.driver_status !== "declined" && st >= 1 && st < 3 && <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{tr("Your driver:")} <b className="font-semibold">{x.driver_name}</b></p>}
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{bad ? tr("Sorry, the restaurant couldn't take this order. Please contact them for details.") : steps[st][1]}</p>
      {x.no && <Badge variant="neutral" className="mt-2">Order #{x.no}</Badge>}
    </div>
    {x.type === "delivery" && x.track && x.picked_at && !x.delivered_at && tkLive(x) && <Card className="p-0"><b className="block px-4 pt-3 text-sm font-semibold">{tr("Live location")}</b>
      <iframe src={`/track/${encodeURIComponent(x.track)}?embed=1`} title={tr("Where your order is")} loading="lazy" className="mt-2 h-64 w-full rounded-b-lg border-0" /></Card>}
    {!bad && <Card className="p-4">
      {/* the order's steps on a Tremor Tracker: done steps in the brand colour */}
      <Tracker aria-hidden="true" className="h-2.5" defaultBackgroundColor="bg-gray-200 dark:bg-gray-800" data={steps.map((s, i) => ({ key: i, tooltip: s[0], color: i <= st ? "bg-blue-500" : undefined }))} />
      <ol className="mt-3 grid grid-cols-4 gap-2 text-center text-xs" aria-label={tr("Step {n} of {m}", { n: st + 1, m: steps.length })}>{steps.map((s, i) => <li key={i} aria-current={i === st ? "step" : undefined}
        className={cx(i === st ? "font-semibold text-gray-900 dark:text-gray-50" : i < st ? "text-gray-700 dark:text-gray-300" : "text-gray-500 dark:text-gray-400")}>{s[0]}</li>)}</ol>
    </Card>}
    {tkLive(x) && np !== "granted" && np !== "unsupported" && <Card asChild className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-start hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-950 dark:hover:bg-gray-900"><button type="button" onClick={ask}>
      <RiMegaphoneLine className="size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="min-w-0 flex-1"><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{tr("Turn on notifications")}</b><small className="text-xs text-gray-500 dark:text-gray-400">{tr("We'll let you know as soon as your order status changes")}</small></span><RiArrowRightSLine className="rtl:-scale-x-100 size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /></button></Card>}
    {tkLive(x) && np === "granted" && <Callout variant="success" title={tr("Notifications are on for this order")} icon={RiCheckLine} className="px-3.5 py-3" />}
    <Card className="p-4">
      <div className="flex items-center gap-3"><span aria-hidden="true" className="flex shrink-0 text-gray-500 dark:text-gray-400 [&>svg]:size-5">{MODE_ICON[modeOf(x.type)]}</span>
        <div className="min-w-0 flex-1"><b className="block text-sm font-semibold">{nm(br) || nm(m.brand)}</b><small className="text-xs text-gray-500 dark:text-gray-400">{x.type === "delivery" ? tr("Delivery") : x.type === "pickup" ? tr("Pickup") : tr("In-Store")} · {isNaN(+d) ? "" : dmy(d) + " · " + timeLbl(d)}</small></div>
        {ph && <Button asChild variant="light" className="size-10 rounded-full p-0 bg-gray-100 text-gray-900 hover:bg-gray-200 dark:bg-gray-900 dark:text-gray-50 dark:hover:bg-gray-900"><a href={"tel:" + ph} aria-label={tr("Call the restaurant")}><RiPhoneLine className="size-5" /></a></Button>}</div>
      <ul className="mt-3 space-y-1.5 border-t border-gray-200 pt-3 text-sm dark:border-gray-800">{its.map((it, k) => <li key={k} className="flex gap-2"><span className="text-gray-500 dark:text-gray-400 tabular-nums">{+it.qty || 1}×</span><b className="flex-1 font-medium">{lineNm(m, it)}</b><span className="tabular-nums">{usd((+it.price || 0) * (+it.qty || 1))}</span></li>)}</ul>
      <div className="mt-3 flex justify-between border-t border-gray-200 pt-3 text-sm font-semibold dark:border-gray-800"><span>{tr("Total")}</span><span className="tabular-nums">{usd(+(x.total || 0) || 0)}</span></div>
    </Card>
    {tk.wa && (x.id === "_new" || x.id === tk.placed) && <Button asChild variant="secondary" className="gap-1.5 h-11 w-full"><a href={tk.wa} target="_blank" rel="noopener"><RiWhatsappLine className="size-5" />{tr("Send it on WhatsApp")}</a></Button>}
    <Button variant="secondary" className="h-11 w-full" onClick={o.trkClose}>{tr("Back to the menu")}</Button>
  </div>;
}

export function TrackPage() {
  const o = useOrder(), open = !!o.tk.id, fb = useFocusBack();
  return <Dialog open={open} onOpenChange={v => { if (!v) o.trkClose(); }}>
    <DialogContent aria-describedby={undefined} onOpenAutoFocus={fb.remember} onCloseAutoFocus={fb.restore} className="inset-0 flex w-full max-w-none translate-x-0 translate-y-0 flex-col overflow-visible rounded-none border-0 bg-gray-50 p-0 shadow-none focus-visible:outline-0 data-[state=open]:animate-slide-up-and-fade! dark:bg-gray-950">
      <div className="flex shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3 py-2.5 dark:border-gray-800 dark:bg-gray-950">
        <DialogClose asChild><Button variant="ghost" aria-label={tr("Close")} className="size-9 border-0 p-0 hover:bg-gray-100 dark:hover:bg-gray-900"><RiCloseLine className="size-5" /></Button></DialogClose>
        <DialogTitle className="flex-1 text-center text-base font-semibold">{tr("Track order")}</DialogTitle><span className="size-9" /></div>
      <div className="min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-lg px-4 py-6">{open && <Body />}</div></div>
    </DialogContent>
  </Dialog>;
}

/** a live order from the last day: the bar above the menu that opens its status */
export function TrackPill() {
  const o = useOrder(), day = o.now - 864e5, x = o.tk.list.find(y => tkLive(y) && +new Date(y.created_at) > day);
  if (!x?.id) return null;
  return <Card asChild className="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-start hover:bg-gray-50 dark:border-gray-800 dark:bg-gray-950 dark:hover:bg-gray-900"><button type="button" onClick={() => o.trkOpen(x.id!)}>
    <span className="size-2.5 shrink-0 rounded-full bg-blue-500" aria-hidden="true" />
    <span className="min-w-0 flex-1"><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{tkTitle(x)}</b><small className="text-xs text-gray-500 dark:text-gray-400">{x.no ? tr("Order ") + x.no + " · " : ""}Tap to track your order</small></span>
    <RiArrowRightSLine className="rtl:-scale-x-100 size-5 text-gray-500 dark:text-gray-400" /></button></Card>;
}
