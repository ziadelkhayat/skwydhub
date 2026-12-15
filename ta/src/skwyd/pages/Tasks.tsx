import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiCloseLine } from "@remixicon/react";
import { FilterSelect, inSel, selList } from "@/components/tremor/data-table/FilterSelect";
import { Searchbar } from "@/components/tremor/Searchbar";
import { Label } from "@/components/tremor/Label";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { SelectNative } from "@/components/tremor/SelectNative";
// Employee Management → Tasks: tasks given to employees (or everyone at a store), done in the Employee App. Same table and rules as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { tzOf } from "../ui/date-lib";
import { d10s, dmy, today, who } from "./em";
import { Checkbox } from "@/components/tremor/Checkbox";
import { isoNow } from "@/lib/util";
import { rowKeys, rowRing } from "@/lib/row-keys";
import { t as tr, tc, nm, ltr } from "@/lib/i18n";

export default function TasksPage() {
  const s = useS(["tasks", "users", "branches", "brands", "settings"]), { staff } = useAuth();
  const [tab, setTab] = useState("open"), [br, setBr] = useState(""), [brand, setBrand] = useState(""), [q, setQ] = useState(""), [form, setForm] = useState<Row | null | undefined>(undefined);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const all = s.tasks.filter(t => !t.deleted), stores = s.branches.filter(b => live(b) && b.active !== false && inSel(brand, b.brandId));
  const n = (k: string) => all.filter(t => k === "all" || (k === "done") === (t.status === "done")).length;
  const whoOf = (t: Row) => (t.assigneeIds || []).length ? t.assigneeIds.map((id: string) => s.users.find(u => u.id === id)?.name || "—").join(tr(", ")) : t.branchId ? tr("Everyone at {store}", { store: nm(s.branches.find(b => b.id === t.branchId)) }) : tr("Everyone");
  const tdy = today(tzOf(s.settings.find(x => x.id === "company")));   // late after the due day in the business's time zone
  const late = (t: Row) => t.status !== "done" && t.dueDay && d10s(t.dueDay) < tdy;
  const qq = q.trim().toLowerCase();
  const rows = all.filter(t => (tab === "all" || (tab === "done") === (t.status === "done")) && (!brand || !t.branchId || stores.some(b => b.id === t.branchId)) && (!br || selList(br).includes(t.branchId) || (t.assigneeIds || []).some((id: string) => (s.users.find(u => u.id === id)?.branchIds || []).some((b: string) => selList(br).includes(b)))) && (!qq || (t.title + " " + (t.notes || "")).toLowerCase().includes(qq)))
    .sort((a, b) => (+(a.status === "done") - +(b.status === "done")) || String(a.dueDay || "9999").localeCompare(String(b.dueDay || "9999")) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const toggle = async (t: Row) => { const done = t.status !== "done"; try { await put("tasks", t.id, { status: done ? "done" : "open", doneAt: done ? isoNow() : null, doneBy: done ? who(staff) : null }); } catch { toast("Couldn't save.", "error"); } };
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Tasks")} />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <SegTabs value={tab} onChange={setTab} items={[["open", tr("Open ({n})", { n: n("open") })], ["done", tr("Done ({n})", { n: n("done") })], ["all", tr("All ({n})", { n: n("all") })]]} />
          <div className="flex w-full flex-col gap-2 sm:w-fit sm:flex-row sm:items-center">
            <Searchbar type="search" className="w-full sm:max-w-[250px] sm:[&>input]:h-[30px]" placeholder={tr("Search…")} value={q} onChange={e => setQ(e.target.value)} />
            <FilterSelect multiple title={tr("Brand")} value={brand} onChange={v => { setBrand(v); setBr(""); }} all={tr("All Brands")} options={s.brands.filter(b => !b.deleted).map(b => ({ value: String(b.id), label: nm(b) }))} />
            <FilterSelect multiple title={tr("Store")} value={br} onChange={v => setBr(v)} all={tr("All Stores")} options={stores.map(b => ({ value: String(b.id), label: nm(b) }))} />
            <Button type="button" onClick={() => setForm(null)} className="gap-2"><RiAddLine className="size-5" />{tr("New Task")}</Button></div>
        </div>
        <div className="relative overflow-x-auto">
          {!rows.length ? <EmptyState text={all.length ? tr("Nothing here.") : tr("No tasks yet. Employees see their tasks in the Employee App and tick them when done.")} />
            : <Table className="min-w-full"><TableHead><TableRow>{["Task", "Given To", "Due", "Status"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
              <TableBody>{rows.map(t => <TableRow key={t.id} className={"group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900 " + rowRing} onClick={() => setForm(t)} {...rowKeys(() => setForm(t))}>
                <TableCell className="whitespace-normal"><span className="block font-medium text-gray-900 dark:text-gray-50">{t.title}</span>{t.notes && <span className="text-xs text-gray-500 dark:text-gray-400">{String(t.notes).slice(0, 90)}</span>}</TableCell>
                <TableCell className="whitespace-normal">{whoOf(t)}</TableCell><TableCell>{t.dueDay ? <span className={late(t) ? "font-semibold text-red-600 dark:text-red-500" : ""}>{ltr(dmy(t.dueDay))}</span> : "—"}</TableCell>
                <TableCell>{t.status === "done" ? <><Badge variant="success">{tr("Done")}</Badge><span className="block text-xs text-gray-500 dark:text-gray-400">{t.doneBy || ""}{t.doneAt ? " · " + ltr(dmy(t.doneAt)) : ""}</span></> : late(t) ? <Badge variant="error">{tr("Late")}</Badge> : <Badge variant="warning">{tc("Open", "status")}</Badge>}</TableCell>
                <TableCell className="text-end"><Button type="button" variant="secondary" onClick={e => { e.stopPropagation(); void toggle(t); }} className="gap-1.5 px-2.5 py-1.5">{t.status === "done" ? tr("Reopen") : tr("Mark Done")}</Button></TableCell></TableRow>)}</TableBody></Table>}
        </div>
      </div>
      {form !== undefined && <TaskForm t={form} s={s} by={who(staff)} onClose={() => setForm(undefined)} />}
    </>
  );
}

function TaskForm({ t, s, by, onClose }: { t: Row | null; s: S; by: string; onClose: () => void }) {
  const [v, setV] = useState({ title: t?.title || "", notes: t?.notes || "", br: t?.branchId || "", due: d10s(t?.dueDay) }), [on, setOn] = useState<string[]>(t?.assigneeIds || []), [q, setQ] = useState("");
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  const emps = s.users.filter(u => live(u) && u.active !== false && u.role !== "owner" && u.role !== "admin").sort((a, b) => String(a.name).localeCompare(String(b.name)));
  async function save() {
    if (!v.title.trim()) return setErr(tr("Enter the task."));
    const d = { title: v.title.trim(), notes: v.notes.trim() || null, branchId: v.br || null, dueDay: v.due || null, assigneeIds: on };
    setBusy(true);
    try { const id = t?.id || newId("tk"); await put("tasks", id, t ? d : { ...d, status: "open", createdBy: by, deleted: false }); toast(t ? tr("Task saved") : tr("Task added")); onClose(); }
    catch { setErr(tr("Couldn't save the task.")); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{t ? tr("Edit Task") : tr("New Task")}</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <F l={tr("Task")} req full><Input autoFocus maxLength={200} placeholder={tr("e.g. Clean the fryer")} value={v.title} onChange={e => set("title", e.target.value)} /></F>
          <F l={tr("Notes")} full><Textarea rows={3} value={v.notes} onChange={e => set("notes", e.target.value)} /></F>
          <F l={tr("Store")}><SelectNative value={v.br} onChange={e => set("br", e.target.value)}><option value="">{tr("All Stores")}</option>{s.branches.filter(b => live(b) && b.active !== false).map(b => <option key={b.id} value={b.id}>{nm(b)}</option>)}</SelectNative></F>
          <F l={tr("Due Date")}><DateInput value={v.due} onChange={x => set("due", x)} /></F>
          <F l={tr("Given To")} full help={tr("None chosen: everyone at the store.")}>
            <div className="rounded-md border border-gray-300 shadow-sm dark:border-gray-800"><div className="border-b border-gray-200 p-1.5 dark:border-gray-800"><Input type="search" placeholder={tr("Search employees")} value={q} onChange={e => setQ(e.target.value)} /></div>
              <div className="max-h-48 overflow-y-auto p-1.5">{emps.filter(u => !q || String(u.name).toLowerCase().includes(q.toLowerCase())).map(u => <Label key={u.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-900">
                <Checkbox checked={on.includes(u.id)} onCheckedChange={c => setOn(c ? [...on, u.id] : on.filter(x => x !== u.id))} />{u.name}{u.jobTitle && <span className="text-gray-500 dark:text-gray-400">{u.jobTitle}</span>}</Label>)}</div></div></F>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {t && <Button variant="destructive" type="button" className="sm:me-auto" onClick={async () => { if (!(await askYes(tr("Delete the task {title}?", { title: t.title }), "Delete", true))) return; try { await put("tasks", t.id, { deleted: true }); toast(tr("Task deleted")); onClose(); } catch { toast(tr("Couldn't delete the task."), "error"); } }}>{tr("Delete")}</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : tr("Save")}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
