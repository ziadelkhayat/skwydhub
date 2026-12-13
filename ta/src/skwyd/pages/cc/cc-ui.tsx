// The Call Center's own window pieces, drawn with Tremor Raw (the POS keeps its touch versions in pos/ui/Touch.tsx and pos/ui/Pickers.tsx).
// They behave exactly as the POS ones: the window opens in the menu's place with the cart in view (a tap on the cart closes it and does what
// was under the tap), a cart line swipes left to delete and right for one more, a press and hold (or a tap) shows its buttons.
import { RiArrowLeftLine, RiCheckLine, RiCloseLine, RiDeleteBinLine, RiFileListLine, RiForbidLine, RiMoneyDollarCircleLine, RiPercentLine, RiPriceTag3Line, RiStickyNoteLine, RiUserLine, type RemixiconComponentType } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { cx } from "@/components/tremor/utils";
import { useWinKeys } from "@/lib/win-keys";
import { createElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

export type Area = { cartW: string; top?: number; bottom?: number; bg?: string };

// every window's title carries an icon: given, or picked from the title's first word
const T_ICON: [RegExp, RemixiconComponentType][] = [[/^Customer/, RiUserLine], [/^Charges/, RiMoneyDollarCircleLine], [/^Notes/, RiStickyNoteLine], [/^Tags/, RiPriceTag3Line], [/^Discount/, RiPercentLine], [/^Void|^Cancel|^Decline/, RiForbidLine], [/^Orders/, RiFileListLine]];
const titleIcon = (title: ReactNode, icon?: RemixiconComponentType) => icon || (typeof title === "string" ? T_ICON.find(([r]) => r.test(title))?.[1] : undefined);

/** a window over the menu (the cart stays in view on the left): Close (or Back), the title and the window's buttons at the top right */
export function Panel({ area, title, sub, onClose, action, children, className, cartOpen, back, icon }: { area: Area; title: ReactNode; sub?: ReactNode; onClose: () => void; action?: ReactNode; children: ReactNode; className?: string; cartOpen?: boolean; back?: string; icon?: RemixiconComponentType }) {
  const ic = titleIcon(title, icon);
  const win = useRef<HTMLElement>(null); useWinKeys(win, onClose);
  return (
    <>
      {/* the cart stays visible; a tap on it closes the window and also does what was under it (a cart line…): one tap, not two */}
      {cartOpen ? null : <button type="button" aria-label="Close" className="fixed inset-y-0 left-0 z-30 cursor-default" style={{ width: area.cartW }}
        onPointerMove={e => { const under = document.elementsFromPoint(e.clientX, e.clientY)[1] as HTMLElement | undefined; e.currentTarget.style.cursor = under?.closest("button:not(:disabled), [role=button], a") ? "pointer" : "default"; }}
        onClick={e => { const { clientX: px, clientY: py } = e; onClose();
        requestAnimationFrame(() => { const el = document.elementFromPoint(px, py) as HTMLElement | null, b = el?.closest("button, [role=button], a") as HTMLElement | null; if (b && b.getAttribute("aria-label") !== "Close") b.click(); }); }} />}
      {/* only the menu's place: the top buttons and the cart stay in view */}
      <div className={cx("fixed right-0 z-30 flex", area.top ? "px-4" : "inset-y-0 bg-gray-50 p-4 dark:bg-gray-950")} style={area.top ? { left: area.cartW, top: 0, paddingTop: area.top, bottom: area.bottom, background: area.bg } : { left: area.cartW }}>
        <Card asChild className="flex min-w-0 flex-1 flex-col overflow-hidden p-0 outline-none"><section ref={win} data-win tabIndex={-1} role="dialog" aria-label={typeof title === "string" ? title : "Window"}>
          <header className="flex shrink-0 items-center gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-900">
            {back ? <Button variant="secondary" className="shrink-0 gap-1.5" onClick={onClose}><RiArrowLeftLine className="size-4" aria-hidden="true" />{back}</Button>
              : <Button variant="secondary" aria-label="Close" className="shrink-0 p-2" onClick={onClose}><RiCloseLine className="size-5" aria-hidden="true" /></Button>}
            {ic ? createElement(ic, { className: "size-5 shrink-0 text-blue-500", "aria-hidden": true }) : null}
            <div className="min-w-0 flex-1"><p className="truncate text-lg font-semibold text-gray-900 dark:text-gray-50">{title}</p>{sub ? <p className="truncate text-sm text-gray-500">{sub}</p> : null}</div>
            {action}
          </header>
          <div data-panel-body className={cx("min-h-0 flex-1 overflow-y-auto p-6", className)}>{children}</div>
        </section></Card>
      </div>
    </>);
}

/** a window's main button */
export const Main = ({ children, onClick, disabled, variant = "primary", className }: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "destructive"; className?: string }) =>
  <Button variant={variant} disabled={disabled} onClick={onClick} className={cx("shrink-0 gap-2", className)}>{children}</Button>;

