"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The number pad of the activation and PIN screens: Tremor buttons in a 3 × 4 grid, and the dots / boxes above it.
import { RiDeleteBack2Line } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";

export function Keypad({ onKey, disabled, round }: { onKey: (k: string) => void; disabled?: boolean; round?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "c", "0", "b"];
  // round: the sign-in and activation screens (option E): white rounded keys with a thin border, dark numbers; pressed: blue border, light blue, blue number. Clear and ⌫ are grey text
  if (round) return (
    <div className="grid w-[min(330px,40dvh)] grid-cols-3 gap-2.5">{/* square keys; sign-in and activation use this same pad, shrinking on a short screen so neither scrolls;, the same size as the keypads in the windows (Discount…) */}
      {keys.map(k => { const fn = k === "c" || k === "b"; return (
        <Button key={k} type="button" variant={fn ? "ghost" : "secondary"} disabled={disabled} onClick={() => onKey(k)} aria-label={k === "c" ? "Clear" : k === "b" ? "Delete" : k}
          className={cx("aspect-square h-auto w-full rounded-lg p-0", fn ? "text-base font-medium text-gray-700 dark:text-gray-300" : "text-2xl font-medium")}>
          {k === "b" ? <RiDeleteBack2Line className="size-7" aria-hidden="true" /> : k === "c" ? "Clear" : k}
        </Button>); })}
    </div>);
  return (
    <div className="grid w-[min(330px,40dvh)] grid-cols-3 gap-2.5">
      {keys.map(k => (
        <Button key={k} type="button" variant={k === "c" || k === "b" ? "ghost" : "secondary"} disabled={disabled} onClick={() => onKey(k)} aria-label={k === "c" ? "Clear" : k === "b" ? "Delete" : k}
          className="aspect-square h-auto w-full rounded-lg text-2xl font-semibold">
          {k === "b" ? <RiDeleteBack2Line className="size-6" aria-hidden="true" /> : k === "c" ? <span className="text-base font-medium">Clear</span> : k}
        </Button>))}
    </div>
  );
}

export const Dots = ({ n, max = 5, navy }: { n: number; max?: number; navy?: boolean }) => (
  <div className="flex gap-3" aria-label={`${n} digits`}>
    {Array.from({ length: max }, (_, i) => <span key={i} className={cx("size-4 rounded-full border-2", i < n && "pos-dotfill", navy ? (i < n ? "border-blue-600 bg-blue-600 dark:border-white dark:bg-white" : "border-gray-300 dark:border-gray-600") : i < n ? "border-blue-600 bg-blue-600 dark:border-blue-500 dark:bg-blue-500" : "border-gray-300 dark:border-gray-700")} />)}
  </div>);
