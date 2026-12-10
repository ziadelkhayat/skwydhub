"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The PIN sign-in (look A): the violet panel with the store and clock on the left, the PIN dots, keypad and Sync Users on the white right side.
// Users of this store (and owners/admins) sign in with their 4–5 digit PIN.
import { cx } from "@/components/tremor/utils";
import { Icon } from "./Icon";
import { useState } from "react";
import { pinUser, posUsers } from "../lib/pos";
import { useStore } from "../lib/store";
import { Dots, Keypad } from "./Keypad";
import { SplitShell } from "./SplitShell";

export function Lock() {
  const { S, device, branch, setCashier, reload } = useStore();
  const [pin, setPin] = useState(""), [err, setErr] = useState(""), [syncing, setSyncing] = useState(false), [errN, setErrN] = useState(0);   // errN: a wrong PIN shakes the dots
  const brand = branch && S.brands.find(b => b.id === branch.brandId);
  const acct = S.settings.find(x => x.id === "company")?.accountNo;
  const press = async (k: string) => {
    const next = k === "c" ? "" : k === "b" ? pin.slice(0, -1) : pin.length < 5 ? pin + k : pin;
    setPin(next); setErr("");
    if (next.length >= 4) {
      const u = await pinUser(posUsers(S, device!.branchId), next);
      if (u) { setPin(""); setCashier(u); } else if (next.length === 5) { setPin(""); setErr("Wrong PIN. Try again."); setErrN(v => v + 1); }
    }
  };
  return (
    <SplitShell store={[brand?.name, branch?.name].filter(Boolean).join(" · ")} foot={[(device as any)?.name, acct ? "Account " + acct : ""].filter(Boolean).join(" · ")}>
      <h1 className="text-2xl font-semibold">Enter Your PIN</h1>
      <div key={errN} className={errN && err ? "pos-nudge" : ""}><Dots n={pin.length} navy /></div>
      <p className="min-h-5" aria-live="polite"><span className="sr-only">{err}</span></p>{/* a wrong PIN: the dots shake (no red text) */}
      <Keypad onKey={press} round />
      <button type="button" disabled={syncing} onClick={() => { setSyncing(true); reload(); setTimeout(() => setSyncing(false), 1500); }}
        className="mt-1 inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-[#0F6E56] outline-none hover:bg-[#0F6E56]/5 focus-visible:ring-2 focus-visible:ring-[#0F6E56]/50 dark:text-blue-300 dark:hover:bg-white/10">
        <Icon name="sync" className={cx("size-4", syncing && "animate-spin")} />{syncing ? "Syncing…" : "Sync Users"}</button>
    </SplitShell>
  );
}
