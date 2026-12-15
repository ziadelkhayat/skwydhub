import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiArrowLeftSLine, RiCloseLine } from "@remixicon/react";
import { PageHead } from "../ui/Record";
import { Section } from "../ui/Section";
import { Label } from "@/components/tremor/Label";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/tremor/Table";
// An employee's page (Employees → a row): details, employment, documents, onboarding checklist (ticks save the date), the last clock-ins,
// roles and stores, with Edit Employee, Create / Change Password, Roles and Stores, the same as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useAuth } from "@/lib/auth-context";
import { put, type Row } from "@/lib/db";
import { sb, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";
import { fmtDateTime, isoNow } from "@/lib/util";
import { createClient } from "@supabase/supabase-js";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { EditDialog } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { CRUD } from "../crud/configs";
import { EmptyState } from "../ui/EmptyState";
import { F } from "../ui/kit";
import { PickDialog } from "../ui/PickDialog";
import { toast } from "../ui/toast-lib";
import { addDays, d10s, dmy, hm, tcHrs, today } from "./em";
import { DocForm } from "./StaffDocs";
import { DEF, DOC_TYPES, docName } from "./staff-docs-lib";
import { t as tr, dLoc, ltr, nm } from "@/lib/i18n";

const roleIds = (u: Row): string[] => u.roleIds?.length ? u.roleIds : u.roleId ? [u.roleId] : [];
const Sec = ({ title, act, children }: { title: React.ReactNode; act?: React.ReactNode; children: React.ReactNode }) => <Section title={title} act={act}>{children}</Section>;
const Info = ({ l, v }: { l: string; v: React.ReactNode }) => <div className="min-w-0"><dt className="text-sm text-gray-500 dark:text-gray-400">{l}</dt><dd className="mt-1 text-sm font-medium break-words text-gray-900 dark:text-gray-50">{v}</dd></div>;
const None = ({ t }: { t: string }) => <p className="text-sm text-gray-500 dark:text-gray-400">{t}</p>;
/** a clock time in the page's language (12-hour, ص/م in Arabic) */
const hmL = (t?: string) => t ? new Date(t).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit" }) : hm(t);

export default function EmployeePage() {
  const s = useS(["users", "roles", "branches", "staff_docs", "settings"]), [sp] = useSearchParams(), nav = useNavigate(), { staff } = useAuth();
  const [pw, setPw] = useState(false), [dlg, setDlg] = useState<"" | "roles" | "stores">(""), [doc, setDoc] = useState<Row | null | undefined>(undefined);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const u = s.users.find(x => x.id === sp.get("id"));
  if (!u) return <><PageBreadcrumb pageTitle={tr("Employees")} /><EmptyState text={tr("This employee wasn't found.")}><Button type="button" variant="secondary" onClick={() => nav("/users")}>{tr("Employees")}</Button></EmptyState></>;
  const st = { ...DEF, ...((s.settings.find(x => x.id === "staff_docs_settings") as any) || {}) }, tc: any = s.settings.find(x => x.id === "timeclock") || {};
  const docs = s.staff_docs.filter(d => !d.deleted && d.employeeId === u.id).sort((a, b) => String(a.expiresOn || "9999").localeCompare(String(b.expiresOn || "9999")));
  const state = (d: Row) => { if (!d.expiresOn) return "ok"; const e = d10s(d.expiresOn), t = today(); return e < t ? "expired" : e <= addDays(t, +st.remindDays || 30) ? "soon" : "ok"; };
  const tag = (d: Row) => { const x = state(d), e = d.expiresOn ? ltr(dmy(d.expiresOn)) : ""; return x === "expired" ? <Badge variant="error">{tr("Expired {date}", { date: e })}</Badge> : x === "soon" ? <Badge variant="warning">{tr("Expires {date}", { date: e })}</Badge> : e ? <Badge variant="success">{tr("Valid to {date}", { date: e })}</Badge> : <span className="text-gray-500 dark:text-gray-400">{tr("No expiry")}</span>; };
  const miss = st.required.filter((t: string) => !docs.some(d => d.docType === t && state(d) !== "expired"));
  const view = async (d: Row) => { const w = window.open("", "_blank"); try { const { data, error } = await sb.storage.from("staff-docs").createSignedUrl(d.filePath, 300); if (error) throw error; if (w) w.location.assign(data.signedUrl); else location.assign(data.signedUrl); } catch { w?.close(); toast(tr("Couldn't open the file."), "error"); } };
  const ob = u.onboarding || {}, ck: string[] = st.checklist || [], obN = ck.filter(i => ob[i]).length;
  const tick = async (i: string, on: boolean) => { const o = { ...ob }; if (on) o[i] = isoNow(); else delete o[i]; try { await put("users", u.id, { onboarding: o }); } catch { toast(tr("Couldn't save."), "error"); } };
  const open = (tc.open || {})[u.id], clock = (tc.log || []).filter((x: any) => x.userId === u.id).sort((a: any, b: any) => String(b.in).localeCompare(String(a.in))).slice(0, 10);
  const bName = (id: string) => nm(s.branches.find(b => b.id === id)) || "—";
  const rs = s.roles.filter(r => roleIds(u).includes(r.id)), picked = (u.branchIds || []).length, brs = picked ? s.branches.filter(b => u.branchIds.includes(b.id)) : s.branches.filter(b => live(b) && b.active !== false);
  // roles and sign-ins: only the owner or an admin (the database refuses anyone else, so nobody gives themselves more access)
  const admin = !staff?.role || ["owner", "admin"].includes(staff.role), canPw = admin && (!u.userId || staff?.role === "owner");
  return (
    <>
      <PageBreadcrumb pageTitle={tr("Employees")} current={u.name} />
      {/* the employee opens on their edit fields (as an item does); access, documents and the rest follow on the same page */}
      <EditDialog key={u.id} cfg={CRUD.users} s={s} row={u} onClose={() => nav("/users")} inline={{
        head: btns => <PageHead back={<><Button asChild variant="secondary" className="gap-1.5 px-2.5 py-1.5"><Link to="/users"><RiArrowLeftSLine className="size-4 rtl:-scale-x-100" />{tr("Employees")}</Link></Button></>} title={<>{u.name}</>} badges={<>{u.deleted && <Badge variant="error">{tr("Deleted")}</Badge>}</>} actions={<>{canPw && <Button type="button" variant="secondary" onClick={() => setPw(true)}>{u.userId ? tr("Change Password") : tr("Create Password")}</Button>}{btns}</>} />,
        after: <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-5 border-t border-gray-200 pt-6 sm:grid-cols-2 lg:grid-cols-4 dark:border-gray-800">
          <Info l={tr("Console Access")} v={u.email ? (u.userId ? tr("Yes") : tr("Not created yet")) : tr("No")} /><Info l={tr("App Access (PIN)")} v={u.hasPin ? tr("Yes") : tr("No")} /><Info l={tr("Created")} v={u.createdAt ? ltr(dmy(isoLocal(u.createdAt))) + " " + hmL(u.createdAt) : fmtDateTime(u.createdAt)} /><Info l={tr("Now")} v={open ? tr("Clocked in since {time}", { time: hmL(open.at) }) : tr("Not clocked in")} /></dl>,
      }} />
      <div className="mt-6 space-y-6">
      <Sec title={tr("Documents")} act={<Button type="button" variant="secondary" onClick={() => setDoc(null)} className="gap-1.5 px-2.5 py-1.5">{tr("Add Document")}</Button>}>
        {miss.length > 0 && <p className="mb-3 text-sm text-red-600 dark:text-red-500">{tr("Missing: {list}", { list: miss.map(docName).join(tr(", ")) })}</p>}
        {!docs.length ? <None t={tr("No documents yet")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Document", "Number", "Status", ""].map(h => <TableHeaderCell key={h}>{h && tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
          {docs.map(d => <TableRow key={d.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{docName(d.docType)}</TableCell><TableCell>{d.number || "—"}</TableCell><TableCell>{tag(d)}</TableCell>
            <TableCell className="text-end whitespace-nowrap">{d.filePath && <Button type="button" variant="secondary" className="gap-1.5 px-2 py-1 text-xs me-2" onClick={() => view(d)}>{tr("View")}</Button>}<Button type="button" variant="secondary" onClick={() => setDoc(d)} className="gap-1.5 px-2 py-1 text-xs">{tr("Edit")}</Button></TableCell></TableRow>)}</TableBody></Table></div>}</Sec>
      <Sec title={<>{tr("Onboarding")} <span dir="ltr" className="ms-1 text-sm font-normal text-gray-500 dark:text-gray-400">{obN}/{ck.length}</span></>}>
        {!ck.length ? <None t={tr("No checklist yet (Documents → Settings)")} /> : <div className="grid gap-3">{ck.map(i => <Label key={i} className="flex cursor-pointer items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
          <Checkbox checked={!!ob[i]} onCheckedChange={(chk) => tick(i, chk === true)} />{docName(i)}{ob[i] && <span className="text-xs text-gray-500 dark:text-gray-400">{ltr(dmy(isoLocal(ob[i])))}</span>}</Label>)}</div>}</Sec>
      <Sec title={tr("Attendance")} act={<Button asChild variant="secondary" className="gap-1.5 px-2.5 py-1.5"><Link to="/time-clock">{tr("Time Clock")}</Link></Button>}>
        {!clock.length ? <None t={tr("No clock-ins yet. Employees clock in and out on the cashier app with their PIN.")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Date", "Store", "Clock In", "Clock Out", "Hours"].map(h => <TableHeaderCell key={h} className={(h === "Hours" ? " text-end" : "")}>{tr(h)}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
          {clock.map((x: any, i: number) => <TableRow key={i} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{ltr(dmy(isoLocal(x.in)))}</TableCell><TableCell>{bName(x.branchId)}</TableCell><TableCell>{hmL(x.in)}</TableCell><TableCell>{hmL(x.out)}</TableCell><TableCell className="text-end">{tcHrs(x).toFixed(2)}</TableCell></TableRow>)}</TableBody></Table></div>}</Sec>
      <Sec title={tr("Roles")} act={admin ? <Button type="button" variant="secondary" onClick={() => setDlg("roles")} className="gap-1.5 px-2.5 py-1.5">{tr("Roles")}</Button> : undefined}>
        {!rs.length ? <None t={tr("No roles")} /> : <div className="flex flex-wrap gap-2">{rs.map(r => <Badge key={r.id}>{nm(r)}</Badge>)}</div>}</Sec>
      <Sec title={tr("Stores")} act={<Button type="button" variant="secondary" onClick={() => setDlg("stores")} className="gap-1.5 px-2.5 py-1.5">{tr("Stores")}</Button>}>
        {!picked ? <None t={tr("Applied on all existing and new stores")} /> : !brs.length ? <None t={tr("No stores yet")} /> : <div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>{tr("Name")}</TableHeaderCell><TableHeaderCell>{tr("Reference")}</TableHeaderCell></TableRow></TableHead><TableBody>
          {brs.map(b => <TableRow key={b.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{nm(b)}</TableCell><TableCell>{b.code || "—"}</TableCell></TableRow>)}</TableBody></Table></div>}</Sec>
      </div>
      {doc !== undefined && <DocForm d={doc} s={s} emp={u.id} types={[...new Set([...st.required, ...DOC_TYPES])]} onClose={() => setDoc(undefined)} />}
      {pw && <PwDialog u={u} onClose={() => setPw(false)} />}
      {dlg === "roles" && <PickDialog title={tr("Edit Roles")} opts={s.roles.filter(r => live(r) || roleIds(u).includes(r.id)).map(r => [r.id, nm(r)])} value={roleIds(u)}
        onSave={async ids => { try { await put("users", u.id, { roleIds: ids, roleId: ids[0] || null }); toast(tr("Roles saved")); setDlg(""); } catch { toast(tr("Couldn't save."), "error"); return false; } }} onClose={() => setDlg("")} />}
      {dlg === "stores" && <PickDialog title={tr("Stores")} opts={s.branches.filter(b => live(b) && b.active !== false).map(b => [b.id, nm(b), b.code || ""])} value={(u.branchIds || []).filter((x: string) => x !== "-")}
        onSave={async ids => { try { await put("users", u.id, { branchIds: ids.length ? ids : ["-"] }); toast(tr("Stores saved")); setDlg(""); } catch { toast(tr("Couldn't save."), "error"); return false; } }} onClose={() => setDlg("")} />}
    </>
  );
}
const isoLocal = (t: string) => { const d = new Date(t); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

// Create Password makes the back-office login for the employee's email (they confirm it once if the project asks); Change Password sets a
// new one (your own through your session, someone else's through skwyd_set_user_password, owner or admin only)
function PwDialog({ u, onClose }: { u: Row; onClose: () => void }) {
  const has = !!u.userId, [p1, setP1] = useState(""), [p2, setP2] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function save() {
    setErr(""); if (!has && !u.email) return setErr(tr("Add the employee's email first.")); if (p1.length < 8 || !/[a-z]/i.test(p1) || !/\d/.test(p1)) return setErr(tr("The password needs at least 8 characters, with letters and numbers.")); if (p1 !== p2) return setErr(tr("The passwords don't match."));
    setBusy(true);
    try {
      if (!has) { const tmp = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "skwyd-staff-signup" } });
        const { data, error } = await tmp.auth.signUp({ email: String(u.email).toLowerCase(), password: p1, options: { emailRedirectTo: location.origin + "/" } });
        if (error || (data?.user && !(data.user.identities || []).length)) return setErr(!error || /registered|exists/i.test(error.message) ? tr("This email already has a login. They sign in with it (or use Forgot password).") : tr("Couldn't create the login: {error}", { error: error.message }));
        if (data?.user?.id) await put("users", u.id, { userId: data.user.id });
        toast(data?.session ? tr("Password created") : tr("Password created · they confirm their email once, then sign in")); return onClose(); }
      const me = (await sb.auth.getUser())?.data?.user?.id;
      if (me && me === u.userId) { const { error } = await sb.auth.updateUser({ password: p1 }); if (error) return setErr(tr("Couldn't change it: {error}", { error: error.message })); toast(tr("Password changed")); return onClose(); }
      const { data, error } = await sb.rpc("skwyd_set_user_password", { p_user: u.userId, p_password: p1 });
      if (error) return setErr(tr("Couldn't change it: {error}", { error: error.message }));
      if ((data as any)?.error) return setErr(tr(({ forbidden: "Only the owner or an admin can change other users' passwords.", short: "The password needs at least 8 characters.", nouser: "This user's login wasn't found." } as any)[(data as any).error] || "Couldn't change it."));
      toast(tr("Password changed")); onClose();
    } catch { setErr(tr("Couldn't save. Check the connection and try again.")); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={v => !v && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-md" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{has ? tr("Change Password") : tr("Create Password")}</DialogTitle></DialogHeader>
    {!has && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{u.email ? tr("{email} signs in to the back office with this password.", { email: ltr(u.email) }) : tr("Add the employee's email first (Edit Employee): they sign in to the back office with their email and this password.")}</p>}
    <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}>
      <F l={has ? tr("New Password") : tr("Password")} req><Input type="password" autoComplete="new-password" placeholder={tr("At least 8 characters")} value={p1} onChange={e => setP1(e.target.value)} autoFocus /></F>
      <F l={has ? tr("Confirm New Password") : tr("Confirm Password")} req><Input type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} /></F>
      {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
      <div className="flex justify-end gap-3"><Button variant="secondary" type="button" onClick={onClose}>{tr("Close")}</Button><Button type="submit" disabled={busy}>{busy ? tr("Saving…") : tr("Save")}</Button></div></form>
  <DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}
