// Walk-in waitlist (reservations with source "walkin": waiting → seated or left): shared by the register's Tables screen and the portal's Reservations page.
import { resEnd } from "./reservations";
type Res = { id: string; branchId?: string; at?: string; party?: number; status?: string; source?: string; seatedAt?: string | null; tables?: string[]; minutes?: number; deleted?: boolean; [k: string]: any };
type Tbl = { name: string; seats?: number | null; section?: string };

export const isWalkin = (r: Res) => r.source === "walkin" || r.status === "waiting" || r.status === "left";
/** a store's walk-ins still waiting, first come first served */
export const waiting = <T extends Res>(all: T[], branchId: string) => all.filter(r => !r.deleted && r.branchId === branchId && r.status === "waiting")
  .sort((a, b) => String(a.at).localeCompare(String(b.at)));
/** minutes since they joined the list (or until they sat down) */
export const waitedMins = (r: Res, now = Date.now()) => Math.max(0, Math.round(((r.seatedAt && r.status === "seated" ? +new Date(r.seatedAt) : now) - +new Date(r.at || 0)) / 60000));
/** the average wait of the walk-ins seated at a store since `since` (null: none seated) */
export const avgWait = (all: Res[], branchId: string | null, since: number, until = Infinity) => {
  const l = all.filter(r => !r.deleted && (!branchId || r.branchId === branchId) && isWalkin(r) && r.status === "seated" && r.seatedAt && +new Date(r.at || 0) >= since && +new Date(r.at || 0) < until);
  return l.length ? Math.round(l.reduce((a, r) => a + waitedMins(r), 0) / l.length) : null;
};
/** the wait to tell a new walk-in: the store's recent average (the last 3 hours, else 15 minutes) and 5 more for each party ahead, in steps of 5 */
export const suggestQuote = (all: Res[], branchId: string, now = Date.now()) => {
  const base = avgWait(all, branchId, now - 3 * 3600000) ?? 15, ahead = waiting(all, branchId).length;
  return Math.min(120, Math.max(5, Math.round((base + 5 * ahead) / 5) * 5));
};
/** free tables that fit a party: no open order and no booking due within the next hour (or holding it now); the snuggest first
 *  (a table without seats set counts as fitting, after the ones that do) */
export const fitTables = (tables: Tbl[], party: number, busy: (name: string) => boolean, all: Res[], branchId: string, now = Date.now()) => {
  const held = (k: string) => all.some(r => !r.deleted && r.branchId === branchId && r.status === "booked" && (r.tables || []).includes(k)
    && +new Date(r.at || 0) < now + 60 * 60000 && resEnd(r) > now);
  return tables.filter(t => !busy(t.name) && !held(t.name) && (!t.seats || +t.seats >= party))
    .sort((a, b) => (a.seats ? +a.seats : 9999) - (b.seats ? +b.seats : 9999) || a.name.localeCompare(b.name, undefined, { numeric: true }));
};
