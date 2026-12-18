// useDeleted: the "All | Deleted (n)" section of a list (see ui/Deleted.tsx). The list keeps showing what exists; pressing
// Deleted opens a side panel with the deleted rows and Restore.
//   const D = useDeleted({ col: "products", what: "items" });
//   <Head … view={D.button(deletedRows)} />
// on stays false (the list never swaps), so `D.on ? … : …`, D.cols and D.empty leave a page's table as it is.
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { softDelete, type Row } from "@/lib/db";
import { DelSection, type DelRow } from "./Deleted";

const money = (n: any) => n == null || n === "" ? "" : "$" + (+n).toFixed(2);
/** what a deleted row is called in the panel, and the line under it */
export const delName = (r: Row) => String(r.name || r.title || r.customerName || r.ref || r.number || r.code || r.reference || r.phone || r.email || r.id);
export const delSub = (r: Row) => [r.sku, r.ref && r.name ? r.ref : "", r.phone && r.name ? r.phone : "", r.email && (r.name || r.phone) ? r.email : "", r.price != null && typeof r.price !== "object" ? money(r.price) : ""].filter(Boolean).join(" · ");

export function useDeleted({ col, restore, what = "items", name = delName, sub = delSub }: { col?: string; restore?: (r: Row) => Promise<unknown>; what?: string; name?: (r: Row) => string; sub?: (r: Row) => string }) {
  const [busy, setBusy] = useState(""), [err, setErr] = useState("");
  async function back(r: Row) {
    setBusy(r.id); setErr("");
    try { const why = await (restore ? restore(r) : col ? softDelete(col, r.id, false) : Promise.resolve()); if (typeof why === "string") setErr(why); }
    catch { setErr("Couldn't restore it. Only the owner or an admin can."); }
    setBusy("");
  }
  return {
    on: false as boolean, set: (_v: boolean) => {}, back, busy,
    cols: <T,>(c: ColumnDef<T, any>[]): ColumnDef<T, any>[] => c,
    /** the "All | Deleted (n)" section; Deleted opens the side panel with these rows */
    button: (rows: Row[] | null) => <DelSection what={what} busy={busy} err={err} rows={rows ? rows.map(r => ({ key: r.id, name: name(r), sub: sub(r) }) as DelRow) : null}
      onRestore={x => { const r = rows?.find(y => y.id === x.key); if (r) void back(r); }} />,
    empty: (normal: string) => normal,
  };
}
