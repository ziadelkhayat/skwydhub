"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Touch pieces for the 16:10 tablet: everything a finger presses is at least 52px.
// Panel: a window over the menu (a Tremor Drawer; the cart stays in view on the left) with its title, a big ✕ and its buttons at the bottom.
// Pick: a big tile that toggles, with a tick when on. Buttons are plain Tremor Buttons with touch sizes (h-12, text-base).
import { RiArrowUpLine, RiCheckLine, RiCloseLine, RiDeleteBack2Line, RiDeleteBinLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/tremor/Dialog";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerFooter, DrawerTitle } from "@/components/tremor/Drawer";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { cx } from "@/components/tremor/utils";
import { useWinKeys } from "@/lib/win-keys";
import { dropAt } from "./touch-lib";
import { Children, Fragment, isValidElement, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FnBack, menuDrawer, type TIcon, touchUI } from "./touch-lib";


export function Panel({ area, title, sub, onClose: close0, action, head, children, className, cartOpen, back: back0, box, drop, bar, full }: { full?: boolean; area: { cartW: string; top?: number; bottom?: number; bg?: string }; title: ReactNode; sub?: ReactNode; onClose: () => void; action?: ReactNode; head?: ReactNode; children: ReactNode; className?: string; cartOpen?: boolean; back?: string; icon?: TIcon; box?: number | boolean; top?: boolean; drop?: boolean; bar?: { done: () => void; off?: boolean; label?: string } }) {
  // a page (not a small box): the whole screen, with ‹ Back (as Foodics); one that keeps the cart in view (cartOpen) stays beside it
  // every window opens over the whole menu side (the cart stays in view); only the dropdowns (drop: Discount, Charges, Tags) are bubbles
  // every window, dropdowns too, is a page over the menu side (the cart stays in view)
  const pop = false as boolean, wide = full ?? true;
  const fb = useContext(FnBack), back = back0 || (fb || wide ? "Back" : undefined), onClose = !back0 && fb ? fb : close0;
  const d = menuDrawer(area, cartOpen, onClose, wide);
  // one page replacing another (the old one is still on screen while this one is first drawn): the frame stays put and only the content fades in, no flash of the menu
  // focus moves in, Tab stays inside, focus goes back when it closes (Escape: the Drawer). The Drawer's content is drawn a render later, so the hook gets it once it is there
  const [winEl, setWinEl] = useState<HTMLDivElement | null>(null), win = useMemo(() => ({ current: winEl }), [winEl]); useWinKeys(win, onClose);
  // the head (after the Foodics Cashier app): Cancel (or ‹ Back) on the left in blue, the title in the middle, and on the right its own
  // controls, or (box / top) the window's Save / Apply / Done as blue text (a red one for Remove / Delete)
  const inHead = !!action;   // a page's actions (Save, Done…) always at the top right, as Foodics, never under the keyboard
  // in the head, Cancel is already on the left: a window's own Cancel button is left out there
  const flat = (n: ReactNode): ReactNode[] => Children.toArray(n).flatMap(c => isValidElement(c) && c.type === Fragment ? flat((c.props as { children?: ReactNode }).children) : [c]);
  const headAct = inHead ? flat(action).filter(c => !(isValidElement(c) && (c.props as { children?: ReactNode }).children === "Cancel")) : null;
  const T = pop ? DialogTitle : DrawerTitle, D = pop ? DialogDescription : DrawerDescription;
  const headEl = (
    <div className={cx("grid grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] items-center gap-x-3 border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-900 dark:bg-gray-900/60", pop ? "rounded-t-xl" : "-mx-6 -mt-6 mb-1 rounded-t-lg")}>
      <div className="flex min-w-max items-center">
        {bar ? null : <Button variant="primary" onClick={onClose} className={FOODICS_BTN}>{back || "Cancel"}</Button>}
      </div>
      <div className="flex min-w-0 flex-col items-center">
        <T className="flex min-w-0 max-w-full items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-50"><span className="truncate">{title}</span></T>
        {sub ? <D className="truncate text-xs text-gray-500 dark:text-gray-400">{sub}</D> : null}
      </div>
      <div className={cx("flex min-w-max items-center justify-end gap-2", HEAD_ACT)}>{head}{headAct}</div>{/* head: controls beside the title (e.g. the Orders page's dates) */}
    </div>);
  // box: a window of its own in the middle of a dimmed screen (as Foodics), so many pixels wide (true: 560);
  // drop: just under the button that opened it (dropAt), kept on the screen
  const bw = typeof box === "number" ? box : 560;
  const at = (() => { const r = drop ? dropAt.current : null; if (!r || typeof document === "undefined") return null;
    // the button's place in the frame's own pixels (the frame may be scaled to fit a browser window)
    const b = document.body, br = b.getBoundingClientRect(), k = br.width / (b.clientWidth || 1), VW = b.clientWidth, VH = b.clientHeight;
    const x = (r.left - br.left) / k, y = (r.bottom - br.top) / k, w = r.width / k, W = Math.min(bw, VW * 0.92);
    const left = Math.max(8, Math.min(VW - W - 8, x + w / 2 - W / 2)), top = Math.min(y + 12, VH - 200);
    return { left, top, maxH: VH - top - 12, ax: Math.max(20, Math.min(W - 20, x + w / 2 - left)) }; })();
  if (pop) return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      {/* drop: a bubble under its button with an arrow pointing at it, no dimmed screen (as Foodics' Notes, Discount, Tags, Charges); its rows are a list */}
      <DialogContent ref={setWinEl} data-win data-bubble={at ? "" : undefined} tabIndex={-1} aria-describedby={undefined} onOpenAutoFocus={e => e.preventDefault()}
        className={cx("flex max-h-[88dvh] flex-col gap-0 p-0 focus-visible:outline-0", at ? "translate-x-0 translate-y-0 overflow-visible rounded-xl border-0 shadow-xl ring-1 ring-black/5 dark:ring-white/10" : "overflow-hidden")} style={{ maxWidth: bw, width: "92vw", ...(at ? { left: at.left, top: at.top, maxHeight: at.maxH } : {}) }}>
        {at ? <span aria-hidden="true" className="absolute -top-1.5 size-3.5 rotate-45 bg-white ring-1 ring-black/5 [clip-path:polygon(0_0,100%_0,0_100%)] dark:bg-[#090E1A]" style={{ left: at.ax - 7 }} /> : null}
        {at && bar ? null : headEl}
        <div data-panel-body className={cx("min-h-0 flex-1 overflow-y-auto p-5", className)}>{children}</div>
        {action && !inHead ? <div className="flex items-center justify-end gap-3 border-t border-gray-200 p-4 dark:border-gray-900">{action}</div> : null}
        {/* bar: a red Cancel and a blue Done side by side along the bottom (Foodics' lists: Tags, Charges) */}
        {bar ? <div className="grid shrink-0 grid-cols-2 overflow-hidden rounded-b-xl"><Button variant="destructive" onClick={onClose} className="h-14 rounded-none text-base font-semibold">Cancel</Button>
          <Button disabled={bar.off} onClick={bar.done} className="h-14 rounded-none text-base font-semibold">{bar.label || "Done"}</Button></div> : null}
      </DialogContent>
    </Dialog>);
  // a Tremor Drawer over the menu's place, no overlay: the cart stays in view (menuDrawer: a tap on it closes the window and still does what it touched)
  return (
    <Drawer {...d.root}>
      <DrawerContent {...d.content} ref={setWinEl} data-win tabIndex={-1} aria-describedby={undefined}>
        {headEl}
        <DrawerBody data-panel-body className={cx("min-h-0 overflow-y-auto", className)}>{box && !drop ? <div className="mx-auto w-full" style={{ maxWidth: bw }}>{children}</div> : children}</DrawerBody>
        {action && !inHead ? <DrawerFooter className="items-center gap-3 [&>button]:h-14 [&>button]:min-w-36 [&>button]:px-7 [&>button]:text-base">{action}</DrawerFooter> : null}
      </DrawerContent>
    </Drawer>);
}
// a window's buttons in its head: blue text (red for a destructive one), faded when they can't be used
// the head's buttons as Foodics draws them: solid blue, bold capitals (Back, Cancel, Save, Done, Filter, Drivers); a red one stays red
const FOODICS_BTN = "h-12 min-w-28 rounded-lg px-6 text-sm font-bold uppercase tracking-wide";
const HEAD_ACT = "[&_button]:h-12 [&_button]:min-w-28 [&_button]:rounded-lg [&_button]:border-0 [&_button]:bg-blue-600 [&_button]:px-6 [&_button]:text-sm [&_button]:font-bold [&_button]:uppercase [&_button]:tracking-wide [&_button]:text-white [&_button]:shadow-sm [&_button:hover]:bg-blue-700 [&_button:disabled]:bg-blue-300 [&_button:disabled]:text-white dark:[&_button]:bg-blue-500 dark:[&_button:hover]:bg-blue-600 dark:[&_button:disabled]:bg-blue-900 dark:[&_button:disabled]:text-gray-300 [&_button[class*=bg-red]]:bg-red-600 [&_button[class*=text-red]]:bg-red-600 [&_button_svg]:hidden";

