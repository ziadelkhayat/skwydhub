// The order-type icons and the open-now check used by the page top and the sheets (kept out of Head.tsx so it only exports components).
import { RiEBike2Line, RiRestaurant2Line, RiShoppingBag3Line } from "@remixicon/react";
import type { ReactNode } from "react";
import { bcfg, brHoursToday, brOpenNow } from "../lib/logic";
import { useOrder } from "../lib/store";
import type { Mode } from "../lib/types";

export const MODE_ICON: Record<Mode, ReactNode> = { delivery: <RiEBike2Line />, takeaway: <RiShoppingBag3Line />, dinein: <RiRestaurant2Line /> };

/** the open-now chip: the order's store, or any store when none is chosen */
export function useOpen() {
  const { m, mode, curBranch, now } = useOrder(), b = m.branches.find(x => x.id === curBranch), t = new Date(now);
  const open = b ? brOpenNow(b, mode, t) && !bcfg(m, b.id).paused : m.branches.some(x => brOpenNow(x, mode, t) && !bcfg(m, x.id).paused);
  return { open, hrs: b ? brHoursToday(b) : "" };
}
