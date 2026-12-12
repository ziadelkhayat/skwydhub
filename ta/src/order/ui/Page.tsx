// The ordering page: header, menu, the basket bar, and every window (item, basket, details, location, account, tracking).
import { RiShoppingBag3Line } from "@remixicon/react";
import { useState } from "react";
import { Button } from "@/components/tremor/Button";
import { sub } from "../lib/logic";
import { useOrder } from "../lib/store";
import { AcctSheet, AuthSheet, FavsSheet, OrdersSheet, UMenu } from "./Account";
import { BasketSheet, CheckoutSheet, CustSheet } from "./Cart";
import { InstallBar, QrScan, ToTop } from "./Extras";
import { useSharedItem } from "./shared-item";
import { Head } from "./Head";
import { ItemPage } from "./ItemPage";
import { LocSheet, TypeSheet } from "./Location";
import { ItemCard, Menu } from "./Menu";
import { TrackPage, TrackPill } from "./Track";

function Bar() {
  const o = useOrder(), n = o.cart.reduce((a, i) => a + i.qty, 0), t = sub(o.cart), t2 = o.show.cur2 === true ? o.usd2(t) : "";
  if (!n) return null;
  return <div className="fixed inset-x-0 bottom-0 z-30 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
    <Button type="button" onClick={() => o.openCart()} className="mx-auto flex h-14 w-full max-w-2xl justify-start gap-3 rounded-xl px-4 py-0 text-base font-normal shadow-lg">
      <span key={n} className="animate-pop flex size-7 items-center justify-center rounded-md bg-white/20 text-sm font-semibold tabular-nums">{n}</span>
      <span className="flex-1 text-left text-base font-semibold">View basket</span>
      <span className="flex flex-col items-end leading-tight font-semibold tabular-nums">{o.usd(t)}{t2 && <small className="text-xs font-normal opacity-80">{t2}</small>}</span>
    </Button></div>;
}

function Toast() {
  const { toastMsg } = useOrder();
  if (!toastMsg) return null;
  return <div role="status" key={toastMsg.n} className="pointer-events-none fixed inset-x-0 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.75rem)] z-[70] flex justify-center px-4 sm:top-4 sm:bottom-auto"><span className="animate-slide-up-and-fade rounded-full bg-gray-900 sm:animate-slide-down-and-fade px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-gray-50 dark:text-gray-900">{toastMsg.t}</span></div>;
}

export function Page({ closed }: { closed: boolean }) {
  const o = useOrder(), [scan, setScan] = useState(false), has = o.cart.length > 0;
  useSharedItem();
  return (
    <div className={has ? "pb-28" : "pb-10"}>
      <Head onScan={() => setScan(true)} />
      {closed ? <div className="mx-auto max-w-2xl px-4 py-16 text-center"><RiShoppingBag3Line className="mx-auto size-10 text-gray-400 dark:text-gray-600" /><b className="mt-3 block text-base font-semibold text-gray-900 dark:text-gray-50">Web ordering is closed right now.</b><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Please call us or try again later.</p></div>
        : <>
          <div className="mx-auto mt-3 max-w-2xl px-4"><TrackPill /></div>
          <Menu />
          <footer className="mx-auto mt-10 max-w-2xl px-4 text-center text-xs text-gray-500 dark:text-gray-400">{o.m.cfg.footer ? o.m.cfg.footer + " · " : ""}Powered by skwyd hub</footer>
          <Bar />
          <ToTop raised={has} />
          <InstallBar />
          <ItemPage /><CustSheet /><BasketSheet /><CheckoutSheet /><LocSheet /><TypeSheet />
          <AuthSheet /><AcctSheet /><UMenu /><FavsSheet Card={({ p }) => <ItemCard p={p} grid={false} />} /><OrdersSheet /><TrackPage />
          {scan && <QrScan onClose={() => setScan(false)} />}
        </>}
      <Toast />
    </div>
  );
}
