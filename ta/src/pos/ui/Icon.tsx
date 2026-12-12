"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The POS icons: Remix Icon (Tremor Raw's icon set), by the names the POS uses.
import { RiAddLine, RiArrowDownSLine, RiArrowGoBackLine, RiArrowLeftLine, RiBankCardLine, RiBarChartBoxLine, RiCalendarLine, RiCashLine, RiCheckLine, RiCloseLine, RiComputerLine,
  RiCustomerService2Line, RiDeleteBack2Line, RiDeleteBinLine, RiEBike2Line, RiFileListLine, RiForbidLine, RiGiftLine, RiHome5Line, RiLayoutGridLine, RiLogoutBoxRLine,
  RiMoneyDollarCircleLine, RiMoonLine, RiMoreLine, RiNotification3Line, RiPauseCircleLine, RiPercentLine, RiPhoneLine, RiPriceTag3Line, RiPrinterLine, RiRefreshLine,
  RiRestaurant2Line, RiRestaurantLine, RiRouteLine, RiSafe2Line, RiSearchLine, RiShoppingBagLine, RiStickyNoteLine, RiSteering2Line, RiStore2Line, RiSubtractLine,
  RiSunLine, RiTableLine, RiTimeLine, RiUserLine, RiVolumeMuteLine, RiVolumeUpLine, type RemixiconComponentType } from "@remixicon/react";

const B: Record<string, RemixiconComponentType> = {
  search: RiSearchLine, table: RiTableLine, user: RiUserLine, tag: RiPriceTag3Line, note: RiStickyNoteLine, void: RiForbidLine, print: RiPrinterLine, grid: RiLayoutGridLine,
  list: RiFileListLine, scooter: RiEBike2Line, pd: RiRouteLine, home: RiHome5Line, till: RiSafe2Line, clock: RiTimeLine, more: RiMoreLine, back: RiArrowLeftLine, x: RiCloseLine,
  minus: RiSubtractLine, plus: RiAddLine, trash: RiDeleteBinLine, del: RiDeleteBack2Line, dayend: RiMoonLine, chart: RiBarChartBoxLine, device: RiComputerLine,
  sound: RiVolumeUpLine, mute: RiVolumeMuteLine, sync: RiRefreshLine, logout: RiLogoutBoxRLine, phone: RiPhoneLine, store: RiStore2Line, bag: RiShoppingBagLine,
  headset: RiCustomerService2Line, ret: RiArrowGoBackLine, cal: RiCalendarLine, check: RiCheckLine, bell: RiNotification3Line, chef: RiRestaurant2Line, gift: RiGiftLine,
  pause: RiPauseCircleLine, pct: RiPercentLine, dollar: RiMoneyDollarCircleLine, bowl: RiRestaurantLine, card: RiBankCardLine, down: RiArrowDownSLine, sun: RiSunLine,
  driver: RiSteering2Line, cash: RiCashLine,
};
export function Icon({ name, className = "size-5" }: { name: string; className?: string }) {
  const C = B[name] || RiMoreLine;
  return <C className={className} aria-hidden />;
}
