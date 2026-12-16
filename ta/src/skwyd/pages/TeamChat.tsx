import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from "@/components/tremor/Dialog";
import { RiAddLine, RiArrowLeftSLine, RiCloseLine, RiDownload2Line } from "@remixicon/react";
import { Card } from "@/components/tremor/Card";
import { Label } from "@/components/tremor/Label";
import { Toggle } from "@/components/tremor/Toggle";
import { Checkbox } from "@/components/tremor/Checkbox";
// Employee Management → Chats (groups, channels and private chats with employees, answered in the SKWYD apps) and Manage → Applications
// (every SKWYD app with its download link). Same data (chat_groups, chat_messages) and rules as the current portal.
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Input } from "@/components/tremor/Input";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { cx } from "@/components/tremor/utils";
import { useEffect, useRef, useState } from "react";
import { useListSearch } from "@/components/tremor/data-table/FilterSelect";
import { type S } from "../crud/CrudPage";
import { live, useS } from "../crud/crud-lib";
import { askYes } from "../ui/confirm-lib";
import { F } from "../ui/kit";
import { toast } from "../ui/toast-lib";
import { dayOf, dmy, hm, today, who } from "./em";
import { tzOf } from "../ui/date-lib";
import { t as tr, tc, dLoc, ltr, nm } from "@/lib/i18n";

const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
const roleIds = (u: Row): string[] => u.roleIds?.length ? u.roleIds : u.roleId ? [u.roleId] : [];
/** a message time in the business's time zone: the time today, else the date and time */
const tm = (t: string, tz: string) => { const d = dayOf(t, tz), h = t ? new Date(t).toLocaleTimeString(dLoc(), { hour: "numeric", minute: "2-digit", ...(tz ? { timeZone: tz } : {}) }) : hm(t); return d === today(tz) ? h : ltr(dmy(d)) + " " + h; };
const nMembers = (n: number) => n === 1 ? tr("1 member") : tr("{n} members", { n });
const Av = ({ n }: { n: string }) => <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">{String(n || "?").trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()}</span>;

