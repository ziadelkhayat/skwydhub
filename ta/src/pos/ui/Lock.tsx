"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// The PIN sign-in (after the Foodics Cashier app): the logo, the PIN dots, the keypad and Sync Users on a grey screen.
// Users of this store (and owners/admins) sign in with their 4–5 digit PIN. Then Welcome: Clock In / Clock Out (rpc skwyd_pos_punch,
// the same time clock as the Team app), Access Register (only once clocked in) and Exit (back to the PIN).
import { RiRefreshLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { cx } from "@/components/tremor/utils";
import { useState } from "react";
import type { Row } from "../lib/db";
import { pinUser, posUsers } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { Dots, Keypad } from "./Keypad";
import { SplitShell } from "./SplitShell";

export function Lock() {
  const { S, device, branch, setCashier, reload, sb, online } = useStore();
  const [pin, setPin] = useState(""), [err, setErr] = useState(""), [syncing, setSyncing] = useState(false), [who, setWho] = useState<Row | null>(null);
  const tc: any = S.settings.find(x => x.id === "timeclock") || {};
  const brand = branch && S.brands.find(b => b.id === branch.brandId);
  const acct = S.settings.find(x => x.id === "company")?.accountNo;
  const press = async (k: string) => {
    const next = k === "c" ? "" : k === "b" ? pin.slice(0, -1) : pin.length < 5 ? pin + k : pin;
    setPin(next); setErr("");
    if (next.length >= 4) {
      const u = await pinUser(posUsers(S, device!.branchId), next);
      // already clocked in and the device signs out after each sale: straight back to the register; otherwise Welcome
      if (u) { setPin(""); if (device!.settings?.lockAfterSale && tc.open?.[u.id]) setCashier(u); else setWho(u); } else if (next.length === 5) { setPin(""); setErr("Wrong PIN. Try again."); }
    }
  };
  const foot = [acct ? "Account " + acct : "", brand?.name, branch?.name, (device as any)?.name].filter(Boolean).join(" · ");
  if (who) return <Welcome u={who} open={tc.open?.[who.id] || null} foot={foot} sb={sb} online={online} reload={reload} onRegister={() => setCashier(who)} onExit={() => setWho(null)} />;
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

// Welcome, after the PIN: Clock In / Clock Out, Access Register (once clocked in), Exit. Without a connection the clock can't be reached:
// the register still opens (sales never stop), and it says to clock in once back online.
function Welcome({ u, open: open0, foot, sb, online, reload, onRegister, onExit }: { u: Row; open: any; foot: string; sb: any; online: boolean; reload: () => void; onRegister: () => void; onExit: () => void }) {
  const [open, setOpen] = useState<any>(open0), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const when = (t: string) => { const d = new Date(t), p = (n: number) => String(n).padStart(2, "0");
    return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ` + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }); };
  const punch = async () => {
    setBusy(true); setErr("");
    try { const { data, error } = await sb.rpc("skwyd_pos_punch", { p_user: u.id, p_pin_hash: u.pinHash, p_in: !open });
      if (error) throw error; if (data?.error) { setErr(data.error); return; }
      setOpen(data.clockedIn ? data.open || { at: new Date().toISOString() } : null); reload();
    } catch { setErr("The time clock can't be reached. Check the connection and try again."); } finally { setBusy(false); }
  };
  const btn = "h-14 w-[min(300px,38dvh)] rounded-lg border-0 bg-white text-base font-normal text-gray-700 shadow-xs active:bg-gray-200 dark:bg-gray-900 dark:text-gray-200 dark:active:bg-gray-800";
  const canGo = !!open || !online;
  return (
    <SplitShell foot={foot}>
      <h1 className="text-xl font-medium">Welcome, {String(u.name || "").split(" ")[0] || "there"}!</h1>
      <p className="min-h-5 text-sm text-gray-500 dark:text-gray-400">{open ? "Clocked in at " + when(open.at) : online ? "Not clocked in" : "Offline: clock in when the connection is back"}</p>
      <div className="mt-6 flex flex-col items-center gap-3">
        {online && <Button variant="secondary" isLoading={busy} className={btn} onClick={() => { void punch(); }}>{open ? "Clock Out" : "Clock In"}</Button>}
        <Button variant="secondary" disabled={!canGo || busy} className={btn} onClick={onRegister}>Access Register</Button>
      </div>
      <p className="min-h-5 max-w-xs text-center text-sm text-red-600 dark:text-red-500" aria-live="polite">{err || (!canGo ? "Clock in to open the register." : "")}</p>
      <Button variant="secondary" className={cx(btn, "mt-10")} onClick={onExit}>Exit</Button>
    </SplitShell>);
}
