// Team → Documents: staff papers with expiry dates (files in the private "staff-docs" bucket), required documents (compliance)
// and the onboarding checklist. Same data as the previous back office (skwyd/pages/StaffDocs.tsx): table staff_docs, settings
// "staff_docs_settings", users.onboarding. A deleted document keeps its file, so it can be restored.
import { useRef, useState } from "react";
import { RiAddLine, RiSettings3Line } from "@remixicon/react";
import { put, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { addDays, d10s, dmy, today } from "@/skwyd/pages/em";
import { DEF, DOC_TYPES } from "@/skwyd/pages/staff-docs-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { ProgressBar } from "@/portal/dashboard/src/components/ProgressBar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRoot, TableRow } from "@/portal/dashboard/src/components/Table";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { Textarea } from "@/portal/insights/src/components/Textarea";
import { DateField } from "../ui/Form";
import { Err, None } from "../ui/Sections";
import { RestoreButton } from "../ui/Deleted";
import { useDeleted } from "../ui/deleted-lib";
import { Fld } from "./Team";

type S = Record<string, Row[]>;
const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
let CO: string | null = null;
const company = async () => { if (CO) return CO; const r = await sb.rpc("skwyd_company"); if (r.error || !r.data) throw r.error || new Error("no company"); return CO = r.data as string; };

