"use no memo"; // the POS code relies on checks the React Compiler would skip (it treats x! as never null), so it runs without the compiler
// Customer Details: laid out like the Call Center — an Order box (source) and a Customer box (phone, name, what we know, past orders, delivery address).
import { RiAddLine, RiArrowDownSLine, RiArrowLeftLine, RiDeleteBinLine, RiFileListLine } from "@remixicon/react";
import { Button } from "@/components/tremor/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/tremor/Popover";
import { cx } from "@/components/tremor/utils";
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { SelectNative } from "@/components/tremor/SelectNative";
import { Input as FInput } from "@/components/tremor/Input";
import { F } from "@/skwyd/ui/kit";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { addrJoin, addrParts, custMissing, money, normPhone, phoneVariants, posSources, type Addr, type Cust, type OType } from "../lib/pos";
import { useStore } from "../lib/store";
import { chName, srcName } from "@/lib/channel";
import { notify } from "./notify";
import { Sheet } from "./Pickers";
import { Main, Panel } from "./Touch";
import { DialPick } from "@/lib/flags";
import { WORLD } from "@/lib/world";
import { phoneCheck, phoneOk } from "@/lib/phone";

const Field = ({ label, value, onChange, tel }: { label: string; value: string; onChange: (v: string) => void; tel?: boolean }) => {
  // the delivery address lines: the label inside the box like the other fields; " *" = required (a red star, a red border while empty)
  const req = label.endsWith(" *"), l = req ? label.slice(0, -2) : label;
  return <F l={l} req={req}><FInput value={value} onChange={e => onChange(e.target.value)} type={tel ? "tel" : "text"} inputClassName="h-12 text-base" /></F>; };
const H = ({ children }: { children: ReactNode }) => <h3 className="text-base font-semibold text-gray-900 dark:text-gray-50">{children}</h3>;

const fmtD = (t: string) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; };
// country codes for the phone (Lebanon first); the phone is saved with its code, e.g. +96171123456
const CC: [string, string][] = [["+961", "Lebanon"], ["+971", "UAE"], ["+966", "Saudi Arabia"], ["+965", "Kuwait"], ["+974", "Qatar"], ["+973", "Bahrain"], ["+968", "Oman"], ["+962", "Jordan"], ["+20", "Egypt"], ["+963", "Syria"], ["+964", "Iraq"], ["+90", "Türkiye"], ["+33", "France"], ["+44", "UK"], ["+49", "Germany"], ["+1", "US / Canada"], ["+61", "Australia"]];
export const splitPhone = (p: string) => { const v = String(p || "").replace(/\s/g, ""); const k = [...new Set([...CC.map(c => c[0]), ...WORLD.map(r => r[1]).filter(Boolean)])].sort((a, b) => b.length - a.length).find(c => v.startsWith(c)); return k ? { cc: k, n: v.slice(k.length) } : { cc: "+961", n: v.replace(/^\+/, "") }; };
// the phone: the country code (with the country name) and the number in two boxes, labels inside (also used by the Call Center)
export function PhoneField({ value, onChange, disabled, autoFocus }: { value: string; onChange: (v: string) => void; disabled?: boolean; autoFocus?: boolean }) {
  const [cc, setCc] = useState(splitPhone(value).cc), n = splitPhone(value).n;
  const local = (v: string) => { const d = v.replace(/[^\d+]/g, ""); if (d.startsWith("+")) return onChange(d); onChange(d ? cc + d.replace(/^0+/, "") : ""); };
  return (
    <div className="flex gap-2">
      <div className="w-52 shrink-0"><F l="Country code"><DialPick top={CC} disabled={disabled} className="h-12 text-base" value={cc} onChange={k => { setCc(k); if (n) onChange(k + n.replace(/^0+/, "")); }} /></F></div>
      <div className="min-w-0 flex-1"><F l="Customer Phone" req><FInput id="cust-phone" type="tel" inputMode="tel" disabled={disabled} autoFocus={autoFocus} value={n} onChange={e => local(e.target.value)} aria-invalid={!!n && !phoneOk(value) ? true : undefined} inputClassName="h-12 text-base" hasError={!!n && !phoneOk(value) ? true : undefined} /></F></div></div>);
}

