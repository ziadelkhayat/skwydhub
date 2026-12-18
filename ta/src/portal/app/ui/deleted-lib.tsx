// useDeleted: the "All | Deleted (n)" sections of a list (see ui/Deleted.tsx). Deleted shows the same list with the deleted
// rows; pressing one opens a side panel from the right with its details and Restore.
//   const D = useDeleted({ col: "products", what: "items" });
//   <Head … onNew={D.on ? undefined : add} view={D.button(deletedRows.length)} />
//   <ListTable columns={D.cols(columns)} data={D.on ? deletedRows : rows} onRowClick={D.on ? D.open : open} empty={D.empty("No items yet.")} />
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { softDelete, type Row } from "@/lib/db";
import { DelButton, DelPanel } from "./Deleted";

const money = (n: any) => "$" + (+n).toFixed(2);
const when = (v: any) => { const d = new Date(v); return isNaN(+d) ? String(v) : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }); };
const FIELDS: [string, string, ((v: any) => string)?][] = [["sku", "SKU"], ["barcode", "Barcode"], ["price", "Price", money], ["cost", "Cost", money], ["code", "Code"], ["reference", "Reference"], ["ref", "Reference"],
  ["phone", "Phone"], ["email", "Email"], ["jobTitle", "Job title"], ["docType", "Document"], ["number", "Number"], ["type", "Type"], ["unit", "Unit"], ["value", "Value"], ["rate", "Rate", v => v + "%"],
  ["minOrder", "Minimum order", money], ["eta", "Delivery time", v => v + " min"], ["party", "Guests"], ["at", "Time", when], ["status", "Status"], ["category", "Category"], ["description", "Description"], ["notes", "Notes"],
  ["note", "Note"], ["expiresOn", "Expires", when], ["createdBy", "Added by"], ["created_by", "Added by"], ["createdAt", "Added", when], ["created_at", "Added", when], ["updatedAt", "Deleted on", when], ["updated_at", "Deleted on", when]];
/** what a deleted row is called, and the facts shown in its panel */
export const delName = (r: Row) => String(r.name || r.title || r.customerName || r.ref || r.number || r.code || r.reference || r.phone || r.email || "—");
export const delDetails = (r: Row): [string, React.ReactNode][] => { const seen = new Set<string>(), out: [string, React.ReactNode][] = [];
  for (const [k, l, f] of FIELDS) { const v = r[k]; if (v == null || v === "" || typeof v === "object" || seen.has(l) || String(v) === delName(r)) continue; seen.add(l); out.push([l, f ? f(v) : String(v)]); }
  return out; };

export function useDeleted({ col, restore, what = "items", name = delName, details }: { col?: string; restore?: (r: Row) => Promise<unknown>; what?: string; name?: (r: Row) => string; details?: (r: Row) => [string, React.ReactNode][] }) {
  const [on, setOn] = useState(false), [busy, setBusy] = useState(""), [err, setErr] = useState(""), [sel, setSel] = useState<Row | null>(null);
  async function back(r: Row) {
    setBusy(r.id); setErr("");
    try { const why = await (restore ? restore(r) : col ? softDelete(col, r.id, false) : Promise.resolve()); if (typeof why === "string") setErr(why); else setSel(null); }
    catch { setErr("Couldn't restore it. Only the owner or an admin can."); }
    setBusy("");
  }
  const set = (v: boolean) => { setOn(v); setErr(""); setSel(null); };
  return {
    on, set, back, busy,
    /** open a deleted row's side panel */
    open: (r: any) => { setErr(""); setSel(r as Row); },
    cols: <T,>(c: ColumnDef<T, any>[]): ColumnDef<T, any>[] => c,
    button: (n: number) => <>
      <DelButton on={on} n={n} set={set} />
      {sel && <DelPanel title={name(sel)} image={typeof sel.imageUrl === "string" ? sel.imageUrl : undefined} details={[...(details ? details(sel) : []), ...delDetails(sel).filter(([l]) => !(details ? details(sel) : []).some(([x]) => x === l))]}
        busy={busy === sel.id} err={err} onRestore={() => { void back(sel); }} onClose={() => setSel(null)} />}</>,
    empty: (normal: string) => on ? `No deleted ${what}.` : normal,
  };
}
