import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiCloseLine, RiSettings5Line } from "@remixicon/react";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
import { ProgressBar } from "@/components/tremor/ProgressBar";
import { SelectNative } from "@/components/tremor/SelectNative";
// Employee Management → Documents & Onboarding: papers with expiry dates (files in the private "staff-docs" bucket), required documents,
// compliance and the onboarding checklist. Same data, tabs and rules as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { Textarea } from "@/components/tremor/Textarea";
import { put, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { useRef, useState } from "react";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { DateInput } from "../ui/DateInput";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { SegTabs } from "../ui/SegTabs";
import { toast } from "../ui/toast-lib";
import { addDays, d10s, dmy, today } from "./em";
import { DEF, DOC_TYPES, docName } from "./staff-docs-lib";
import { t as tr, ltr } from "@/lib/i18n";

const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
let CO: string | null = null;
const company = async () => { if (CO) return CO; const r = await sb.rpc("skwyd_company"); if (r.error || !r.data) throw r.error || new Error("no company"); return CO = r.data as string; };

export default function StaffDocsPage() {
  const s = useS(["staff_docs", "users", "settings"]);
  const [tab, setTab] = useState("expiring"), [form, setForm] = useState<Row | null | undefined>(undefined), [setOpen, setSetOpen] = useState(false);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const st = { ...DEF, ...((s.settings.find(x => x.id === "staff_docs_settings") as any) || {}) };
  const docs = s.staff_docs.filter(d => !d.deleted).sort((a, b) => String(a.expiresOn || "9999").localeCompare(String(b.expiresOn || "9999")));
  const state = (d: Row) => { if (!d.expiresOn) return "ok"; const e = d10s(d.expiresOn), t = today(); return e < t ? "expired" : e <= addDays(t, +st.remindDays || 30) ? "soon" : "ok"; };
  const tag = (d: Row) => { const x = state(d), e = d.expiresOn ? ltr(dmy(d.expiresOn)) : ""; return x === "expired" ? <Badge variant="error">{tr("Expired {date}", { date: e })}</Badge> : x === "soon" ? <Badge variant="warning">{tr("Expires {date}", { date: e })}</Badge> : e ? <Badge variant="success">{tr("Valid to {date}", { date: e })}</Badge> : <span className="text-gray-500 dark:text-gray-400">{tr("No expiry")}</span>; };
  const emps = s.users.filter(u => live(u) && !isAdminRow(u)).sort((a, b) => String(a.name).localeCompare(String(b.name))), byId = Object.fromEntries(s.users.map(u => [u.id, u]));
  const alert = docs.filter(d => state(d) !== "ok"), rows = tab === "expiring" ? alert : docs;
  const missing = (u: Row) => st.required.filter((t: string) => !docs.some(d => d.employeeId === u.id && d.docType === t && state(d) !== "expired"));
  const view = async (d: Row) => { const w = window.open("", "_blank"); try { const { data, error } = await sb.storage.from("staff-docs").createSignedUrl(d.filePath, 300); if (error) throw error; if (w) w.location.assign(data.signedUrl); else location.assign(data.signedUrl); } catch { w?.close(); toast(tr("Couldn't open the file."), "error"); } };
  const Emp = ({ u }: { u?: Row }) => <><span className="block font-medium text-gray-900 dark:text-gray-50">{u?.name || "—"}</span><span className="text-xs text-gray-500 dark:text-gray-400">{u?.jobTitle || ""}</span></>;
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Documents")} />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-6">
          <SegTabs value={tab} onChange={setTab} items={[["expiring", tr("Expiring & Expired ({n})", { n: alert.length })], ["all", tr("All Documents")], ["compliance", tr("Compliance")], ["onboarding", tr("Onboarding")]]} />
          <div className="flex gap-3"><Button type="button" variant="secondary" onClick={() => setSetOpen(true)} className="gap-2"><RiSettings5Line className="size-5" />{tr("Settings")}</Button><Button type="button" onClick={() => setForm(null)} className="gap-2"><RiAddLine className="size-5" />{tr("Add Document")}</Button></div>
        </div>
        <div className="relative overflow-x-auto">
          {tab === "compliance" ? (!emps.length ? <EmptyState text={tr("No employees yet.")} /> : <Table className="min-w-full"><TableHead><TableRow><TableHeaderCell>{tr("Employee")}</TableHeaderCell>{st.required.map((t: string) => <TableHeaderCell key={t}>{docName(t)}</TableHeaderCell>)}<TableHeaderCell className="text-end">{tr("Complete")}</TableHeaderCell></TableRow></TableHead>
            <TableBody>{emps.map(u => { const miss = missing(u); return <TableRow key={u.id}><TableCell><Emp u={u} /></TableCell>
              {st.required.map((t: string) => { const d = docs.filter(x => x.employeeId === u.id && x.docType === t).sort((a, b) => String(b.expiresOn || "9999").localeCompare(String(a.expiresOn || "9999")))[0]; return <TableCell key={t}>{d ? tag(d) : <Badge variant="error">{tr("Missing")}</Badge>}</TableCell>; })}
              <TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{st.required.length ? Math.round((st.required.length - miss.length) / st.required.length * 100) : 100}%</TableCell></TableRow>; })}</TableBody></Table>)
          : tab === "onboarding" ? (!emps.length ? <EmptyState text={tr("No employees yet.")} /> : <Table className="min-w-full"><TableHead><TableRow>{["Employee", "Hire Date", "Progress", "Next Step"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{emps.map(u => { const o = u.onboarding || {}, n = st.checklist.length, d = st.checklist.filter((i: string) => o[i]).length, next = st.checklist.find((i: string) => !o[i]);
              return <TableRow key={u.id}><TableCell><Emp u={u} /></TableCell><TableCell>{u.hireDate ? ltr(dmy(u.hireDate)) : "—"}</TableCell>
                <TableCell><div className="flex items-center gap-3"><ProgressBar className="w-40" variant={d === n ? "success" : "default"} value={n ? d / n * 100 : 100} /><span dir="ltr">{d}/{n}</span></div></TableCell>
                <TableCell>{next ? docName(next) : <Badge variant="success">{tr("Done")}</Badge>}</TableCell></TableRow>; })}</TableBody></Table>)
          : !rows.length ? <EmptyState text={tab === "expiring" ? tr("Nothing expiring in the next {n} days.", { n: +st.remindDays || 30 }) : tr("No documents yet. Add IDs, contracts and health certificates with their expiry dates.")} />
          : <Table className="min-w-full"><TableHead><TableRow>{["Employee", "Document", "Number", "Issued", "Status", "File"].map(h => <TableHeaderCell key={h}>{tr(h)}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
            <TableBody>{rows.map(d => <TableRow key={d.id}><TableCell><Emp u={byId[d.employeeId]} /></TableCell>
              <TableCell>{docName(d.docType)}{d.note && <span className="block text-xs text-gray-500 dark:text-gray-400">{d.note}</span>}</TableCell><TableCell>{d.number || "—"}</TableCell><TableCell>{d.issuedOn ? ltr(dmy(d.issuedOn)) : "—"}</TableCell><TableCell>{tag(d)}</TableCell>
              <TableCell>{d.filePath ? <Button type="button" variant="secondary" onClick={() => view(d)} className="gap-1.5 px-2 py-1 text-xs">{tr("View")}</Button> : "—"}</TableCell><TableCell className="text-end"><Button type="button" variant="secondary" onClick={() => setForm(d)} className="gap-1.5 px-2 py-1 text-xs">{tr("Edit")}</Button></TableCell></TableRow>)}</TableBody></Table>}
        </div>
        {(tab === "compliance" || tab === "onboarding") && <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500 dark:text-gray-400 sm:px-6 dark:border-gray-800">{tab === "compliance" ? tr("Required documents are set in Settings. A document counts while it hasn't expired.") : tr("Tick the steps on each employee's page. Edit the checklist in Settings.")}</p>}
      </div>
      {form !== undefined && <DocForm d={form} s={s} types={[...new Set([...st.required, ...DOC_TYPES])]} onClose={() => setForm(undefined)} />}
      {setOpen && <SettingsDialog st={st} onClose={() => setSetOpen(false)} />}
    </>
  );
}

export function DocForm({ d, s, types, emp, onClose }: { d: Row | null; s: S; types: string[]; emp?: string; onClose: () => void }) {
  const [v, setV] = useState({ emp: d?.employeeId || emp || "", type: d?.docType || "", no: d?.number || "", iss: d10s(d?.issuedOn), exp: d10s(d?.expiresOn), note: d?.note || "" });
  const [file, setFile] = useState<File | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), inp = useRef<HTMLInputElement>(null);
  const set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  async function save() {
    if (!v.emp) return setErr(tr("Choose the employee.")); if (!v.type.trim()) return setErr(tr("Name the document.")); if (file && file.size > 10485760) return setErr(tr("The file is bigger than 10 MB."));
    if (v.iss && v.exp && v.exp < v.iss) return setErr(tr("Expires must be after Issued."));
    setBusy(true);
    try {
      const did = d?.id || "doc_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const data: any = { employeeId: v.emp, docType: v.type.trim(), number: v.no.trim() || null, issuedOn: v.iss || null, expiresOn: v.exp || null, note: v.note.trim() || null };
      if (file) { const path = `${await company()}/${v.emp}/${did}-${Date.now().toString(36)}.${(file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
        const up = await sb.storage.from("staff-docs").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false }); if (up.error) throw up.error;
        if (d?.filePath) sb.storage.from("staff-docs").remove([d.filePath]).catch(() => {});
        data.filePath = path; data.fileName = file.name; }
      if (!d) data.deleted = false;
      await put("staff_docs", did, data); toast(d ? tr("Document saved") : tr("Document added")); onClose();
    } catch { setErr(tr("Couldn't save. Check your connection.")); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{d ? tr("Edit Document") : tr("Add Document")}</DialogTitle></DialogHeader>
        <form className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
          <F l={tr("Employee")} req><SelectNative disabled={!!d} value={v.emp} onChange={e => set("emp", e.target.value)}><option value="">{tr("Choose…")}</option>{s.users.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</SelectNative></F>
          <F l={tr("Document")} req><Input list="sdTypes" placeholder={tr("e.g. Health Certificate")} value={v.type} onChange={e => set("type", e.target.value)} /><datalist id="sdTypes">{types.map(t => <option key={t} value={t} label={docName(t)} />)}</datalist></F>
          <F l={tr("Number")}><Input value={v.no} onChange={e => set("no", e.target.value)} /></F>
          <F l={tr("Issued")}><DateInput value={v.iss} onChange={x => set("iss", x)} /></F>
          <F l={tr("Expires")}><DateInput value={v.exp} onChange={x => set("exp", x)} /></F>
          <F l={tr("File")} full help={tr("PDF or photo, up to 10 MB.")}>
            <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }} onClick={() => inp.current?.click()}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed border-gray-300 px-4 py-4 text-sm text-gray-600 hover:border-blue-500 dark:border-gray-700 dark:text-gray-400">
              <span className="truncate">{file ? file.name : d?.fileName ? tr("Current file: {name}", { name: d.fileName }) : tr("Drop a file here or browse")}</span><Button variant="secondary" type="button" className="gap-1.5 px-2.5 py-1.5">{file || d?.fileName ? tr("Replace") : tr("Browse")}</Button></div>
            <input ref={inp} type="file" hidden accept="image/*,application/pdf" onChange={e => setFile(e.target.files?.[0] || null)} /></F>
          <F l={tr("Note")} full><Input value={v.note} onChange={e => set("note", e.target.value)} /></F>
          {err && <p className="col-span-full text-sm text-red-600 dark:text-red-500">{err}</p>}
          <div className="col-span-full flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-end">
            {d && <Button variant="destructive" type="button" className="sm:me-auto" onClick={async () => { if (!(await askYes(tr("Delete this document and its file?"), tr("Delete"), true))) return;
              try { if (d.filePath) await sb.storage.from("staff-docs").remove([d.filePath]); await put("staff_docs", d.id, { deleted: true, filePath: null }); toast(tr("Document deleted")); onClose(); } catch { toast(tr("Couldn't delete."), "error"); } }}>{tr("Delete")}</Button>}
            <Button variant="secondary" type="button" onClick={onClose}>{tr("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : tr("Save")}</Button></div>
        </form>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}

function SettingsDialog({ st, onClose }: { st: any; onClose: () => void }) {
  const [req, setReq] = useState(st.required.join("\n")), [days, setDays] = useState(String(+st.remindDays || 30)), [ck, setCk] = useState(st.checklist.join("\n"));
  const lines = (v: string) => [...new Set(v.split("\n").map(x => x.trim()).filter(Boolean))];
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 w-full overflow-y-auto sm:max-w-xl" aria-describedby={undefined}>
        <DialogHeader className="pe-8"><DialogTitle>{tr("Documents & Onboarding Settings")}</DialogTitle></DialogHeader>
        <div className="mt-6 space-y-5">
          <F l={tr("Required Documents (one per line)")}><Textarea rows={4} value={req} onChange={e => setReq(e.target.value)} /></F>
          <F l={tr("Warn Before Expiry (Days)")}><Input type="number" min="1" value={days} onChange={e => setDays(e.target.value)} /></F>
          <F l={tr("Onboarding Checklist (one step per line)")}><Textarea rows={7} value={ck} onChange={e => setCk(e.target.value)} /></F>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>{tr("Cancel")}</Button>
          <Button type="button" onClick={async () => { try { await put("settings", "staff_docs_settings", { required: lines(req), remindDays: +days || 30, checklist: lines(ck) }); toast(tr("Settings saved")); onClose(); } catch { toast(tr("Couldn't save."), "error"); } }}>{tr("Save")}</Button></div>
      <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent>
    </Dialog>);
}