export function TeamChatPage() {
  const s = useS(["chat_groups", "chat_messages", "users", "roles", "branches", "settings"]), { staff } = useAuth(), by = who(staff);
  const [sel, setSel] = useState(""), [kind, setKind] = useState(""), [q, setQ] = useState(""), [adding, setAdding] = useState(false), [aq, setAq] = useState(""), [draft, setDraft] = useState(""), [dlg, setDlg] = useState<null | { g?: Row; kind: string }>(null);
  const box = useRef<HTMLDivElement>(null);
  const msgsOf = (id: string) => (s?.chat_messages || []).filter(m => m.groupId === id && !m.deleted).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const nMsgs = sel ? msgsOf(sel).length : 0;
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [sel, nMsgs]);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">{tr("Loading…")}</p>;
  const tz = tzOf(s.settings.find(x => x.id === "company"));   // message times in the business's time zone
  const direct = (g: Row) => g.kind === "direct", byId = Object.fromEntries(s.users.map(u => [u.id, u]));
  const name = (g: Row) => direct(g) ? (g.memberIds || []).map((id: string) => byId[id]?.name || "—").join(" & ") : g.name;
  const last = (g: Row) => { const l = msgsOf(g.id); return l[l.length - 1] || null; };
  const members = (g: Row) => { const ids = new Set(g.memberIds || []), rs = g.roleIds || [], bs = g.branchIds || []; return s.users.filter(u => live(u) && u.active !== false && (ids.has(u.id) || (rs.length && roleIds(u).some(r => rs.includes(r))) || (bs.length && (u.branchIds || []).some((b: string) => bs.includes(b))))); };
  const all = s.chat_groups.filter(g => !g.deleted).sort((a, b) => String(last(b)?.createdAt || b.createdAt).localeCompare(String(last(a)?.createdAt || a.createdAt)));
  const kOf = (g: Row) => direct(g) ? "direct" : g.kind === "channel" ? "channel" : "group", qq = q.trim().toLowerCase();
  const gs = all.filter(g => (!kind || kOf(g) === kind) && (!qq || name(g).toLowerCase().includes(qq))), g = all.find(x => x.id === sel), msgs = g ? msgsOf(g.id) : [];
  async function send(e: React.FormEvent) { e.preventDefault(); const body = draft.trim(); if (!body || !sel) return; setDraft("");
    try { await put("chat_messages", newId("cm"), { groupId: sel, body, fromOffice: true, senderName: by, deleted: false }); } catch { setDraft(body); toast(tr("Couldn't send the message"), "error"); } }
  async function dm(u: Row) { // a chat between the back office and one employee
    const ex = all.find(x => x.kind === "group" && (x.memberIds || []).length === 1 && x.memberIds[0] === u.id && !(x.roleIds || []).length && !(x.branchIds || []).length);
    if (ex) { setSel(ex.id); setAdding(false); setKind(""); return; }
    const id = newId("cg"); try { await put("chat_groups", id, { name: u.name, kind: "group", memberIds: [u.id], roleIds: [], branchIds: [], createdBy: by, deleted: false }); setSel(id); setAdding(false); setKind(""); } catch { toast(tr("Couldn't start the chat"), "error"); } }
  const emps = s.users.filter(u => live(u) && u.active !== false && !isAdminRow(u) && (!aq.trim() || (String(u.name || "") + " " + String(u.phone || "")).toLowerCase().includes(aq.trim().toLowerCase()))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const roleOf = (u: Row) => roleIds(u).map(id => nm(s.roles.find(r => r.id === id))).filter(Boolean)[0] || u.jobTitle || "";
  const item = (x: Row) => { const l = last(x); return <Button key={x.id} type="button" variant="ghost" onClick={() => setSel(x.id)} className={cx("h-auto justify-start whitespace-normal rounded-none border-0 font-normal flex w-full items-center gap-3 px-4 py-3 text-start text-base", x.id === sel ? "bg-blue-50 hover:bg-blue-50 dark:bg-blue-500/10 dark:hover:bg-blue-500/10" : "hover:bg-gray-50 dark:hover:bg-gray-900")}>
    <Av n={name(x)} /><span className="min-w-0 flex-1"><b className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50"><span className="truncate">{name(x)}</span>{direct(x) ? <Badge variant="neutral">{tr("Private")}</Badge> : x.kind === "channel" ? <Badge variant="neutral">{tr("Channel")}</Badge> : null}</b>
      <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{l ? (l.fromOffice ? tr("You: {text}", { text: l.body }) : (l.senderName || "") + ": " + l.body) : nMembers(members(x).length)}</span></span>{l && <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">{tm(l.createdAt, tz)}</span>}</Button>; };
  const sub = g && !direct(g) ? [...(g.branchIds || []).map((id: string) => nm(s.branches.find(b => b.id === id))).filter(Boolean).map((n: string) => tr("Store: {name}", { name: n })), ...(g.roleIds || []).map((id: string) => nm(s.roles.find(r => r.id === id))).filter(Boolean).map((n: string) => tr("Role: {name}", { name: n })), ...(g.memberIds || []).map((id: string) => byId[id]?.name || "—")].join(tr(", ")) || tr("No members") : "";
  return <>
    <PageBreadcrumb pageTitle={tr("Chats")} />
    <Card className="overflow-hidden grid h-[calc(100dvh-220px)] min-h-[480px] grid-cols-1 md:grid-cols-[320px_1fr] p-0">
      <aside className={cx("flex min-h-0 flex-col border-gray-200 md:border-e dark:border-gray-800", g && "hidden md:flex")}>
        {adding ? <>
          <div className="flex items-center gap-2 border-b border-gray-200 p-4 dark:border-gray-800"><Button type="button" variant="ghost" aria-label={tr("Back")} onClick={() => setAdding(false)} className="aspect-square p-1.5"><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" /></Button><b className="text-gray-900 dark:text-gray-50">{tr("Add new")}</b></div>
          <div className="p-3"><Input type="search" autoFocus placeholder={tr("Search name or number")} value={aq} onChange={e => setAq(e.target.value)} /></div>
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
            {[["group", tr("New Group")], ["channel", tr("New Channel")]].map(([k, t]) => <Button key={k} type="button" variant="ghost" onClick={() => { setAdding(false); setDlg({ kind: k }); }} className="h-auto justify-start whitespace-normal rounded-none border-0 flex w-full items-center gap-3 px-4 py-3 text-start text-sm font-medium text-gray-800 hover:bg-gray-50 dark:text-gray-50 dark:hover:bg-gray-900"><span className="flex size-10 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800"><RiAddLine className="size-5" /></span>{t}</Button>)}
            <p className="px-4 pt-3 pb-1 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">{tr("Contacts")}</p>
            {!emps.length ? <p className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">{aq ? tr("Nothing matches.") : tr("No employees yet.")}</p> : emps.map(u => <Button key={u.id} type="button" variant="ghost" onClick={() => dm(u)} className="h-auto justify-start whitespace-normal rounded-none border-0 font-normal flex w-full items-center gap-3 px-4 py-2.5 text-start text-base hover:bg-gray-50 dark:hover:bg-gray-900"><Av n={u.name} /><span><b className="block text-sm font-medium text-gray-900 dark:text-gray-50">{u.name}</b><span className="text-xs text-gray-500 dark:text-gray-400 uppercase">{roleOf(u)}</span></span></Button>)}</div></>
        : <>
          <div className="flex items-center gap-2 border-b border-gray-200 p-4 dark:border-gray-800"><Button type="button" onClick={() => { setAdding(true); setAq(""); }} className="gap-1.5 px-2.5 py-1.5"><RiAddLine className="size-4" />{tr("Add New")}</Button></div>
          <div className="space-y-3 p-3"><Input type="search" placeholder={tr("Search")} value={q} onChange={e => setQ(e.target.value)} />
            <div className="flex flex-wrap gap-2">{[["", "All"], ["group", "Group"], ["channel", "Channel"], ["direct", "Private"]].map(([k, t]) => <Toggle pressed={kind === k} key={k} onClick={() => setKind(k)} className="h-auto min-h-9 py-2 text-xs">{tr(t)}</Toggle>)}</div></div>
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">{!gs.length ? <p className="px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">{qq ? tr("Nothing matches.") : kind === "direct" ? tr("No private chats yet.") : tr("No conversations yet.")}</p> : gs.map(item)}</div></>}
      </aside>
      <section className={cx("flex min-h-0 flex-col", !g && "hidden md:flex")}>
        {!g ? <div className="m-auto max-w-sm px-6 text-center"><h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{tr("Start Chatting")}</h3><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{tr("Message the team in groups and channels. Employees answer in the SKWYD apps.")}</p><Button type="button" className="mt-4" onClick={() => { setAdding(true); setAq(""); }}>{tr("Start Chatting")}</Button></div> : <>
          <header className="flex items-center gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800"><Button type="button" variant="ghost" className="aspect-square p-1.5 md:hidden" aria-label={tr("Back")} onClick={() => setSel("")}><RiArrowLeftSLine className="size-5 rtl:-scale-x-100" /></Button><Av n={name(g)} />
            <div className="min-w-0 flex-1"><b className="block truncate text-sm font-medium text-gray-900 dark:text-gray-50">{name(g)}</b><span className="block truncate text-xs text-gray-500 dark:text-gray-400">{direct(g) ? tr("Private chat between two employees · read only") : sub + " · " + nMembers(members(g).length)}</span></div>
            {!direct(g) && <Button type="button" variant="secondary" onClick={() => setDlg({ g, kind: g.kind })} className="gap-1.5 px-2.5 py-1.5">{g.kind === "channel" ? tr("Edit Channel") : tr("Edit Group")}</Button>}</header>
          <div ref={box} className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-gray-50 p-4 dark:bg-gray-900">{!msgs.length ? <p className="m-auto text-sm text-gray-500 dark:text-gray-400">{direct(g) ? tr("No messages yet.") : tr("No messages yet. Say hello!")}</p> : msgs.map(m => { const me = direct(g) ? m.senderId === (g.memberIds || [])[0] : m.fromOffice;
            return <div key={m.id} className={cx("flex max-w-[75%] flex-col", me ? "self-end items-end" : "self-start items-start")}><span className={cx("rounded-lg px-3.5 py-2 text-sm whitespace-pre-wrap", me ? "rounded-ee-sm bg-blue-600 text-white" : "rounded-es-sm bg-white text-gray-800 shadow-xs dark:bg-gray-800 dark:text-gray-50")}>
              {(!me || direct(g)) && <b className="block text-xs font-semibold opacity-80">{m.senderName || "—"}</b>}{m.body}</span><small className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{me && !direct(g) && m.senderName ? m.senderName + " · " : ""}{tm(m.createdAt, tz)}</small></div>; })}</div>
          {!direct(g) && <form onSubmit={send} className="flex gap-2 border-t border-gray-200 p-3 dark:border-gray-800"><Input placeholder={tr("Write a message…")} autoComplete="off" maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)} className="flex-1" /><Button type="submit">{tr("Send")}</Button></form>}</>}
      </section>
    </Card>
    {dlg && <GroupDialog s={s} g={dlg.g} kind={dlg.kind} by={by} onClose={() => setDlg(null)} onSaved={id => setSel(id)} onDeleted={() => setSel("")} />}
  </>;
}

