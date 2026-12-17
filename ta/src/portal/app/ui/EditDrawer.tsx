// Create or edit a record in the Tremor drawer: one field per line (text, number, select, switch), Save and Cancel
// at the bottom; it saves through the shared data layer (lib/db put), so lists update by themselves.
import { useState } from "react";
import { newId, put, type Row } from "@/lib/db";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";

export type Field = { k: string; l: string; t?: "text" | "number" | "select" | "switch"; req?: boolean; opts?: [string, string][]; ph?: string; help?: string };

export function EditDrawer({ col, row, fields, title, onClose, extra, defaults, check, onSaved, idPrefix }: {
  col: string; row: Row | "new" | null; fields: Field[]; title: string; onClose: () => void; extra?: React.ReactNode;
  /** new records only: initial values for the fields (e.g. the next SKU) and data saved with them (e.g. an empty combo) */
  defaults?: { values?: Record<string, any>; data?: Record<string, any> };
  /** returns a message when the values can't be saved (e.g. a SKU already used) */
  check?: (data: Record<string, any>, id: string | null) => string | void;
  /** after saving, with the record's id (a new record's too) */
  onSaved?: (id: string, isNew: boolean) => void; idPrefix?: string;
}) {
  const isNew = row === "new", r = row && row !== "new" ? row : null;
  const init = () => Object.fromEntries(fields.map(f => [f.k, r ? r[f.k] ?? (f.t === "switch" ? true : "") : defaults?.values?.[f.k] ?? (f.t === "switch" ? true : "")]));
  const [v, setV] = useState<Record<string, any>>(init), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const key = r?.id || (isNew ? "new" : ""), [seen, setSeen] = useState(key);
  if (key !== seen) { setSeen(key); setV(init()); setErr(""); }
  const set = (k: string, x: any) => setV(o => ({ ...o, [k]: x }));

  async function save() {
    const miss = fields.find(f => f.req && (v[f.k] === "" || v[f.k] == null));
    if (miss) return setErr(`${miss.l} is required.`);
    const data: Record<string, any> = {};
    for (const f of fields) data[f.k] = f.t === "number" ? (v[f.k] === "" ? null : +v[f.k]) : f.t === "select" && v[f.k] === "__none" ? null : v[f.k];
    const msg = check?.(data, r?.id || null); if (msg) return setErr(msg);
    setBusy(true); setErr("");
    const id = r ? r.id : newId(idPrefix || col.slice(0, 3));
    try { await put(col, id, isNew ? { ...defaults?.data, ...data, deleted: false } : data); onClose(); onSaved?.(id, isNew); }
    catch (e: any) { setErr(e?.message || String(e)); }
    finally { setBusy(false); }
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
              {fields.map(f => (
                <div key={f.k} className={f.t === "switch" ? "flex items-center justify-between gap-4" : "flex flex-col space-y-2"}>
                  <Label htmlFor={"f-" + f.k} className="font-medium">{f.l}{f.req && <span className="text-red-600 dark:text-red-500"> *</span>}</Label>
                  {f.t === "switch" ? <Switch id={"f-" + f.k} checked={v[f.k] !== false} onCheckedChange={x => set(f.k, x)} />
                    : f.t === "select" ? (
                      <Select value={v[f.k] ? String(v[f.k]) : "__none"} onValueChange={x => set(f.k, x)}>
                        <SelectTrigger id={"f-" + f.k}><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="__none">None</SelectItem>{(f.opts || []).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                      </Select>)
                    : <Input id={"f-" + f.k} type={f.t === "number" ? "number" : "text"} inputMode={f.t === "number" ? "decimal" : undefined} min={f.t === "number" ? 0 : undefined} step="any"
                        placeholder={f.ph} value={v[f.k] ?? ""} onChange={e => set(f.k, e.target.value)} />}
                  {f.help && <p className="text-xs text-gray-500 dark:text-gray-500">{f.help}</p>}
                </div>
              ))}
              {extra}
              {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
            </form>
          </DrawerBody>
          <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">
            <DrawerClose asChild><Button variant="secondary" disabled={busy}>Cancel</Button></DrawerClose>
            <Button type="submit" form="edit-form" isLoading={busy}>{isNew ? "Create" : "Save changes"}</Button>
          </DrawerFooter>
        </DrawerContent>
      ) : null}
    </Drawer>
  );
}
