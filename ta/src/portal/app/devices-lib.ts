// Devices: the rules of the old Devices page, unchanged (portal: copied from skwyd/pages/Devices.tsx): device types,
// the next free reference (POS01…), a new 6-digit activation code, online = seen in the last 6 minutes, and closing a
// device's open till as "not counted" when it's deactivated or deleted.
import type { Row } from "@/lib/db";
import { sb } from "@/lib/supabase";

export const DEV_TYPES: [string, string][] = [["cashier", "POS"], ["kds", "KDS"], ["notifier", "Notifier"], ["display", "Display"], ["sub_cashier", "Sub POS"]];
export const TYPE_NOTE: Record<string, string> = { cashier: "Cashier register", sub_cashier: "Second register", kds: "Kitchen screen", notifier: "Order alerts", display: "Customer screen" };
export const devType = (t?: string) => (DEV_TYPES.find(x => x[0] === t) || [undefined, t === "waiter" ? "Waiter" : (t || "—")])[1];
export const devRef = (devs: Row[]) => { const used = new Set(devs.filter(d => !d.deleted).map(d => String(d.reference || "").toUpperCase())); for (let n = 1; ; n++) { const r = "POS" + String(n).padStart(2, "0"); if (!used.has(r)) return r; } };
export const newCode = () => String(Math.floor(100000 + Math.random() * 900000));
export const online = (d: Row) => !!d.lastSeen && Date.now() - +new Date(d.lastSeen) < 6 * 60000;
export const OT3: [string, string][] = [["dinein", "In Store"], ["takeaway", "Pickup"], ["delivery", "Delivery"]];
/** a device that is deactivated or deleted leaves no till open: closed as not counted (counted cash and difference left empty, shown as "Not counted"), never as a balanced drawer */
export async function closeDeviceTill(deviceId: string) {
  try {
    const { data: open } = await sb.from("shifts").select("id,opening_cash").eq("device_id", deviceId).is("closed_at", null);
    for (const sh of open || []) {
      const { data: ords } = await sb.from("orders").select("status,total,payment,type,driver_id,driver_settled_at").eq("shift_id", sh.id).in("status", ["closed", "refund"]);
      const l: any[] = ords || [], isCash = (o: any) => (o.payment?.type || o.payment?.method) === "cash";
      const cash = l.filter(isCash).reduce((a, o) => a + (+o.total || 0), 0);
      const owed = l.filter(o => isCash(o) && o.type === "delivery" && o.driver_id && o.status === "closed" && !o.driver_settled_at).reduce((a, o) => a + (+o.total || 0), 0);
      const expected = +((+sh.opening_cash || 0) + cash - owed).toFixed(2);
      await sb.from("shifts").update({ closed_at: new Date().toISOString(), orders: l.filter(o => o.status === "closed").length, sales: +l.reduce((a, o) => a + (+o.total || 0), 0).toFixed(2), expected_cash: expected, counted_cash: null, difference: null }).eq("id", sh.id).is("closed_at", null);
    }
  } catch (e) { console.error("close device till", e); }
}
