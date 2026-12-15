"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Delivery: pick the driver (they accept in the Driver app; only drivers clocked in at this store), and Drivers · Today with the cash each one still owes (Receive Cash).
import { RiUserLine } from "@remixicon/react";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { RadioCardGroup, RadioCardIndicator, RadioCardItem } from "@/components/tremor/RadioCardGroup";
import { Card } from "@/components/tremor/Card";
import { Table, TableBody, TableCell, TableRow } from "@/components/tremor/Table";
import { useState } from "react";
import type { Row } from "../lib/db";
import { bizDate, isAdminUser, live, money, userPerms, type Ctx } from "../lib/pos";
import { useStore } from "../lib/store-lib";
import { Sheet } from "./Pickers";
import { StatusDot } from "./StatusDot";
import { Panel } from "./Touch";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { t as tr } from "@/lib/i18n";

const DRV_ST: Record<string, string> = { assigned: "waiting for the driver", accepted: "accepted", declined: "declined", picked: "on the way", delivered: "delivered" };
// drivers: this store's employees whose role has "Use Driver App" (or the job title Driver); if none, everyone working here
function driverList(x: Ctx) {
  const here = x.S.users.filter(u => live(u) && u.active !== false && !isAdminUser(u) && (!(u.branchIds || []).length || u.branchIds.includes(x.device.branchId)));
  const d = here.filter(u => userPerms(x.S, u).includes("drv_app") || /driver|delivery|rider/i.test(u.jobTitle || "")); return (d.length ? d : here).sort((a, b) => String(a.name).localeCompare(b.name));
}
// clocked in at this store now (Time Clock: settings "timeclock".open[userId] = { at, branchId })
const clockedIn = (x: Ctx, u: Row) => { const c = ((x.S.settings.find(y => y.id === "timeclock") || {}) as any).open?.[u.id]; return !!c && (!c.branchId || c.branchId === x.device.branchId); };
const owes = (o: Row) => o.type === "delivery" && o.driverId && o.status === "closed" && (o.payment?.type || o.payment?.method) === "cash" && !o.driverSettledAt;

export function DriverPick({ x: x0, o, onDone }: { x: Ctx; o: Row; onDone: (msg?: string) => void }) {
  const { write, S } = useStore(), x: Ctx = { ...x0, S }, l = [...driverList(x)].sort((a, b) => +clockedIn(x, b) - +clockedIn(x, a));
  const set = (u: Row | null) => { const now = new Date().toISOString();
    write("orders", o.id, { driverId: u ? u.id : null, driverName: u ? u.name : null, driverStatus: u ? "assigned" : null, driverAssignedAt: u ? now : null, driverAcceptedAt: null, updatedAt: now });
    onDone(u ? tr("Sent to {name} · waiting for them to accept", { name: u.name }) : tr("Driver removed")); };
  return (
    <Sheet title={tr("Driver")} width={640} onClose={() => onDone()} footer={o.driverId ? <Button variant="secondary" onClick={() => set(null)}>{tr("Remove Driver")}</Button> : undefined}>
      {!l.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("No employees at this store yet. Add drivers in the back office: Employee Management → Employees, with the job title Driver.")}</p> :
        <RadioCardGroup aria-label={tr("Driver")} value={o.driverId || ""} onValueChange={id => { const u = l.find(z => z.id === id); if (u) set(u); }} className="grid-cols-3 gap-3">{l.map(u => { const ok = clockedIn(x, u);   // Tremor radio cards: one driver
          return <RadioCardItem key={u.id} value={u.id} disabled={!ok} className="flex h-[88px] items-center gap-3 px-4 py-0"><RadioCardIndicator /><span className="min-w-0 space-y-1"><span className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-gray-50"><RiUserLine className="size-5 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" /><span className="truncate">{u.name}</span></span>
            <StatusDot label={ok ? "Clocked in" : "Not clocked in"} /></span></RadioCardItem>; })}</RadioCardGroup>}
    </Sheet>);
}

