import { RiPrinterLine } from "@remixicon/react";
import { XLink } from "@/components/shared/xlink";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
// An order opened from Orders, Call Center or a customer: its own page, laid out like the other detail pages
// (back button, details tiles, then customer, items with totals, payment, and links to its return or original order).
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { useCol } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { fmtDate, fmtDateTime, money, openWin } from "@/lib/util";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { bizDateOf, tzOf } from "../ui/date-lib";
import { dmy } from "./em";
import { Head, Info, None, Sec } from "./Details";
import { FieldCard } from "../ui/Record";
import { CHL, chkNo, ORD_ST, ordRef, srcOf, tel, TYPE_LBL, camel, useBizDate, bizDateTxt } from "./orders-lib";
import { StatusDot } from "@/pos/ui/StatusDot";
import { extraSt } from "@/pos/ui/status-lib";
import { ltr, dLoc, nm, t as tr } from "@/lib/i18n";

// a time in the business's time zone, like the business date beside it
// back office: as Foodics writes a moment ("December 15, 11:28pm")
const tmIn = (tz: string) => (t?: string) => document.documentElement.classList.contains("bo") ? fmtDateTime(t) : t && !isNaN(+new Date(t)) ? dmy(bizDateOf(t, tz)) + " " + new Date(t).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit", timeZone: tz }) : "—";
const q2 = (n: any) => (+n || 0).toLocaleString("en-US", { minimumFractionDigits: document.documentElement.classList.contains("bo") ? 0 : 2, maximumFractionDigits: 2 });

