"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// A new tablet (look A): the blue panel on the left, the 6 code circles and the keypad on the white right side. Type the code from Manage → Devices.
import { cx } from "@/components/tremor/utils";
import { useState } from "react";
import { activate } from "../lib/db";
import { Keypad } from "./Keypad";
import { SplitShell } from "./SplitShell";
import { t as tr } from "@/lib/i18n";

export function Activate({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const press = async (k: string) => {
    if (busy) return;
    const next = k === "c" ? "" : k === "b" ? code.slice(0, -1) : code.length < 6 ? code + k : code;
    setCode(next); setErr("");
    if (next.length === 6) { setBusy(true); const r = await activate(next); setBusy(false); if (r.error) { setErr(r.error); setCode(""); } else onDone(); }
  };
  return (
    <SplitShell foot={tr("Type the code from Manage → Devices in the back office")}>
      <h1 className="text-2xl font-semibold">{tr("Activate This Device")}</h1>
      <p className="max-w-xs text-center text-sm text-gray-500 dark:text-gray-400">{tr("Type the 6-digit code shown for this device in Manage → Devices.")}</p>
      <div className="flex gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={cx("flex size-14 items-center justify-center rounded-md bg-white text-2xl font-semibold text-gray-900 shadow-xs dark:bg-gray-950 dark:text-gray-50",
            i === code.length && !busy ? "border-2 border-blue-600 dark:border-white" : "border border-blue-200 dark:border-gray-700")}>{code[i] || ""}</div>))}
      </div>
      <p className="min-h-5 max-w-sm text-center text-sm text-red-600 dark:text-red-400">{busy ? "" : tr(err)}</p>
      {busy ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Activating…")}</p> : <Keypad onKey={press} round />}
    </SplitShell>
  );
}
