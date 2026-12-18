// Team → Tasks: tasks given to employees (or everyone at a store), done in the team app. Same table and rules as the previous
// back office (skwyd/pages/Tasks.tsx): table tasks; deleted tasks can be restored.
import { useState } from "react";
import { RiAddLine } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { coSet, isoNow } from "@/lib/util";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { d10s, dmy, inBrand, today, who } from "@/skwyd/pages/em";
import { tzOf } from "@/skwyd/ui/date-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { DateField } from "../ui/Form";
import { Err, None } from "../ui/Sections";
import { RestoreButton } from "../ui/Deleted";
import { useDeleted } from "../ui/deleted-lib";
import { Fld, StoreFilter } from "./Team";

type S = Record<string, Row[]>;

export default function Tasks() {
  const s = useS(["tasks", "users", "branches", "brands", "settings"]), { staff } = useAuth(), del = useDeleted({ col: "tasks", what: "tasks" });
  const [tab, setTab] = useState("open"), [br, setBr] = useState(""), [brand, setBrand] = useState(""), [q, setQ] = useState(""), [form, setForm] = useState<Row | null | undefined>(undefined), [err, setErr] = useState("");
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const all = s.tasks.filter(t => !t.deleted), gone = s.tasks.filter(t => t.deleted);
  const n = (k: string) => all.filter(t => k === "all" || (k === "done") === (t.status === "done")).length;
  const whoOf = (t: Row) => (t.assigneeIds || []).length ? t.assigneeIds.map((id: string) => s.users.find(u => u.id === id)?.name || "—").join(", ") : t.branchId ? "Everyone at " + (s.branches.find(b => b.id === t.branchId)?.name || "") : "Everyone";
  const tdy = today(tzOf(s.settings.find(x => x.id === "company") || coSet()));
  const late = (t: Row) => t.status !== "done" && t.dueDay && d10s(t.dueDay) < tdy, qq = q.trim().toLowerCase();
  const rows = (del.on ? gone : all.filter(t => tab === "all" || (tab === "done") === (t.status === "done")))
    .filter(t => (!brand || !t.branchId || inBrand(s.branches, t.branchId, brand)) && (!br || t.branchId === br || (t.assigneeIds || []).some((id: string) => (s.users.find(u => u.id === id)?.branchIds || []).includes(br))) && (!qq || (t.title + " " + (t.notes || "")).toLowerCase().includes(qq)))
    .sort((a, b) => (+(a.status === "done") - +(b.status === "done")) || String(a.dueDay || "9999").localeCompare(String(b.dueDay || "9999")) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const toggle = async (t: Row) => { const done = t.status !== "done"; setErr(""); try { await put("tasks", t.id, { status: done ? "done" : "open", doneAt: done ? isoNow() : null, doneBy: done ? who(staff) : null }); } catch { setErr("Couldn't save."); } };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {del.on ? <h2 className="font-semibold text-gray-900 dark:text-gray-50">Deleted tasks</h2> :
          <Tabs value={tab} onValueChange={setTab}><TabsList variant="solid">{[["open", `Open (${n("open")})`], ["done", `Done (${n("done")})`], ["all", `All (${n("all")})`]].map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList></Tabs>}
        <div className="flex gap-2">{del.button(gone.length)}{!del.on && <Button className="gap-2" onClick={() => setForm(null)}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />New task</Button>}</div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2"><Searchbar type="search" placeholder="Search tasks..." className="w-full sm:w-60" value={q} onChange={e => setQ(e.target.value)} /><StoreFilter s={s} brand={brand} setBrand={setBrand} branch={br} setBranch={setBr} /></div>
      <Err t={err} />
      <div className="mt-4">{!rows.length ? <None t={del.on ? "No deleted tasks." : all.length ? "Nothing here." : "No tasks yet. Employees see their tasks in the team app and tick them when done."} /> :
        <TableRoot><Table>
          <TableHead><TableRow>{["Task", "Given to", "Due", "Status"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
          <TableBody>{rows.map(t => (
            <TableRow key={t.id} tabIndex={del.on ? undefined : 0} className={del.on ? "" : "cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900"} onClick={() => { if (!del.on) setForm(t); }} onKeyDown={e => { if (!del.on && e.key === "Enter") setForm(t); }}>
              <TableCell className="whitespace-normal"><span className="block font-medium text-gray-900 dark:text-gray-50">{t.title}</span>{t.notes && <span className="text-xs text-gray-500">{String(t.notes).slice(0, 90)}</span>}</TableCell>
              <TableCell className="whitespace-normal">{whoOf(t)}</TableCell><TableCell>{t.dueDay ? <span className={late(t) ? "font-semibold text-red-600 dark:text-red-500" : ""}>{dmy(t.dueDay)}</span> : "—"}</TableCell>
              <TableCell>{t.status === "done" ? <><Badge variant="success">Done</Badge><span className="block text-xs text-gray-500">{t.doneBy || ""}{t.doneAt ? " · " + dmy(t.doneAt) : ""}</span></> : late(t) ? <Badge variant="error">Late</Badge> : <Badge variant="warning">Open</Badge>}</TableCell>
              <TableCell className="text-right">{del.on ? <RestoreButton busy={del.busy === t.id} onClick={() => { void del.back(t); }} /> : <Button variant="secondary" className="py-1" onClick={e => { e.stopPropagation(); void toggle(t); }}>{t.status === "done" ? "Reopen" : "Mark done"}</Button>}</TableCell>
            </TableRow>))}</TableBody>
        </Table></TableRoot>}</div>
      {form !== undefined && <TaskForm t={form} s={s} by={who(staff)} onClose={() => setForm(undefined)} />}
    </>
  );
}

function TaskForm({ t, s, by, onClose }: { t: Row | null; s: S; by: string; onClose: () => void }) {
  const [v, setV] = useState({ title: t?.title || "", notes: t?.notes || "", br: t?.branchId || "", due: d10s(t?.dueDay) }), [on, setOn] = useState<string[]>(t?.assigneeIds || []), [q, setQ] = useState("");
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const emps = s.users.filter(u => live(u) && u.active !== false && u.role !== "owner" && u.role !== "admin").sort((a, b) => String(a.name).localeCompare(String(b.name)));
  async function save() {
    if (!v.title.trim()) return setErr("Enter the task.");
    const d = { title: v.title.trim(), notes: v.notes.trim() || null, branchId: v.br || null, dueDay: v.due || null, assigneeIds: on };
    setBusy(true);
    try { const id = t?.id || newId("tk"); await put("tasks", id, t ? d : { ...d, status: "open", createdBy: by, deleted: false }); onClose(); }
    catch { setErr("Couldn't save the task."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{t ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <div className="sm:col-span-2"><Fld l="Task"><Input autoFocus maxLength={200} placeholder="e.g. Clean the fryer" value={v.title} onChange={e => set("title", e.target.value)} /></Fld></div>
            <div className="sm:col-span-2"><Fld l="Notes"><Textarea rows={3} value={v.notes} onChange={e => set("notes", e.target.value)} /></Fld></div>
            <Fld l="Store"><Select value={v.br || "all"} onValueChange={x => set("br", x === "all" ? "" : x)}><SelectTrigger aria-label="Store"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All stores</SelectItem>{s.branches.filter(b => live(b) && b.active !== false).map(b => <SelectItem key={b.id} value={b.id}>{String(b.name)}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld l="Due date"><DateField value={v.due} onChange={x => set("due", x)} /></Fld>
            <div className="sm:col-span-2"><Fld l="Given to" help="None chosen: everyone at the store.">
              <div className="rounded-md border border-gray-300 dark:border-gray-800"><div className="border-b border-gray-200 p-1.5 dark:border-gray-800"><Input type="search" placeholder="Search employees" value={q} onChange={e => setQ(e.target.value)} /></div>
                <div className="max-h-48 overflow-y-auto p-1.5">{emps.filter(u => !q || String(u.name).toLowerCase().includes(q.toLowerCase())).map(u => <Label key={u.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-900">
                  <Checkbox checked={on.includes(u.id)} onCheckedChange={c => setOn(c === true ? [...on, u.id] : on.filter(x => x !== u.id))} />{u.name}{u.jobTitle && <span className="text-gray-500">{u.jobTitle}</span>}</Label>)}</div></div></Fld></div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{t && <Button type="button" variant="destructive" onClick={async () => { if (!sure) return setSure(true); try { await put("tasks", t.id, { deleted: true }); onClose(); } catch { setErr("Couldn't delete the task."); } }}>{sure ? "Delete for sure?" : "Delete"}</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