// every choice tile (discounts, charges, tags, reasons) the same size: a tile never grows, shrinks or moves when it's picked
export const PICK_GRID = "grid content-start grid-cols-[repeat(auto-fill,minmax(0,200px))] auto-rows-[76px] gap-3";
export function Pick({ on, onClick, title, sub, disabled, className, color }: { on: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; disabled?: boolean; className?: string; color?: string | null }) {
  // color: the tile's colour (chosen on the discount, charge or tag in the back office), a faint tint with an outline in that colour
  const c = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "";
  return (
    <Card asChild style={c ? { background: c + (on ? "38" : "1f"), boxShadow: `inset 0 0 0 ${on ? 2 : 1}px ${c}${on ? "" : "55"}` } : undefined}
      className={cx("flex h-full flex-col items-start justify-center gap-0.5 overflow-hidden rounded-md px-4 py-2.5 transition disabled:cursor-not-allowed disabled:opacity-50",
        c ? "border-0" : on ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200 dark:border-blue-500 dark:bg-blue-500/10 dark:ring-blue-700/30" : "border-gray-200 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-900", className)}><button type="button" disabled={disabled} onClick={onClick} aria-pressed={on}>
      <span className="line-clamp-2 pe-7 text-sm font-semibold leading-snug text-gray-900 dark:text-gray-50 [&_svg]:shrink-0 [&_.truncate]:line-clamp-2 [&_.truncate]:min-w-0 [&_.truncate]:whitespace-normal [&_.truncate]:break-words">{title}</span>{/* a long name goes on two lines, never cut off */}
      {sub ? <span className="pe-7 text-xs text-gray-500 dark:text-gray-400">{sub}</span> : null}
      {on ? <span className={cx("absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full text-white", !c && "bg-blue-500")} style={c ? { background: c } : undefined}><RiCheckLine className="size-3.5" aria-hidden="true" /></span> : null}
    </button></Card>);
}

/** a two-way switch (Kitchen note, Receipt note): Tremor tabs */
export const Seg = <T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, ReactNode][] }) => (
  <Tabs value={value} onValueChange={v => onChange(v as T)}>
    <TabsList variant="solid" className="w-full">{items.map(([k, l]) => <TabsTrigger key={k} value={k} className="flex flex-1 items-center justify-center gap-2">{l}</TabsTrigger>)}</TabsList>
  </Tabs>);

