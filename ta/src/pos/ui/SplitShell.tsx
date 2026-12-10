"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The sign-in and activation screens' look (option A): a violet panel on the left (logo, greeting, store, clock, account), the keypad side white on the right.
import { SkwydLogo } from "@/components/shared/skwyd-logo";
import { useEffect, useState, type ReactNode } from "react";

export function SplitShell({ store, foot, children }: { store?: string; foot?: string; children: ReactNode }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const h = now.getHours(), hi = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const time = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  return (
    <div className="flex h-full overflow-hidden bg-white text-gray-900 dark:bg-gray-950 dark:text-gray-50">
      <aside className="flex w-[42%] shrink-0 flex-col justify-between bg-[#185FA5] p-10 text-white">
        <span />
        {/* the logo, large, in the middle of the panel with the greeting and the clock under it */}
        <div className="flex flex-col items-center text-center">
          <SkwydLogo white label="pos" markClass="h-20 w-[72px]" wordClass="h-[72px] w-auto" />
          <div className="mt-12">
          <p className="text-[34px] font-semibold leading-tight">{hi}</p>
          {store ? <p className="mt-1 text-lg text-white/80">{store}</p> : null}
          <p className="mt-6 text-[52px] font-semibold leading-none tabular-nums">{time}</p>
        </div>
        </div>
        <p className="text-center text-sm text-white/70">{foot || ""}</p>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden p-6">{children}</main>
    </div>);
}