/** the main button of a window or page: 56px, rounded */
// every choice tile (discounts, charges, tags, reasons, theme…) the same fixed size: columns of one width, rows of one height,
// so a tile never grows, shrinks or moves when it's picked or when a keypad opens beside the list
export const PICK_GRID = "grid content-start grid-cols-[repeat(auto-fill,minmax(0,232px))] auto-rows-[88px] gap-3";
export function Pick({ on, onClick, title, sub, disabled, right, className }: { on: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; disabled?: boolean; right?: ReactNode; className?: string; color?: string | null }) {
  // a row in a Foodics-style list: the name on the left, its value and a check on the right (no colour: the back office no longer sets one)
  return (
    <Button type="button" variant="ghost" disabled={disabled} onClick={onClick} aria-pressed={on}
      className={cx("flex h-16 w-full items-center justify-start gap-4 rounded-none px-6 text-lg font-normal text-gray-900 disabled:opacity-50 dark:text-gray-50", className)}>
      <span className="flex min-w-0 flex-1 items-center gap-3 text-left [&_svg]:size-5 [&_svg]:shrink-0 [&_.truncate]:min-w-0">{title}</span>
      {sub ? <span className="shrink-0 text-sm tabular-nums text-gray-500 dark:text-gray-400">{sub}</span> : null}
      {right ? <span className="shrink-0">{right}</span> : null}
      <span className="flex size-6 shrink-0 items-center justify-center">{on ? <RiCheckLine className="size-6 text-blue-600 dark:text-blue-500" aria-hidden="true" /> : null}</span>
    </Button>);
}
/** the list the Pick rows go in, one under the other */
export const PICK_LIST = "flex flex-col divide-y divide-gray-200 dark:divide-gray-800 -mx-6 -mt-4";

