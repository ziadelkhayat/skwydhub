"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The PIN sign-in (look A): the blue panel with the store and clock on the left, the PIN dots, keypad and Sync Users on the white right side.
// Users of this store (and owners/admins) sign in with their 4–5 digit PIN.
import { RiRefreshLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
import { useState } from "react";
import { pinUser, posUsers } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { Dots, Keypad } from "./Keypad";
import { SplitShell } from "./SplitShell";

export function Lock() {
  const { S, device, branch, setCashier, reload } = useStore();
  const [pin, setPin] = useState(""), [err, setErr] = useState(""), [syncing, setSyncing] = useState(false);
  const brand = branch && S.brands.find(b => b.id === branch.brandId);
  const acct = S.settings.find(x => x.id === "company")?.accountNo;
  const press = async (k: string) => {
    const next = k === "c" ? "" : k === "b" ? pin.slice(0, -1) : pin.length < 5 ? pin + k : pin;
    setPin(next); setErr("");
    if (next.length >= 4) {
      const u = await pinUser(posUsers(S, device!.branchId), next);
      if (u) { setPin(""); setCashier(u); } else if (next.length === 5) { setPin(""); setErr("Wrong PIN. Try again."); }
    }
  };
  return (
    <SplitShell foot={[acct ? "Account " + acct : "", brand?.name, branch?.name, (device as any)?.name].filter(Boolean).join(" · ")}>
      <h1 className="text-base font-medium text-gray-500 dark:text-gray-400">Enter your login PIN</h1>
      <Dots n={pin.length} navy />
      <p className="min-h-5 text-sm text-red-600 dark:text-red-500" aria-live="polite">{err}</p>{/* a wrong PIN: it says so */}
      <Keypad onKey={press} round />
      <Button variant="secondary" disabled={syncing} onClick={() => { setSyncing(true); reload(); setTimeout(() => setSyncing(false), 1500); }}
        className="mt-1 h-14 w-[min(300px,38dvh)] gap-1.5 rounded-lg border-0 bg-white px-4 text-base font-normal text-gray-700 shadow-xs active:bg-gray-200 dark:bg-gray-900 dark:text-gray-200">
        <RiRefreshLine aria-hidden="true" className={cx("size-4", syncing && "animate-spin")} />{syncing ? "Syncing…" : "Sync Users"}</Button>
    </SplitShell>
  );
}
