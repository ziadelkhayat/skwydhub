"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// pay-lib.ts: helpers of Pay.tsx (kept apart so that file exports only components)
import type { Ctx } from "../lib/pos";

export function endDayBlock(x: Ctx) {
  const shifts = x.S.shifts.filter(s => s.branchId === x.device.branchId && !s.closedAt);
  if (shifts.length) return shifts.length === 1 ? "Till still open. Close it before ending the day" : shifts.length + " tills still open. Close them before ending the day";
  return "";
}
