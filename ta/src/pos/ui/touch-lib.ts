"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// touch-lib.ts: helpers of Touch.tsx (kept apart so that file exports only components)
import { RiBankCardLine, RiBarChartBoxLine, RiComputerLine, RiFileListLine, RiForbidLine, RiHome5Line, RiMoneyDollarCircleLine, RiMoonLine, RiPauseCircleLine, RiPercentLine, RiPriceTag3Line, RiPrinterLine, RiRouteLine, RiSafe2Line, RiSteering2Line, RiStickyNoteLine, RiTableLine, RiUserLine, RiVolumeUpLine, type RemixiconComponentType } from "@remixicon/react";
import { createContext, type ReactNode } from "react";

/** the register's menu area: every window opened from the register (Sheet) shows there, the cart stays on the left */
export const AreaCtx = createContext<{ cartW: string; top?: number; bottom?: number; bg?: string } | null>(null);

// the page colour behind the top buttons, so a window over them hides them cleanly
export const pageBg = (el: HTMLElement | null) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== "transparent" && !/rgba\(0, 0, 0, 0\)/.test(c)) return c; } return ""; };

// a page opened from Functions: its ✕ becomes Back, to Functions
export const FnBack = createContext<(() => void) | null>(null);

// every page title carries an icon: given, or picked from the title's first word(s)
export const T_ICON: [RegExp, RemixiconComponentType][] = [[/^Orders on hold|^Hold|^Retrieve/, RiPauseCircleLine], [/^Orders/, RiFileListLine], [/^Tables?|^Change table|^Move|^Merge/, RiTableLine], [/^Pickup & Delivery/, RiRouteLine], [/^Driver/, RiSteering2Line], [/^Functions|^Home/, RiHome5Line], [/^Customer/, RiUserLine],
  [/^Charges/, RiMoneyDollarCircleLine], [/^Notes/, RiStickyNoteLine], [/^Tags/, RiPriceTag3Line], [/^Reports/, RiBarChartBoxLine], [/^(Open|Close) Till/, RiSafe2Line], [/^End (of )?day/i, RiMoonLine], [/^(Add |Edit )?Devices?|^Printers?/, RiComputerLine], [/^Sound/, RiVolumeUpLine], [/^Guests/, RiUserLine],
  [/^Discount/, RiPercentLine], [/^Void|^Return|^Approve/, RiForbidLine], [/^Split|^Payment|^Sale complete|^Price/, RiBankCardLine], [/^Receipt/, RiPrinterLine]];

export type TIcon = RemixiconComponentType | "mascot";

export const titleIcon = (title: ReactNode, icon?: TIcon): TIcon | undefined => icon || (typeof title === "string" ? T_ICON.find(([r]) => r.test(title))?.[1] : undefined);

export const touchUI = () => typeof document !== "undefined" && document.documentElement.classList.contains("pos");
