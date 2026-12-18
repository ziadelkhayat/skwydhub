// Create or edit a record in the Tremor drawer: one field per line (text, number, select, switch), Save and Cancel
// at the bottom; it saves through the shared data layer (lib/db put), so lists update by themselves.
import { Info } from "./Info";
import { useState } from "react";
import { RiAddLine, RiCloseLine } from "@remixicon/react";
import { newId, put, type Row } from "@/lib/db";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { CheckList } from "./Form";
import { Photo } from "./Photo";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";

export type Field = { k: string; l: string; t?: "text" | "number" | "select" | "switch" | "list" | "multi" | "textarea" | "image"; req?: boolean; opts?: [string, string][]; ph?: string; help?: string;
  /** shown only when this answers true for the values typed so far */
  showIf?: (v: Record<string, any>) => boolean };

export function EditDrawer({ col, row, fields, title, onClose, extra, defaults, check, onSaved, idPrefix, onDelete, deleteText }: {
  col: string; row: Row | "new" | null; fields: Field[]; title: string; onClose: () => void; extra?: React.ReactNode;
  /** new records only: initial values for the fields (e.g. the next SKU) and data saved with them (e.g. an empty combo) */
  defaults?: { values?: Record<string, any>; data?: Record<string, any> };
  /** returns a message when the values can't be saved (e.g. a SKU already used) */
  check?: (data: Record<string, any>, id: string | null) => string | void;
  /** after saving, with the record's id (a new record's too) */
  onSaved?: (id: string, isNew: boolean, data: Record<string, any>) => void; idPrefix?: string;
  /** existing records only: a Delete button (returns a message when it can't be deleted) */
  onDelete?: (row: Row) => Promise<string | void>;
  /** the question asked before deleting (default: "Delete <name>?") */
  deleteText?: string;
}) {
  const isNew = row === "new", r = row && row !== "new" ? row : null;
  const init = () => Object.fromEntries(fields.map(f => { const x = r ? r[f.k] ?? (f.t === "switch" ? true : "") : defaults?.values?.[f.k] ?? (f.t === "switch" ? true : ""); return [f.k, f.t === "list" ? (Array.isArray(x) ? x.map(String) : String(x || "").split(",").map((y: string) => y.trim()).filter(Boolean)) : f.t === "multi" ? (Array.isArray(x) ? x : []) : x]; }));
  const [v, setV] = useState<Record<string, any>>(init), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [ask, setAsk] = useState(false);
  const key = r?.id || (isNew ? "new" : ""), [seen, setSeen] = useState(key);
  if (key !== seen) { setSeen(key); setV(init()); setErr(""); setAsk(false); }
  const set = (k: string, x: any) => setV(o => ({ ...o, [k]: x }));

  async function save() {
    const miss = fields.find(f => f.req && (v[f.k] === "" || v[f.k] == null || (f.t === "list" && !(v[f.k] || []).some((x: string) => String(x).trim())) || (f.t === "multi" && !(v[f.k] || []).length)));
    if (miss) return setErr(`${miss.l} is required.`);
    const data: Record<string, any> = {};
    for (const f of fields) data[f.k] = f.t === "image" ? v[f.k] || null : f.t === "number" ? (v[f.k] === "" ? null : +v[f.k]) : f.t === "select" && (v[f.k] === "__none" || v[f.k] === "") ? null
      : f.t === "list" ? [...new Set((v[f.k] || []).map((x: string) => String(x).trim()).filter(Boolean))] : v[f.k];
    const msg = check?.(data, r?.id || null); if (msg) return setErr(msg);
    setBusy(true); setErr("");
    const id = r ? r.id : newId(idPrefix || col.slice(0, 3));
    try { await put(col, id, isNew ? { ...defaults?.data, ...data, deleted: false } : data); onClose(); onSaved?.(id, isNew, data); }
    catch (e: any) { setErr(e?.message || String(e)); }
    finally { setBusy(false); }
  }

  async function del() {
    if (!r || !onDelete) return;
    setBusy(true); setErr(""); setAsk(false);
    try { const msg = await onDelete(r); if (msg) setErr(msg); else onClose(); } catch (e: any) { setErr(e?.message || "Couldn't delete."); }
    setBusy(false);
  }

  return (
    <Drawer open={!!row} onOpenChange={o => !o && !busy && onClose()}>
      {row ? (
        <DrawerContent className="sm:max-w-lg">
          <DrawerHeader>
            <DrawerTitle>{isNew ? "New " + title.toLowerCase() : String(r?.name || title)}</DrawerTitle>
            <DrawerDescription className="mt-1 text-sm">{isNew ? "Fill in the details, then save." : "Edit the details, then save."}</DrawerDescription>
          </DrawerHeader>
          <DrawerBody>
            <form id="edit-form" noValidate onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-col gap-y-5">
              {fields.filter(f => !f.showIf || f.showIf(v)).map(f => (
                <div key={f.k} className={f.t === "switch" ? "flex items-center justify-between gap-4" : "flex flex-col space-y-2"}>
                  <span className="flex items-center gap-1.5"><Label htmlFor={"f-" + f.k} className="font-medium">{f.l}{f.req && <span className="text-red-600 dark:text-red-500"> *</span>}</Label><Info text={f.help} /></span>
                  {f.t === "switch" ? <Switch id={"f-" + f.k} checked={v[f.k] !== false} onCheckedChange={x => set(f.k, x)} />
                    : f.t === "select" ? (
                      <Select value={v[f.k] ? String(v[f.k]) : f.req ? "" : "__none"} onValueChange={x => set(f.k, x)}>
                        <SelectTrigger id={"f-" + f.k}><SelectValue placeholder="Choose…" /></SelectTrigger>
                        <SelectContent>{!f.req && <SelectItem value="__none">None</SelectItem>}{(f.opts || []).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                      </Select>)
                    : f.t === "multi" ? <CheckList opts={f.opts || []} value={v[f.k] || []} onChange={x => set(f.k, x)} />
                    : f.t === "list" ? <ListInput value={v[f.k] || []} onChange={x => set(f.k, x)} ph={f.ph} label={f.l} />
                    : f.t === "image" ? <Photo value={v[f.k] || ""} onChange={x => set(f.k, x)} />
                    : f.t === "textarea" ? <Textarea id={"f-" + f.k} rows={3} placeholder={f.ph} value={v[f.k] ?? ""} onChange={e => set(f.k, e.target.value)} />
                    : <Input id={"f-" + f.k} type={f.t === "number" ? "number" : "text"} inputMode={f.t === "number" ? "decimal" : undefined} min={f.t === "number" ? 0 : undefined} step="any"
                        placeholder={f.ph} value={v[f.k] ?? ""} onChange={e => set(f.k, e.target.value)} />}
                </div>
              ))}
              {extra}
              {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
            </form>
          </DrawerBody>
          {ask && r && <div role="alertdialog" aria-label="Confirm delete" className="-mx-6 border-t border-red-200 bg-red-50 px-6 py-3 dark:border-red-900 dark:bg-red-500/10">
            <p className="text-sm text-red-800 dark:text-red-300">{deleteText || `Delete ${r.name || "this " + title.toLowerCase()}?`}</p>
            <div className="mt-3 flex gap-2"><Button variant="destructive" className="flex-1 sm:flex-none" isLoading={busy} onClick={() => { void del(); }}>Yes, delete</Button>
              <Button variant="secondary" className="flex-1 sm:flex-none" disabled={busy} onClick={() => setAsk(false)}>Keep it</Button></div></div>}
          <DrawerFooter className="-mx-6 -mb-2 flex-col-reverse gap-2 px-6 sm:flex-row sm:items-center sm:justify-between">
            {r && onDelete ? <Button variant="ghost" className="w-full text-red-600 hover:bg-red-50 hover:text-red-700 sm:w-auto dark:text-red-500 dark:hover:bg-red-500/10" disabled={busy || ask} onClick={() => setAsk(true)}>Delete</Button> : <span className="hidden sm:block" />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row"><DrawerClose asChild><Button variant="secondary" className="w-full sm:w-auto" disabled={busy}>Cancel</Button></DrawerClose>
              <Button type="submit" form="edit-form" className="w-full sm:w-auto" isLoading={busy}>{isNew ? "Create" : "Save changes"}</Button></div>
          </DrawerFooter>
        </DrawerContent>
      ) : null}
    </Drawer>
  );
}

/** a list typed one per line: each row has its own box and a remove button; Add adds a row (Enter does too) */
function ListInput({ value, onChange, ph, label }: { value: string[]; onChange: (v: string[]) => void; ph?: string; label: string }) {
  const rows = value.length ? value : [""], hints = String(ph || "").split(",").map(x => x.trim());
  const focusLast = () => setTimeout(() => { const l = document.querySelectorAll<HTMLInputElement>(`[data-list="${label}"]`); l[l.length - 1]?.focus(); }, 0);
  return (
    <div className="space-y-2">
      {rows.map((x, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input data-list={label} aria-label={`${label} ${i + 1}`} placeholder={hints[i] || ""} value={x} className="flex-1"
            onChange={e => onChange(rows.map((y, j) => j === i ? e.target.value : y))}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (x.trim()) { onChange([...rows, ""]); focusLast(); } } }} />
          <Button type="button" variant="ghost" aria-label={`Remove ${x || "row"}`} className="p-2 text-gray-500 hover:text-red-600 dark:hover:text-red-500" disabled={rows.length === 1 && !x}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}><RiCloseLine className="size-4" aria-hidden="true" /></Button>
        </div>))}
      <Button type="button" variant="secondary" className="gap-1.5" onClick={() => { onChange([...rows, ""]); focusLast(); }}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />Add {label.replace(/s$/, "").toLowerCase()}</Button>
    </div>);
}