const tog = (l: string[], set: (x: string[]) => void, id: string, v: boolean) => set(v ? [...l, id] : l.filter(x => x !== id));
function Pick({ items, on, set, search = true }: { items: [string, string, string?][]; on: string[]; set: (x: string[]) => void; search?: boolean }) {
  const f = useListSearch(items, i => i[1] + " " + (i[2] || ""), { min: search ? 8 : Infinity, focus: false });
  return <div>{f.box}<div className="custom-scrollbar max-h-40 space-y-2 overflow-y-auto rounded-lg border border-gray-200 p-3 dark:border-gray-800">{!items.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("None yet")}</p> : f.searching && !f.shown.length ? <p className="text-sm text-gray-500 dark:text-gray-400">{tr("No matches")}</p> : f.shown.map(([id, t, n]) =>
  <Label key={id} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={on.includes(id)} onCheckedChange={(chk) => tog(on, set, id, chk === true)} />{t}{n && <span className="text-xs text-gray-500 dark:text-gray-400">{n}</span>}</Label>)}</div></div>;
}
function GroupDialog({ s, g, kind, by, onClose, onSaved, onDeleted }: { s: S; g?: Row; kind: string; by: string; onClose: () => void; onSaved: (id: string) => void; onDeleted: () => void }) {
  const chan = g ? g.kind === "channel" : kind === "channel", T = (group: string, channel: string, v?: Record<string, string>) => tr(chan ? channel : group, v);
  const emps = s.users.filter(u => live(u) && u.active !== false && !isAdminRow(u)).sort((a, b) => String(a.name).localeCompare(String(b.name))), roles = s.roles.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const stores = s.branches.filter(b => live(b) && b.active !== false);
  const [gName, setNm] = useState(g?.name || ""), [mem, setMem] = useState<string[]>(g?.memberIds || []), [rs, setRs] = useState<string[]>(g?.roleIds || []), [bs, setBs] = useState<string[]>(g?.branchIds || []), [q, setQ] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const vis = emps.filter(u => !q.trim() || String(u.name).toLowerCase().includes(q.trim().toLowerCase()));
  async function save() { if (!gName.trim()) return setErr(T("Enter a group name.", "Enter a channel name.")); if (!mem.length && !rs.length && !bs.length) return setErr(tr("Choose at least one store, role or employee."));
    setBusy(true); try { const id = g?.id || newId("cg"); await put("chat_groups", id, g ? { name: gName.trim(), memberIds: mem, roleIds: rs, branchIds: bs } : { name: gName.trim(), kind: chan ? "channel" : "group", memberIds: mem, roleIds: rs, branchIds: bs, createdBy: by, deleted: false });
      toast(g ? T("Group saved", "Channel saved") : T("Group created", "Channel created")); onSaved(id); onClose(); } catch { setErr(T("Couldn't save the group.", "Couldn't save the channel.")); } finally { setBusy(false); } }
  async function del() { if (!(await askYes(T("Delete the group {name}? Its messages are removed for everyone.", "Delete the channel {name}? Its messages are removed for everyone.", { name: g!.name }), tr("Delete"), true))) return;
    setBusy(true); try { await put("chat_groups", g!.id, { deleted: true }); toast(T("Group deleted", "Channel deleted")); onDeleted(); onClose(); } catch { setErr(T("Couldn't delete the group.", "Couldn't delete the channel.")); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={v => !v && onClose()}><DialogContent className="grid max-h-[calc(100dvh-2rem)] gap-4 overscroll-contain text-sm text-gray-700 dark:text-gray-300 sm:max-w-lg" aria-describedby={undefined}><DialogHeader className="pe-8"><DialogTitle>{g ? T("Edit Group", "Edit Channel") : T("New Group", "New Channel")}</DialogTitle></DialogHeader>
    <div className="mt-4 space-y-4">
      {chan && <p className="text-sm text-gray-500 dark:text-gray-400">{tr("Only the back office and the channel's creator can post. Members read the announcements in the app.")}</p>}
      <F l={T("Group Name", "Channel Name")} req><Input placeholder={tr("e.g. Mar Mikhael Kitchen")} value={gName} onChange={e => setNm(e.target.value)} autoFocus /></F>
      <F l={tr("Stores (everyone working there)")}><Pick items={stores.map(b => [b.id, nm(b)])} on={bs} set={setBs} /></F>
      <F l={tr("Roles (everyone with the role, now and later)")}><Pick items={roles.map(r => [r.id, nm(r)])} on={rs} set={setRs} /></F>
      <F l={tr("Employees")}><div className="mb-2 flex gap-2"><Input placeholder={tr("Search employees")} value={q} onChange={e => setQ(e.target.value)} className="flex-1" /><Button type="button" variant="secondary" onClick={() => setMem([...new Set([...mem, ...vis.map(u => u.id)])])}>{tr("All")}</Button><Button type="button" variant="secondary" onClick={() => setMem([])}>{tr("None")}</Button></div>
        <Pick search={false} items={vis.map(u => [u.id, u.name, [u.jobTitle, u.username ? "" : tr("no app login")].filter(Boolean).join(" · ")])} on={mem} set={setMem} /></F>
      {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}</div>
    <div className="mt-6 flex gap-3">{g && <Button type="button" variant="destructive" disabled={busy} onClick={del}>{tr("Delete")}</Button>}<Button type="button" variant="secondary" className="ms-auto" onClick={onClose}>{tr("Cancel")}</Button><Button type="button" disabled={busy} onClick={save}>{busy ? tr("Saving…") : tr("Save")}</Button></div><DialogClose asChild><Button type="button" variant="ghost" aria-label={tr("Close")} className="absolute end-3 top-3 size-8 p-0"><RiCloseLine className="size-5 shrink-0" aria-hidden="true" /></Button></DialogClose></DialogContent></Dialog>;
}

/* ---------- Manage → Applications ---------- */
const APPS: [string, string, string, string, string][] = [
  ["pos", "Point Of Sale App", "The cashier app on the store tablets: orders, payments, tables, tills, end of day. Staff sign in with their PIN.", "Android tablet", location.origin + "/skwydhub-pos.apk"],
  ["team", "Employee App", "For every employee: clock in and out, schedule, chats, guides and time-off requests. Sign in with the phone number and a WhatsApp code.", "Android phone", location.origin + "/skwyd-team.apk"],
  ["driver", "Driver App", "For delivery drivers: the orders they're given, the customer's map and phone, picked up and delivered. Sign in with the phone number and a WhatsApp code.", "Android phone", location.origin + "/skwyd-driver.apk"],
  ["insights", "Insights App", "For the owner: sales, today's orders, who's clocked in, the schedule, requests, chats, tasks and guides, live. Sign in with the account number, phone number and a WhatsApp code.", "Android phone", location.origin + "/skwyd-insights.apk"],
  ["manager", "Manager App", "For store and area managers: sales, orders, staff and approvals on the phone.", "Android phone", ""]];
export function ApplicationsPage() {
  const copy = async (u: string) => { try { await navigator.clipboard.writeText(u); toast(tr("Link copied")); } catch { toast(tr("Couldn't copy the link"), "error"); } };
  return <>
    <PageBreadcrumb pageTitle={tc("Applications", "apps")} />
    <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">{tr("Install an app over the old one after an update: the sign-in and data stay.")}</p>
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">{APPS.map(([k, n, d, on, url]) => <Card key={k} className="flex flex-col">
      <b className="text-base font-semibold text-gray-900 dark:text-gray-50">{tr(n)}</b><span className="text-xs text-gray-500 dark:text-gray-400">{tr(on)}</span><p className="mt-3 flex-1 text-sm text-gray-600 dark:text-gray-400">{tr(d)}</p>
      <div className="mt-4 flex flex-wrap gap-2">{!url ? <Badge variant="neutral">{tr("Coming soon")}</Badge> : <><Button asChild className="gap-2"><a href={url} download><RiDownload2Line className="size-5" />{tr("Download APK")}</a></Button><Button type="button" variant="secondary" onClick={() => copy(url)}>{tr("Copy Link")}</Button></>}</div></Card>)}</div>
  </>;
}
