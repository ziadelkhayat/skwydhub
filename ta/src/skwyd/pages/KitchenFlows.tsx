// Manage → Kitchen Flows: the kitchen display's stations (settings "kitchen_flows"). A station takes the items of some categories
// (none = every item) in some stores (none = every store); each KDS device picks its station on its own screen. A ticket's clock
// turns amber, then red, after the minutes set here. The screen itself is the POS web app on a device of type KDS (pos/ui/Kds.tsx).
import { RiCloseLine, RiDeleteBinLine } from "@remixicon/react";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Input } from "@/components/tremor/Input";
import { useAuth } from "@/lib/auth-context";
import { newId, put } from "@/lib/db";
import { useState } from "react";
import { live, useS } from "../crud/crud-lib";
import { F } from "../ui/kit";
import { PickMany } from "../ui/PickMany";
import { Section } from "../ui/Section";
import { toast } from "../ui/toast-lib";

type St = { id: string; name: string; categoryIds: string[]; branchIds: string[] };

function Chips({ ids, names, none, onDrop, dis }: { ids: string[]; names: Record<string, string>; none: string; onDrop: (id: string) => void; dis: boolean }) {
  if (!ids.length) return <span className="text-sm text-gray-500 dark:text-gray-400">{none}</span>;
  return <div className="flex flex-wrap gap-1.5">{ids.map(id => <Badge key={id} variant="neutral" className="gap-1">{names[id] || "Deleted"}
    {!dis && <button type="button" aria-label={"Remove " + (names[id] || "")} onClick={() => onDrop(id)} className="-mr-0.5 rounded-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-50"><RiCloseLine className="size-3.5" /></button>}</Badge>)}</div>;
}

export default function KitchenFlowsPage() {
  const s = useS(["settings", "categories", "branches"]), { staff } = useAuth();
  const admin = !staff?.role || ["owner", "admin"].includes(staff.role);
  const doc: any = s?.settings.find(x => x.id === "kitchen_flows") || {};
  const [v, setV] = useState<{ stations: St[]; warn: string; late: string } | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const cur = v || { stations: ((doc.stations || []) as St[]).filter((x: any) => !x.deleted).map(x => ({ ...x, categoryIds: x.categoryIds || [], branchIds: x.branchIds || [] })), warn: String(doc.warn || 10), late: String(doc.late || 20) };
  const set = (f: (c: typeof cur) => typeof cur) => setV(f(cur));
  const upd = (i: number, p: Partial<St>) => set(c => ({ ...c, stations: c.stations.map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  const cats = s.categories.filter(live), brs = s.branches.filter(live);
  const catName = Object.fromEntries(cats.map(c => [c.id, c.name])), brName = Object.fromEntries(brs.map(b => [b.id, b.name]));
  async function save() {
    setErr(""); const w = +cur.warn, l = +cur.late;
    if (cur.stations.some(x => !x.name.trim())) return setErr("Give every station a name.");
    if (!(w > 0) || !(l > w)) return setErr("Set the late minutes higher than the warning minutes.");
    setBusy(true);
    try { await put("settings", "kitchen_flows", { stations: cur.stations.map(x => ({ ...x, name: x.name.trim() })), warn: w, late: l }); setV(null); toast("Kitchen flows saved"); }
    catch { setErr("Couldn't save. Only the owner or an admin can change kitchen flows."); } finally { setBusy(false); }
  }
  return (
    <>
      <PageBreadcrumb pageTitle="Kitchen Flows" />
      <Card className="mb-2 in-[.bo]:mx-auto in-[.bo]:mb-16 in-[.bo]:max-w-[1072px] text-sm text-gray-700 dark:text-gray-300">
        <p className="font-medium text-gray-900 dark:text-gray-50">Kitchen display</p>
        <p className="mt-1">Add a device of type <b>KDS</b> in Manage → Devices, open the POS web app on the kitchen screen and type the device's code. It shows the orders sent to the kitchen; the cooks tap each item when it's made and bump the ticket when it's done. Each screen picks its station at the top.</p>
      </Card>
      <Section title="Timing" desc="A ticket's clock turns amber, then red, after these minutes.">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <F l="Warning After (minutes)"><Input type="number" min={1} disabled={!admin} value={cur.warn} onChange={e => set(c => ({ ...c, warn: e.target.value }))} /></F>
          <F l="Late After (minutes)"><Input type="number" min={2} disabled={!admin} value={cur.late} onChange={e => set(c => ({ ...c, late: e.target.value }))} /></F>
        </div>
      </Section>
      <Section title="Stations" desc="A station shows only the items of its categories (none: every item), in its stores (none: every store). Without stations, every screen shows every item."
        act={admin ? <Button type="button" variant="secondary" onClick={() => set(c => ({ ...c, stations: [...c.stations, { id: newId("kst"), name: "", categoryIds: [], branchIds: [] }] }))}>Add Station</Button> : undefined}>
        {!cur.stations.length ? <p className="text-sm text-gray-500 dark:text-gray-400">No stations yet. Add one for each part of the kitchen with its own screen, e.g. Grill, Fryer, Bar.</p>
          : <div className="divide-y divide-gray-200 dark:divide-gray-800">{cur.stations.map((x, i) => (
            <div key={x.id} className="grid grid-cols-1 gap-4 py-4 first:pt-0 last:pb-0 lg:grid-cols-[14rem_1fr_1fr_auto]">
              <F l="Name"><Input disabled={!admin} value={x.name} placeholder="e.g. Grill" onChange={e => upd(i, { name: e.target.value })} /></F>
              <F l="Categories"><div className="space-y-2"><Chips ids={x.categoryIds} names={catName} none="Every item" dis={!admin} onDrop={id => upd(i, { categoryIds: x.categoryIds.filter(z => z !== id) })} />
                {admin && <PickMany label="Add categories" opts={cats.filter(c => !x.categoryIds.includes(c.id)).map(c => ({ id: c.id, name: c.name }))} onAdd={ids => upd(i, { categoryIds: [...x.categoryIds, ...ids] })} />}</div></F>
              <F l="Stores"><div className="space-y-2"><Chips ids={x.branchIds} names={brName} none="Every store" dis={!admin} onDrop={id => upd(i, { branchIds: x.branchIds.filter(z => z !== id) })} />
                {admin && <PickMany label="Add stores" opts={brs.filter(b => !x.branchIds.includes(b.id)).map(b => ({ id: b.id, name: b.name }))} onAdd={ids => upd(i, { branchIds: [...x.branchIds, ...ids] })} />}</div></F>
              {admin && <div className="flex items-start lg:pt-6"><Button type="button" variant="ghost" aria-label="Delete station" className="size-9 p-0" onClick={() => set(c => ({ ...c, stations: c.stations.filter((_, j) => j !== i) }))}><RiDeleteBinLine className="size-4" /></Button></div>}
            </div>))}</div>}
      </Section>
      {err && <p className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
      {admin && <div className="mt-4 flex justify-end gap-3">{v && <Button type="button" variant="secondary" onClick={() => { setV(null); setErr(""); }}>{document.documentElement.classList.contains("bo") ? "Discard" : "Cancel"}</Button>}<Button type="button" disabled={!v || busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</Button></div>}
    </>);
}
