// The look of a menu item (kept out of sidebar.tsx so that file only exports components).
import { cx, focusRing } from "@/components/tremor/utils";
// as in Tremor's dashboard template: the open page in blue (the same blue as the active tab), the others grey with a light hover
export const itemCls = (on: boolean, small?: boolean) => cx(
  on ? "text-blue-500 dark:text-blue-500" : "text-gray-700 hover:text-gray-900 dark:text-gray-400 hover:dark:text-gray-50",
  "flex items-center gap-x-2.5 rounded-md px-2 py-1.5 text-sm font-medium transition hover:bg-gray-100 hover:dark:bg-gray-900", small ? "justify-center" : "",
  focusRing,
);
