// Keyboard access for a clickable row or tile that can't be a button (a table row, or one that holds its own buttons):
// Tab reaches it, Enter or Space does what a click does, and it shows the Tremor focus ring (rowRing, inside its edge).
// Keys pressed on a button, checkbox or field inside it are left to that control.
import type { KeyboardEvent } from "react";
import { cx, focusRing } from "@/components/tremor/utils";

export const rowKeys = (fn?: (() => void) | false | null) => !fn ? {} : {
  tabIndex: 0,
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault(); fn();
  },
};
export const rowRing = cx(focusRing, "-outline-offset-2");
