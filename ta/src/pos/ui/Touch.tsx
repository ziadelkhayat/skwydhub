"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Touch pieces for the 16:10 tablet: everything a finger presses is at least 52px.
// Panel: a window over the menu (the cart stays in view on the left) with a big ✕, the title and one main button.
// Chip: a big choice button (categories, filters, quick notes). Pick: a big tile that toggles, with a tick when on.
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
import { SkwydMark } from "@/components/shared/skwyd-logo";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

/** the register's menu area: every window opened from the register (Sheet) shows there, the cart stays on the left */
export const AreaCtx = createContext<{ cartW: string; top?: number; bottom?: number; bg?: string } | null>(null);
// the page colour behind the top buttons, so a window over them hides them cleanly
export const pageBg = (el: HTMLElement | null) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== "transparent" && !/rgba\(0, 0, 0, 0\)/.test(c)) return c; } return ""; };
// a page opened from Functions: its ✕ becomes Back, to Functions
export const FnBack = createContext<(() => void) | null>(null);
// every page title carries an icon: given, or picked from the title's first word(s)
const T_ICON: [RegExp, string][] = [[/^Orders on hold|^Hold|^Retrieve/, "pause"], [/^Orders/, "list"], [/^Tables?|^Change table|^Move|^Merge/, "table"], [/^Pickup & Delivery/, "pd"], [/^Driver/, "driver"], [/^Functions|^Home/, "home"], [/^Customer/, "user"],
  [/^Charges/, "dollar"], [/^Notes/, "note"], [/^Tags/, "tag"], [/^Reports/, "chart"], [/^(Open|Close) Till/, "till"], [/^End (of )?day/i, "dayend"], [/^(Add |Edit )?Devices?|^Printers?/, "device"], [/^Sound/, "sound"], [/^Guests/, "user"],
  [/^Discount/, "pct"], [/^Void|^Return|^Approve/, "void"], [/^Split|^Payment|^Sale complete|^Price/, "card"], [/^Receipt/, "print"]];
export const titleIcon = (title: ReactNode, icon?: string) => icon || (typeof title === "string" ? T_ICON.find(([r]) => r.test(title))?.[1] : undefined);
export function TitleIcon({ name }: { name?: string }) {
  if (!name) return null;
  return name === "mascot" ? <span className="shrink-0 [--sk-ink:var(--color-blue-600)] dark:[--sk-ink:var(--color-blue-500)]"><SkwydMark markClass="h-10 w-8" sw={7.2} /></span>
    : <Icon name={name} className="size-7 shrink-0 text-blue-600 dark:text-blue-500" />;
}