// an open discount's or charge's value: a small bubble right under the tile that was tapped (its box and Add), pointing at the tile.
// The value is typed on the computer's keyboard (digits, ".", Backspace, Delete); Enter adds, Escape closes.
// grid: the tiles' grid (each tile in a wrapper with data-tile={id}); the bubble is placed in the grid's parent, which is "relative"
export function TileAsk({ grid, id, children, onKey, dot, footer, onClose, onEnter }: { grid: RefObject<HTMLDivElement | null>; id: string; children: ReactNode; onKey: (k: string) => void; dot?: boolean; footer?: ReactNode; onClose: () => void; onEnter?: () => void }) {
  const [pos, setPos] = useState<{ top: number; left: number; arrow: number; w: number; up: boolean; h: number } | null>(null), keyRef = useRef(onKey), enterRef = useRef(onEnter), closeRef = useRef(onClose), me = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { keyRef.current = onKey; enterRef.current = onEnter; closeRef.current = onClose; });
  useLayoutEffect(() => { const g = grid.current, el = g?.querySelector(`[data-tile="${id}"]`) as HTMLElement | null, host = g?.parentElement; if (!g || !el || !host) return;
    const w = Math.min(290, host.clientWidth), cx0 = el.offsetLeft + el.offsetWidth / 2, left = Math.max(0, Math.min(host.clientWidth - w, g.offsetLeft + cx0 - w / 2));
    const tTop = g.offsetTop + el.offsetTop - g.scrollTop, below = tTop + el.offsetHeight + 10, h = 150, H = Math.min(host.clientHeight, (host.closest("[data-panel-body]") as HTMLElement | null)?.clientHeight || host.clientHeight);
    // under the tile when it fits; else above it; else as low as the window allows
    const up = below + h > H && tTop - 10 - h >= 0, top = up ? tTop - 10 - h : Math.max(0, Math.min(below, H - h));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the bubble's place is measured on the page once the tile is drawn
    setPos({ top, left, arrow: g.offsetLeft + cx0 - left, w, up, h }); }, [id, grid]);
  // Enter adds, Escape closes
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); enterRef.current?.(); } else if (e.key === "Escape") { e.preventDefault(); closeRef.current(); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, []);
  // typed on the computer's keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (t?.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "." || e.key === "," ? (dot ? "." : "") : e.key === "Backspace" ? "b" : e.key === "Delete" ? "c" : ""; if (k) { e.preventDefault(); keyRef.current(k); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [dot]);
  // a tap outside the bubble (and not on a tile) closes it
  useEffect(() => { const h = (e: PointerEvent) => { const t = e.target as HTMLElement; if (me.current?.contains(t) || t.closest?.("[data-tile]")) return; onClose(); };
    document.addEventListener("pointerdown", h); return () => document.removeEventListener("pointerdown", h); }, [onClose]);
  if (!pos) return null;
  return (
    <div ref={me} className="absolute z-50 rounded-md border border-gray-200 bg-white p-3 shadow-xl shadow-black/[2.5%] dark:border-gray-800 dark:bg-gray-950" style={{ top: pos.top, left: pos.left, width: pos.w, minHeight: pos.up ? pos.h : undefined }}>
      <span aria-hidden className={cx("absolute size-3 rotate-45 border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950", pos.up ? "-bottom-[6.5px] border-b border-r" : "-top-[6.5px] border-l border-t")} style={{ left: pos.arrow - 6 }} />
      <div className="space-y-2.5">{children}{footer}</div>
    </div>);
}
/** the value being typed in a TileAsk bubble */
export const AskBox = ({ label, children }: { label: ReactNode; children: ReactNode }) =>
  <div className="flex h-12 items-center justify-between gap-3 rounded-md border border-blue-500 px-3 ring-2 ring-blue-200 dark:ring-blue-700/30"><span className="min-w-0 truncate text-sm text-gray-500">{label}</span>
    <span className="text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-50">{children}</span></div>;

