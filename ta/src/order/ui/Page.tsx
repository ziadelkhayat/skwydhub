// The ordering page: header, menu, the basket bar, and every window (item, basket, details, location, account, tracking).
import { RiShoppingBag3Line } from "@remixicon/react";
import { useState } from "react";
import { Button } from "@/components/tremor/Button";
import { Toaster } from "@/components/tremor/Toaster";
import { sub } from "../lib/logic";
import { useOrder } from "../lib/store";
import { AcctSheet, AuthSheet, FavsSheet, OrdersSheet, UMenu } from "./Account";
import { BookingsSheet, BookSheet } from "./Book";
import { BasketSheet, CheckoutSheet, CustSheet } from "./Cart";
import { InstallBar, QrScan, ToTop } from "./Extras";
import { useBookingsLink, useSharedItem } from "./shared-item";
import { Head } from "./Head";
import { ItemPage } from "./ItemPage";
import { LocSheet, TypeSheet } from "./Location";
import { ItemCard, Menu } from "./Menu";
import { TrackPage, TrackPill } from "./Track";
import { t as tr } from "../lib/i18n";

function Bar() {
  const o = useOrder(), n = o.cart.reduce((a, i) => a + i.qty, 0), t = sub(o.cart), t2 = o.show.cur2 === true ? o.usd2(t) : "";
  if (!n) return null;
  return <div className="fixed inset-x-0 bottom-0 z-30 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
    <Button type="button" onClick={() => o.openCart()} className="mx-auto flex h-14 w-full max-w-2xl justify-start gap-3 rounded-xl px-4 py-0 text-base font-normal shadow-lg">
      <span className="flex size-7 items-center justify-center rounded-md bg-white/10 text-sm font-semibold tabular-nums">{n}</span>
      <span className="flex-1 text-start text-base font-semibold">{tr("View basket")}</span>
      <span className="flex flex-col items-end leading-tight font-semibold tabular-nums">{o.usd(t)}{t2 && <small className="text-xs font-normal opacity-80">{t2}</small>}</span>
    </Button></div>;
}

export function Page({ closed }: { closed: boolean }) {
  const o = useOrder(), [scan, setScan] = useState(false), has = o.cart.length > 0;
  useSharedItem(); useBookingsLink();
  return (
    <div className={has ? "pb-28" : "pb-10"}>
      <Head onScan={() => setScan(true)} />
      {closed ? <div className="mx-auto max-w-2xl px-4 py-16 text-center"><RiShoppingBag3Line className="mx-auto size-10 text-gray-500 dark:text-gray-400" /><b className="mt-3 block text-base font-semibold text-gray-900 dark:text-gray-50">{tr("Web ordering is closed right now.")}</b><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{tr("Please call us or try again later.")}</p></div>
        : <>
          <div className="mx-auto mt-3 max-w-2xl px-4"><TrackPill /></div>
          <Menu />
          <footer className="mx-auto mt-10 max-w-2xl px-4 text-center text-xs text-gray-500 dark:text-gray-400">{o.m.cfg.footer ? o.m.cfg.footer + " · " : ""}Powered by skwyd hub</footer>
          <Bar />
          <ToTop raised={has} />
          <InstallBar />
          <ItemPage /><CustSheet /><BasketSheet /><CheckoutSheet /><LocSheet /><TypeSheet />
          <AuthSheet /><AcctSheet /><UMenu /><FavsSheet Card={({ p }) => <ItemCard p={p} grid={false} />} /><OrdersSheet /><TrackPage /><BookSheet /><BookingsSheet />
          {scan && <QrScan onClose={() => setScan(false)} />}
        </>}
      <Toaster closeLabel={tr("Close")} label={`${tr("Notifications")} ({hotkey})`} />
    </div>
  );
}