export default function StaffDocs() {
  const s = useS(["staff_docs", "users", "settings"]), del = useDeleted({ col: "staff_docs", what: "documents", name: d => String(d.docType || "Document") + " · " + String(s?.users.find(u => u.id === d.employeeId)?.name || "—"), sub: d => [d.number, d.expiresOn ? "expires " + String(d.expiresOn).slice(0, 10) : ""].filter(Boolean).join(" · ") });
  const [tab, setTab] = useState("expiring"), [form, setForm] = useState<Row | null | undefined>(undefined), [setOpen, setSetOpen] = useState(false), [onb, setOnb] = useState<Row | null>(null), [err, setErr] = useState("");
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const st = { ...DEF, ...((s.settings.find(x => x.id === "staff_docs_settings") as any) || {}) };
  const docs = s.staff_docs.filter(d => !d.deleted).sort((a, b) => String(a.expiresOn || "9999").localeCompare(String(b.expiresOn || "9999"))), gone = s.staff_docs.filter(d => d.deleted);
  const t = today(), state = (d: Row) => { if (!d.expiresOn) return "ok"; const e = d10s(d.expiresOn); return e < t ? "expired" : e <= addDays(t, +st.remindDays || 30) ? "soon" : "ok"; };
  const tag = (d: Row) => { const x = state(d), e = d.expiresOn ? dmy(d.expiresOn) : ""; return x === "expired" ? <Badge variant="error">Expired {e}</Badge> : x === "soon" ? <Badge variant="warning">Expires {e}</Badge> : e ? <Badge variant="success">Valid to {e}</Badge> : <span className="text-gray-500">No expiry</span>; };
  const emps = s.users.filter(u => live(u) && !isAdminRow(u)).sort((a, b) => String(a.name).localeCompare(String(b.name))), byId = Object.fromEntries(s.users.map(u => [u.id, u]));
  const alert = docs.filter(d => state(d) !== "ok"), rows = del.on ? gone : tab === "expiring" ? alert : docs;
  const missing = (u: Row) => st.required.filter((x: string) => !docs.some(d => d.employeeId === u.id && d.docType === x && state(d) !== "expired"));
  const view = async (d: Row) => { const w = window.open("", "_blank"); try { const { data, error } = await sb.storage.from("staff-docs").createSignedUrl(d.filePath, 300); if (error) throw error; if (w) w.location.assign(data.signedUrl); else location.assign(data.signedUrl); } catch { w?.close(); setErr("Couldn't open the file."); } };
  const Emp = ({ u }: { u?: Row }) => <><span className="block font-medium text-gray-900 dark:text-gray-50">{u?.name || "—"}</span><span className="text-xs text-gray-500">{u?.jobTitle || ""}</span></>;
  return (
    <>
      <div className="mb-4">{del.button(gone)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {del.on ? <span /> :
          <Tabs value={tab} onValueChange={setTab}><TabsList variant="solid">{[["expiring", `Expiring & expired (${alert.length})`], ["all", "All documents"], ["compliance", "Compliance"], ["onboarding", "Onboarding"]].map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList></Tabs>}
        <div className="flex flex-wrap gap-2">{!del.on && <><Button variant="secondary" className="gap-2" onClick={() => setSetOpen(true)}><RiSettings3Line className="-ml-1 size-4" aria-hidden="true" />Settings</Button>
          <Button className="gap-2" onClick={() => setForm(null)}><RiAddLine className="-ml-1 size-4" aria-hidden="true" />Add document</Button></>}</div>
      </div>
      <Err t={err} />
      <div className="mt-4">
        {!del.on && tab === "compliance" ? (!emps.length ? <None t="No employees yet." /> : <>
          <TableRoot><Table>
            <TableHead><TableRow><TableHeaderCell>Employee</TableHeaderCell>{st.required.map((x: string) => <TableHeaderCell key={x}>{x}</TableHeaderCell>)}<TableHeaderCell className="text-right">Complete</TableHeaderCell></TableRow></TableHead>
            <TableBody>{emps.map(u => { const miss = missing(u); return <TableRow key={u.id}><TableCell><Emp u={u} /></TableCell>
              {st.required.map((x: string) => { const d = docs.filter(y => y.employeeId === u.id && y.docType === x).sort((a, b) => String(b.expiresOn || "9999").localeCompare(String(a.expiresOn || "9999")))[0]; return <TableCell key={x}>{d ? tag(d) : <Badge variant="error">Missing</Badge>}</TableCell>; })}
              <TableCell className="text-right font-semibold tabular-nums text-gray-900 dark:text-gray-50">{st.required.length ? Math.round((st.required.length - miss.length) / st.required.length * 100) : 100}%</TableCell></TableRow>; })}</TableBody>
          </Table></TableRoot><p className="mt-2 text-xs text-gray-500">Required documents are set in Settings. A document counts while it hasn't expired.</p></>)
        : !del.on && tab === "onboarding" ? (!emps.length ? <None t="No employees yet." /> : <>
          <TableRoot><Table>
            <TableHead><TableRow>{["Employee", "Hire date", "Progress", "Next step"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}</TableRow></TableHead>
            <TableBody>{emps.map(u => { const o = u.onboarding || {}, n = st.checklist.length, d = st.checklist.filter((i: string) => o[i]).length, next = st.checklist.find((i: string) => !o[i]);
              return <TableRow key={u.id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-900" onClick={() => setOnb(u)}><TableCell><Emp u={u} /></TableCell><TableCell>{u.hireDate ? dmy(u.hireDate) : "—"}</TableCell>
                <TableCell><div className="flex items-center gap-3"><ProgressBar className="w-40" variant={d === n ? "success" : "default"} value={n ? d / n * 100 : 100} /><span className="tabular-nums">{d}/{n}</span></div></TableCell>
                <TableCell>{next || <Badge variant="success">Done</Badge>}</TableCell></TableRow>; })}</TableBody>
          </Table></TableRoot><p className="mt-2 text-xs text-gray-500">Open an employee to tick their steps. Edit the checklist in Settings.</p></>)
        : !rows.length ? <None t={del.on ? "No deleted documents." : tab === "expiring" ? `Nothing expiring in the next ${+st.remindDays || 30} days.` : "No documents yet. Add IDs, contracts and health certificates with their expiry dates."} /> :
          <TableRoot><Table>
            <TableHead><TableRow>{["Employee", "Document", "Number", "Issued", "Status", "File"].map(h => <TableHeaderCell key={h}>{h}</TableHeaderCell>)}<TableHeaderCell /></TableRow></TableHead>
            <TableBody>{rows.map(d => <TableRow key={d.id}><TableCell><Emp u={byId[d.employeeId]} /></TableCell>
              <TableCell>{d.docType}{d.note && <span className="block text-xs text-gray-500">{d.note}</span>}</TableCell><TableCell>{d.number || "—"}</TableCell><TableCell>{d.issuedOn ? dmy(d.issuedOn) : "—"}</TableCell><TableCell>{tag(d)}</TableCell>
              <TableCell>{d.filePath ? <Button variant="secondary" className="py-1" onClick={() => { void view(d); }}>View</Button> : "—"}</TableCell>
              <TableCell className="text-right">{del.on ? <RestoreButton busy={del.busy === d.id} onClick={() => { void del.back(d); }} /> : <Button variant="secondary" className="py-1" onClick={() => setForm(d)}>Edit</Button>}</TableCell></TableRow>)}</TableBody>
          </Table></TableRoot>}
      </div>
      {form !== undefined && <DocForm d={form} s={s} types={[...new Set([...st.required, ...DOC_TYPES])] as string[]} onClose={() => setForm(undefined)} />}
      {setOpen && <DocSettings st={st} onClose={() => setSetOpen(false)} />}
      {onb && <Onboarding u={onb} steps={st.checklist} onClose={() => setOnb(null)} />}
    </>
  );
}

function DocForm({ d, s, types, onClose }: { d: Row | null; s: S; types: string[]; onClose: () => void }) {
  const [v, setV] = useState({ emp: d?.employeeId || "", type: d?.docType || "", no: d?.number || "", iss: d10s(d?.issuedOn), exp: d10s(d?.expiresOn), note: d?.note || "" });
  const [file, setFile] = useState<File | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), inp = useRef<HTMLInputElement>(null);
  const set = (k: string, x: string) => setV(p => ({ ...p, [k]: x }));
  async function save() {
    if (!v.emp) return setErr("Choose the employee."); if (!v.type.trim()) return setErr("Name the document."); if (file && file.size > 10485760) return setErr("The file is bigger than 10 MB.");
    if (v.iss && v.exp && v.exp < v.iss) return setErr("Expires must be after Issued.");
    setBusy(true); setErr("");
    try {
      const did = d?.id || "doc_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const data: any = { employeeId: v.emp, docType: v.type.trim(), number: v.no.trim() || null, issuedOn: v.iss || null, expiresOn: v.exp || null, note: v.note.trim() || null };
      if (file) { const path = `${await company()}/${v.emp}/${did}-${Date.now().toString(36)}.${(file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
        const up = await sb.storage.from("staff-docs").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false }); if (up.error) throw up.error;
        if (d?.filePath) sb.storage.from("staff-docs").remove([d.filePath]).catch(() => {});
        data.filePath = path; data.fileName = file.name; }
      if (!d) data.deleted = false;
      await put("staff_docs", did, data); onClose();
    } catch { setErr("Couldn't save. Check your connection."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{d ? "Edit document" : "Add document"}</DialogTitle></DialogHeader>
          <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Fld l="Employee"><Select value={v.emp} onValueChange={x => set("emp", x)} disabled={!!d}><SelectTrigger aria-label="Employee"><SelectValue placeholder="Choose…" /></SelectTrigger>
              <SelectContent>{s.users.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(u => <SelectItem key={u.id} value={u.id}>{String(u.name)}</SelectItem>)}</SelectContent></Select></Fld>
            <Fld l="Document"><Input list="sdTypes" placeholder="e.g. Health certificate" value={v.type} onChange={e => set("type", e.target.value)} /><datalist id="sdTypes">{types.map(x => <option key={x} value={x} />)}</datalist></Fld>
            <Fld l="Number"><Input value={v.no} onChange={e => set("no", e.target.value)} /></Fld>
            <Fld l="Issued"><DateField value={v.iss} onChange={x => set("iss", x)} /></Fld>
            <Fld l="Expires"><DateField value={v.exp} onChange={x => set("exp", x)} /></Fld><div />
            <div className="sm:col-span-2"><Fld l="File" help="PDF or photo, up to 10 MB.">
              <div role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter") inp.current?.click(); }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) setFile(f); }} onClick={() => inp.current?.click()}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-dashed border-gray-300 px-4 py-4 text-sm text-gray-600 hover:border-blue-500 dark:border-gray-700 dark:text-gray-400">
                <span className="truncate">{file ? file.name : d?.fileName ? "Current file: " + d.fileName : "Drop a file here or browse"}</span><span className="font-medium text-blue-600 dark:text-blue-500">{file || d?.fileName ? "Replace" : "Browse"}</span></div>
              <input ref={inp} type="file" hidden accept="image/*,application/pdf" onChange={e => setFile(e.target.files?.[0] || null)} /></Fld></div>
            <div className="sm:col-span-2"><Fld l="Note"><Input value={v.note} onChange={e => set("note", e.target.value)} /></Fld></div>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{d && <Button type="button" variant="destructive" onClick={async () => { if (!sure) return setSure(true); try { await put("staff_docs", d.id, { deleted: true }); onClose(); } catch { setErr("Couldn't delete."); } }}>{sure ? "Delete for sure?" : "Delete"}</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

function DocSettings({ st, onClose }: { st: any; onClose: () => void }) {
  const [req, setReq] = useState(st.required.join("\n")), [days, setDays] = useState(String(+st.remindDays || 30)), [ck, setCk] = useState(st.checklist.join("\n")), [err, setErr] = useState("");
  const lines = (v: string) => [...new Set(v.split("\n").map(x => x.trim()).filter(Boolean))];
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <form noValidate onSubmit={e => { e.preventDefault(); void put("settings", "staff_docs_settings", { required: lines(req), remindDays: +days || 30, checklist: lines(ck) }).then(onClose, () => setErr("Couldn't save.")); }}>
          <DialogHeader><DialogTitle>Documents & onboarding settings</DialogTitle></DialogHeader>
          <div className="mt-4 space-y-5">
            <Fld l="Required documents (one per line)"><Textarea rows={4} value={req} onChange={e => setReq(e.target.value)} /></Fld>
            <Fld l="Warn before expiry (days)"><Input type="number" min={1} value={days} onChange={e => setDays(e.target.value)} /></Fld>
            <Fld l="Onboarding checklist (one step per line)"><Textarea rows={7} value={ck} onChange={e => setCk(e.target.value)} /></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

/** an employee's onboarding steps, ticked one by one (users.onboarding: { step: date ticked }) */
function Onboarding({ u, steps, onClose }: { u: Row; steps: string[]; onClose: () => void }) {
  const [o, setO] = useState<Record<string, any>>(() => ({ ...(u.onboarding || {}) })), [err, setErr] = useState("");
  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); void put("users", u.id, { onboarding: o }).then(onClose, () => setErr("Couldn't save.")); }}>
          <DialogHeader><DialogTitle>Onboarding · {u.name}</DialogTitle><DialogDescription className="mt-1 text-sm">Tick each step as it's done.</DialogDescription></DialogHeader>
          <div className="mt-4 space-y-2">{!steps.length ? <None t="No steps yet. Add them in Settings." /> : steps.map(x => <Label key={x} className="flex cursor-pointer items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 dark:border-gray-800">
            <Checkbox checked={!!o[x]} onCheckedChange={c => setO(m => { const n = { ...m }; if (c === true) n[x] = new Date().toISOString(); else delete n[x]; return n; })} />{x}</Label>)}</div>
          <Err t={err} />
          <DialogFooter className="mt-6"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit">Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}
