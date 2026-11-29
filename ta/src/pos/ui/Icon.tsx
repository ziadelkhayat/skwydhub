"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The POS icons, by the names the native POS used, from Remix Icon (the icon set Tremor uses).
import {
  RiArrowGoBackLine, RiArrowLeftLine, RiBankCardLine, RiCalendarLine, RiCheckLine, RiCloseLine, RiComputerLine, RiDeleteBack2Line, RiDeleteBinLine, 
  RiForbidLine, RiHandbagLine, RiHeadphoneLine, RiLayoutGridLine, RiLineChartLine, RiLogoutBoxRLine, RiMoonClearLine, RiMoreLine,
  RiNotification3Line, RiPhoneLine, RiPrinterLine, RiRefreshLine, RiSafe2Line, RiSearchLine, RiStore2Line, RiSubtractLine, RiAddLine, 
  RiTimeLine, RiUserLine, RiSunLine, RiVolumeMuteLine, RiVolumeUpLine, RiBowlLine, RiArrowDownSLine,
  RiPauseCircleLine, RiSteering2Line, RiGiftLine, RiDiscountPercentLine, RiCoinLine, RiStickyNoteLine, RiPriceTagLine, RiReceiptLine, RiArmchairLine, RiMotorbikeLine,
} from "@remixicon/react";
import type { ComponentType } from "react";

// Remix has no chef's hat: drawn in the same 24px line style
const ChefHat = ({ className }: { className?: string }) => <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M7 17V13.6A4 4 0 1 1 9.2 6.2a3.5 3.5 0 0 1 5.6 0A4 4 0 1 1 17 13.6V17z" /><path d="M7 17h10v3a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z" /></svg>;
const I: Record<string, ComponentType<{ className?: string }>> = {
  search: RiSearchLine, table: RiArmchairLine, user: RiUserLine, tag: RiPriceTagLine, note: RiStickyNoteLine, void: RiForbidLine, print: RiPrinterLine, grid: RiLayoutGridLine, list: RiReceiptLine,
  scooter: RiMotorbikeLine, till: RiSafe2Line, clock: RiTimeLine, more: RiMoreLine, back: RiArrowLeftLine, x: RiCloseLine, minus: RiSubtractLine, plus: RiAddLine, trash: RiDeleteBinLine,
  del: RiDeleteBack2Line, dayend: RiMoonClearLine, chart: RiLineChartLine, device: RiComputerLine, sound: RiVolumeUpLine, mute: RiVolumeMuteLine, sync: RiRefreshLine, logout: RiLogoutBoxRLine,
  phone: RiPhoneLine, store: RiStore2Line, bag: RiHandbagLine, headset: RiHeadphoneLine, ret: RiArrowGoBackLine, cal: RiCalendarLine, check: RiCheckLine, bell: RiNotification3Line,
  chef: ChefHat, gift: RiGiftLine, pause: RiPauseCircleLine, pct: RiDiscountPercentLine, dollar: RiCoinLine, bowl: RiBowlLine, card: RiBankCardLine, down: RiArrowDownSLine, sun: RiSunLine, driver: RiSteering2Line,
};
export function Icon({ name, className = "size-5" }: { name: string; className?: string }) {
  const C = I[name] || RiMoreLine; return <C className={className} aria-hidden="true" />;
}
