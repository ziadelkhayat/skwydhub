"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// touch-lib.ts: helpers of Touch.tsx (kept apart so that file exports only components)
import { cx } from "@/components/tremor/utils";
import { RiBankCardLine, RiBarChartBoxLine, RiComputerLine, RiFileListLine, RiForbidLine, RiHome5Line, RiMoneyDollarCircleLine, RiMoonLine, RiPauseCircleLine, RiPercentLine, RiPriceTag3Line, RiPrinterLine, RiRouteLine, RiSafe2Line, RiSteering2Line, RiStickyNoteLine, RiTableLine, RiUserLine, RiVolumeUpLine, type RemixiconComponentType } from "@remixicon/react";
import { createContext, type ReactNode } from "react";

/** the register's menu area: every window opened from the register (Sheet) shows there, the cart stays on the left */
export const AreaCtx = createContext<{ cartW: string; top?: number; bottom?: number; bg?: string } | null>(null);

// the page colour behind the top buttons, so a window over them hides them cleanly
export const pageBg = (el: HTMLElement | null) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== "transparent" && !/rgba\(0, 0, 0, 0\)/.test(c)) return c; } return ""; };

// a page opened from Functions: its ✕ becomes Back, to Functions
export const FnBack = createContext<(() => void) | null>(null);

// every page title carries an icon: given, or picked from the title's first word(s)
const T_ICON: [RegExp, RemixiconComponentType][] = [[/^Orders on hold|^Hold|^Retrieve/, RiPauseCircleLine], [/^Orders/, RiFileListLine], [/^Tables?|^Change table|^Move|^Merge/, RiTableLine], [/^Pickup & Delivery/, RiRouteLine], [/^Driver/, RiSteering2Line], [/^Functions|^Home/, RiHome5Line], [/^Customer/, RiUserLine],
  [/^Charges/, RiMoneyDollarCircleLine], [/^Notes/, RiStickyNoteLine], [/^Tags/, RiPriceTag3Line], [/^Reports/, RiBarChartBoxLine], [/^(Open|Close) Till/, RiSafe2Line], [/^End (of )?day/i, RiMoonLine], [/^(Add |Edit )?Devices?|^Printers?/, RiComputerLine], [/^Sound/, RiVolumeUpLine], [/^Guests/, RiUserLine],
  [/^Discount/, RiPercentLine], [/^Void|^Return|^Approve/, RiForbidLine], [/^Split|^Payment|^Sale complete|^Price/, RiBankCardLine], [/^Receipt/, RiPrinterLine]];

export type TIcon = RemixiconComponentType | "mascot";

export const titleIcon = (title: ReactNode, icon?: TIcon): TIcon | undefined => icon || (typeof title === "string" ? T_ICON.find(([r]) => r.test(title))?.[1] : undefined);

export const touchUI = () => typeof document !== "undefined" && document.documentElement.classList.contains("pos");

/** a window over the menu as a Tremor Drawer with no overlay (Panel in Touch.tsx and the Call Center's cc-ui.tsx): the cart stays in view on the left.
 *  A tap on the cart closes the window, and the same tap still does what it touched (a cart line, TOTAL…): one tap, not two.
 *  cartOpen: the window works with the cart (Discount picks its lines, Customer), so a tap there doesn't close it.
 *  Taps anywhere else outside (a toast, the bottom bar) leave it open, as before. */
export function menuDrawer(area: { cartW: string; bottom?: number }, cartOpen: boolean | undefined, onClose: () => void, full?: boolean) {
  // the cart is at the start: the left, or the right on a right-to-left page (the call center in Arabic)
  const rtl = document.documentElement.dir === "rtl";
  const inCart = (x: number) => { const all = document.querySelectorAll("[data-menu-drawer]"), r = all[all.length - 1]?.getBoundingClientRect(); return !!r && (rtl ? x > r.right : x < r.left); };
  return {
    root: { open: true, modal: false, onOpenChange: (o: boolean) => { if (!o) onClose(); } },
    content: {
      overlay: false as const, "data-menu-drawer": "",
      // over the menu's place (and its top buttons); the bottom bar stays in view
      // the window itself takes focus when it opens: no ring around the whole window (the buttons inside show theirs)
      // full: the whole menu side, top to bottom over the bottom bar; the cart stays in view (Orders, Tables, Pickup & Delivery, as Foodics)
      className: cx("w-auto max-w-none sm:max-w-none focus-visible:outline-0", full && "rounded-none border-0"),
      style: full ? { [rtl ? "right" : "left"]: area.cartW, [rtl ? "left" : "right"]: 0, top: 0, bottom: 0, zIndex: 60 } : { [rtl ? "right" : "left"]: `calc(${area.cartW} + 0.5rem)`, [rtl ? "left" : "right"]: "0.5rem", top: "0.5rem", bottom: area.bottom != null ? area.bottom : "0.5rem" },
      onPointerDownOutside: (e: CustomEvent<{ originalEvent: PointerEvent }>) => { if (cartOpen || !inCart(e.detail.originalEvent.clientX)) e.preventDefault(); },
      onFocusOutside: (e: Event) => e.preventDefault(),
      // no focus ring on the first button when a window opens by touch (a box with autoFocus still gets the focus)
      onOpenAutoFocus: (e: Event) => e.preventDefault(),
      // Escape closes the window, unless a box that takes typed keys is open in it (a number bubble: there Escape clears or closes that)
      onEscapeKeyDown: (e: KeyboardEvent) => { if (document.querySelector("[data-menu-drawer] [data-keys]")) e.preventDefault(); },
      onCloseAutoFocus: (e: Event) => e.preventDefault(),
    },
  };
}

// where the last top button was (Register sets it on a tap): a "drop" window (Panel drop) opens just under it, as Foodics' do
export const dropAt: { current: DOMRect | null } = { current: null };
// and the button itself (a menu anchors to the element, so it lines up whatever the zoom or scale)
export const dropEl: { current: HTMLElement | null } = { current: null };
