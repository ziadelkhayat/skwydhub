"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// One screen decides what the tablet shows: activation, the PIN sign-in, the register, or the kitchen display (a KDS device).
import { Toaster } from "@/components/tremor/Toaster";
import { ConfirmHost } from "@/skwyd/ui/confirm";
import { TouchKeys } from "./TouchKeys";
import { pinsOn } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { Activate } from "./Activate";
import { AlertBanner, AutoAccept } from "./Alert";
import { Lock } from "./Lock";
import { Kds } from "./Kds";
import { CustomerDisplay } from "./CustomerDisplay";
import { Register } from "./Register";
import { t as tr, useAppLang } from "@/lib/i18n";

// iPad (Safari / WebView): a touch listener on the page makes :active fire on tap, so the press feedback shows
if (typeof document !== "undefined") document.addEventListener("touchstart", () => {}, { passive: true });
/** the whole POS is drawn again in the signed-in employee's language (Employees → Language) and with their menu names
 *  (Display localized names): right to left in Arabic */
export function PosApp() { const L = useAppLang(); return <PosScreens key={L} />; }
function PosScreens() {
  const { phase, S, device, cashier, restart } = useStore();
  if (phase === "activate") return <><Activate onDone={restart} /><Toaster closeLabel={tr("Close")} label={`${tr("Notifications")} ({hotkey})`} /></>;
  if (phase === "boot" || !device) return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-gray-50 dark:bg-gray-950">
      <span className="size-6 rounded-full border-2 border-blue-600 border-t-transparent" aria-hidden /><p className="text-sm text-gray-500 dark:text-gray-400">Loading the register…</p>
    </div>);
  // a kitchen screen (Manage → Devices, type KDS): the tickets only; no PIN, no order alerts, never accepts orders
  if (device.type === "display") return <div className="h-full select-none overflow-hidden"><CustomerDisplay /></div>;
  if (device.type === "kds") return <div className="h-full select-none overflow-hidden"><Kds /><ConfirmHost /></div>;
  return <div className="h-full select-none overflow-hidden bg-gray-50 dark:bg-gray-950">{pinsOn(S) && !cashier ? <Lock /> : <Register />}<AlertBanner /><AutoAccept /><Toaster closeLabel={tr("Close")} label={`${tr("Notifications")} ({hotkey})`} /><ConfirmHost /><TouchKeys /></div>;
}
