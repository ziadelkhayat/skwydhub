// useDeleted: what a list needs to show its deleted rows in place (see ui/Deleted.tsx).
//   const D = useDeleted({ col: "products", what: "items" });
//   <Head … onNew={D.on ? undefined : add} extra={D.button(deletedRows.length)} />
//   <ListTable columns={D.cols(columns)} data={D.on ? deletedRows : rows} onRowClick={D.on ? undefined : open} empty={D.empty("No items yet.")} />
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { softDelete, type Row } from "@/lib/db";
import { DelButton, RestoreButton } from "./Deleted";

export function useDeleted({ col, restore, what = "items" }: { col?: string; restore?: (r: Row) => Promise<unknown>; what?: string }) {
  const [on, setOn] = useState(false), [busy, setBusy] = useState(""), [err, setErr] = useState("");
  async function back(r: Row) {
    setBusy(r.id); setErr("");
    try { const why = await (restore ? restore(r) : col ? softDelete(col, r.id, false) : Promise.resolve()); if (typeof why === "string") setErr(why); }
    catch { setErr("Couldn't restore it. Only the owner or an admin can."); }
    setBusy("");
  }
  const restoreCol: ColumnDef<any, any> = { id: "restore", header: "", enableSorting: false, enableHiding: false, meta: { displayName: "", className: "text-right" },
    cell: ({ row }) => <RestoreButton busy={busy === row.original.id} onClick={() => { void back(row.original); }} /> };
  return {
    on, set: (v: boolean) => { setOn(v); setErr(""); }, back, busy,
    /** the page's columns, with Restore at the end while showing deleted rows */
    cols: <T,>(c: ColumnDef<T, any>[]): ColumnDef<T, any>[] => on ? [...c, restoreCol as ColumnDef<T, any>] : c,
    button: (n: number) => <DelButton on={on} n={n} set={v => { setOn(v); setErr(""); }} err={err} />,
    empty: (normal: string) => on ? `No deleted ${what}.` : normal,
  };
}
