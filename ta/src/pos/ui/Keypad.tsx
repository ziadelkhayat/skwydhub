"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The number pad of the activation and PIN screens: Tremor buttons in a 3 × 4 grid, and the dots / boxes above it.
import { RiDeleteBack2Line } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";

export function Keypad({ onKey, disabled, round }: { onKey: (k: string) => void; disabled?: boolean; round?: boolean }) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "c", "0", "b"];
  // round: the sign-in and activation screens (after Foodics): white square keys on the grey screen, light numbers; Clear and ⌫ the same keys
  if (round) return (
    <div className="grid w-[min(300px,38dvh)] grid-cols-3 gap-3">
      {keys.map(k => (
        <Button key={k} type="button" variant="secondary" disabled={disabled} onClick={() => onKey(k)} aria-label={k === "c" ? "Clear" : k === "b" ? "Delete" : k}
          className={cx("aspect-square h-auto w-full rounded-lg border-0 bg-white p-0 font-normal text-gray-700 shadow-xs active:bg-gray-200 dark:bg-gray-900 dark:text-gray-200 dark:active:bg-gray-800", k === "c" ? "text-xl" : "text-2xl")}>
          {k === "b" ? <RiDeleteBack2Line className="size-6" aria-hidden="true" /> : k === "c" ? "C" : k}
        </Button>))}
    </div>);
  return (
    <div className="grid w-[min(330px,40dvh)] grid-cols-3 gap-2.5">
      {keys.map(k => (
        <Button key={k} type="button" variant="secondary" disabled={disabled} onClick={() => onKey(k)} aria-label={k === "c" ? "Clear" : k === "b" ? "Delete" : k}
          className="aspect-square h-auto w-full rounded-lg border-gray-200 text-2xl font-normal text-gray-700 shadow-xs active:bg-gray-100 dark:border-gray-800 dark:text-gray-200 dark:active:bg-gray-900">
          {k === "b" ? <RiDeleteBack2Line className="size-6" aria-hidden="true" /> : k === "c" ? <span className="text-xl">C</span> : k}
        </Button>))}
    </div>
  );
}

export const Dots = ({ n, max = 5, navy }: { n: number; max?: number; navy?: boolean }) => (
  <div className="flex gap-3" aria-label={`${n} digits`}>
    {Array.from({ length: max }, (_, i) => <span key={i} className={cx("size-4 rounded-full border-2", navy ? (i < n ? "border-blue-600 bg-blue-600 dark:border-white dark:bg-white" : "border-gray-300 dark:border-gray-600") : i < n ? "border-blue-600 bg-blue-600 dark:border-blue-500 dark:bg-blue-500" : "border-gray-300 dark:border-gray-700")} />)}
  </div>);
