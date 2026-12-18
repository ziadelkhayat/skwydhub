// Form pieces shared by the portal's dialogs: a labelled row, a date field (the template's date picker, yyyy-mm-dd
// values), a row of checkboxes and a searchable checkbox list.
import { Info } from "./Info";
import { useState } from "react";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { DatePicker } from "@/portal/dashboard/src/components/DatePicker";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { dateOf, isoOf } from "../marketing-lib";

/** a labelled form row, as the templates lay out their forms */
export function Fld({ id, l, req, help, full, children }: { id?: string; l: string; req?: boolean; help?: string; full?: boolean; children: React.ReactNode }) {
  return (
    <div className={cx("flex flex-col space-y-2", full && "sm:col-span-2")}>
      <span className="flex items-center gap-1.5"><Label htmlFor={id} className="font-medium">{l}{req && <span className="text-red-600 dark:text-red-500"> *</span>}</Label><Info text={help} /></span>
      {children}
    </div>
  );
}
/** a yyyy-mm-dd value in the template's date picker */
export const DateField = ({ id, value, onChange, ph }: { id?: string; value: string; onChange: (v: string) => void; ph?: string }) =>
  <DatePicker id={id} value={dateOf(value)} onChange={d => onChange(isoOf(d))} placeholder={ph || "Select date"} className="w-full" />;
/** checkboxes in a row (order types, days) */
export const Checks = ({ opts, value, onChange }: { opts: [string, string][]; value: string[]; onChange: (v: string[]) => void }) => (
  <div className="flex flex-wrap gap-x-5 gap-y-2">{opts.map(([k, t]) => (
    <Label key={k} className="flex items-center gap-2"><Checkbox checked={value.includes(k)} onCheckedChange={c => onChange(c === true ? [...value, k] : value.filter(x => x !== k))} />{t}</Label>))}</div>);
/** a searchable list of checkboxes (items, stores) */
export function CheckList({ opts, value, onChange, empty = "Nothing to pick yet." }: { opts: [string, string][]; value: string[]; onChange: (v: string[]) => void; empty?: string }) {
  const [q, setQ] = useState(""), vis = opts.filter(o => !q || o[1].toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="rounded-md border border-gray-300 dark:border-gray-800">
      {opts.length > 8 && <div className="border-b border-gray-200 p-1.5 dark:border-gray-800"><Input type="search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></div>}
      <div className="max-h-48 overflow-y-auto p-1.5">{!opts.length ? <p className="p-2 text-sm text-gray-500">{empty}</p> : vis.map(([id, t]) => (
        <Label key={id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-900">
          <Checkbox checked={value.includes(id)} onCheckedChange={c => onChange(c === true ? [...value, id] : value.filter(x => x !== id))} />{t}</Label>))}</div>
      {value.length > 0 && <p className="border-t border-gray-200 px-3 py-1.5 text-xs text-gray-500 dark:border-gray-800">{value.length} selected</p>}
    </div>
  );
}
