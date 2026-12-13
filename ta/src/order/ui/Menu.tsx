// The menu: search, list / grid, category bar that follows the scroll, offers, and the items with quick add.
import { RiAddLine, RiDeleteBinLine, RiImageLine, RiLayoutGridLine, RiListUnordered, RiPriceTag3Line, RiSubtractLine } from "@remixicon/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { cx } from "@/components/tremor/utils";
import { hasMods, kidsOf, oos, priceOf, promoLine, promoOn, sections } from "../lib/logic";
import { useOrder } from "../lib/store";
import type { Product } from "../lib/types";
import { nowMs } from "@/lib/util";

const qaBtn = "size-8 rounded-full border-0 p-0 [&>svg]:size-4";

/** quick add: "+" adds straight to the basket (items with options open their page); once added it becomes − qty + */
export function QuickAdd({ p }: { p: Product }) {
  const o = useOrder(), { cart, at } = o, n = o.lineCount(p), choices = !!kidsOf(at, p).length || hasMods(at.m, p);
  const go = (plus: boolean) => {
    const mine = cart.filter(i => i.productId === p.id || (p.variants || []).some(v => v.productId === i.productId)), last = mine[mine.length - 1];
    if (plus && !last && choices) return o.setItem({ p });
    if (choices && last) return o.setSheet({ k: "cust", pid: p.id });   // items with choices: "Your customizations"
    const line = cart.find(i => i.productId === p.id && !(i.options || []).length && !i.note) || last;
    if (plus) { o.setCart(c => (line ? c.map(i => (i === line ? { ...i, qty: i.qty + 1 } : i)) : [...c, { productId: p.id, name: p.name, price: priceOf(at, p), qty: 1 }])); if (!mine.length) o.buzz(); }
    else if (line) o.setCart(c => c.flatMap(i => (i !== line ? [i] : i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : [])));
  };
  const stop = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); f(); };
  return n
    ? <span className="flex items-center gap-1 rounded-full bg-white p-0.5 shadow-md ring-1 ring-gray-200 dark:bg-gray-950 dark:ring-gray-800" onClick={e => e.stopPropagation()}>
        <Button variant="ghost" type="button" className={cx(qaBtn, "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-900")} onClick={stop(() => go(false))} aria-label={`${n > 1 ? "One less" : "Remove"} ${p.name}`}>{n > 1 ? <RiSubtractLine /> : <RiDeleteBinLine />}</Button>
        <b key={n} className="animate-pop min-w-4 text-center text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-50">{n}</b>
        <Button type="button" className={cx(qaBtn, "shadow-none")} onClick={stop(() => go(true))} aria-label={`One more ${p.name}`}><RiAddLine /></Button></span>
    : <Button variant="secondary" type="button" className={cx(qaBtn, "size-9 bg-white text-blue-600 shadow-md ring-1 ring-gray-200 hover:bg-gray-50 dark:bg-gray-950 dark:text-blue-400 dark:ring-gray-800 dark:hover:bg-gray-900 [&>svg]:size-5")} onClick={stop(() => go(true))} aria-label={`Add ${p.name}`}><RiAddLine /></Button>;
}

export function ItemCard({ p, grid }: { p: Product; grid: boolean }) {
  const o = useOrder(), { at, usd, usd2, show } = o, out = oos(at, p), kids = kidsOf(at, p);
  const price = kids.length ? "From " + usd(Math.min(...kids.map(k => priceOf(at, k.p)))) : !priceOf(at, p) && hasMods(at.m, p) ? "" : usd(priceOf(at, p));
  const v2 = show.cur2 === true ? usd2(kids.length ? Math.min(...kids.map(k => priceOf(at, k.p))) : priceOf(at, p)) : "";
  const open = () => { if (out) return; if ((kids.length || hasMods(at.m, p)) && o.lineCount(p)) return o.setSheet({ k: "cust", pid: p.id }); o.setItem({ p }); };
  const photo = p.image_url
    ? <img src={p.image_url} alt="" loading="lazy" className={cx("size-full object-cover", out && "grayscale")} />
    : grid ? <span className="flex size-full items-center justify-center text-gray-300 dark:text-gray-700"><RiImageLine className="size-8" /></span> : null;
  const text = (
    <div className="min-w-0 flex-1">
      <b className="line-clamp-2 text-sm font-semibold text-gray-900 dark:text-gray-50">{p.name}</b>
      {p.description && show.desc !== false && <p className={cx("mt-1 text-xs text-gray-500 dark:text-gray-400", grid ? "line-clamp-2" : "line-clamp-2")}>{p.description}</p>}
      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 text-sm">
        {price ? <span className="font-semibold text-gray-900 dark:text-gray-50">{price}</span> : <span className="text-xs font-medium text-blue-600 dark:text-blue-400">Customization available</span>}
        {price && v2 && <span className="text-xs text-gray-500 dark:text-gray-400">{v2}</span>}
        {out && <span className="text-xs font-semibold text-red-600 dark:text-red-500">Sold out</span>}
      </div>
    </div>
  );
  return (
    <div data-item={p.id}
      className={cx("relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs transition hover:border-gray-300 dark:border-gray-800 dark:bg-gray-950 dark:hover:border-gray-700",
        grid ? "flex flex-col" : "flex items-start gap-3 p-3.5", out && "opacity-70")}>
      {/* the whole card opens the item: a real button over it (named by the item and its price), so the + button inside stays reachable by screen readers */}
      <Button type="button" variant="ghost" onClick={open} aria-disabled={out || undefined} aria-label={[p.name, price, out && "Sold out"].filter(Boolean).join(", ")}
        className={cx("absolute inset-0 z-[1] h-auto rounded-xl border-0 p-0 hover:bg-transparent focus-visible:-outline-offset-2 dark:hover:bg-transparent", out ? "cursor-default" : "cursor-pointer")} />
      {grid ? <><div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-900">{photo}{!out && <span className="absolute right-2 bottom-2 z-[2]"><QuickAdd p={p} /></span>}</div><div className="p-3">{text}</div></>
        : <>{text}{photo ? <div className="relative size-24 shrink-0"><div className="size-full overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-900">{photo}</div>{!out && <span className="absolute -right-1 -bottom-1 z-[2]"><QuickAdd p={p} /></span>}</div>
          : !out && <span className="relative z-[2] shrink-0 self-end"><QuickAdd p={p} /></span>}</>}
    </div>
  );
}