export default function OrderPage() {
  const id = useSearchParams()[0].get("id") || "";
  const branches = useCol("branches") || [], brands = useCol("brands") || [], users = useCol("users") || [], products = useCol("products") || [], bizDate = useBizDate(), tm = tmIn(tzOf((useCol("settings") || []).find(x => x.id === "company")));
  const [o, setO] = useState<any>(undefined), [rel, setRel] = useState<any[]>([]), [err, setErr] = useState("");
  const [idSeen, setIdSeen] = useState<string | null>(null);
  if (id !== idSeen) { setIdSeen(id); setO(undefined); setRel([]); setErr(""); }   // another order: start empty
  useEffect(() => { let off = false;
    void (async () => {
      const { data, error } = await sb.from("orders").select("*").eq("id", id).maybeSingle(); if (off) return;
      if (error) { setO(null); setErr(error.message); return; }
      const x = data ? camel(data) : null; setO(x); if (!x) return;
      // its returns, or the order it returns
      const r = x.refundOf ? await sb.from("orders").select("id,ref,no,invoice_no,return_no,status,total,created_at").eq("id", x.refundOf)
        : await sb.from("orders").select("id,ref,no,invoice_no,return_no,status,total,created_at").eq("refund_of", x.id);
      if (!off) setRel((r.data || []).map(camel));
    })();
    return () => { off = true; }; }, [id]);
  const back = <Head back={tr("Orders")} backTo="/orders" title={o ? tr(ordRef(o)) : tr("Order")} />;
  if (o === undefined) return <>{back}<None t={tr("Loading the order…")} /></>;
  if (!o) return <>{back}<None t={err ? tr("Couldn't load the order: ") + err : tr("This order wasn't found.")} /></>;
  const items: any[] = o.items || [], pay = o.payment || {}, ret = o.status === "refund";
  const who = (v?: string) => users.find(u => u.id === v || u.userId === v)?.name || v || "—";
  // an item's name: the menu item's Arabic name on an Arabic page when it has one (the order keeps the English name)
  const iNm = (it: any) => nm({ name: it.name, nameAr: products.find(p => p.id === it.productId)?.nameAr });
  const charges: any[] = (o.charges || []).filter((c: any) => +c.amount);
  const bo = document.documentElement.classList.contains("bo");
  const disc = +o.discount || 0, chg = charges.reduce((a, c) => a + (+c.amount || 0), 0) + (+o.deliveryFee || 0);
  const tbl = (head: string[], rows: React.ReactNode[][], num: number[] = []) => <div className="overflow-x-auto"><Table><TableHead><TableRow>{head.map((h, i) => <TableHeaderCell key={h} className={num.includes(i) ? "text-end" : ""}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead>
    <TableBody>{rows.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j} className={num.includes(j) ? "text-end" : ""}>{c}</TableCell>)}</TableRow>)}</TableBody></Table></div>;
  // Foodics order page: "Order (ref)" with its status pill and Print; one field card; then Products, Taxes and Payments tables
  if (bo) return <>
    <Head back={tr("Orders")} backTo="/orders" title={`${tr("Order")} (${ordRef(o)})`} badges={<Badge variant="neutral">{tr(extraSt(o) || ORD_ST[o.status] || o.status)}</Badge>}>
      <Button type="button" variant="secondary" className="gap-2" onClick={() => window.print()}><RiPrinterLine className="size-5" aria-hidden="true" />{tr("Print")}</Button></Head>
    <FieldCard rows={([["Business Date", bizDateTxt(bizDate(o))], ["Number", o.no || "—"], ["Type", tr(TYPE_LBL[o.type] || o.type || "—")], ["Source", srcOf(o) || "—"],
      ["Store", nm(branches.find(b => b.id === o.branchId)) || "—"], ["Opened At", tm(o.createdAt)], ["Due At", o.scheduledAt ? tm(o.scheduledAt) : "—"], ["Closed At", tm(o.doneAt || o.closedAt)],
      ["Guests", o.guests || "—"], ["Table", o.table || "—"], ["Created By", who(o.agent)], ["Handled By", o.handledBy ? who(o.handledBy) : "—"],
      ["Customer", o.customerId ? <button key="c" type="button" className="text-blue-600 hover:underline dark:text-blue-500" onClick={() => openWin("/customer?id=" + o.customerId)}>{o.customerName || tr("Open Customer")}</button> : o.customerName || "—"],
      ["Check Number", chkNo(o)], ...(o.phone ? [["Phone", ltr(tel(o.phone))] as [string, React.ReactNode]] : []), ...(o.address ? [["Address", <bdi key="a">{o.address}</bdi>]] as [string, React.ReactNode][] : []),
      ["Reference", o.ref || "—"], ["Brand", nm(brands.find(b => b.id === o.brandId)) || "—"], ["Sales Channel", tr(CHL[o.channel] || o.channel || "—")],
      ["Sub Total", money(o.subtotal)], ["Discount", disc ? money(disc) : "—"], ["Total Charges", money(chg)], ["Total Taxes", money(o.tax)], ["Rounding Amount", money(o.rounding || 0)], ["Final Price", money(o.total)],
      ...(ret && o.returnReason ? [["Return Reason", o.returnReason] as [string, string]] : []), ...(o.voidReason ? [["Void Reason", o.voidReason] as [string, string]] : [])] as [string, React.ReactNode][]).map(([l, v]) => [tr(l), v] as [string, React.ReactNode])} />
    <Sec title={tr("Products")}>
      {!items.length ? <None t={tr("No items.")} /> : tbl(["Quantity", "Item", "Unit Price", "Discount", "Notes", "Total Price"], items.map(it => [q2(it.qty),
        <><span className={it.voided ? "line-through" : ""}>{iNm(it)}</span>{it.voided && <Badge variant="error" className="ms-2">{tr("Void")}</Badge>}{it.mods && <span className="block text-sm text-gray-500 dark:text-gray-400">{String(it.mods)}</span>}</>,
        money(it.price), +it.disc ? money(it.disc) : "-", it.note ? <bdi key="n">{it.note}</bdi> : "-", money((+it.price || 0) * (+it.qty || 0) - (+it.disc || 0))]))}
    </Sec>
    {+o.tax ? <Sec title={tr("Taxes")}>{tbl(["Name", "Amount"], [[tr("Tax"), money(o.tax)]])}</Sec> : null}
    {charges.length > 0 && <Sec title={tr("Charges")}>{tbl(["Name", "Amount"], charges.map(c => [c.name, money(c.amount)]))}</Sec>}
    {pay.method && <Sec title={tr("Payments")}>{tbl(["Name", "Amount", "Added"], [[tr(pay.method), money(pay.tendered != null && +pay.tendered < +o.total ? pay.tendered : o.total), tm(o.closedAt || o.doneAt)]])}</Sec>}
    {([["Voided Items", o.voidedItems, "voidedBy", "voidedAt"], ["Returned Items", o.returnedItems, "returnedBy", "returnedAt"]] as const).map(([title, list, byK, atK]) => (list || []).length > 0 && <Sec key={title} title={tr(title)}>
      {tbl(["Item", "Quantity", title === "Returned Items" ? "Refund" : "Value", "Reason", "Stock", "By", "Approved By", "Time"], (list as any[]).map(it => [<>{iNm(it)}{it.mods && <span className="block text-sm text-gray-500 dark:text-gray-400">{String(it.mods)}</span>}</>,
        q2(it.qty), money(it.refund ?? ((+it.price || 0) * (+it.qty || 0) - (+it.disc || 0))), it.reason || "—", it.stock === "waste" ? tr("Wasted") : it.stock === "stock" ? tr("Back to stock") : "—", it[byK] || "—", it.approvedBy || "—", it[atK] ? tm(it[atK]) : "—"]), [1, 2])}</Sec>)}
    {o.notes && <Sec title={tr("Notes")}><p className="text-base whitespace-pre-line text-gray-900 dark:text-gray-50">{o.notes}</p></Sec>}
    {rel.length > 0 && <Sec title={tr(ret ? "Original Order" : "Returns")}>{tbl(["Reference", "Check Number", "Created", "Total"], rel.map(r => [<XLink key={r.id} className="text-blue-600 hover:underline dark:text-blue-500" to={"/order?id=" + r.id}>{ordRef(r)}</XLink>, chkNo(r), fmtDate(r.createdAt), money(r.total)]), [3])}</Sec>}
  </>;
  return <>
    <Head back={tr("Orders")} backTo="/orders" title={tr(ordRef(o))}><StatusDot label={extraSt(o) || ORD_ST[o.status] || o.status} />
      <Button type="button" variant="secondary" className="gap-2 print:hidden" onClick={() => window.print()}><RiPrinterLine className="size-4" aria-hidden="true" />{tr("Print")}</Button></Head>
    <Info rows={([["Reference", o.ref || "—"], ["Check Number", chkNo(o)], ["Order Number", o.no || "—"], ["Status", tr(ORD_ST[o.status] || o.status)],
      ["Brand", nm(brands.find(b => b.id === o.brandId)) || "—"], ["Store", nm(branches.find(b => b.id === o.branchId)) || "—"],
      ["Sales Channel", tr(CHL[o.channel] || o.channel || "—")], ["Order Type", tr(TYPE_LBL[o.type] || o.type || "—") + (o.type === "dinein" && o.table ? " · " + (/^\d+$/.test(String(o.table).trim()) ? tr("Table {n}", { n: o.table }) : o.table) : "")],
      ["Order Source", srcOf(o) || "—"], ["Business Date", bizDateTxt(bizDate(o))], ["Opened At", tm(o.createdAt)], ["Closed At", tm(o.doneAt || o.closedAt)],
      ["Payment Type", tr(pay.method || "—")], ["Created By", who(o.agent)], ...(o.handledBy ? [["Handled By", who(o.handledBy)] as [string, string]] : []),
      ...(ret && o.returnReason ? [["Return Reason", o.returnReason] as [string, string]] : []), ...(o.voidReason ? [["Void Reason", o.voidReason] as [string, string]] : [])] as [string, React.ReactNode][]).map(([l, v]) => [tr(l), v] as [string, React.ReactNode])} />

    {(o.customerName || o.phone || o.address) && <Sec title={tr("Customer")} act={o.customerId ? <Button type="button" variant="secondary" onClick={() => openWin("/customer?id=" + o.customerId)} className="gap-1.5 px-2.5 py-1.5">{tr("Open Customer")}</Button> : undefined}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div><span className="block text-sm text-gray-500 dark:text-gray-400">{tr("Name")}</span><b className="text-sm font-medium text-gray-900 dark:text-gray-50">{o.customerName || "—"}</b></div>
        <div><span className="block text-sm text-gray-500 dark:text-gray-400">{tr("Phone")}</span>{o.phone ? <a className="text-sm font-medium text-blue-600 dark:text-blue-500" href={"tel:" + o.phone}>{ltr(tel(o.phone))}</a> : "—"}</div>
        {o.address && <div><span className="block text-sm text-gray-500 dark:text-gray-400">{tr("Address")}</span><b className="text-sm font-medium break-words text-gray-900 dark:text-gray-50"><bdi>{o.address}</bdi></b></div>}
      </div></Sec>}

    <Sec title={tr("Items")}>
      {!items.length ? <None t={tr("No items.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>{tr("Item")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Quantity")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Price")}</TableHeaderCell><TableHeaderCell className="text-end">{tr("Total")}</TableHeaderCell></TableRow></TableHead><TableBody>
        {items.map((it, i) => <TableRow key={i} className={it.voided ? "opacity-60" : undefined}>
          <TableCell><span className={"font-medium text-gray-900 dark:text-gray-50" + (it.voided ? " line-through" : "")}>{iNm(it)}</span>{it.voided && <Badge variant="error" className="ms-2">{tr("Void")}</Badge>}
            {it.mods && <span className="block text-xs text-gray-500 dark:text-gray-400">{String(it.mods)}</span>}{it.note && <span className="block text-xs text-gray-500 dark:text-gray-400">{tr("Note:")} <bdi>{it.note}</bdi></span>}</TableCell>
          <TableCell className="text-end">{q2(it.qty)}</TableCell><TableCell className="text-end">{money(it.price)}</TableCell><TableCell className="text-end">{money((+it.price || 0) * (+it.qty || 0) - (+it.disc || 0))}</TableCell></TableRow>)}
        {([["Subtotal", o.subtotal], ["Discount", -(+o.discount || 0)], ...charges.map(c => [c.name, c.amount]), ["Delivery Fee", o.deliveryFee], ["Tax", o.tax]] as [string, any][])
          .filter(([, v]) => v != null && +v !== 0).map(([l, v]) => <TableRow key={l}><TableCell colSpan={3} className="text-end text-gray-500 dark:text-gray-400">{tr(l)}</TableCell><TableCell className="text-end">{money(v)}</TableCell></TableRow>)}
        <TableRow><TableCell colSpan={3} className="text-end font-semibold text-gray-900 dark:text-gray-50">{tr("Total")}</TableCell><TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{money(o.total)}</TableCell></TableRow>
      </TableBody></Table></div>}
    </Sec>

    {/* items taken off the order after it was sent (voided at the POS or by a Call Center edit) and items returned, with who, why and when */}
    {([["Voided Items", o.voidedItems, "voidedBy", "voidedAt"], ["Returned Items", o.returnedItems, "returnedBy", "returnedAt"]] as const).map(([title, list, byK, atK]) => (list || []).length > 0 && <Sec key={title} title={tr(title)}>
      <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Item", "Quantity", title === "Returned Items" ? "Refund" : "Value", "Reason", "Stock", "By", "Approved By", "Time"].map((h, i) => <TableHeaderCell key={h} className={i === 1 || i === 2 ? "text-end" : ""}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
        {(list as any[]).map((it, i) => <TableRow key={i}>
          <TableCell><span className="font-medium text-gray-900 dark:text-gray-50">{iNm(it)}</span>{it.mods && <span className="block text-xs text-gray-500 dark:text-gray-400">{String(it.mods)}</span>}</TableCell>
          <TableCell className="text-end">{q2(it.qty)}</TableCell>
          <TableCell className="whitespace-nowrap text-end">{money(it.refund ?? ((+it.price || 0) * (+it.qty || 0) - (+it.disc || 0)))}</TableCell>
          <TableCell>{it.reason || "—"}</TableCell><TableCell>{it.stock === "waste" ? tr("Wasted") : it.stock === "stock" ? tr("Back to stock") : "—"}</TableCell>
          <TableCell>{it[byK] || "—"}</TableCell><TableCell>{it.approvedBy || "—"}</TableCell><TableCell className="whitespace-nowrap">{it[atK] ? tm(it[atK]) : "—"}</TableCell></TableRow>)}
      </TableBody></Table></div></Sec>)}

    {(pay.method || (pay.split || []).length > 0) && <Sec title={tr("Payment")}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div><span className="block text-sm text-gray-500 dark:text-gray-400">{tr("Method")}</span><b className="text-sm font-medium text-gray-900 dark:text-gray-50">{tr(pay.method || "—")}</b></div>
        {pay.tendered != null && <div><span className="block text-sm text-gray-500 dark:text-gray-400">{tr("Tendered")}</span><b className="text-sm font-medium text-gray-900 dark:text-gray-50">{money(pay.tendered)}</b></div>}
        {+pay.change ? <div><span className="block text-sm text-gray-500 dark:text-gray-400">{tr("Change")}</span><b className="text-sm font-medium text-gray-900 dark:text-gray-50">{money(pay.change)}</b></div> : null}
      </div></Sec>}

    {o.notes && <Sec title={tr("Notes")}><p className="text-sm whitespace-pre-line text-gray-700 dark:text-gray-300">{o.notes}</p></Sec>}

    {rel.length > 0 && <Sec title={tr(ret ? "Original Order" : "Returns")}>
      <Table><TableBody>{rel.map(r => <TableRow key={r.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900">
        <TableCell><XLink className="font-medium text-blue-600 dark:text-blue-500 hover:underline" to={"/order?id=" + r.id}>{ordRef(r)}</XLink></TableCell><TableCell>{tr("Check")} {chkNo(r)}</TableCell>
        <TableCell>{fmtDate(r.createdAt)}</TableCell><TableCell className="text-end">{money(r.total)}</TableCell></TableRow>)}</TableBody></Table></Sec>}
  </>;
}