/** a big two- or three-way switch (%, Amount; Pickup, Delivery) */
export const Seg = <T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, ReactNode][] }) => (
  <Tabs value={value} onValueChange={v => onChange(v as T)}><TabsList variant="solid" className="flex w-full">{items.map(([k, l]) =>   /* Tremor's solid tabs */
    <TabsTrigger key={k} value={k} className="h-12 flex-1 gap-2 px-4 text-base">{l}</TabsTrigger>)}</TabsList></Tabs>);

/** the section label inside a window */
export const Label = ({ children }: { children: ReactNode }) => <p className="mb-3 text-sm font-medium text-gray-500 dark:text-gray-400">{children}</p>;

/** the POS app (a touch tablet) vs. the Call Center in the portal (a computer with its own keyboard): no on-screen keyboards or keypads there */
// value: the text being typed: capitals like a phone, a capital at the start, after ". ", "! ", "? " and after a new line
/** an on-screen keyboard for notes (the tablet's own keyboard stays closed): letters, numbers, Shift, space, delete */
export function Keyboard({ onKey, value }: { onKey: (k: string) => void; value?: string }) {
  const [up0, setUp] = useState(false), [off, setOff] = useState(false);
  const auto = value !== undefined && (!value.trim() || /[.!?]\s+$|\n\s*$/.test(value)), up = up0 || (auto && !off);
  if (!touchUI()) return null;   // the Call Center types on the computer's keyboard
  // laid out as the iPad's keyboard with its number row: white letter keys, grey keys around them, on a light grey tray
  const K = ({ k, label, wide, dark }: { k: string; label?: ReactNode; wide?: string; dark?: boolean }) =>
    <Button type="button" variant="secondary" onPointerDown={e => e.preventDefault()} onClick={() => { onKey(k); if (k.length === 1) { setUp(false); setOff(false); } }} aria-label={k === "\b" ? "Delete" : k === "\n" ? "Return" : k === " " ? "Space" : undefined}
      className={cx("h-14 rounded-lg border-0 px-0 text-2xl font-normal shadow-[0_1px_0_rgba(0,0,0,0.3)]", wide || "flex-1", dark ? "bg-gray-300 text-lg text-gray-900 hover:bg-gray-400/70 dark:bg-gray-700 dark:text-gray-100" : "bg-white text-gray-900 hover:bg-gray-100 dark:bg-gray-600 dark:text-gray-50")}>{label ?? k}</Button>;
  const shift = (w: string) => <Button type="button" variant="secondary" onPointerDown={e => e.preventDefault()} onClick={() => { if (up) { setUp(false); setOff(true); } else { setUp(true); setOff(false); } }} aria-pressed={up} aria-label="Shift"
    className={cx("h-14 rounded-lg border-0 px-0 shadow-[0_1px_0_rgba(0,0,0,0.3)]", w, up ? "bg-white text-gray-900 dark:bg-gray-600" : "bg-gray-300 text-gray-900 dark:bg-gray-700 dark:text-gray-100")}><RiArrowUpLine className="size-6" aria-hidden="true" /></Button>;
  const L = (r: string) => r.split("").map(c => { const ch = up ? c.toUpperCase() : c; return <K key={c} k={ch} />; });
  // drawn over the screen from the bottom, full width, like a tablet keyboard: the page and its tiles don't move
  return createPortal(
    <div className="pos-kb fixed inset-x-0 bottom-0 z-[70] bg-gray-200 px-2 pb-3 pt-2 dark:bg-gray-900" onPointerDown={e => e.preventDefault()}>
    <div className="mx-auto max-w-[1240px] space-y-2">
      <div className="flex gap-2">{"1234567890".split("").map(c => <K key={c} k={c} />)}<K k="-" /><K k={"\b"} label={<RiDeleteBack2Line className="size-6" aria-hidden="true" />} wide="w-28" dark /></div>
      <div className="flex gap-2"><span className="w-12 shrink-0" />{L("qwertyuiop")}<K k="@" /></div>
      <div className="flex gap-2"><span className="w-20 shrink-0" />{L("asdfghjkl")}<K k={"\n"} label="return" wide="w-32" dark /></div>
      <div className="flex gap-2">{shift("w-28")}{L("zxcvbnm")}<K k="," /><K k="." />{shift("w-28")}</div>
      <div className="flex gap-2"><K k="'" dark wide="w-24" /><K k="/" dark wide="w-24" /><K k=" " label="" /><K k="&" dark wide="w-24" /><K k="#" dark wide="w-24" /></div>
    </div></div>, document.body);
}