const SW = 88, FAR = 170, PLUS = 70;   // a short swipe shows Delete; a long swipe removes the item at once
// a cart line: swipe left = Delete (a long swipe removes at once), swipe right = one more, press and hold = the line's buttons
export function SwipeRow({ enabled, onDelete, onTap, onPlus, actions, menu: menuP, onMenu, className, children }: { enabled: boolean; onDelete: () => void; onTap: () => void; onPlus?: () => void; actions?: { label: string; onClick: () => void; danger?: boolean }[]; menu?: boolean; onMenu?: (on: boolean) => void; className?: string; children: ReactNode }) {
  // the buttons over the line: the page can open them (a tap) and close them; otherwise a press and hold opens them
  const [menuS, setMenuS] = useState(false), menu = menuP ?? menuS, setMenu = (v: boolean) => { if (onMenu) onMenu(v); else setMenuS(v); }, hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), held = useRef(false);
  const [dx, setDx] = useState(0), st = useRef<{ x: number; y: number; base: number; on: boolean } | null>(null), open = useRef(false), dragged = useRef(false);
  const [gone, setGone] = useState(false);
  const remove = () => { setGone(true); setTimeout(() => { onDelete(); setGone(false); }, 220); };   // a removed line fades out first
  if (!enabled && dx) setDx(0);
  useEffect(() => { if (!enabled) open.current = false; }, [enabled]);
  return (
    <div className={cx("pos-row-in relative overflow-hidden transition-[opacity,transform] duration-200", gone && "translate-x-5 opacity-0")}>{/* a new line flashes (pos-row-in) */}
      {dx > 0 ? <div className="absolute inset-y-0 left-0 flex items-center bg-emerald-500 ps-4 text-sm font-semibold text-white" style={{ width: dx }}>{dx >= PLUS ? "+1" : ""}</div> : null}
      {/* the buttons over the line take focus; the line under them can't be reached until they close */}
      {menu && actions ? <div className="absolute inset-0 z-10 flex items-center gap-2 bg-white px-3 dark:bg-gray-950" onClick={e => e.stopPropagation()}>
        {actions.map((a, k) => <Button key={a.label} autoFocus={k === 0} variant={a.danger ? "destructive" : "secondary"} onClick={() => { setMenu(false); a.onClick(); }} className="flex-1">{a.label}</Button>)}
        <Button variant="ghost" aria-label="Close" onClick={() => setMenu(false)} className="shrink-0 p-2"><RiCloseLine className="size-5" aria-hidden="true" /></Button></div> : null}
      {dx < 0 ? <Button type="button" variant="destructive" onClick={() => { open.current = false; setDx(0); remove(); }} className="absolute inset-y-0 right-0 h-auto gap-1.5 rounded-none border-0 font-semibold" style={{ width: Math.max(SW, -dx) }}><RiDeleteBinLine className="size-4" aria-hidden="true" />{-dx >= FAR ? "Remove" : "Delete"}</Button> : null}
      <div className={cx(className, "cursor-pointer")} inert={menu && actions ? true : undefined} onClick={onTap} style={{ transform: `translateX(${dx}px)`, touchAction: "pan-y" }}
        onPointerDown={e => { if (!enabled) return; st.current = { x: e.clientX, y: e.clientY, base: open.current ? -SW : 0, on: false };
          held.current = false; clearTimeout(hold.current); if (actions?.length && !open.current) hold.current = setTimeout(() => { held.current = true; st.current = null; setMenu(true); }, 500); }}
        onPointerMove={e => { const s = st.current; if (!s) return; const mx = e.clientX - s.x, my = e.clientY - s.y;
          if (Math.abs(mx) > 8 || Math.abs(my) > 8) clearTimeout(hold.current);
          if (!s.on) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.5) { s.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } else return; }
          setDx(Math.max(-FAR - 40, Math.min(onPlus && !s.base ? PLUS + 30 : 0, s.base + mx))); }}
        onPointerUp={() => { clearTimeout(hold.current); if (held.current) { dragged.current = true; setTimeout(() => { dragged.current = false; }, 400); }
          const s = st.current; st.current = null; if (!s?.on) return; dragged.current = true; setTimeout(() => { dragged.current = false; }, 400);
          if (dx > 0) { setDx(0); if (dx >= PLUS) onPlus?.(); return; } if (dx <= -FAR) { open.current = false; setDx(0); return remove(); } open.current = dx < -SW / 2; setDx(open.current ? -SW : 0); }}
        onPointerCancel={() => { clearTimeout(hold.current); st.current = null; setDx(open.current ? -SW : 0); }}
        onClickCapture={e => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault(); return; } if (dx) { e.stopPropagation(); e.preventDefault(); open.current = false; setDx(0); } }}>{children}</div>
    </div>);
}