// Orders History: every past order of the customer, grouped by status, in tiles (the cart header's font sizes):
// order type with the date and time, the sales channel with the order source, the reference (number) with the check, then the status and the total
const HS: Record<string, [string, string]> = { active: ["Active", "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400"], pending: ["Pending", "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"],
  review: ["Waiting", "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"], closed: ["Done", "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"],
  returned: ["Returned", "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"], refund: ["Returned", "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"],
  declined: ["Declined", "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"], void: ["Void", "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"],
  merged: ["Merged", "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"], draft: ["Draft", "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"] };
// only finished orders, in this order: Done, Void, Returned, Declined (active, pending, merged and drafts are left out)
const HG: [string, string[]][] = [["Done", ["closed"]], ["Void", ["void"]], ["Returned", ["returned", "refund"]], ["Declined", ["declined"]]];
export const histOf = (l: any[]) => l.filter(o => HG.some(g => g[1].includes(o.status)));
export function HistoryGrid({ list, money, onPick, on, top }: { list: any[]; money: (n: number) => string; onPick?: (o: any) => void; on?: string; top?: (o: any) => [string, string] }) {   // top: the store and the brand (the Call Center): a column with the brand large and the store under it
  const groups: [string, any[]][] = HG.map(([g, sts]) => [g, list.filter(o => sts.includes(o.status))]);
  return <div className="space-y-5">{groups.filter(g => g[1].length).map(([g, l]) => <section key={g}>
    <h3 className="mb-2 text-base font-semibold text-gray-900 dark:text-gray-50">{g} <span className="font-normal text-gray-500">({l.length})</span></h3>
    <div className="grid grid-cols-2 gap-3">{l.map(o => { const st = HS[o.status] || [o.status, "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"], bad = ["void", "declined", "merged"].includes(o.status), d = new Date(o.created_at || o.createdAt), tp = o.type === "delivery" ? "Delivery" : o.type === "pickup" ? "Pickup" : o.type === "dinein" ? "In Store" : o.type;
      return <Card asChild key={o.id} className={cx("block p-4 active:bg-gray-50 dark:active:bg-gray-900", on === o.id ? "border-blue-500" : "border-gray-200 dark:border-gray-800")}><button type="button" disabled={!onPick} onClick={() => onPick?.(o)}>
        <span className={cx("grid items-start gap-x-4", top ? "grid-cols-[minmax(0,1fr)_auto_auto_auto]" : "grid-cols-[minmax(0,1fr)_auto_auto]")}>
          <span className="min-w-0"><span className="block truncate font-semibold text-gray-900 dark:text-gray-50">{tp}</span>
            <span className="block truncate text-xs text-gray-500">{d.toLocaleDateString("en-GB").replace(/\//g, "-")} · {d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span></span>
          {/* the brand (large) with the store under it */}
          {top ? <span className="min-w-0 max-w-40 text-right"><span className="block truncate font-semibold text-gray-900 dark:text-gray-50">{top(o)[1] || "—"}</span><span className="block truncate text-xs text-gray-500">{top(o)[0] || "-"}</span></span> : null}
          <span className="text-right"><span className="block font-semibold text-gray-900 dark:text-gray-50">{chName(o)}</span><span className="block text-xs text-gray-500">{srcName(o) || "-"}</span></span>
          <span className="text-right"><span className="block whitespace-nowrap font-semibold text-gray-900 dark:text-gray-50">{o.ref || "—"} <span className="text-[1.1em] font-bold text-gray-700 dark:text-gray-300">({o.status === "declined" || !o.no ? "-" : o.no})</span></span>
            <span className="block whitespace-nowrap text-xs text-gray-500">Check {o.invoice_no || o.invoiceNo ? String(o.invoice_no || o.invoiceNo).padStart(6, "0") : "-"}</span></span>
        </span>
        <span className="mt-3 flex items-center justify-between gap-2"><span className={cx("rounded-md px-2 py-0.5 text-xs font-medium", st[1])}>{st[0]}</span>
          <span className={cx("text-base font-semibold tabular-nums", bad ? "text-gray-400 line-through" : "text-gray-900 dark:text-gray-50")}>{money(+o.total || 0)}</span></span>
      </button></Card>; })}</div></section>)}</div>;
}

export function CustomerDialog({ type, types, init, onDone, area, back, onReorder, goRef, undoRef, onType, view }: { type: OType; types: OType[]; init: Cust; onDone: (r: { type: OType; cust: Cust } | null) => void; area?: { cartW: string }; back?: string; onReorder?: (items: any[], src?: any) => void; goRef?: { current: (() => void) | null }; undoRef?: { current: (() => void) | null }; onType?: (t: OType) => void; view?: boolean }) {
  const { S, sb } = useStore();
  const [t, setT] = useState<OType>(type);   // In Store: just the customer's name and phone
  const [c, setC] = useState<Cust>(init), [saved, setSaved] = useState<string[]>([]), [who, setWho] = useState<null | { name: string; notes: string; black: boolean; isNew?: boolean; since?: string }>(null), [loy, setLoy] = useState<any>(null), [err, setErr] = useState("");
  const [hist, setHist] = useState(false), [pk, setPk] = useState("");   // Orders History open
  const [newAddr, setNewAddr] = useState(false), [custId, setCustId] = useState(""), [raw, setRaw] = useState<any[]>([]), [editIdx, setEditIdx] = useState(-1), [sureDel, setSureDel] = useState(-1), [addrOpen, setAddrOpen] = useState(false), [ins, setIns] = useState<null | { n: number; spent: number; last: string; fav: string[]; voids: number }>(null), [prev, setPrev] = useState<any[]>([]);
  const set = (k: keyof Cust, v: any) => { setC(o => ({ ...o, [k]: v })); setErr(""); };
  const setA = (k: keyof Addr, v: string) => setC(o => ({ ...o, addr: { ...o.addr, [k]: v } }));
  // a returning customer: their name, notes and saved addresses (the first one is picked if none is yet)
  useEffect(() => { setT(type); }, [type]);   // the cart dropdown changed the type while this window is open
  useEffect(() => { onType?.(t); }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const filled = useRef("");   // the name a found phone number filled in: it goes when the number changes
  const hadNum = useRef(!!String(c.phone || "").replace(/\D/g, ""));   // the number cleared: the name goes with it
  useEffect(() => { const has = !!String(c.phone || "").replace(/\D/g, "");
    if ((hadNum.current && !has) || (filled.current && c.name === filled.current)) { filled.current = ""; setC(o => ({ ...o, name: "" })); }
    hadNum.current = has; }, [c.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const ph = normPhone(c.phone); if (ph.length < 8 || !sb) { setWho(null); setSaved([]); setIns(null); setPrev([]); return; }
    let off = false; const tm = setTimeout(async () => {
      const { data } = await sb.from("customers").select("id,name,phone,addresses,blacklisted,notes,tags,created_at").in("phone", phoneVariants(ph)).limit(1); if (off) return; setLoy(null);
      setEditIdx(-1); setIns(null); setPrev([]);
      const d = data?.[0]; if (!d) { setWho({ name: "", notes: "", black: false, isNew: true }); setSaved([]); setNewAddr(true); return; }
      const all = (d.addresses || []).filter((a: any) => a?.address); setCustId(d.id); setRaw(all);
      const sv = all.map((a: any) => a.address) as string[];
      setWho({ name: d.name || "", notes: d.notes || "", black: !!d.blacklisted, since: d.created_at || "" }); setSaved(sv); setNewAddr(true); setEditIdx(sv.length && !addrJoin(c.addr) ? 0 : -1);   // the first saved address shows in the fields
      sb.rpc("skwyd_loyalty_info", { p_customer: d.id }).then(({ data: l }: any) => { if (!off) setLoy(l || null); });   // loyalty status and points
      // insights: their orders (done ones count), what they spend and order most
      const { data: os } = await sb.from("orders").select("id,ref,no,invoice_no,channel,source,total,status,created_at,items,type").in("phone", phoneVariants(ph)).order("created_at", { ascending: false }).limit(200); if (off) return;
      const done = (os || []).filter((o: any) => o.status === "closed"), cnt: Record<string, number> = {};
      done.forEach((o: any) => (o.items || []).forEach((i: any) => { cnt[i.name] = (cnt[i.name] || 0) + (+i.qty || 1); }));
      setIns({ n: done.length, spent: done.reduce((a: number, o: any) => a + (+o.total || 0), 0), last: (os || [])[0]?.created_at || "", fav: Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k), voids: (os || []).filter((o: any) => ["void", "declined"].includes(o.status)).length }); setPrev(os || []);   // every past order, any type or status
      filled.current = d.name || ""; setC(o => ({ ...o, name: d.name || o.name,   // a saved customer: their saved name replaces what was typed
        addr: addrJoin(o.addr) || !sv.length ? o.addr : addrParts(sv[0]) }));
    }, 400); return () => { off = true; clearTimeout(tm); }; }, [c.phone, sb]);
  // the customer's saved addresses changed (edit / delete): saved on the customer at once
  const saveAddrs = async (list: any[], msg: string) => { if (!sb || !custId) return; const { error } = await sb.from("customers").update({ addresses: list }).eq("id", custId);
    if (error) return notify("Couldn't save the address: " + error.message); setRaw(list); setSaved(list.map(a => a.address)); void msg; };
  const src = posSources(S), del = t === "delivery";
  const go = () => { const m = t === "dinein" ? (c.phone ? phoneCheck(normPhone(c.phone) || c.phone) : "") : custMissing(t, c, src.length > 0); if (m) return setErr(m);
    if (editIdx >= 0 && addrJoin(c.addr) !== saved[editIdx]) void saveAddrs(raw.map((r, j) => (j === editIdx ? { ...r, address: addrJoin(c.addr) } : r)), "Address saved");
    onDone({ type: t, cust: { ...c, phone: normPhone(c.phone) || c.phone } }); };
  if (goRef) goRef.current = go;   // Reorder in the cart saves like Save
  // the bin in the cart while a past order shows: Pickup / Delivery goes back to what it was before the tap
  const tBefore = useRef<OType | null>(null);
  if (undoRef) undoRef.current = () => { if (tBefore.current) setT(tBefore.current); tBefore.current = null; };
  // Save stays greyed until the required fields are filled
  const need = t === "dinein" ? !(phoneOk(normPhone(c.phone) || c.phone) && c.name.trim()) : !!custMissing(t, c, src.length > 0);
  const addrVal = newAddr ? "_new" : String(saved.findIndex(a => addrJoin(addrParts(a)) === addrJoin(c.addr)));
  const pickPast = (o: any) => { if (tBefore.current === null) tBefore.current = t; { const k = (o.type === "pickup" ? "takeaway" : o.type) as OType; if (types.includes(k)) setT(k); } onReorder?.(o.items || [], o); setPk(o.id); };   // Orders History stays open; Back returns to Customer Details
  const histGrid = <HistoryGrid list={prev} money={n => money(S, n)} onPick={onReorder ? pickPast : undefined} on={pk} />;
  const body = (
    <>
      {/* Orders History: every past order in tiles, full screen over the menu (the cart stays in view), with Back */}
      {hist ? (area ? <Panel area={area} cartOpen back="Back" title="Orders History" onClose={() => setHist(false)}>{histGrid}</Panel>
        : <div className="fixed inset-0 z-50 flex flex-col bg-gray-50 dark:bg-gray-950"><header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-gray-950"><Button variant="secondary" className="h-12 rounded-md px-5" onClick={() => setHist(false)}><RiArrowLeftLine className="size-5" aria-hidden="true" />Back</Button><p className="text-2xl font-semibold text-gray-900 dark:text-gray-50">Orders History</p></header><div className="flex-1 overflow-y-auto p-4">{histGrid}</div></div>) : null}
      {err && area ? <Callout className="mb-4" title={err} variant="error" /> : null}
      <div className="grid grid-cols-2 gap-4">
        {/* the order and who it is for: source, the customer's phone and name, the delivery address */}
        <Card className="space-y-3 p-4">
          <H>Customer</H>
          <PhoneField value={c.phone} onChange={v => set("phone", v)} />
          <F l="Customer Name" req><FInput value={c.name} onChange={e => set("name", e.target.value)} inputClassName="h-12 text-base" /></F>
          {src.length > 0 && t !== "dinein" && <F l="Order Source" req><SelectNative className="h-12 text-base" value={c.source || ""} onChange={e => set("source", e.target.value)}><option value="">Choose…</option>{src.map(x => <option key={x} value={x}>{x}</option>)}</SelectNative></F>}
        </Card>
        {/* what we know about the customer: their card and previous orders */}
        <Card className="space-y-3 p-4">
          <H>Insights</H>
          {!who ? <p className="text-sm text-gray-500">Type the customer's phone to see their orders and details.</p> : null}
          {who ? <div className={cx("rounded-lg p-4", who.black ? "bg-red-50 dark:bg-red-500/10" : who.isNew ? "bg-gray-50 dark:bg-gray-900" : "bg-blue-50 dark:bg-blue-500/10")}>
            <div className="flex items-center gap-3"><span className={cx("flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-white", who.black ? "bg-red-600" : "bg-blue-600")}>{((c.name || who.name || "?").trim()[0] || "?").toUpperCase()}</span>
              <div className="min-w-0"><p className="truncate text-lg font-semibold text-gray-900 dark:text-gray-50">{who.isNew ? "New customer" : c.name || who.name || "Customer"}</p>
                <p className={cx("text-sm", who.black ? "font-semibold text-red-700 dark:text-red-400" : "text-gray-600 dark:text-gray-400")}>{who.isNew ? "New customer · enter their name" + (del ? " and address" : "") : (who.black ? "Blacklisted · " : "") + (who.since ? "Customer since " + fmtD(who.since) : "Returning customer")}</p></div></div>
            {who.notes ? <p className="mt-3 rounded-md bg-white/70 px-3 py-2 text-sm text-gray-800 dark:bg-gray-950/50 dark:text-gray-200">{who.notes}</p> : null}
            {ins && !who.isNew ? <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[["Orders", String(ins.n)], ["Spent", money(S, ins.spent)], ["Average", ins.n ? money(S, ins.spent / ins.n) : "—"]].map(([l, v]) => <div key={l} className="rounded-md bg-white/70 py-2.5 dark:bg-gray-950/50"><p className="text-lg font-semibold tabular-nums text-gray-900 dark:text-gray-50">{v}</p><p className="text-sm text-gray-500">{l}</p></div>)}</div> : null}
            {!who.isNew ? <div className="mt-3 flex items-center justify-between gap-3 rounded-md bg-white/70 px-3 py-2.5 text-sm dark:bg-gray-950/50"><span className="text-gray-600 dark:text-gray-400">Loyalty</span><span className="text-right font-semibold text-gray-900 dark:text-gray-50">{(!loy || !loy.found ? "—" : !loy.on ? "Off" : "Active · " + (+loy.points || 0) + (loy.method === "punches" ? " punches" : " points") + (+loy.pending > 0 ? " (+" + (+loy.pending) + " pending)" : "") + ((loy.rewards || []).length ? " · " + loy.rewards.length + ((loy.rewards || []).length === 1 ? " reward" : " rewards") : ""))}</span></div> : null}
          </div> : null}
          {/* every past order of this customer: a button opens Orders History (tiles); a tap shows the order in the cart */}
          {histOf(prev).length > 0 && who && !who.isNew ? <Button variant="secondary" className="h-12 w-full justify-between rounded-md px-4 text-base" onClick={() => setHist(true)}><span className="flex items-center gap-2"><RiFileListLine className="size-5" aria-hidden="true" />Orders History</span><span className="text-gray-500">{histOf(prev).length}</span></Button> : null}
        </Card>
        {del ? <Card className="col-span-2 space-y-3 p-4">
          <H>Delivery Address<span className="text-red-600"> *</span></H>
            {saved.length ? <Popover open={addrOpen} onOpenChange={setAddrOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="secondary" className="min-h-14 w-full justify-start gap-3 px-4 py-2 text-left font-normal">
                {newAddr && editIdx < 0 ? <span className="flex flex-1 items-center gap-2 text-base font-medium text-blue-600 dark:text-blue-500"><RiAddLine className="size-5" aria-hidden="true" />New address</span>
                  : (() => { const i = editIdx >= 0 ? editIdx : +addrVal, p = addrParts(saved[i] || ""); return <span className="min-w-0 flex-1"><span className="block text-base font-semibold text-gray-900 dark:text-gray-50">{p.label || "Address " + (i + 1)}</span><span className="block truncate text-sm text-gray-500">{addrJoin({ ...p, label: "" } as Addr)}</span></span>; })()}
                <RiArrowDownSLine className="size-5 shrink-0 text-gray-500" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} className="w-[var(--radix-popover-trigger-width)] space-y-1.5 p-2">
              {saved.map((a, i) => { const p = addrParts(a), on = editIdx === i || (!newAddr && addrVal === String(i));
                return <div key={i} className={cx("flex items-center gap-1.5 rounded-md p-1", on ? "bg-blue-50 dark:bg-blue-500/10" : "")}>
                  <Button type="button" variant="ghost" className="h-auto min-w-0 flex-1 flex-col items-start rounded-lg px-2 py-1 text-left font-normal" onClick={() => { setNewAddr(true); setEditIdx(i); set("addr", addrParts(saved[i])); setAddrOpen(false); }}>
                    <span className="block text-base font-semibold text-gray-900 dark:text-gray-50">{p.label || "Address " + (i + 1)}</span>
                    <span className="block w-full truncate text-sm text-gray-500">{addrJoin({ ...p, label: "" } as Addr)}</span></Button>
                  <Button variant="secondary" aria-label={sureDel === i ? "Tap again to delete this address" : "Delete address"} className={cx("h-12 rounded-md text-red-600 dark:text-red-500", sureDel === i ? "px-4 text-base font-semibold" : "w-12 p-0")}
                    onClick={() => { if (sureDel === i) { setSureDel(-1); void saveAddrs(raw.filter((_, j) => j !== i), "Address deleted"); } else { setSureDel(i); setTimeout(() => setSureDel(-1), 3000); } }}>{sureDel === i ? "Delete?" : <RiDeleteBinLine className="size-5" aria-hidden="true" />}</Button>
                </div>; })}
              <Button type="button" variant="ghost" onClick={() => { setNewAddr(true); setEditIdx(-1); set("addr", {}); setAddrOpen(false); }} className="h-12 w-full justify-start gap-2 px-3 text-base text-blue-600 hover:bg-blue-50 dark:text-blue-500 hover:dark:bg-blue-500/10"><RiAddLine className="size-5" aria-hidden="true" />New address</Button>
            </PopoverContent>
          </Popover> : null}
            {newAddr || !saved.length ? <div className="grid grid-cols-3 gap-2.5">{/* three across: two rows, so the window fits without scrolling */}
            <Field label="Address type" value={c.addr.label || ""} onChange={v => setA("label", v)} />
            <Field label="Area / street *" value={c.addr.street || ""} onChange={v => setA("street", v)} />
            <Field label="Building name / no. *" value={c.addr.building || ""} onChange={v => setA("building", v)} />
            <Field label="Floor / Apartment *" value={c.addr.floor || ""} onChange={v => setA("floor", v)} />
            <Field label="Door / name on intercom" value={c.addr.door || ""} onChange={v => setA("door", v)} />
            <Field label="Instructions" value={c.addr.extra || ""} onChange={v => setA("extra", v)} />
          </div> : null}
        </Card> : null}
      </div>
    </>);
  // on the register it opens in the menu's place like Discount (the cart stays on the left)
  return area
    ? <Panel area={area} cartOpen={!!goRef} back={back} title="Customer Details" onClose={() => onDone(null)} action={view ? undefined : <Main disabled={need} onClick={go}>Save</Main>}>{view ? <div className="[&_input]:pointer-events-none [&_input]:opacity-60 [&_select]:pointer-events-none [&_select]:opacity-60 [&_[aria-haspopup]]:pointer-events-none">{body}</div> : body}</Panel>
    : <Sheet title="Customer Details" width={1000} onClose={() => onDone(null)} footer={<>
      <span className="flex-1 text-sm text-red-600 dark:text-red-500">{err}</span>
      <Button variant="secondary" className="h-11 min-w-28" onClick={() => onDone(null)}>Cancel</Button><Button className="h-11 min-w-36" onClick={go}>Continue</Button></>}>{body}</Sheet>;
}