const SW = 88, FAR = 170, PLUS = 70;   // a short swipe shows Delete; a long swipe removes the item at once
// a cart line: swipe left = Delete (a long swipe removes at once), swipe right = one more, press and hold = quick actions
export function SwipeRow({ enabled, onDelete, onTap, onPlus, actions, menu: menuP, onMenu, className, children }: { enabled: boolean; onDelete: () => void; onTap: () => void; onPlus?: () => void; actions?: { label: string; onClick: () => void; danger?: boolean }[]; menu?: boolean; onMenu?: (on: boolean) => void; className?: string; children: ReactNode }) {
  // the buttons over the line: the page can open them (a tap) and close them; otherwise a press and hold opens them
  const [menuS, setMenuS] = useState(false), menu = menuP ?? menuS, setMenu = (v: boolean) => { if (onMenu) onMenu(v); else setMenuS(v); }, hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), held = useRef(false);
  const row = useRef<HTMLDivElement>(null), shut = () => { setMenu(false); requestAnimationFrame(() => row.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true })); };
  const [dx, setDx] = useState(0), st = useRef<{ x: number; y: number; base: number; on: boolean } | null>(null), open = useRef(false), dragged = useRef(false);
  if (!enabled && dx) { open.current = false; setDx(0); }
  return (
    <div className="relative overflow-hidden">
      {dx > 0 ? <div className="absolute inset-y-0 left-0 flex items-center bg-emerald-500 ps-5 text-base font-semibold text-white" style={{ width: dx }}>{dx >= PLUS ? "+1" : ""}</div> : null}
      {/* the buttons over the line take focus; the line under them can't be reached until they close (✕ or Escape, then focus goes back to the line) */}
      {menu && actions ? <div className="absolute inset-0 z-10 flex items-center gap-2 bg-white px-3 dark:bg-gray-950" onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); shut(); } }}>
        {actions.map((a, k) => <Button key={a.label} autoFocus={k === 0} variant={a.danger ? "destructive" : "secondary"} onClick={() => { setMenu(false); a.onClick(); }} className="h-12 flex-1 text-base">{a.label}</Button>)}
        <Button variant="ghost" aria-label="Close" onClick={shut} className="size-12 shrink-0 p-0"><RiCloseLine className="size-6" aria-hidden="true" /></Button></div> : null}
      {dx < 0 ? <Button type="button" variant="destructive" onClick={() => { open.current = false; setDx(0); onDelete(); }} className="absolute inset-y-0 right-0 h-auto gap-1.5 rounded-none border-0 text-base font-semibold" style={{ width: Math.max(SW, -dx) }}><RiDeleteBinLine className="size-5" aria-hidden="true" />{-dx >= FAR ? "Remove" : "Delete"}</Button> : null}
      <div ref={row} className={cx(className, "cursor-pointer")} inert={menu && actions ? true : undefined} onClick={onTap} style={{ transform: `translateX(${dx}px)`, touchAction: "pan-y" }}
        onPointerDown={e => { if (!enabled) return; st.current = { x: e.clientX, y: e.clientY, base: open.current ? -SW : 0, on: false };
          held.current = false; clearTimeout(hold.current); if (actions?.length && !open.current) hold.current = setTimeout(() => { held.current = true; st.current = null; setMenu(true); }, 500); }}
        onPointerMove={e => { const s = st.current; if (!s) return; const mx = e.clientX - s.x, my = e.clientY - s.y;
          if (Math.abs(mx) > 8 || Math.abs(my) > 8) clearTimeout(hold.current);
          if (!s.on) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.5) { s.on = true; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } else return; }
          setDx(Math.max(-FAR - 40, Math.min(onPlus && !s.base ? PLUS + 30 : 0, s.base + mx))); }}
        onPointerUp={() => { clearTimeout(hold.current); if (held.current) { dragged.current = true; setTimeout(() => { dragged.current = false; }, 400); }
          const s = st.current; st.current = null; if (!s?.on) return; dragged.current = true; setTimeout(() => { dragged.current = false; }, 400);
          if (dx > 0) { setDx(0); if (dx >= PLUS) onPlus?.(); return; } if (dx <= -FAR) { open.current = false; setDx(0); return onDelete(); } open.current = dx < -SW / 2; setDx(open.current ? -SW : 0); }}
        onPointerCancel={() => { clearTimeout(hold.current); st.current = null; setDx(open.current ? -SW : 0); }}
        onClickCapture={e => { if (dragged.current) { dragged.current = false; e.stopPropagation(); e.preventDefault(); return; } if (dx) { e.stopPropagation(); e.preventDefault(); open.current = false; setDx(0); } }}>{children}</div>
    </div>);
}
