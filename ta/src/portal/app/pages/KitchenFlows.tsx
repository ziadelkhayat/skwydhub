// Settings → Kitchen flows: the kitchen display's stations (settings "kitchen_flows"). A station takes the items of some categories
// (none = every item) in some stores (none = every store); each KDS device picks its station on its own screen. A ticket's clock
// turns amber, then red, after the minutes set here. Same as the previous back office (skwyd/pages/KitchenFlows.tsx).
import { Info } from "../ui/Info";
import { PickMany } from "../ui/PickMany";
import { useState } from "react";
import { RiCloseLine, RiDeleteBinLine } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Block, Err } from "../ui/Sections";
import { Fld } from "./Team";

type St = { id: string; name: string; categoryIds: string[]; branchIds: string[] };

function Chips({ ids, names, none, onDrop, dis }: { ids: string[]; names: Record<string, string>; none: string; onDrop: (id: string) => void; dis: boolean }) {
  if (!ids.length) return <span className="text-sm text-gray-500">{none}</span>;
  return <div className="flex flex-wrap gap-1.5">{ids.map(id => <Badge key={id} variant="neutral" className="gap-1">{names[id] || "Deleted"}
    {!dis && <button type="button" aria-label={"Remove " + (names[id] || "")} onClick={() => onDrop(id)} className="-mr-0.5 rounded-sm text-gray-500 hover:text-gray-900 dark:hover:text-gray-50"><RiCloseLine className="size-3.5" aria-hidden="true" /></button>}</Badge>)}</div>;
}

export default function KitchenFlows() {
  const s = useS(["settings", "categories", "branches"]), { staff } = useAuth();
  const admin = !staff?.role || ["owner", "admin"].includes(staff.role);
  const doc: any = s?.settings.find(x => x.id === "kitchen_flows") || {};
  const [v, setV] = useState<{ stations: St[]; warn: string; late: string } | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [ok, setOk] = useState(false);
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const cur = v || { stations: ((doc.stations || []) as St[]).filter((x: any) => !x.deleted).map(x => ({ ...x, categoryIds: x.categoryIds || [], branchIds: x.branchIds || [] })), warn: String(doc.warn || 10), late: String(doc.late || 20) };
  const set = (f: (c: typeof cur) => typeof cur) => { setOk(false); setV(f(cur)); };
  const upd = (i: number, p: Partial<St>) => set(c => ({ ...c, stations: c.stations.map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  const cats = s.categories.filter(live), brs = s.branches.filter(live);
  const catName = Object.fromEntries(cats.map((c: Row) => [c.id, String(c.name) + (c.channel ? " (" + c.channel + ")" : "")])), brName = Object.fromEntries(brs.map((b: Row) => [b.id, String(b.name)]));
  async function save() {
    setErr(""); const w = +cur.warn, l = +cur.late;
    if (cur.stations.some(x => !x.name.trim())) return setErr("Give every station a name.");
    if (!(w > 0) || !(l > w)) return setErr("Set the late minutes higher than the warning minutes.");
    setBusy(true);
    try { await put("settings", "kitchen_flows", { stations: cur.stations.map(x => ({ ...x, name: x.name.trim() })), warn: w, late: l }); setV(null); setOk(true); }
    catch { setErr("Couldn't save. Only the owner or an admin can change kitchen flows."); } finally { setBusy(false); }
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl"><h2 className="flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-50">Kitchen flows<Info text="Add a device of type KDS under Devices and open the POS web app on the kitchen screen with its code. It shows the orders sent to the kitchen; cooks tap each item when it's made and bump the ticket when it's done. Each screen picks its station at the top." /></h2></div>
        {admin && <div className="flex gap-2">{v && <Button variant="secondary" onClick={() => { setV(null); setErr(""); }}>Cancel</Button>}<Button disabled={!v} isLoading={busy} onClick={() => { void save(); }}>Save</Button></div>}
      </div>
      <Err t={err} />{ok && <p role="status" className="mt-3 text-sm text-emerald-600 dark:text-emerald-500">Kitchen flows saved.</p>}
      <div className="mt-8 space-y-10">
        <Block title="Timing" desc="A ticket's clock turns amber, then red, after these minutes.">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Fld l="Warning after (minutes)"><Input type="number" min={1} disabled={!admin} value={cur.warn} onChange={e => set(c => ({ ...c, warn: e.target.value }))} /></Fld>
            <Fld l="Late after (minutes)"><Input type="number" min={2} disabled={!admin} value={cur.late} onChange={e => set(c => ({ ...c, late: e.target.value }))} /></Fld>
          </div>
        </Block>
        <Block title="Stations" desc="A station shows only the items of its categories (none: every item), in its stores (none: every store). Without stations, every screen shows every item."
          act={admin ? <Button variant="secondary" onClick={() => set(c => ({ ...c, stations: [...c.stations, { id: newId("kst"), name: "", categoryIds: [], branchIds: [] }] }))}>Add station</Button> : undefined}>
          {!cur.stations.length ? <p className="text-sm text-gray-500">No stations yet. Add one for each part of the kitchen with its own screen, e.g. Grill, Fryer, Bar.</p>
            : <div className="space-y-4">{cur.stations.map((x, i) => (
              <Card key={x.id} className="space-y-4 p-4">
                <div className="flex items-end gap-3"><div className="flex-1"><Fld l="Name"><Input disabled={!admin} value={x.name} placeholder="e.g. Grill" onChange={e => upd(i, { name: e.target.value })} /></Fld></div>
                  {admin && <Button variant="ghost" aria-label="Delete station" className="p-2 text-red-600 dark:text-red-500" onClick={() => set(c => ({ ...c, stations: c.stations.filter((_, j) => j !== i) }))}><RiDeleteBinLine className="size-4" aria-hidden="true" /></Button>}</div>
                <Fld l="Categories"><div className="space-y-2">{!admin && <Chips ids={x.categoryIds} names={catName} none="Every item" dis={!admin} onDrop={id => upd(i, { categoryIds: x.categoryIds.filter(z => z !== id) })} />}
                  {admin && <PickMany opts={cats.map(c => [c.id, catName[c.id]] as [string, string])} value={x.categoryIds} ph="Every item (choose categories)" onAdd={id => upd(i, { categoryIds: [...x.categoryIds, id] })} onRemove={id => upd(i, { categoryIds: x.categoryIds.filter(z => z !== id) })} />}</div></Fld>
                <Fld l="Stores"><div className="space-y-2">{!admin && <Chips ids={x.branchIds} names={brName} none="Every store" dis={!admin} onDrop={id => upd(i, { branchIds: x.branchIds.filter(z => z !== id) })} />}
                  {admin && <PickMany opts={brs.map(b => [b.id, String(b.name)] as [string, string])} value={x.branchIds} ph="Every store (choose stores)" onAdd={id => upd(i, { branchIds: [...x.branchIds, id] })} onRemove={id => upd(i, { branchIds: x.branchIds.filter(z => z !== id) })} />}</div></Fld>
              </Card>))}</div>}
        </Block>
      </div>
    </>);
}
