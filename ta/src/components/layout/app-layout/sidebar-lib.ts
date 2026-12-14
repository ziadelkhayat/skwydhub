// The look of a menu item (kept out of sidebar.tsx so that file only exports components).
import { cx, focusRing } from "@/components/tremor/utils";
// Foodics Console menu rows: 56px, 16px text with a 24px icon; the open page filled light grey and bold (a page inside a group: a darker grey)
export const itemCls = (on: boolean, small?: boolean, sub?: boolean) => cx(
  "flex min-h-14 items-center gap-x-4 rounded-lg px-4 py-4 text-base text-gray-900 transition dark:text-gray-100",
  on ? cx("font-bold", sub ? "bg-gray-300 dark:bg-gray-700" : "bg-gray-200 dark:bg-gray-800") : "font-normal hover:bg-gray-200/70 hover:dark:bg-gray-800/70",
  sub && "ps-14", small ? "justify-center" : "",
  focusRing,
);
