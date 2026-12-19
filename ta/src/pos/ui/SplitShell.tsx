"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The sign-in and activation screens' look (option A): a blue panel on the left (logo, greeting, store, clock, account), the keypad side white on the right.
import { SkwydLogo } from "@/components/shared/skwyd-logo";
import { useEffect, useState, type ReactNode } from "react";

export function SplitShell({ store, foot, children }: { store?: string; foot?: string; children: ReactNode }) {
  // the sign-in and activation screens, after the Foodics Cashier app: one column in the middle of a light grey screen (the logo, then
  // the screen's own content), the account, brand and store small in the bottom corner, the time in the top corner
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden bg-gray-100 p-6 text-gray-900 dark:bg-gray-950 dark:text-gray-50">
      <p className="absolute end-6 top-5 text-sm tabular-nums text-gray-500 dark:text-gray-400">{time}</p>
      <SkwydLogo label="pos" markClass="h-14 w-[50px]" wordClass="h-[50px] w-auto" />
      <div className="mt-4 flex flex-col items-center gap-3">{children}</div>
      <div className="absolute bottom-5 start-6 text-xs leading-5 text-gray-500 dark:text-gray-400">
        {(foot || "").split(" · ").concat(store ? store.split(" · ") : []).filter(Boolean).map(l => <p key={l}>{l}</p>)}
      </div>
    </div>);
}
