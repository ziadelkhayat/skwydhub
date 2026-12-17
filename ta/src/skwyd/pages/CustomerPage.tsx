import { RiAddLine, RiCloseLine, RiDeleteBinLine, RiPencilLine, RiWallet3Line } from "@remixicon/react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { FxPick } from "@/components/tremor/FxPick";
import { FxModal } from "../ui/FxModal";
import { openWin, isoNow } from "@/lib/util";
import { FieldCard, Kpis } from "../ui/Record";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// A customer's page, as in the current portal: insights (orders, spent, average, favourite item and store,
// first and last order, customer since), details, addresses (saved and from orders), tags, house account, and every order.
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useCol } from "@/lib/db";
import { useAuth } from "@/lib/auth-context";
import { sb } from "@/lib/supabase";
import { fmtDate, fmtDateTime, money } from "@/lib/util";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { F } from "../ui/kit";
import { askYes } from "../ui/confirm-lib";
import { PickMany } from "../ui/PickMany";
import { toast } from "../ui/toast-lib";
import { addrJoin, addrSplit, type Addr } from "./cc-addr";
import { CustomerDialog } from "./Customers";
import { Head, Info, None, Sec } from "./Details";
import { bizDateTxt, camel, chkNo, ORD_ST, ordRef, srcOf, tel, TYPE_LBL, useBizDate } from "./orders-lib";
import { StatusDot } from "@/pos/ui/StatusDot";
import { extraSt } from "@/pos/ui/status-lib";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { ltr, nm, t as tr } from "@/lib/i18n";

const ORDER_COLS = "id,ref,no,invoice_no,return_no,created_at,done_at,closed_at,branch_id,channel,type,table_no,source,payment,status,total,discount,items,address";
const top = (m: Record<string, number>) => { let best = "", n = 0; for (const [k, v] of Object.entries(m)) if (v > n) { best = k; n = v; } return best; };
const LY_WHAT: Record<string, string> = { earn: "Earned", reverse: "Taken back (void or return)", adjust: "Adjusted", redeem: "Spent on a reward", reward: "Reward" };
const num = (v: any) => v && typeof v === "object" ? +(v.amount ?? v.value ?? 0) || 0 : +v || 0;

