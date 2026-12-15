// Tremor dashboard template settings section: title and description on the left, content on the right (in a Tremor Card).
import * as React from "react";
import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { TabNavigation, TabNavigationLink } from "@/components/tremor/TabNavigation";
import { cx } from "@/components/tremor/utils";
import { t } from "@/lib/i18n";

export function Section({ title, desc, act, children, card = true, className }: { title: React.ReactNode; desc?: React.ReactNode; act?: React.ReactNode; children: React.ReactNode; card?: boolean; className?: string }) {
  // the title (and its buttons) on top of the card; full width, so it lines up with the cards around it
  return (
    <section className={cx("mx-auto w-full py-4", className)}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="scroll-mt-10 font-semibold text-gray-900 dark:text-gray-50">{title}</h2>
          {desc && <p className="mt-1 text-sm leading-6 text-gray-500 dark:text-gray-400">{desc}</p>}
        </div>
        {act && <div className="flex flex-wrap gap-2">{act}</div>}
      </div>
      <div className="min-w-0">{card ? <Card>{children}</Card> : children}</div>
    </section>
  );
}

/** a tab row that scrolls sideways on small screens: the grey line is drawn inside the row (not as a border) and the tabs sit on it,
 *  so the active tab's underline covers it as in Tremor and the row has nothing to scroll up and down */
const TAB_SCROLL = "no-scrollbar max-w-full overflow-x-auto overflow-y-hidden border-b-0 shadow-[inset_0_-1px_0_0] shadow-gray-200 dark:shadow-gray-800 [&_span]:mb-0";
/** Tremor's TabNavigation in a row that scrolls sideways: the chosen tab is kept in view when it changes or the row is drawn again
 *  (picking "Deleted" at the end of the row no longer jumps the row back to its start) */
export function TabRow({ className, children, ...p }: React.ComponentProps<typeof TabNavigation>) {
  const nav = React.useRef<HTMLElement>(null), last = React.useRef<Element | null>(null);
  // tabs hidden past an edge: that edge fades and shows a ‹ / › button (the row itself scrolls with no scrollbar, so the cut-off tabs were easy to miss)
  const [edge, setEdge] = React.useState({ l: false, r: false });
  const look = React.useCallback(() => { const ul = nav.current?.querySelector("ul"); if (!ul) return;
    // right to left, the row starts at its right edge and scrollLeft runs from 0 down to minus the hidden width
    const max = ul.scrollWidth - ul.clientWidth, sl = ul.scrollLeft, rtl = getComputedStyle(ul).direction === "rtl";
    const l = rtl ? sl > 1 - max : sl > 1, r = rtl ? sl < -1 : sl < max - 1; setEdge(e => (e.l === l && e.r === r ? e : { l, r })); }, []);
  React.useLayoutEffect(() => {
    const ul = nav.current?.querySelector("ul"), a = ul?.querySelector("[data-active]");
    if (ul && a && a !== last.current) { last.current = a;
      const u = ul.getBoundingClientRect(), r = a.getBoundingClientRect();
      if (r.left < u.left) ul.scrollLeft += r.left - u.left - 40; else if (r.right > u.right) ul.scrollLeft += r.right - u.right + 40; }
    look();
  });
  React.useEffect(() => { const ul = nav.current?.querySelector("ul"); if (!ul) return; ul.addEventListener("scroll", look, { passive: true });
    const ro = new ResizeObserver(look); ro.observe(ul); return () => { ul.removeEventListener("scroll", look); ro.disconnect(); }; }, [look]);
  const go = (d: number) => { const ul = nav.current?.querySelector("ul"); if (ul) ul.scrollBy({ left: d * Math.max(160, ul.clientWidth * 0.7), behavior: "smooth" }); };
  const btn = (d: -1 | 1) => <Button type="button" variant="ghost" tabIndex={-1} aria-hidden="true" onClick={() => go(d)}
    className={cx("absolute top-0 bottom-px z-10 h-auto w-10 rounded-none border-0 p-0 text-gray-500 hover:bg-transparent hover:text-gray-900 dark:text-gray-400 hover:dark:bg-transparent hover:dark:text-gray-50",
      d < 0 ? "left-0 justify-start bg-gradient-to-r" : "right-0 justify-end bg-gradient-to-l", "from-white from-55% to-transparent dark:from-gray-950")}>
    {d < 0 ? <RiArrowLeftSLine className="size-5" aria-hidden="true" /> : <RiArrowRightSLine className="size-5" aria-hidden="true" />}</Button>;
  return <div className="relative min-w-0 max-w-full">
    {/* named for screen readers: Radix calls every navigation menu "Main", the same as the side menu */}
    <TabNavigation ref={nav} aria-label={t("Page tabs")} className={cx(TAB_SCROLL, className)} {...p}>{children}</TabNavigation>
    {edge.l ? btn(-1) : null}{edge.r ? btn(1) : null}
  </div>;
}
/** tabs in the same look as the Dashboard tabs (Tremor Tab Navigation), like every filter tab in the portal */
export function LineTabs({ value, onChange, items, className }: { value: string; onChange: (v: string) => void; items: [string, React.ReactNode][]; className?: string }) {
  return (
    <div className="min-w-0 max-w-full"><TabRow className={className}>
      {items.map(([k, l]) => <TabNavigationLink key={k} asChild active={value === k}><button type="button" className="shrink-0" onClick={() => onChange(k)}>{l}</button></TabNavigationLink>)}
    </TabRow></div>
  );
}
