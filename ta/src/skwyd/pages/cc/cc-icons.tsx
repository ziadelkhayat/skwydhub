// The Call Center's icons, from Remix Icon (the icon set of Tremor Raw), by the names the screen used for the POS icons.
import { RiAddLine, RiArrowDownSLine, RiArrowLeftLine, RiCheckLine, RiCloseLine, RiDeleteBinLine, RiEBike2Line, RiFileListLine, RiForbidLine, RiMoneyDollarCircleLine, RiMoreLine,
  RiPercentLine, RiPriceTag3Line, RiRestaurant2Line, RiRestaurantLine, RiShoppingBagLine, RiStickyNoteLine, RiUserLine } from "@remixicon/react";
import type { RemixiconComponentType } from "@remixicon/react";

const I: Record<string, RemixiconComponentType> = {
  back: RiArrowLeftLine, x: RiCloseLine, down: RiArrowDownSLine, plus: RiAddLine, check: RiCheckLine, trash: RiDeleteBinLine, more: RiMoreLine,
  user: RiUserLine, list: RiFileListLine, bag: RiShoppingBagLine, scooter: RiEBike2Line, bowl: RiRestaurantLine, chef: RiRestaurant2Line,
  void: RiForbidLine, pct: RiPercentLine, dollar: RiMoneyDollarCircleLine, note: RiStickyNoteLine, tag: RiPriceTag3Line,
};
export function CcIcon({ name, className = "size-5" }: { name: string; className?: string }) {
  const C = I[name] || RiMoreLine;
  return <C className={className} aria-hidden />;
}
