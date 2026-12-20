// A small menu that drops from the button that opened it, with a little arrow pointing at it (after the Foodics Cashier app):
// plain rows in a white card, an icon in Tremor blue, a value on the right (e.g. "All ›"), a red row for Clear / Exit.
// The screen behind stays as it is (no dimming); a tap outside or Escape closes it.
import { RiArrowRightSLine } from "@remixicon/react";
import { useContext, useLayoutEffect, useState, type ComponentType, type ReactNode } from "react";
import { Button } from "@/components/tremor/Button";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/tremor/Popover";
import { cx } from "@/components/tremor/utils";
import { AreaCtx, dropEl } from "./touch-lib";
import { Panel } from "./Touch";

export type DropItem = { label: ReactNode; icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>; red?: boolean; value?: ReactNode; more?: boolean; off?: boolean; go: () => void };

export function DropMenu(props: { page?: string; dense?: boolean; items: DropItem[]; onClose: () => void; side?: "bottom" | "top"; width?: number; title?: ReactNode; at?: HTMLElement | null }) {
  const { items, onClose, page } = props;
  // page: a full page over the menu side instead (Notes, Discount, Home): the same rows, larger
  const area = useContext(AreaCtx);
  if (page && area) return (
    <Panel area={area} title={page} onClose={onClose} className="p-0">
      <ul className="-mx-6 -mb-6 divide-y divide-gray-200 dark:divide-gray-800">{items.map((it, i) => { const I = it.icon;
        return <li key={i}><Button type="button" variant="ghost" disabled={it.off} onClick={it.go}
          className={cx("flex h-16 w-full items-center justify-start gap-4 rounded-none px-6 text-lg font-normal", it.red ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50")}>
          {I ? <I className={cx("size-6 shrink-0", it.red ? "text-red-600 dark:text-red-500" : "text-blue-600 dark:text-blue-500")} aria-hidden="true" /> : null}
          <span className="min-w-0 flex-1 truncate text-left">{it.label}</span>
          {it.value ? <span className="shrink-0 text-base text-gray-500 dark:text-gray-400">{it.value}</span> : null}
          {it.more ? <RiArrowRightSLine className="size-6 shrink-0 text-gray-400" aria-hidden="true" /> : null}</Button></li>; })}</ul>
    </Panel>);
  return <DropBubble {...props} />;
}

function DropBubble({ items, onClose, side = "bottom", width = 300, title, at, dense }: { page?: string; dense?: boolean; items: DropItem[]; onClose: () => void; side?: "bottom" | "top"; width?: number; title?: ReactNode; at?: HTMLElement | null }) {
  // the anchor: the button that was tapped (the element itself, so the menu and its arrow line up with it at any zoom or scale)
  const el = at || dropEl.current;
  const virtualRef = { current: el || { getBoundingClientRect: () => new DOMRect(0, 0, 0, 0) } };
  // the arrow: drawn here, measured against the button (Radix's own arrow is off on the zoomed page)
  const [box, setBox] = useState<HTMLDivElement | null>(null), [ax, setAx] = useState<number | null>(null), [dy, setDy] = useState(0), [dx, setDx] = useState(0);
  useLayoutEffect(() => { if (!box || !el) return; const f = () => { const b = box.getBoundingClientRect(), r = el.getBoundingClientRect(), k = b.width / (box.offsetWidth || 1);
    setAx(Math.max(16, Math.min(box.offsetWidth - 16, (r.left + r.width / 2 - b.left) / k)));
    // the zoomed and scaled page puts the menu too far from its button (most above the bottom bar): moved back to 10px from it
    const gap = side === "top" ? r.top - b.bottom : b.top - r.bottom, fix = (gap - 10 * k) / k;
    if (Math.abs(fix) > 1) setDy(d => d + (side === "top" ? fix : -fix));
    // sideways too (a phone shows the register scaled down): centred on its button, kept inside the screen
    const vw = document.body.getBoundingClientRect(), want = Math.max(vw.left + 8, Math.min(vw.right - b.width - 8, r.left + r.width / 2 - b.width / 2)), fx = (want - b.left) / k;
    if (Math.abs(fx) > 1) setDx(d => d + fx); }; f(); const t = setTimeout(f, 50), t2 = setTimeout(f, 150); return () => { clearTimeout(t); clearTimeout(t2); }; }, [box, el, side]);
  return (
    <Popover open onOpenChange={o => { if (!o) onClose(); }}>
      <PopoverAnchor virtualRef={virtualRef as any} />
      <PopoverContent side={side} align="center" sideOffset={10} collisionPadding={10} onOpenAutoFocus={e => e.preventDefault()}
        ref={setBox} className="z-50 overflow-visible rounded-xl border-0 p-0 shadow-xl ring-1 ring-black/5 dark:ring-white/10" style={{ width, translate: `${dx}px ${dy}px` }}>
        <div className="max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-xl">{/* the arrow sits outside the card: only the rows scroll and are clipped */}
        {title ? <p className="border-b border-gray-200 bg-gray-50 px-4 py-3 text-center text-base font-medium text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">{title}</p> : null}
        <ul className="divide-y divide-gray-200 dark:divide-gray-800">
          {items.map((it, k) => { const I = it.icon; return (
            <li key={k}><Button type="button" variant="ghost" disabled={it.off} onClick={() => it.go()}
              className={cx("flex w-full items-center justify-start", dense ? "h-12" : "h-14", " gap-3 rounded-none px-4 text-left text-base font-normal active:bg-gray-100 disabled:opacity-40 dark:active:bg-gray-800",
                it.red ? "text-red-600 dark:text-red-500" : "text-gray-700 dark:text-gray-200")}>
              {I ? <I className={cx("size-6 shrink-0", it.red ? "text-red-600 dark:text-red-500" : "text-blue-600 dark:text-blue-500")} aria-hidden="true" /> : null}
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              {it.value != null ? <span className="shrink-0 text-gray-500 dark:text-gray-400">{it.value}</span> : null}
              {it.more ? <RiArrowRightSLine className="size-5 shrink-0 text-gray-400" aria-hidden="true" /> : null}
            </Button></li>); })}
        </ul></div>
        {ax != null ? <span aria-hidden="true" className={cx("absolute size-3.5 rotate-45 bg-white ring-1 ring-black/5 dark:bg-gray-950", side === "bottom" ? "-top-1.5 [clip-path:polygon(0_0,100%_0,0_100%)]" : "-bottom-1.5 [clip-path:polygon(100%_0,100%_100%,0_100%)]")} style={{ left: ax - 7 }} /> : null}
      </PopoverContent>
    </Popover>);
}
