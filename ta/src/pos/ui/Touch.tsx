"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Touch pieces for the 16:10 tablet: everything a finger presses is at least 52px.
// Panel: a window over the menu (a Tremor Drawer; the cart stays in view on the left) with its title, a big ✕ and its buttons at the bottom.
// Pick: a big tile that toggles, with a tick when on. Buttons are plain Tremor Buttons with touch sizes (h-12, text-base).
import { RiArrowLeftSLine, RiArrowUpLine, RiCheckLine, RiCloseLine, RiDeleteBack2Line, RiDeleteBinLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/tremor/Dialog";
import { Drawer, DrawerBody, DrawerContent, DrawerDescription, DrawerFooter, DrawerTitle } from "@/components/tremor/Drawer";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { cx } from "@/components/tremor/utils";
import { useWinKeys } from "@/lib/win-keys";
import { SkwydMark } from "@/components/shared/skwyd-logo";
import { dropAt } from "./touch-lib";
import { Children, Fragment, isValidElement, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FnBack, menuDrawer, type TIcon, titleIcon, touchUI } from "./touch-lib";

function TitleIcon({ name: N }: { name?: TIcon }) {
  if (!N) return null;
  return N === "mascot" ? <span className="shrink-0 [--sk-mark:#D23C24] dark:[--sk-mark:#FF7F66]"><SkwydMark markClass="h-10 w-8" sw={7.2} /></span>
    : <N className="size-6 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />;
}

export function Panel({ area, title, sub, onClose: close0, action, head, children, className, cartOpen, back: back0, icon, box, top, drop, bar }: { area: { cartW: string; top?: number; bottom?: number; bg?: string }; title: ReactNode; sub?: ReactNode; onClose: () => void; action?: ReactNode; head?: ReactNode; children: ReactNode; className?: string; cartOpen?: boolean; back?: string; icon?: TIcon; box?: number | boolean; top?: boolean; drop?: boolean; bar?: { done: () => void; off?: boolean; label?: string } }) {
  const fb = useContext(FnBack), back = back0 || (fb ? "Back" : undefined), onClose = !back0 && fb ? fb : close0;
  const d = menuDrawer(area, cartOpen, onClose);
  // one page replacing another (the old one is still on screen while this one is first drawn): the frame stays put and only the content fades in, no flash of the menu
  // focus moves in, Tab stays inside, focus goes back when it closes (Escape: the Drawer). The Drawer's content is drawn a render later, so the hook gets it once it is there
  const [winEl, setWinEl] = useState<HTMLDivElement | null>(null), win = useMemo(() => ({ current: winEl }), [winEl]); useWinKeys(win, onClose);
  // the head (after the Foodics Cashier app): Cancel (or ‹ Back) on the left in blue, the title in the middle, and on the right its own
  // controls, or (box / top) the window's Save / Apply / Done as blue text (a red one for Remove / Delete)
  const inHead = !!(box || top) && !!action;
  // in the head, Cancel is already on the left: a window's own Cancel button is left out there
  const flat = (n: ReactNode): ReactNode[] => Children.toArray(n).flatMap(c => isValidElement(c) && c.type === Fragment ? flat((c.props as { children?: ReactNode }).children) : [c]);
  const headAct = inHead ? flat(action).filter(c => !(isValidElement(c) && (c.props as { children?: ReactNode }).children === "Cancel")) : null;
  const T = box ? DialogTitle : DrawerTitle, D = box ? DialogDescription : DrawerDescription;
  const headEl = (
    <div className={cx("grid grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] items-center gap-x-3 border-b border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-900 dark:bg-gray-900/60", box ? "rounded-t-lg" : "-mx-6 -mt-6 mb-1 rounded-t-lg")}>
      <div className="flex min-w-max items-center">
        {bar ? null : <Button variant="ghost" onClick={onClose} className="h-11 gap-1 px-3 text-base font-medium text-blue-600 hover:bg-transparent dark:text-blue-500 hover:dark:bg-transparent">
          {back ? <><RiArrowLeftSLine className="-ms-1 size-5" aria-hidden="true" />{back}</> : "Cancel"}</Button>}
      </div>
      <div className="flex min-w-0 flex-col items-center">
        <T className="flex min-w-0 max-w-full items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-50"><TitleIcon name={titleIcon(title, icon)} /><span className="truncate">{title}</span></T>
        {sub ? <D className="truncate text-xs text-gray-500 dark:text-gray-400">{sub}</D> : null}
      </div>
      <div className={cx("flex min-w-max items-center justify-end gap-1", inHead && HEAD_ACT)}>{head}{headAct}</div>{/* head: controls beside the title (e.g. the Orders page's dates) */}
    </div>);
  // box: a window of its own in the middle of a dimmed screen (as Foodics), so many pixels wide (true: 560);
  // drop: just under the button that opened it (dropAt), kept on the screen
  const bw = typeof box === "number" ? box : 560;
  const at = (() => { const r = drop ? dropAt.current : null; if (!r || typeof document === "undefined") return null;
    // the button's place in the frame's own pixels (the frame may be scaled to fit a browser window)
    const b = document.body, br = b.getBoundingClientRect(), k = br.width / (b.clientWidth || 1), VW = b.clientWidth, VH = b.clientHeight;
    const x = (r.left - br.left) / k, y = (r.bottom - br.top) / k, w = r.width / k, W = Math.min(bw, VW * 0.92);
    const left = Math.max(8, Math.min(VW - W - 8, x + w / 2 - W / 2)), top = Math.min(y + 8, VH - 200);
    return { left, top, maxH: VH - top - 12 }; })();
  if (box) return (
    <Dialog open onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent ref={setWinEl} data-win tabIndex={-1} aria-describedby={undefined} onOpenAutoFocus={e => e.preventDefault()}
        className={cx("flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 focus-visible:outline-0", at && "translate-x-0 translate-y-0")} style={{ maxWidth: bw, width: "92vw", ...(at ? { left: at.left, top: at.top, maxHeight: at.maxH } : {}) }}>
        {headEl}
        <div data-panel-body className={cx("min-h-0 flex-1 overflow-y-auto p-5", className)}>{children}</div>
        {action && !inHead ? <div className="flex items-center justify-end gap-3 border-t border-gray-200 p-4 dark:border-gray-900">{action}</div> : null}
        {/* bar: a red Cancel and a blue Done side by side along the bottom (Foodics' lists: Tags, Charges) */}
        {bar ? <div className="grid shrink-0 grid-cols-2"><Button variant="destructive" onClick={onClose} className="h-14 rounded-none text-base font-semibold">Cancel</Button>
          <Button disabled={bar.off} onClick={bar.done} className="h-14 rounded-none text-base font-semibold">{bar.label || "Done"}</Button></div> : null}
      </DialogContent>
    </Dialog>);
  // a Tremor Drawer over the menu's place, no overlay: the cart stays in view (menuDrawer: a tap on it closes the window and still does what it touched)
  return (
    <Drawer {...d.root}>
      <DrawerContent {...d.content} ref={setWinEl} data-win tabIndex={-1} aria-describedby={undefined}>
        {headEl}
        <DrawerBody data-panel-body className={cx("min-h-0 overflow-y-auto", className)}>{children}</DrawerBody>
        {action && !inHead ? <DrawerFooter className="items-center gap-3 [&>button]:h-14 [&>button]:min-w-36 [&>button]:px-7 [&>button]:text-base">{action}</DrawerFooter> : null}
      </DrawerContent>
    </Drawer>);
}
// a window's buttons in its head: blue text (red for a destructive one), faded when they can't be used
const HEAD_ACT = "[&_button]:h-11 [&_button]:min-w-0 [&_button]:border-0 [&_button]:bg-transparent [&_button]:px-3 [&_button]:text-base [&_button]:font-bold [&_button]:text-blue-600 [&_button]:shadow-none [&_button:hover]:bg-blue-50 [&_button:disabled]:bg-transparent [&_button:disabled]:text-gray-400 dark:[&_button]:text-blue-500 dark:[&_button:hover]:bg-blue-500/10 [&_button[class*=bg-red]]:text-red-600 [&_button_svg]:hidden";

/** the main button of a window or page: 56px, rounded */
// every choice tile (discounts, charges, tags, reasons, theme…) the same fixed size: columns of one width, rows of one height,
// so a tile never grows, shrinks or moves when it's picked or when a keypad opens beside the list
export const PICK_GRID = "grid content-start grid-cols-[repeat(auto-fill,minmax(0,232px))] auto-rows-[88px] gap-3";
export function Pick({ on, onClick, title, sub, disabled, right, className, color }: { on: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; disabled?: boolean; right?: ReactNode; className?: string; color?: string | null }) {
  // color: the tile's colour (chosen on the discount, charge or tag in the back office), shown as a small dot before the name
  const c = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "";
  return (
    <Card asChild
      className={cx("flex h-[88px] flex-col items-start justify-center gap-1 overflow-hidden rounded-lg px-4 py-3 disabled:opacity-50",
        on ? "border-blue-500 dark:border-blue-500" : "active:bg-gray-50 dark:border-gray-800 dark:active:bg-gray-900", className)}><button type="button" disabled={disabled} onClick={onClick} aria-pressed={on}>
      <span className="line-clamp-2 pe-9 text-base font-semibold leading-snug [&_svg]:shrink-0 [&_.truncate]:line-clamp-2 [&_.truncate]:min-w-0 [&_.truncate]:whitespace-normal [&_.truncate]:break-words text-gray-900 dark:text-gray-50">{c ? <span aria-hidden="true" className="me-2 inline-block size-2.5 rounded-full align-middle" style={{ background: c }} /> : null}{title}</span>{/* a long name goes on two lines, never cut off */}
      {sub ? <span className="pe-9 text-sm text-gray-500 dark:text-gray-400">{sub}</span> : null}
      {right ? <span className="absolute bottom-3 right-4">{right}</span> : null}
      {on ? <span className="absolute right-3 top-3 flex size-7 items-center justify-center rounded-full text-white bg-blue-500"><RiCheckLine className="size-4" aria-hidden="true" /></span> : null}
    </button></Card>);
}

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
  const rows = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const K = ({ k, label, wide, dark }: { k: string; label?: ReactNode; wide?: string; dark?: boolean }) =>
    <Button type="button" variant={k === "\n" ? "primary" : "secondary"} onPointerDown={e => e.preventDefault()} onClick={() => { onKey(k); if (k.length === 1) { setUp(false); setOff(false); } }} aria-label={k === "\b" ? "Delete" : k === " " ? "Space" : k === "\n" ? "New line" : k}
      className={cx("h-14 px-0 text-xl", wide || "flex-1", k !== "\n" && dark && "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-900 dark:text-gray-300 hover:dark:bg-gray-800")}>{label ?? k}</Button>;
  // drawn over the screen from the bottom, full width, like a tablet keyboard: the page and its tiles don't move
  return createPortal(
    <div className="pos-kb fixed inset-x-0 bottom-0 z-[70] border-t border-gray-200 bg-gray-50 px-3 pb-3 pt-2.5 shadow-lg dark:border-gray-900 dark:bg-gray-950" onPointerDown={e => e.preventDefault()}>
    <div className="mx-auto max-w-[1200px] space-y-2">
      {rows.map((r, i) => <div key={r} className={cx("flex gap-2", i === 2 && "px-6")}>
        {i === 3 ? <Button type="button" variant={up ? "primary" : "secondary"} onClick={() => { if (up) { setUp(false); setOff(true); } else { setUp(true); setOff(false); } }} aria-pressed={up} aria-label="Shift" className={cx("h-14 w-20 px-0", !up && "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-900 dark:text-gray-300 hover:dark:bg-gray-800")}><RiArrowUpLine className="size-6" aria-hidden="true" /></Button> : null}
        {r.split("").map(c => { const ch = up ? c.toUpperCase() : c; return <K key={c} k={ch} />; })}
        {i === 3 ? <K k={"\b"} label={<RiDeleteBack2Line className="size-6" aria-hidden="true" />} wide="w-20" dark /> : null}</div>)}
      <div className="flex gap-2"><K k="," dark wide="w-20" /><K k="-" dark wide="w-20" /><K k=" " label="space" /><K k="." dark wide="w-20" /><K k={"\n"} label="return" dark wide="w-28" /></div>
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
