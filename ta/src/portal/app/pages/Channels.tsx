// Sales channels (Menu → Sales channels): each store's channels (POS, Call Center, Web Ordering for the brand, marketplaces),
// grouped by brand, as Tremor Dashboard cards and tables; a channel opens its menu. Create, rename or delete a channel in
// a dialog, saved as the old page did (settings "sales_channels", only the entries changed).
import { Info } from "../ui/Info";
import { useBrandStore } from "../ui/BrandStore";
import { useState } from "react";
import { useNavigate } from "react-router";
import { RiAddLine, RiArrowRightSLine } from "@remixicon/react";
import { put, putListEntries, remove, type Row } from "@/lib/db";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { catAt, model, OTYPES, SC_ALLOWED, SC_KINDS, scCode, useChannelData, type Ch, type M, type S } from "../channels-lib";
import { Err } from "../ui/Sections";

const live = (r: Row) => !r.deleted;
const typeNames = (c: Ch) => [...new Set((c.types || []).map(t => (t === "fast" ? "dinein" : t)))].map(t => (OTYPES.find(x => x[0] === t) || [t, t])[1]).join(", ");
const kindName = (k: string) => (SC_KINDS.find(x => x[0] === k) || SC_KINDS[3])[1];

export default function Channels() {
  const BS = useBrandStore();
  const s = useChannelData(), nav = useNavigate(), [dlg, setDlg] = useState<string | null>(null);
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const M = model(s), stores = s.branches.filter(b => live(b) && b.active !== false && (BS.store ? b.id === BS.store : !BS.brand || b.brandId === BS.brand)), brands = s.brands.filter(b => live(b) && (!BS.brand || b.id === BS.brand));
  const groups: [string, Row[]][] = [...brands.map(bd => [String(bd.name), stores.filter(b => b.brandId === bd.id)] as [string, Row[]]),
    ...(stores.some(b => !brands.some(x => x.id === b.brandId)) ? [["Other stores", stores.filter(b => !brands.some(x => x.id === b.brandId))] as [string, Row[]]] : [])].filter(g => g[1].length);
  const open = (b: string, code: string) => { void nav(`/channels/${b}/${code}`); };
  return (
    <>
      <h1 className="flex items-center gap-1.5 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Sales channels<Info text={"Where each store sells. Open a channel to set its menu: which items show, for which order types, at what price, and what's sold out."} /></h1>
      <div className="mt-4 flex flex-wrap gap-2">{BS.filter}</div>
      {!groups.length ? <p className="mt-8 text-sm text-gray-500">No active stores.</p> : <div className="mt-8 space-y-10">{groups.map(([brand, bs]) => (
        <section key={brand}>
          <h2 className="font-semibold text-gray-900 dark:text-gray-50">{brand}</h2>
          <div className="mt-4 grid grid-cols-1 gap-6">{bs.map(b => { const cs = M.scFor(b.id); return (
            <Card key={b.id} className="p-0">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div><p className="font-medium text-gray-900 dark:text-gray-50">{b.name}</p><p className="text-xs text-gray-500">{cs.length} channel{cs.length === 1 ? "" : "s"}</p></div>
                <Button variant="secondary" className="gap-1.5" onClick={() => setDlg(b.id)}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />Add channel</Button>
              </div>
              <TableRoot className="border-t border-gray-200 dark:border-gray-800"><Table>
                <TableHead><TableRow><TableHeaderCell className="pl-4">Channel</TableHeaderCell><TableHeaderCell>Type</TableHeaderCell><TableHeaderCell>Order types</TableHeaderCell><TableHeaderCell className="text-right">Categories</TableHeaderCell><TableHeaderCell /></TableRow></TableHead>
                <TableBody>{cs.map(c => (
                  <TableRow key={c.id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => open(b.id, scCode(c))} tabIndex={0} onKeyDown={e => { if (e.key === "Enter") open(b.id, scCode(c)); }}>
                    <TableCell className="pl-4 font-medium text-gray-900 dark:text-gray-50">{c.name}{c.kind === "online" && <Badge variant="neutral" className="ml-2">Whole brand</Badge>}</TableCell>
                    <TableCell>{kindName(c.kind)}</TableCell>
                    <TableCell>{typeNames(c) || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{M.chCats(scCode(c), b.id).filter(x => !x.reference || !String(x.reference).startsWith("sub:")).length}</TableCell>
                    <TableCell className="text-right"><RiArrowRightSLine className="ml-auto size-4 text-gray-400" aria-hidden="true" /></TableCell>
                  </TableRow>))}
                </TableBody>
              </Table></TableRoot>
            </Card>); })}</div>
        </section>))}</div>}
      {dlg && <ChannelDialog s={s} M={M} b={dlg} code="" onClose={() => setDlg(null)} onSaved={c => open(dlg, c)} />}
    </>
  );
}

/** create a channel for a store, or rename it, change its order types or delete it (only the entries changed are saved) */
export function ChannelDialog({ s, M, b, code, onClose, onSaved, onDeleted }: { s: S; M: M; b: string; code: string; onClose: () => void; onSaved: (code: string) => void; onDeleted?: () => void }) {
  const mine = M.scFor(b), cur = code ? mine.find(c => scCode(c) === code) : null;
  const avail = SC_KINDS.filter(([k]) => k === "integration" || !mine.some(c => c.kind === k));
  const [kind, setKind] = useState(cur?.kind || ""), [name, setName] = useState(cur?.name || "");
  const [types, setTypes] = useState<string[]>(cur ? [...new Set((cur.types || []).map(t => (t === "fast" ? "dinein" : t)))] : []), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const saveList = async (fn: (l: Ch[]) => Ch[]) => {
    const all = M.scFor(b, true).map(c => { const x = { ...c }; delete x.virtual; return x; }), was = new Map(all.map(c => [c.id, JSON.stringify(c)]));
    const changed = fn(all).filter(c => was.get(c.id) !== JSON.stringify(c)); if (!changed.length) return true;
    try { await putListEntries("sales_channels", changed, true); return true; } catch { setErr("Couldn't save. Only the owner or an admin can change sales channels."); return false; }
  };
  async function save() {
    setErr("");
    if (!kind) return setErr("Choose the type."); if (!name.trim()) return setErr("Enter a name."); if (!types.length) return setErr("Pick at least one order type.");
    if (types.some(t => !SC_ALLOWED[kind].includes(t))) return setErr("This channel can't sell one of these order types.");
    const newCode = code || (kind === "integration" ? "int_" + Date.now().toString(36) : kind), nm = name.trim();
    const rec: Ch = kind === "online" ? { id: "brand|" + M.brandOf(b) + "|online", kind, code: newCode, name: nm, brandId: M.brandOf(b), types } : { id: b + "|" + newCode, kind, code: newCode, name: nm, branchId: b, types, fastSet: true };
    setBusy(true);
    const ok = await saveList(l => code ? l.map(c => scCode(c) === code && !c.deleted ? { ...c, name: nm, types, fastSet: true } : c)
      : [...l.filter(c => !(c.deleted && c.kind === kind && kind !== "integration")), { ...rec, createdAt: new Date().toISOString() }]);
    // a new channel starts empty: no categories or items are added for it. Categories already made for the same kind of channel
    // (shared, or left from a channel deleted before) leave the menu of every store the new channel covers (Web Ordering: the brand's stores)
    if (ok && !code) { const stores = kind === "online" ? s.branches.filter(x => live(x) && x.brandId === M.brandOf(b)).map(x => x.id) : [b];
      for (const c of s.categories.filter(c => live(c) && c.channel === newCode)) { const here = stores.filter(st => catAt(c, st)); if (!here.length) continue;
        await put("categories", c.id, { inactiveBranchIds: [...(c.inactiveBranchIds || []), ...here.map(st => "x:" + st)] }).catch(() => {}); } }
    setBusy(false); if (ok) { onClose(); onSaved(newCode); }
  }
  // deleting is for good: the channel goes, with its menu at this store (Web Ordering: at the brand's stores). POS, Call Center and
  // Web Ordering keep a mark that they were deleted, so they don't come back by themselves until added again.
  async function del() {
    if (!cur || !confirm(`Delete ${cur.name} for good? Its menu goes with it (its categories and their item lists; the items stay in the catalog). This can't be undone.`)) return;
    setBusy(true); setErr("");
    try {
      const keep = cur.kind !== "integration", stores = cur.kind === "online" ? s.branches.filter(x => live(x) && x.brandId === M.brandOf(b)).map(x => x.id) : [b];
      const next = M.list.filter(c => c.id !== cur.id && !(c.deleted && c.kind === "integration"))
        .concat(keep ? [{ id: cur.id, kind: cur.kind, code: scCode(cur), name: cur.name, ...(cur.kind === "online" ? { brandId: cur.brandId } : { branchId: cur.branchId }), deleted: true }] : []);
      await put("settings", "sales_channels", { list: next });
      for (const c of s.categories.filter(x => x.channel === code)) {
        const ia: string[] = c.inactiveBranchIds || [], only = ia.filter(k => String(k).startsWith("only:")).map(k => String(k).slice(5));
        if (cur.kind === "integration" || (only.length && only.every(st => stores.includes(st)))) { await remove("categories", c.id); continue; }   // only this channel's menu: removed
        const here = stores.filter(st => !ia.includes("x:" + st)); if (here.length) await put("categories", c.id, { inactiveBranchIds: [...ia, ...here.map(st => "x:" + st)] });   // shared with other stores: left there only
      }
      onClose(); onDeleted?.();
    } catch { setErr("Couldn't delete it. Only the owner or an admin can change sales channels."); }
    setBusy(false);
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader>
            <DialogTitle>{cur ? "Channel settings" : "Add sales channel"}</DialogTitle>
            <DialogDescription className="mt-1 text-sm">{cur ? `${cur.name} at ${s.branches.find(x => x.id === b)?.name || "this store"}.` : "POS and Call Center exist once per store, Web Ordering once per brand. Add as many marketplaces (delivery apps) as you need."}</DialogDescription>
          </DialogHeader>
          <div className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col space-y-2"><Label htmlFor="ch-kind" className="font-medium">Type</Label>
              <Select value={kind} onValueChange={v => { setKind(v); setTypes([]); if (!name) setName(v === "integration" ? "" : kindName(v)); }} disabled={!!cur}>
                <SelectTrigger id="ch-kind"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>{(cur ? SC_KINDS.filter(k => k[0] === cur.kind) : avail).map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="flex flex-col space-y-2"><Label htmlFor="ch-name" className="font-medium">Name</Label><Input id="ch-name" value={name} placeholder="e.g. Toters" onChange={e => setName(e.target.value)} /></div>
            <div className="flex flex-col space-y-2"><span className="text-sm font-medium text-gray-900 dark:text-gray-50">Order types</span>
              {!kind ? <p className="text-sm text-gray-500">Choose the type first.</p> : <div className="flex flex-wrap gap-4">{OTYPES.filter(([t]) => SC_ALLOWED[kind].includes(t)).map(([t, tl]) => (
                <Label key={t} className="flex items-center gap-2"><Checkbox checked={types.includes(t)} onCheckedChange={c => setTypes(o => c === true ? [...o, t] : o.filter(x => x !== t))} />{tl}</Label>))}</div>}</div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{cur && <Button type="button" variant="destructive" disabled={busy} onClick={() => { void del(); }}>Delete</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
