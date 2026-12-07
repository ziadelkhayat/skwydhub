"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
import {
  ArrowLeft, Bell, Bin, Calendar, Check, Clock, Coins, Computer, CreditCard, Erase, GraphUp, HalfMoon, Headset, LogOut, Minus, MoreHoriz,
  NavArrowDown, Notes, Page, PathArrow, PauseWindow, PercentageCircle, Phone, Plus, Printer, Prohibition, Refresh, Safe, Search, Shop, ShoppingBag,
  Sofa, SoundHigh, SoundOff, SunLight, Undo, User, ViewGrid, Xmark, Label, Gift, Car, Cutlery, Delivery, HomeSimpleDoor,
} from "iconoir-react";
import type { ComponentType } from "react";

// Iconoir has no chef's hat: the kitchen icon drawn in Iconoir's own line style (1.5 stroke, round ends)
const ChefHat = ({ className }: { className?: string }) => <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M7 17v-3.5A4 4 0 1 1 9 6a3.5 3.5 0 0 1 6 0 4 4 0 1 1 2 7.5V17z" /><path d="M7 17h10v3.25a.75.75 0 0 1-.75.75h-8.5a.75.75 0 0 1-.75-.75z" /><path d="M10 17v-2.5M14 17v-2.5" /></svg>;
// The POS icons, by the names the native POS used, from Iconoir (option F)
const I: Record<string, ComponentType<{ className?: string }>> = {
  search: Search, table: Sofa, user: User, tag: Label, note: Notes, void: Prohibition, print: Printer, grid: ViewGrid, list: Page,
  scooter: Delivery, pd: PathArrow, home: HomeSimpleDoor, till: Safe, clock: Clock, more: MoreHoriz, back: ArrowLeft, x: Xmark, minus: Minus, plus: Plus, trash: Bin,
  del: Erase, dayend: HalfMoon, chart: GraphUp, device: Computer, sound: SoundHigh, mute: SoundOff, sync: Refresh, logout: LogOut,
  phone: Phone, store: Shop, bag: ShoppingBag, headset: Headset, ret: Undo, cal: Calendar, check: Check, bell: Bell,
  chef: ChefHat, gift: Gift, pause: PauseWindow, pct: PercentageCircle, dollar: Coins, bowl: Cutlery, card: CreditCard, down: NavArrowDown, sun: SunLight, driver: Car,
};
export function Icon({ name, className = "size-5" }: { name: string; className?: string }) {
  const C = I[name] || MoreHoriz; return <C className={className} aria-hidden="true" />;
}