export function Menu() {
  const o = useOrder(), { at, q, view, show, m, usd } = o, grid = view === "grid";
  const secs = sections(at, q, show.soldOut !== false), promos = q.trim() ? [] : m.promos.filter(p => promoOn(at, p, true));
  const bar = useRef<HTMLDivElement>(null), tools = useRef<HTMLDivElement>(null), [cur, setCur] = useState(""), lock = useRef(0);
  // the category in view: the last section whose top has passed under the sticky bar
  useEffect(() => {
    const spy = () => { if (Date.now() < lock.current) return; const h = (tools.current?.getBoundingClientRect().bottom || 0) + 8; let on = secs[0]?.c.id || "";
      secs.forEach(s => { const el = document.getElementById("c_" + s.c.id); if (el && el.getBoundingClientRect().top <= h) on = s.c.id; }); setCur(on); };
    spy(); addEventListener("scroll", spy, { passive: true }); return () => removeEventListener("scroll", spy);
  });
  useEffect(() => { const b = bar.current?.querySelector<HTMLElement>(`[data-cat="${CSS.escape(cur)}"]`); b?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" }); }, [cur]);
  const go = (id: string) => { const el = document.getElementById("c_" + id); if (!el) return; setCur(id); lock.current = nowMs() + 1200;
    el.style.scrollMarginTop = (tools.current?.offsetHeight || 0) + 8 + "px"; el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const vb = (on: boolean) => cx("size-8 border-0 p-0 after:absolute after:-inset-1 after:content-[''] [&>svg]:size-4", on ? "bg-blue-500 text-white hover:bg-blue-500 dark:text-white dark:hover:bg-blue-500" : "text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-900");

  return (
    <div className="mx-auto max-w-2xl px-4">
      <div ref={tools} className="sticky top-0 z-20 -mx-4 bg-gray-50/95 px-4 pt-3 pb-2 backdrop-blur dark:bg-gray-950/95">
        {show.search !== false && <Input type="search" placeholder="Search the menu" value={q} onChange={e => o.setQ(e.target.value)} autoComplete="off" aria-label="Search the menu" />}
        <div className="mt-2 flex items-center gap-2">
          <nav ref={bar} className="no-bar flex min-w-0 flex-1 gap-1.5 overflow-x-auto" aria-label="Menu categories">
            {secs.map(s => <Button key={s.c.id} variant={cur === s.c.id ? "primary" : "secondary"} type="button" data-cat={s.c.id} onClick={() => go(s.c.id)}
              className={cx("h-9 shrink-0 rounded-full border-0 px-3.5 py-0 shadow-none", cur === s.c.id ? "hover:bg-blue-500 dark:hover:bg-blue-500" : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-100 dark:bg-gray-950 dark:text-gray-300 dark:ring-gray-800 dark:hover:bg-gray-900")}>{s.c.name}</Button>)}
          </nav>
          <div className="flex shrink-0 gap-0.5 rounded-lg bg-white p-0.5 ring-1 ring-gray-200 dark:bg-gray-950 dark:ring-gray-800" role="group" aria-label="Show items as">
            <Button variant="ghost" type="button" className={vb(!grid)} onClick={() => o.setView("list")} aria-label="List" aria-pressed={!grid}><RiListUnordered /></Button>
            <Button variant="ghost" type="button" className={vb(grid)} onClick={() => o.setView("grid")} aria-label="Grid" aria-pressed={grid}><RiLayoutGridLine /></Button>
          </div>
        </div>
      </div>

      {promos.length > 0 && <div className="no-bar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">{promos.map(p => (
        <div key={p.id} className="flex w-64 shrink-0 items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-500/30 dark:bg-blue-500/10">
          <RiPriceTag3Line className="mt-0.5 size-[18px] shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <div className="min-w-0"><b className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-50">{p.name || "Offer"}</b><span className="block text-xs text-gray-600 dark:text-gray-400">{promoLine(m, p, usd)}</span></div></div>))}</div>}

      {secs.length ? secs.map(s => (
        <section key={s.c.id} id={"c_" + s.c.id} className="pt-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900 dark:text-gray-50">
            {s.c.image_url && <img src={s.c.image_url} alt="" loading="lazy" className="size-8 rounded-md object-cover" />}{s.c.name}<span className="text-sm font-normal text-gray-500 dark:text-gray-400">{s.n}</span></h2>
          {s.list.length > 0 && <div className={cx("mt-3 grid gap-3", grid ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1")}>{s.list.map(p => <ItemCard key={p.id} p={p} grid={grid} />)}</div>}
          {s.subs.map(([sc, l]) => <div key={sc.id}><h3 className="mt-4 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-gray-300">{sc.name}<span className="font-normal text-gray-500 dark:text-gray-400">{l.length}</span></h3>
            <div className={cx("mt-2 grid gap-3", grid ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-1")}>{l.map(p => <ItemCard key={p.id} p={p} grid={grid} />)}</div></div>)}
        </section>
      )) : <p className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">{q.trim() ? `Nothing matches “${q}”.` : "The menu isn't available here yet."}</p>}
    </div>
  );
}