export function Panel({ area, title, sub, onClose: close0, action, children, className, cartOpen, back: back0, icon }: { area: { cartW: string; top?: number; bottom?: number; bg?: string }; title: ReactNode; sub?: ReactNode; onClose: () => void; action?: ReactNode; children: ReactNode; className?: string; cartOpen?: boolean; back?: string; icon?: string }) {
  const fb = useContext(FnBack), back = back0 || (fb ? "Back" : undefined), onClose = !back0 && fb ? fb : close0;
  return (
    <>
      {/* the cart stays visible; a tap on it closes the window */}
      {/* the same tap also does what was under it (TOTAL, a cart line…): one tap, not two */}
      {cartOpen ? null : <button type="button" aria-label="Close" className="fixed inset-y-0 left-0 z-30 cursor-default" style={{ width: area.cartW }}
        onPointerMove={e => { const under = document.elementsFromPoint(e.clientX, e.clientY)[1] as HTMLElement | undefined; e.currentTarget.style.cursor = under?.closest("button:not(:disabled), [role=button], a") ? "pointer" : "default"; }}   /* the pointer shows what's under it (TOTAL, a line) */
        onClick={e => { const { clientX: px, clientY: py } = e; onClose();
        requestAnimationFrame(() => { const el = document.elementFromPoint(px, py) as HTMLElement | null, b = el?.closest("button, [role=button], a") as HTMLElement | null; if (b && b.getAttribute("aria-label") !== "Close") b.click(); }); }} />}
      {/* on the register: only the menu's place, so the top buttons and the bottom bar stay in view */}
      <div className={cx("fixed right-0 z-30 flex", area.top ? "px-4" : "inset-y-0 bg-gray-200 p-4 portal:bg-[var(--portal-canvas)] dark:bg-gray-900 dark:portal:bg-gray-900")} style={area.top ? { left: area.cartW, top: 0, paddingTop: area.top, bottom: area.bottom, background: area.bg } : { left: area.cartW }}>
        <section role="dialog" aria-label={typeof title === "string" ? title : "Window"} className="pos-win-in flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgb(16_24_40/0.06),0_8px_24px_rgb(16_24_40/0.08)] dark:bg-gray-950 dark:ring-1 dark:ring-gray-800">
          <header className="flex shrink-0 items-center gap-4 border-b border-gray-100 px-4 py-3.5 dark:border-gray-800">
            {back ? <Button variant="secondary" className="h-14 shrink-0 gap-1.5 rounded-[14px] px-5 text-[17px]" onClick={onClose}><Icon name="back" className="size-5" />{back}</Button>
              : <Button variant="secondary" aria-label="Close" className="size-14 shrink-0 rounded-[14px] p-0" onClick={onClose}><Icon name="x" className="size-8" /></Button>}
            <TitleIcon name={titleIcon(title, icon)} /><div className="-ms-1.5 min-w-0 flex-1"><p className="truncate text-2xl font-semibold text-gray-900 dark:text-gray-50">{title}</p>{sub ? <p className="truncate text-sm text-gray-500">{sub}</p> : null}</div>
            {action}
          </header>
          <div data-panel-body className={cx("min-h-0 flex-1 overflow-y-auto p-5", className)}>{children}</div>
        </section>
      </div>
    </>);
}

/** the main button of a window or page: 56px, rounded */
export const Main = ({ children, onClick, disabled, variant = "primary", className }: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "destructive"; className?: string }) =>
  <Button variant={variant} disabled={disabled} onClick={onClick} className={cx("h-14 shrink-0 gap-2 rounded-[14px] px-7 text-[17px]", className)}>{children}</Button>;

export const Chip = ({ on, onClick, children, className, n }: { on?: boolean; onClick: () => void; children: ReactNode; className?: string; n?: number }) =>
  <button type="button" onClick={onClick} aria-pressed={!!on} className={cx("flex h-[52px] shrink-0 items-center gap-2 whitespace-nowrap rounded-[14px] px-5 text-[17px] font-medium",
    on ? "bg-blue-600 text-white shadow-[0_2px_8px_rgb(24_95_165/0.3)]" : "bg-blue-50 text-blue-700 active:bg-blue-100 dark:bg-blue-500/10 dark:text-blue-400", className)}>   {/* not picked: the light violet of the other secondary buttons */}
    {children}{n != null ? <span className={cx("text-sm", on ? "text-blue-100" : "text-blue-500 dark:text-blue-400/80")}>{n}</span> : null}</button>;

// every choice tile (discounts, charges, tags, reasons, theme…) the same fixed size: columns of one width, rows of one height,
// so a tile never grows, shrinks or moves when it's picked or when a keypad opens beside the list
export const PICK_GRID = "grid content-start grid-cols-[repeat(auto-fill,minmax(0,232px))] auto-rows-[96px] gap-3";
export function Pick({ on, onClick, title, sub, disabled, right, className, color }: { on: boolean; onClick: () => void; title: ReactNode; sub?: ReactNode; disabled?: boolean; right?: ReactNode; className?: string; color?: string | null }) {
  // color: the tile's colour (chosen on the discount, charge or tag in the back office), shown as a light faint tint with a soft outline in that colour
  const c = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "";
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-pressed={on} style={c ? { background: c + (on ? "38" : "1f"), boxShadow: `inset 0 0 0 ${on ? 2.5 : 1.5}px ${c}${on ? "" : "55"}` } : undefined}
      className={cx("relative flex h-[96px] w-full flex-col items-start justify-center gap-1 overflow-hidden rounded-2xl px-5 py-3 text-left disabled:opacity-45",
        c ? "" : on ? "bg-blue-100 ring-[2.5px] ring-inset ring-blue-600 dark:bg-blue-500/25 dark:ring-blue-500" : "bg-blue-50 ring-[1.5px] ring-inset ring-blue-100 dark:bg-blue-500/10 dark:ring-blue-500/20", className)}>
      <span className="line-clamp-2 pe-9 text-lg font-semibold leading-snug [&_svg]:shrink-0 [&_.truncate]:line-clamp-2 [&_.truncate]:min-w-0 [&_.truncate]:whitespace-normal [&_.truncate]:break-words text-gray-900 dark:text-gray-50">{title}</span>{/* a long name goes on two lines, never cut off */}
      {sub ? <span className="pe-9 text-sm text-gray-500 dark:text-gray-400">{sub}</span> : null}
      {right ? <span className="absolute bottom-3 right-4">{right}</span> : null}
      {on ? <span className={cx("absolute right-3 top-3 flex size-8 items-center justify-center rounded-full text-white", !c && "bg-blue-600")} style={c ? { background: c } : undefined}><Icon name="check" className="size-5" /></span> : null}
    </button>);
}

