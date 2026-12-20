"use no memo";
// Home → Items Availability (as Foodics): turn items and modifier options off at this store when they run out, and on again.
// Saved on the server (rpc skwyd_pos_stock, checked against the signed-in cashier's PIN); every register of the store sees it.
import { RiSearchLine } from "@remixicon/react";
import { useState } from "react";
import { Input } from "@/components/tremor/Input";
import { Switch } from "@/components/tremor/Switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/tremor/Tabs";
import { useStore } from "../lib/store-lib";
import type { Row } from "../lib/db";
import { kidsOf, menu, type Ctx } from "../lib/pos";
import { Panel } from "./Touch";

type Item = { table: "products" | "modifier_options"; id: string; name: string; group: string; out: boolean };

export function Availability({ x, area, onClose, say }: { x: Ctx; area: { cartW: string }; onClose: () => void; say: (m: string) => void }) {
  const { S, sb, cashier, reload, online } = useStore(), b = x.device.branchId, live: Ctx = { ...x, S };
  const [tab, setTab] = useState<"items" | "mods">("items"), [q, setQ] = useState(""), [busy, setBusy] = useState<Record<string, boolean>>({}), [mine, setMine] = useState<Record<string, boolean>>({});
  const outOf = (r: Row) => (r.outOfStockBranchIds || []).includes(b);
  // the menu's items: an item with sizes shows each size (the stock is kept on each one)
  const m = menu(live), items: Item[] = [];
  m.search("").forEach(p => { const k = kidsOf(live, p);
    if (k.length) k.forEach(y => items.push({ table: "products", id: y.p.id, name: p.name + " · " + y.name, group: "", out: outOf(y.p) }));
    else items.push({ table: "products", id: p.id, name: p.name, group: "", out: outOf(p) }); });
  const gName: Record<string, string> = {}; S.modifiers.forEach(g => { if (!g.deleted) gName[g.id] = g.name; });
  const mods: Item[] = S.modifier_options.filter(o => !o.deleted && o.active !== false && gName[o.modifierId] && !(o.inactiveBranchIds || []).includes(b))
    .map(o => ({ table: "modifier_options" as const, id: o.id, name: o.name, group: gName[o.modifierId], out: outOf(o) }))
    .sort((a, z) => a.group.localeCompare(z.group) || a.name.localeCompare(z.name));
  const s = q.trim().toLowerCase(), list = (tab === "items" ? items : mods).filter(i => !s || (i.name + " " + i.group).toLowerCase().includes(s));
  const isOut = (i: Item) => mine[i.id] ?? i.out;

  const flip = async (i: Item, on: boolean) => {
    if (!sb || !online) return say("Connect to the internet to change availability");
    if (!cashier) return say("Sign in to change availability");
    setBusy(v => ({ ...v, [i.id]: true })); setMine(v => ({ ...v, [i.id]: !on }));
    try {
      const { data, error } = await sb.rpc("skwyd_pos_stock", { p_user: cashier.id, p_pin_hash: cashier.pinHash, p_table: i.table, p_id: i.id, p_out: !on });
      if (error || data?.error) throw new Error(data?.error || error?.message);
      say(i.name + (on ? " is available" : " is out of stock")); reload();
    } catch { setMine(v => { const n = { ...v }; delete n[i.id]; return n; }); say("Couldn't change " + i.name + ". Try again."); }
    setBusy(v => { const n = { ...v }; delete n[i.id]; return n; });
  };

  let last = "";
  return (
    <Panel area={area} title="Items Availability" onClose={onClose} className="flex flex-col gap-3 overflow-hidden">
      <div className="relative">
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder={tab === "items" ? "Search items" : "Search modifiers"} aria-label="Search"
          inputClassName="h-[52px] border-0 bg-white pe-12 text-base shadow-xs dark:bg-gray-900" />
        <RiSearchLine className="pointer-events-none absolute end-4 top-1/2 size-6 -translate-y-1/2 text-blue-600 dark:text-blue-500" aria-hidden="true" />
      </div>
      <Tabs value={tab} onValueChange={v => setTab(v as "items" | "mods")}>
        <TabsList variant="solid" className="grid w-full grid-cols-2 [&>button]:h-11 [&>button]:text-base">
          <TabsTrigger value="items">Items ({items.filter(isOut).length} out)</TabsTrigger>
          <TabsTrigger value="mods">Modifiers ({mods.filter(isOut).length} out)</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-white shadow-xs dark:bg-gray-950">
        {!list.length ? <p className="py-10 text-center text-gray-500 dark:text-gray-400">{s ? "Nothing matches." : tab === "items" ? "No items on this store's menu." : "No modifiers."}</p> :
          <ul className="divide-y divide-gray-200 dark:divide-gray-800">{list.map(i => { const head = tab === "mods" && i.group !== last ? (last = i.group) : "", out = isOut(i);
            return <li key={i.id}>
              {head ? <p className="bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-500 dark:bg-gray-900 dark:text-gray-400">{head}</p> : null}
              <label className="flex h-14 cursor-pointer items-center gap-3 px-4">
                <span className="min-w-0 flex-1 truncate text-base text-gray-900 dark:text-gray-50">{i.name}</span>
                {out ? <span className="shrink-0 text-sm font-semibold text-red-600 dark:text-red-500">Out of stock</span> : null}
                <Switch checked={!out} disabled={!!busy[i.id]} onCheckedChange={v => void flip(i, v)} aria-label={i.name + " available"} />
              </label></li>; })}</ul>}
      </div>
    </Panel>);
}