export default function CustomerPage() {
  const id = useSearchParams()[0].get("id") || "", nav = useNavigate();   // an order opens in a new window
  const branches = useCol("branches") || [], products = useCol("products") || [], zones = useCol("zones") || [], sets = useCol("settings") || [], bizDate = useBizDate();
  const [aed, setAed] = useState<{ ix: number | null; v: string; zoneId?: string } | null>(null);
  const [c, setC] = useState<any>(undefined), [orders, setOrders] = useState<any[]>([]), [ha, setHa] = useState<any[]>([]), [tick, setTick] = useState(0);
  // loyalty: the points (or punches) the customer has and those still waiting to become usable; owners, admins and managers can adjust them
  const { staff } = useAuth(), canAdj = !staff?.role || ["owner", "admin", "manager"].includes(staff.role);
  const [loy, setLoy] = useState<any>(null), [adj, setAdj] = useState(false), [lh, setLh] = useState<any[]>([]), [edit, setEdit] = useState(false), [tagDlg, setTagDlg] = useState(false);
  useEffect(() => { let off = false; void sb.rpc("skwyd_loyalty_info", { p_customer: id }).then(({ data }: any) => { if (!off) setLoy(data?.found ? data : null); });
    // the points history, newest first: earned on orders, taken back on voids and returns, adjusted by hand
    void sb.from("loyalty_ledger").select("id,kind,points,note,by_name,order_id,created_at,available_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(200).then(({ data }) => { const now = Date.now(); if (!off) setLh((data || []).map(h => ({ ...h, later: !!h.available_at && +new Date(h.available_at) > now }))); });
    return () => { off = true; }; }, [id, tick, adj]);
  useEffect(() => { let off = false;
    void Promise.all([sb.from("customers").select("*").eq("id", id).maybeSingle(),
      sb.from("orders").select(ORDER_COLS).eq("customer_id", id).order("created_at", { ascending: false }).limit(500),
      sb.from("house_account_txns").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(500)])
      .then(([a, b, h]) => { if (off) return; if (a.error || b.error) toast(tr("Couldn't load the customer: ") + (a.error || b.error)!.message, "error"); setC(a.data || null); setOrders((b.data || []).map(camel)); setHa(h.error ? [] : h.data || []); });
    return () => { off = true; }; }, [id, tick]);
  const back = <Head back={tr("Customers")} backTo="/customers" title={c?.name || tr("Customer")} />;
  if (c === undefined) return <>{back}<None t={tr("Loading the customer…")} /></>;
  if (!c) return <>{back}<None t={tr("This customer wasn't found.")} /></>;

  const done = orders.filter(o => o.status === "closed"), spent = done.reduce((s, o) => s + (+o.total || 0), 0), disc = done.reduce((s, o) => s + num(o.discount), 0);
  const prod: Record<string, number> = {}, brs: Record<string, number> = {};
  done.forEach(o => { brs[o.branchId] = (brs[o.branchId] || 0) + 1; (o.items || []).forEach((i: any) => { if (!i.voided) prod[i.name || "—"] = (prod[i.name || "—"] || 0) + (+i.qty || 1); }); });
  const bName = (b?: string) => nm(branches.find(x => x.id === b)) || "—", first = orders[orders.length - 1], last = orders[0];
  const since = first?.createdAt && (!c.created_at || first.createdAt < c.created_at) ? first.createdAt : c.created_at;
  const haBal = +ha.reduce((s, t) => s + (t.kind === "payment" ? +t.amount : -t.amount), 0).toFixed(2);
  // addresses: the saved ones, then any address used on an order that isn't saved yet
  const addrs: any[] = c.addresses || [], key = (v: any) => String(v || "").trim().replace(/^\[.*?\]\s*/, "").toLowerCase().replace(/[:·,]/g, " ").replace(/\s+/g, " ").trim();
  const seen = new Set(addrs.map(a => key(a.address))), used: string[] = [];
  orders.forEach(o => { const v = String(o.address || "").trim(), k = key(v); if (v && !seen.has(k)) { seen.add(k); used.push(v); } });
  const upd = async (d: Record<string, any>, msg: string) => { const { error } = await sb.from("customers").update({ ...d, updated_at: isoNow() }).eq("id", c.id); if (error) { toast(tr("Couldn't save."), "error"); return false; } toast(tr(msg)); setTick(t => t + 1); return true; };
  const saveAddr = (v: string) => upd({ addresses: [...addrs, { address: v, createdAt: new Date().toISOString() }] }, "Address saved");
  const tagList: string[] = (((sets.find(x => x.id === "tags") as any)?.list || []) as any[]).filter(t => t.type === "customer" && !t.deleted).map(t => t.name), myTags: string[] = c.tags || [];

  const stats: [string, string][] = ([["Done Orders", String(done.length)], ["Total Spent", money(spent)], ["Average Order", money(done.length ? spent / done.length : 0)], ["Total Discounts", money(disc)],
    ["Favourite Item", top(prod) ? nm({ name: top(prod), nameAr: products.find(p => p.name === top(prod))?.nameAr }) : "—"], ["Favourite Store", top(brs) ? bName(top(brs)) : "—"], ["First Order", first ? fmtDate(first.createdAt) : "—"], ["Last Order", last ? fmtDate(last.createdAt) : "—"],
    ...(c.house_account || ha.length ? [["Account Balance", money(haBal)] as [string, string]] : [])] as [string, string][]).map(([l, v]) => [tr(l), v] as [string, string]);

  const bo = document.documentElement.classList.contains("bo");
  const delCust = async () => { if (await askYes(`Delete ${c.name || "this customer"}? Their past orders are kept.`, "Delete", true) && await upd({ deleted_at: new Date().toISOString() }, "Customer deleted")) { setEdit(false); void nav("/customers"); } };
  // Foodics customer page (back office): read-only; Enable House Account and the blue Edit Customer on the right of the name,
  // six figures three to a row, the customer's fields in a card, then Tags and Addresses
  const foodics = bo && <>
    <Head back="Customers" backTo="/customers" title={c.name || tel(c.phone)}>
      {c.blacklisted && <Badge variant="error">Blacklisted</Badge>}{c.deleted_at && <Badge variant="error">Deleted</Badge>}
      {c.deleted_at ? <Button type="button" variant="secondary" onClick={() => upd({ deleted_at: null }, "Customer restored")}>Restore</Button> : <>
        <Button type="button" variant="secondary" className="gap-2" onClick={async () => { if (await askYes(c.house_account ? `Disable the house account of ${c.name || "this customer"}?` : `Enable a house account for ${c.name || "this customer"}? They can then pay orders on account.`, c.house_account ? "Disable" : "Enable")) void upd({ house_account: !c.house_account }, c.house_account ? "House account disabled" : "House account enabled"); }}>
          <RiWallet3Line className="size-5" />{c.house_account ? "Disable House Account" : "Enable House Account"}</Button>
        <Button type="button" className="bg-[#004fb5]! hover:bg-[#003f91]!" onClick={() => setEdit(true)}>Edit Customer</Button></>}
    </Head>
    <Kpis className="sm:grid-cols-2 lg:grid-cols-3" items={[["Done Orders", <span key="d" className="text-[#1877f2]">{done.length}</span>], ["Total Spent", money(spent)], ["Total Discounts", money(disc)],
      ["Last Order", <span key="l" className="block truncate">{last ? fmtDateTime(last.createdAt) : "—"}</span>], ["Favourite Item", top(prod) || "—"], ["Favourite Store", top(brs) ? bName(top(brs)) : "—"]] as any} />
    <FieldCard rows={[["Name", c.name || "—"], ["Email", c.email || "—"], ["Phone", tel(c.phone) || "—"], ["Loyalty", c.loyalty ? "Enabled" : "Disabled"],
      ["House Accounts", c.house_account ? "Enabled" : "Disabled"], ["Blacklist", c.blacklisted ? "Yes" : "No"]]} />
    {edit && <CustomerDialog c={c} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); setTick(t => t + 1); }} onDelete={delCust} />}
  </>;

  return <>
    {bo ? foodics : <>
    {/* the customer opens on their edit fields (as an item does); figures, addresses, tags and orders follow on the same page */}
    <CustomerDialog key={c.id} c={c} onClose={() => {}} onSaved={() => setTick(t => t + 1)} inline={btns => <Head back={tr("Customers")} backTo="/customers" title={c.name || ltr(tel(c.phone))}>
      {c.blacklisted && <Badge variant="error">{tr("Blacklisted")}</Badge>}{c.deleted_at && <Badge variant="error">{tr("Deleted")}</Badge>}
      {c.deleted_at ? <Button type="button" variant="secondary" onClick={() => upd({ deleted_at: null }, "Customer restored")}>{tr("Restore")}</Button>
        : <Button type="button" variant="secondary" className="text-red-600 dark:text-red-500" onClick={delCust}>{tr("Delete")}</Button>}
      {btns}</Head>} />
    <div className="mt-6" />

    <Kpis items={stats as any} />
    <p className="-mt-4 mb-8 text-sm text-gray-500 dark:text-gray-400">{tr("Customer since ")}{since ? ltr(fmtDate(since)) : "—"}</p>

    <Info rows={[[tr("Loyalty"), tr(c.loyalty ? "Enabled" : "Disabled")], [tr("House Account"), tr(c.house_account ? "Enabled" : "Disabled")], [tr("Created"), fmtDate(c.created_at)]]} /></>}

    <Sec title={tr("Tags")} act={bo ? <Button type="button" variant="secondary" onClick={() => setTagDlg(true)}>{tr("Add Tags")}</Button> : <PickMany label={tr("Add tag")} opts={tagList.filter(t => !myTags.includes(t)).map(t => ({ id: t, name: t }))} onAdd={ids => upd({ tags: [...myTags, ...ids] }, ids.length > 1 ? "Tags added" : "Tag added")} />}>
      {!myTags.length ? <None t={tr(tagList.length ? "No tags." : "No tags. Customer tags are created in Manage → Tags.")} /> : <div className="flex flex-wrap gap-2">{myTags.map(t => <Badge key={t} className="gap-1.5">{t}
        <Button variant="ghost" type="button" aria-label={tr("Remove tag {x}", { x: t })} className="aspect-square p-1 text-gray-500 dark:text-gray-400 hover:text-red-600" onClick={() => upd({ tags: myTags.filter(x => x !== t) }, "Tag removed")}>×</Button></Badge>)}</div>}
    </Sec>
    {tagDlg && <TagsDialog all={tagList} cur={myTags} onClose={() => setTagDlg(false)} onSave={v => upd({ tags: v }, "Tags saved")} />}

    <Sec title={tr("Addresses")} act={<Button type="button" variant={bo ? "secondary" : "primary"} onClick={() => setAed({ ix: null, v: "" })} className="gap-1.5 px-2.5 py-1.5 in-[.bo]:px-4 in-[.bo]:py-2">{!bo && <RiAddLine className="size-4" />}{tr("Add Address")}</Button>}>
      {!addrs.length && !used.length ? <None t={tr("No addresses yet.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Address", "Delivery Zone", "Added", ""].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {addrs.map((a, i) => <TableRow key={"s" + i} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell className="whitespace-normal text-gray-900 dark:text-gray-50"><bdi>{a.address}</bdi></TableCell><TableCell>{nm(zones.find(z => z.id === a.zoneId)) || "—"}</TableCell><TableCell>{a.createdAt ? fmtDate(a.createdAt) : "—"}</TableCell>
          <TableCell className="text-end whitespace-nowrap"><Button type="button" variant="ghost" aria-label={tr("Edit address")} onClick={() => setAed({ ix: i, v: a.address, zoneId: a.zoneId })} className="aspect-square p-1.5"><RiPencilLine className="size-4" /></Button>
            <Button type="button" variant="ghost" aria-label={tr("Delete address")} onClick={async () => { if (await askYes(tr("Delete this address?"), "Delete", true)) void upd({ addresses: addrs.filter((_, j) => j !== i) }, "Address deleted"); }} className="aspect-square p-1.5"><RiDeleteBinLine className="size-4 text-red-600 dark:text-red-500" /></Button></TableCell></TableRow>)}
        {used.map((v, i) => <TableRow key={"u" + i} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell className="whitespace-normal"><bdi>{v}</bdi> <Badge variant="neutral">{tr("From orders")}</Badge></TableCell><TableCell>—</TableCell><TableCell>—</TableCell>
          <TableCell className="text-end whitespace-nowrap"><Button type="button" variant="ghost" aria-label={tr("Edit and save address")} onClick={() => setAed({ ix: null, v })} className="aspect-square p-1.5"><RiPencilLine className="size-4" /></Button><Button type="button" variant="secondary" onClick={() => saveAddr(v)} className="gap-1.5 px-2.5 py-1.5">{tr("Save")}</Button></TableCell></TableRow>)}
      </TableBody></Table></div>}
    </Sec>
    {aed && <AddrDialog init={aed} zones={zones.filter((z: any) => !z.deleted && z.active !== false)} onClose={() => setAed(null)}
      onSave={async (v, zoneId) => { const row = { address: v, ...(zoneId ? { zoneId } : {}) }; const l = aed.ix == null ? [...addrs, { ...row, createdAt: new Date().toISOString() }] : addrs.map((a, j) => j === aed.ix ? { ...a, ...row, ...(zoneId ? {} : { zoneId: undefined }) } : a);
        if (await upd({ addresses: l }, aed.ix == null ? "Address added" : "Address saved")) setAed(null); }} />}


    {loy && <Sec title={tr("Loyalty")} act={canAdj ? <Button type="button" variant="secondary" onClick={() => setAdj(true)}>{tr(loy.method === "punches" ? "Adjust Punches" : "Adjust Points")}</Button> : undefined}>
      <Info rows={([[loy.method === "punches" ? "Punches" : "Points", <b key="p">{(+loy.points || 0).toLocaleString("en-US")}</b>],
        ...(+loy.pending ? [["Not usable yet", (+loy.pending).toLocaleString("en-US")] as [string, React.ReactNode]] : []),
        ...(loy.required ? [["Needed for a reward", (+loy.required).toLocaleString("en-US")] as [string, React.ReactNode]] : []),
        ["Unused rewards", String((loy.rewards || []).length)], ["Loyalty", tr(loy.on ? "On" : "Off")]] as [string, React.ReactNode][]).map(([l, v]) => [tr(l), v] as [string, React.ReactNode])} />
      {lh.length > 0 && <div className="mt-4 max-h-80 overflow-auto"><Table><TableHead><TableRow>{["Date", "What", "Note", "By", loy.method === "punches" ? "Punches" : "Points"].map((h, i) => <TableHeaderCell key={h} className={i === 4 ? "text-end" : ""}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {lh.map(h => <TableRow key={h.id} className={h.order_id ? "group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing : ""} {...(h.order_id ? { onClick: () => openWin("/order?id=" + h.order_id), ...rowKeys(() => openWin("/order?id=" + h.order_id)) } : {})}>
          <TableCell>{fmtDate(h.created_at)}</TableCell><TableCell>{tr(LY_WHAT[h.kind] || h.kind)}{h.later ? <Badge variant="neutral" className="ms-2">{tr("Not usable yet")}</Badge> : null}</TableCell>
          <TableCell className="whitespace-normal">{h.note || (h.order_id ? tr("Order") : "—")}</TableCell><TableCell>{h.by_name || "—"}</TableCell>
          <TableCell className={"text-end tabular-nums " + (+h.points < 0 ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50")}>{(+h.points > 0 ? "+" : "") + (+h.points).toLocaleString("en-US")}</TableCell></TableRow>)}
      </TableBody></Table></div>}
    </Sec>}
    {adj && loy && <LoyaltyAdjust customerId={c.id} unit={loy.method === "punches" ? "Punches" : "Points"} balance={+loy.points || 0} onClose={() => setAdj(false)} onDone={l => { setLoy(l?.found ? l : null); setAdj(false); }} />}

    {(c.house_account || ha.length > 0) && <Sec title={tr("House Account")}>
      {!ha.length ? <None t={tr("No charges or payments yet.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Date", "Type", "Payment Type", "Reference", "Store", "Amount"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {ha.map(t => <TableRow key={t.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{fmtDate(t.created_at)}</TableCell><TableCell>{tr(t.kind === "payment" ? "Payment" : "Order")}</TableCell><TableCell>{tr(t.method || "—")}</TableCell><TableCell>{t.order_ref || t.note || "—"}</TableCell><TableCell>{t.branch_id ? bName(t.branch_id) : "—"}</TableCell><TableCell>{money(t.amount)}</TableCell></TableRow>)}
      </TableBody></Table></div>}
    </Sec>}

    <Sec title={tr("Orders ({n})", { n: orders.length })}>
      {!orders.length ? <None t={tr("No orders yet.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Reference", "Check Number", "Order", "Business Date", "Store", "Order Type", "Order Source", "Payment Type", "Status", "Total"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {orders.map(o => <TableRow key={o.id} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => openWin("/order?id=" + o.id)} {...rowKeys(() => openWin("/order?id=" + o.id))}>
          <TableCell className="font-medium text-gray-900 dark:text-gray-50">{tr(ordRef(o))}</TableCell><TableCell>{chkNo(o)}</TableCell><TableCell>{o.no || "—"}</TableCell><TableCell>{bizDateTxt(bizDate(o))}</TableCell>
          <TableCell>{bName(o.branchId)}</TableCell><TableCell>{tr(TYPE_LBL[o.type] || o.type || "—")}</TableCell><TableCell>{srcOf(o) || "—"}</TableCell><TableCell>{tr(o.payment?.method || "—")}</TableCell>
          <TableCell><StatusDot label={extraSt(o) || ORD_ST[o.status] || o.status} /></TableCell><TableCell>{money(o.total)}</TableCell></TableRow>)}
      </TableBody></Table></div>}
    </Sec>
  </>;
}

// add or take away loyalty points (or punches) by hand, with a reason; the change is kept in the customer's loyalty history
function LoyaltyAdjust({ customerId, unit, balance, onClose, onDone }: { customerId: string; unit: string; balance: number; onClose: () => void; onDone: (l: any) => void }) {
  const [n, setN] = useState(""), [note, setNote] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), v = +n;
  async function go() {
    if (!n.trim() || !Number.isFinite(v) || v === 0) return setErr(tr(unit === "Punches" ? "Enter the punches to add, or a minus amount to take away." : "Enter the points to add, or a minus amount to take away."));
    if (balance + v < 0) return setErr(tr(unit === "Punches" ? "The customer has only {n} punches." : "The customer has only {n} points.", { n: balance.toLocaleString("en-US") }));
    if (!note.trim()) return setErr(tr("Enter the reason."));
    setBusy(true); setErr("");
    const { data, error } = await sb.rpc("skwyd_loyalty_adjust", { p_customer: customerId, p_points: v, p_note: note.trim() });
    setBusy(false); if (error) return setErr(/not allowed/i.test(error.message) ? tr("Only an owner, admin or manager can adjust loyalty.") : tr("Couldn't save: ") + error.message);
    toast(tr(unit === "Punches" ? "Punches adjusted" : "Points adjusted")); onDone(data);
  }
  return <Dialog open onOpenChange={x => !x && !busy && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-md" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{tr(unit === "Punches" ? "Adjust Punches" : "Adjust Points")}</DialogTitle></DialogHeader>
    <form className="mt-4 grid gap-4" onSubmit={e => { e.preventDefault(); void go(); }}>
      <F l={tr(unit === "Punches" ? "Punches (now {n})" : "Points (now {n})", { n: balance.toLocaleString("en-US") })} req help={tr("A minus amount takes them away.")}><Input autoFocus type="number" step="1" value={n} onChange={e => setN(e.target.value)} placeholder={tr("10 or -10")} /></F>
      <F l={tr("Reason")} req><Input value={note} maxLength={200} onChange={e => setNote(e.target.value)} /></F>
      {n.trim() && Number.isFinite(v) && v !== 0 && <p className="text-gray-500 dark:text-gray-400">{tr("New balance:")} <b className="text-gray-900 dark:text-gray-50">{(balance + v).toLocaleString("en-US")}</b></p>}
      {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
      <div className="mt-2 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={onClose} disabled={busy}>{tr(document.documentElement.classList.contains("bo") ? "Close" : "Cancel")}</Button><Button type="submit" disabled={busy}>{tr(busy ? "Saving…" : "Save")}</Button></div>
    </form>
  <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}

// add or edit one saved address: the same parts as the call center (type, street, building, floor, door, instructions) and its delivery zone
function AddrDialog({ init, zones, onClose, onSave }: { init: { ix: number | null; v: string; zoneId?: string }; zones: any[]; onClose: () => void; onSave: (v: string, zoneId: string) => void }) {
  const [a, setA] = useState<Addr>(addrSplit(init.v)), [z, setZ] = useState(init.zoneId || ""), [err, setErr] = useState("");
  const L: [keyof Addr, string, boolean][] = [["label", "Address Type (Home, Work…)", false], ["street", "Area / Street", true], ["building", "Building Name / No.", true], ["floor", "Floor / Apartment No.", true], ["door", "Door Details / Name on Intercom", false], ["extra", "Instructions", false]];
  return <Dialog open onOpenChange={x => !x && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-lg" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{tr(init.ix == null ? "Add Address" : "Edit Address")}</DialogTitle></DialogHeader>
    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">{L.map(([k, l, req]) => <div key={k} className={k === "street" || k === "extra" ? "sm:col-span-2" : ""}><F l={tr(l)} req={req}><Input value={a[k]} onChange={e => setA({ ...a, [k]: e.target.value })} /></F></div>)}
      {zones.length > 0 && <div className="sm:col-span-2"><F l={tr("Delivery Zone")}><SelectNative value={z} onChange={e => setZ(e.target.value)}><option value="">{tr("None")}</option>{zones.map((x: any) => <option key={x.id} value={x.id}>{nm(x)}</option>)}</SelectNative></F></div>}</div>
    {err && <p className="mt-3 text-sm text-red-600 dark:text-red-500">{err}</p>}
    <div className="mt-6 flex justify-end gap-3"><Button type="button" variant="secondary" onClick={onClose}>{tr("Close")}</Button><Button type="button" onClick={() => { if (!a.street.trim() || !a.building.trim() || !a.floor.trim()) return setErr(tr("Fill the area / street, building and floor.")); onSave(addrJoin(a), z); }}>{tr("Save")}</Button></div>
  <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}

/** Foodics "Add Tags": the customer's tags as chips in one dropdown; Save keeps what is in the box */
function TagsDialog({ all, cur, onClose, onSave }: { all: string[]; cur: string[]; onClose: () => void; onSave: (v: string[]) => Promise<boolean> }) {
  const [v, setV] = useState(cur), [busy, setBusy] = useState(false);
  return <FxModal title={tr("Add Tags")} onClose={onClose} busy={busy} onSave={async () => { setBusy(true); if (await onSave(v)) onClose(); setBusy(false); }}>
    {all.length ? <div className="space-y-1"><p className="text-[14px] leading-6 text-gray-900 dark:text-gray-50">{tr("Tags")}</p>
      <FxPick multiple value={v} onChange={setV} options={[...new Set([...all, ...cur])].map(t => ({ value: t, label: t }))} /></div>
      : <p className="text-[15px] text-gray-900 dark:text-gray-50">{tr("No customer tags yet. Create them in Manage → Tags.")}</p>}
  </FxModal>;
}