// in the menu's place on the register like every window (a Tremor Drawer; the cart stays on the left)
export function DriversDialog({ x: x0, onOpen, onClose, area }: { x: Ctx; onOpen: (o: Row) => void; onClose: () => void; area: { cartW: string } }) {
  const { write, cashier, device, S } = useStore(), x: Ctx = { ...x0, S }, [ask, setAsk] = useState<string | null>(null);
  const day = bizDate(x), mine = x.S.orders.filter(o => o.branchId === x.device.branchId && o.type === "delivery" && bizDate(x, o.createdAt) === day && !["void", "declined"].includes(o.status));
  const by: Record<string, { name: string; l: Row[] }> = {}; mine.filter(o => o.driverId).forEach(o => { (by[o.driverId] ||= { name: o.driverName, l: [] }).l.push(o); });
  driverList(x).forEach(u => { if (!by[u.id]) by[u.id] = { name: u.name, l: [] }; });
  const none = mine.filter(o => !o.driverId && o.status !== "closed"), tot = (l: Row[]) => l.reduce((s, o) => s + (+o.total || 0), 0);
  // the cash a driver still owes at this store (today's and any earlier day's): what Receive Cash shows is what it settles
  const owed = (id: string) => x.S.orders.filter(o => o.driverId === id && o.branchId === x.device.branchId && owes(o));
  const receive = (id: string) => { const l = owed(id), now = new Date().toISOString();
    l.forEach(o => write("orders", o.id, { driverSettledAt: now, driverSettledBy: cashier?.name || device!.name, updatedAt: now })); setAsk(null); };
  const lines = (l: Row[]) => !l.length ? <p className="py-3 text-sm text-gray-500 dark:text-gray-400">{tr("No orders yet.")}</p> : <Table><TableBody>{l.map(o =>
    <TableRow key={o.id} className={"cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900 " + rowRing} onClick={() => onOpen(o)} {...rowKeys(() => onOpen(o))}>
      <TableCell className="font-semibold text-gray-900 dark:text-gray-50">{o.no || o.ref || "—"}</TableCell><TableCell className="max-w-40 truncate">{o.customerName || "—"}</TableCell>
      <TableCell><Badge variant={o.status === "closed" ? "success" : "default"}>{tr(o.status === "closed" ? (o.driverSettledAt ? "Cash received" : "Delivered") : DRV_ST[o.driverStatus] || (o.dispatchedAt ? "Dispatched" : "Preparing"))}</Badge></TableCell>
      <TableCell className="text-end font-medium text-gray-900 dark:text-gray-50">{money(x.S, o.total)}</TableCell></TableRow>)}</TableBody></Table>;
  return (
    <Panel area={area} title="Drivers · Today" back="Back" onClose={onClose} className="space-y-3">
      <div className="grid grid-cols-4 gap-3">
        {[["Delivery orders", String(mine.length)], ["Total", money(x.S, tot(mine))], ["Without a driver", String(none.length)], ["Drivers", String(Object.keys(by).length)]].map(([l, v]) =>
          <Card key={l} className="p-4"><p className="text-sm text-gray-500 dark:text-gray-400">{tr(l)}</p><p className="text-xl font-semibold text-gray-900 dark:text-gray-50">{v}</p></Card>)}
      </div>
      <div className="grid grid-cols-2 content-start gap-3">
        {Object.entries(by).sort((a, b) => b[1].l.length - a[1].l.length || String(a[1].name).localeCompare(b[1].name)).map(([id, d]) => { const owe = owed(id), amt = tot(owe);
          return <Card key={id} className="p-4">
            <div className="flex items-center gap-2">
              <p className="flex-1 truncate font-semibold text-gray-900 dark:text-gray-50">{d.name} <span className="text-sm font-normal text-gray-500 dark:text-gray-400">· {d.l.length === 1 ? tr("1 order") : tr("{n} orders", { n: d.l.length })} · {money(x.S, tot(d.l))}</span></p>
              {owe.length ? (ask === id ? <><span className="text-sm text-gray-700 dark:text-gray-300">{tr("Receive {amount}?", { amount: money(x.S, amt) })}</span><Button variant="secondary" onClick={() => setAsk(null)}>{tr("No")}</Button><Button onClick={() => receive(id)}>{tr("Receive")}</Button></>
                : <Button variant="secondary" onClick={() => setAsk(id)}>{tr("Receive Cash")} · {money(x.S, amt)}</Button>) : null}
            </div>
            {lines(d.l)}
          </Card>; })}
        {none.length ? <Card className="border-amber-300 p-4 dark:border-amber-700"><p className="font-semibold text-gray-900 dark:text-gray-50">{tr("Waiting for a driver")}</p>{lines(none)}</Card> : null}
      </div>
    </Panel>);
}