/** a big two- or three-way switch (%, Amount; Pickup, Delivery) */
export const Seg = <T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, ReactNode][] }) => (
  <div className="flex rounded-[14px] bg-gray-100 p-1 dark:bg-gray-900">{items.map(([k, l]) =>
    <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={cx("flex h-14 flex-1 items-center justify-center gap-2 rounded-[11px] px-4 text-[17px] font-semibold",
      value === k ? "bg-blue-600 text-white shadow-[0_2px_8px_rgb(24_95_165/0.3)]" : "text-gray-600 dark:text-gray-400")}>{l}</button>)}</div>);

/** the section label inside a window */
export const Label = ({ children }: { children: ReactNode }) => <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{children}</p>;

/** the POS app (a touch tablet) vs. the Call Center in the portal (a computer with its own keyboard): no on-screen keyboards or keypads there */
export const touchUI = () => typeof document !== "undefined" && document.documentElement.classList.contains("pos");

/** an on-screen keyboard for notes (the tablet's own keyboard stays closed): letters, numbers, Shift, space, delete */
// value: the text being typed: capitals like a phone, a capital at the start, after ". ", "! ", "? " and after a new line
export function Keyboard({ onKey, value }: { onKey: (k: string) => void; value?: string }) {
  const [up0, setUp] = useState(false), [off, setOff] = useState(false);
  const auto = value !== undefined && (!value.trim() || /[.!?]\s+$|\n\s*$/.test(value)), up = up0 || (auto && !off);
  if (!touchUI()) return null;   // the Call Center types on the computer's keyboard
  const rows = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const K = ({ k, label, wide, dark }: { k: string; label?: ReactNode; wide?: string; dark?: boolean }) =>
    <button type="button" onPointerDown={e => e.preventDefault()} onClick={() => { onKey(k); if (k.length === 1) { setUp(false); setOff(false); } }} aria-label={k === "\b" ? "Delete" : k === " " ? "Space" : k === "\n" ? "New line" : k}
      className={cx("flex h-14 items-center justify-center rounded-xl text-[20px] font-medium", wide || "flex-1", k === "\n" ? "bg-blue-600 text-white active:bg-blue-700" : dark ? "bg-gray-200 text-gray-800 active:bg-gray-300 dark:bg-[#2a2e37] dark:text-gray-200 dark:shadow-[0_1px_0_rgb(0_0_0/0.4)] dark:active:bg-[#23262e]" : "bg-white text-gray-900 shadow-[0_1px_0_rgb(16_24_40/0.15)] active:bg-blue-50 dark:bg-[#3a3f4b] dark:text-white dark:shadow-[0_1px_0_rgb(0_0_0/0.4)] dark:active:bg-[#474d5b]")}>{label ?? k}</button>;
  // drawn over the screen from the bottom, full width, like a tablet keyboard: the page and its tiles don't move
  return createPortal(
    <div className="pos-kb fixed inset-x-0 bottom-0 z-[70] border-t border-gray-200 bg-gray-100 px-3 pb-3 pt-2.5 shadow-[0_-8px_24px_rgb(16_24_40/0.12)] dark:border-black dark:bg-[#1c1f26]" onPointerDown={e => e.preventDefault()}>
    <div className="mx-auto max-w-[1200px] space-y-2">
      {rows.map((r, i) => <div key={r} className={cx("flex gap-2", i === 2 && "px-6")}>
        {i === 3 ? <button type="button" onClick={() => { if (up) { setUp(false); setOff(true); } else { setUp(true); setOff(false); } }} aria-pressed={up} aria-label="Shift" className={cx("flex h-14 w-20 items-center justify-center rounded-xl text-[20px]", up ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-800 dark:bg-[#2a2e37] dark:text-gray-200")}>⇧</button> : null}
        {r.split("").map(c => { const ch = up ? c.toUpperCase() : c; return <K key={c} k={ch} />; })}
        {i === 3 ? <K k={"\b"} label={<Icon name="del" className="size-6" />} wide="w-20" dark /> : null}</div>)}
      <div className="flex gap-2"><K k="," dark wide="w-20" /><K k="-" dark wide="w-20" /><K k=" " label="space" /><K k="." dark wide="w-20" /><K k={"\n"} label="return" dark wide="w-28" /></div>
    </div></div>, document.body);
}

const SW = 88, FAR = 170, PLUS = 70;   // a short swipe shows Delete; a long swipe removes the item at once
// a cart line: swipe left = Delete (a long swipe removes at once), swipe right = one more, press and hold = quick actions
export function SwipeRow({ enabled, onDelete, onTap, onPlus, actions, menu: menuP, onMenu, className, children }: { enabled: boolean; onDelete: () => void; onTap: () => void; onPlus?: () => void; actions?: { label: string; onClick: () => void; danger?: boolean }[]; menu?: boolean; onMenu?: (on: boolean) => void; className?: string; children: ReactNode }) {
  // the buttons over the line: the page can open them (a tap) and close them; otherwise a press and hold opens them
  const [menuS, setMenuS] = useState(false), menu = menuP ?? menuS, setMenu = (v: boolean) => { if (onMenu) onMenu(v); else setMenuS(v); }, hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), held = useRef(false);
  const [dx, setDx] = useState(0), st = useRef<{ x: number; y: number; base: number; on: boolean } | null>(null), open = useRef(false), dragged = useRef(false);
  const [gone, setGone] = useState(false), del0 = onDelete;
  onDelete = () => { setGone(true); setTimeout(() => { del0(); setGone(false); }, 220); };   // a removed line fades out first
  if (!enabled && dx) { open.current = false; setDx(0); }
  return (
    <div className={cx("pos-row-in relative overflow-hidden transition-[opacity,transform] duration-200", gone && "translate-x-5 opacity-0")}>{/* a new line flashes violet */}
      {dx > 0 ? <div className="absolute inset-y-0 left-0 flex items-center bg-emerald-500 ps-5 text-[18px] font-semibold text-white" style={{ width: dx }}>{dx >= PLUS ? "+1" : ""}</div> : null}
      {menu && actions ? <div className="pos-win-in absolute inset-0 z-10 flex items-center gap-2 bg-white px-3 dark:bg-gray-950" onClick={e => e.stopPropagation()}>
        {actions.map(a => <button key={a.label} type="button" onClick={() => { setMenu(false); a.onClick(); }} className={cx("h-12 flex-1 rounded-[14px] text-[16px] font-semibold", a.danger ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" : "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400")}>{a.label}</button>)}
        <button type="button" aria-label="Close" onClick={() => setMenu(false)} className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-gray-100 text-gray-600 dark:bg-gray-900 dark:text-gray-300"><Icon name="x" className="size-6" /></button></div> : null}
      {dx < 0 ? <button type="button" onClick={() => { open.current = false; setDx(0); onDelete(); }} className="absolute inset-y-0 right-0 flex items-center justify-center gap-1.5 bg-red-600 text-[16px] font-semibold text-white" style={{ width: Math.max(SW, -dx) }}><Icon name="trash" className="size-5" />{-dx >= FAR ? "Remove" : "Delete"}</button> : null}
      <div className={cx(className, "cursor-pointer")} onClick={onTap} style={{ transform: `translateX(${dx}px)`, touchAction: "pan-y" }}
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
