// The time clock on the POS: a cashier clocks in or out with their PIN (rpc skwyd_pos_punch, the same records as the Team app).
// A sale (save or pay) needs the cashier clocked in; without a connection the clock can't be checked, so sales go on.
import type { Data, Row } from "./db";

export const tcOpen = (S: Data, userId?: string) => (((S.settings.find(x => x.id === "timeclock") || {}) as any).open || {})[userId || ""] || null;

/** clocks the user in (p_in true) or out; returns the open punch (null once out) or an error message */
export async function posPunch(sb: any, u: Row, inNow: boolean): Promise<{ open: any } | { error: string }> {
  try {
    const { data, error } = await sb.rpc("skwyd_pos_punch", { p_user: u.id, p_pin_hash: u.pinHash, p_in: inNow });
    if (error) throw error; if (data?.error) return { error: data.error };
    return { open: data.clockedIn ? data.open || { at: new Date().toISOString() } : null };
  } catch { return { error: "The time clock can't be reached. Check the connection and try again." }; }
}
