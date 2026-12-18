// Marketplace: the delivery apps and other integrations your stores sell on. Each one is a marketplace sales channel of a store
// (Sales channels → Add channel → Marketplace), with its own menu; this page lists them in one place.
import { Info } from "../ui/Info";
import { Link, useNavigate } from "react-router";
import { RiArrowRightSLine, RiStore2Line } from "@remixicon/react";
import { useCol, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";

const live = (r: Row) => !r.deleted;
const TYPE: Record<string, string> = { delivery: "Delivery", takeaway: "Pickup", pickup: "Pickup", dinein: "In store", fast: "In store" };

export default function Marketplace() {
  const sets = useCol("settings"), stores = useCol("branches") || [], nav = useNavigate();
  if (!sets) return <p className="text-sm text-gray-500">Loading…</p>;
  const list: any[] = (((sets.find(x => x.id === "sales_channels") as any)?.list) || []).filter((c: any) => c.kind === "integration" && !c.deleted && stores.some(b => live(b) && b.id === c.branchId));
  const sName = (id: string) => String(stores.find(b => b.id === id)?.name || "—");
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="flex items-center gap-1.5 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Marketplace<Info text={"The delivery apps your stores sell on (Toters, Talabat…). Each is a sales channel of a store, with its own menu and prices."} /></h1></div>
        <Button asChild><Link to="/channels">Add a delivery app</Link></Button>
      </div>
      {!list.length ? <Card className="mt-8 flex flex-col items-center gap-2 py-12 text-center"><RiStore2Line className="size-6 text-gray-400" aria-hidden="true" />
        <p className="font-medium text-gray-900 dark:text-gray-50">No delivery apps yet</p><p className="max-w-md text-sm text-gray-500">Open Sales channels, pick a store, then Add channel → Marketplace.</p></Card> :
        <TableRoot className="mt-8"><Table>
          <TableHead><TableRow><TableHeaderCell>Name</TableHeaderCell><TableHeaderCell>Store</TableHeaderCell><TableHeaderCell>Order types</TableHeaderCell><TableHeaderCell className="text-right"><span className="sr-only">Open</span></TableHeaderCell></TableRow></TableHead>
          <TableBody>{list.sort((a, b) => sName(a.branchId).localeCompare(sName(b.branchId)) || String(a.name).localeCompare(String(b.name))).map(c => (
            <TableRow key={c.id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => { void nav(`/channels/${c.branchId}/${c.code}`); }}>
              <TableCell className="font-medium text-gray-900 dark:text-gray-50">{c.name}</TableCell><TableCell>{sName(c.branchId)}</TableCell>
              <TableCell><span className="flex flex-wrap gap-1">{(c.types || []).map((t: string) => <Badge key={t} variant="neutral">{TYPE[t] || t}</Badge>)}</span></TableCell>
              <TableCell className="text-right"><RiArrowRightSLine className="ml-auto size-4 text-gray-400" aria-hidden="true" /></TableCell>
            </TableRow>))}</TableBody>
        </Table></TableRoot>}
    </>);
}
