// Team → Team chat: groups, channels and private chats with employees, answered in the team app; and Applications (every app with
// its download link). Same data and rules as the previous back office (skwyd/pages/TeamChat.tsx): chat_groups, chat_messages.
import { Info } from "../ui/Info";
import { useEffect, useRef, useState } from "react";
import { RiAddLine, RiArrowLeftSLine, RiDownload2Line } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { newId, put, type Row } from "@/lib/db";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { dayOf, dmy, hm, today, who } from "@/skwyd/pages/em";
import { tzOf } from "@/skwyd/ui/date-lib";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Searchbar } from "@/portal/dashboard/src/components/Searchbar";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { Err } from "../ui/Sections";
import { Fld } from "./Team";

type S = Record<string, Row[]>;
const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
const roleIds = (u: Row): string[] => u.roleIds?.length ? u.roleIds : u.roleId ? [u.roleId] : [];
/** a message time in the business's time zone: the time today, else the date and time */
const tm = (t: string, tz: string) => { const d = dayOf(t, tz), h = hm(t, tz); return d === today(tz) ? h : dmy(d) + " " + h; };
const Av = ({ n }: { n: string }) => <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-300">{String(n || "?").trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()}</span>;
const RowBtn = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) =>
  <button type="button" onClick={onClick} className={cx("flex w-full items-center gap-3 px-4 py-3 text-left", on ? "bg-blue-50 dark:bg-blue-500/10" : "hover:bg-gray-50 dark:hover:bg-gray-900")}>{children}</button>;

export function TeamChat() {
  const s = useS(["chat_groups", "chat_messages", "users", "roles", "branches", "settings"]), { staff } = useAuth(), by = who(staff);
  const [sel, setSel] = useState(""), [kind, setKind] = useState("all"), [q, setQ] = useState(""), [adding, setAdding] = useState(false), [aq, setAq] = useState(""), [draft, setDraft] = useState(""), [dlg, setDlg] = useState<null | { g?: Row; kind: string }>(null), [err, setErr] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const msgsOf = (id: string) => (s?.chat_messages || []).filter(m => m.groupId === id && !m.deleted).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const nMsgs = sel ? msgsOf(sel).length : 0;
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [sel, nMsgs]);
  if (!s) return <p className="text-sm text-gray-500">Loading…</p>;
  const tz = tzOf(s.settings.find(x => x.id === "company"));
  const direct = (g: Row) => g.kind === "direct", byId = Object.fromEntries(s.users.map(u => [u.id, u]));
  const name = (g: Row) => direct(g) ? (g.memberIds || []).map((id: string) => byId[id]?.name || "—").join(" & ") : String(g.name);
  const last = (g: Row) => { const l = msgsOf(g.id); return l[l.length - 1] || null; };
  const members = (g: Row) => { const ids = new Set(g.memberIds || []), rs = g.roleIds || [], bs = g.branchIds || []; return s.users.filter(u => live(u) && u.active !== false && (ids.has(u.id) || (rs.length && roleIds(u).some(r => rs.includes(r))) || (bs.length && (u.branchIds || []).some((b: string) => bs.includes(b))))); };
  const all = s.chat_groups.filter(g => !g.deleted).sort((a, b) => String(last(b)?.createdAt || b.createdAt).localeCompare(String(last(a)?.createdAt || a.createdAt)));
  const kOf = (g: Row) => direct(g) ? "direct" : g.kind === "channel" ? "channel" : "group", qq = q.trim().toLowerCase();
  const gs = all.filter(g => (kind === "all" || kOf(g) === kind) && (!qq || name(g).toLowerCase().includes(qq))), g = all.find(x => x.id === sel), msgs = g ? msgsOf(g.id) : [];
  async function send(e: React.FormEvent) { e.preventDefault(); const body = draft.trim(); if (!body || !sel) return; setDraft(""); setErr("");
    try { await put("chat_messages", newId("cm"), { groupId: sel, body, fromOffice: true, senderName: by, deleted: false }); } catch { setDraft(body); setErr("Couldn't send the message."); } }
  async function dm(u: Row) {   // a chat between the back office and one employee
    const ex = all.find(x => x.kind === "group" && (x.memberIds || []).length === 1 && x.memberIds[0] === u.id && !(x.roleIds || []).length && !(x.branchIds || []).length);
    if (ex) { setSel(ex.id); setAdding(false); setKind("all"); return; }
    const id = newId("cg"); try { await put("chat_groups", id, { name: u.name, kind: "group", memberIds: [u.id], roleIds: [], branchIds: [], createdBy: by, deleted: false }); setSel(id); setAdding(false); setKind("all"); } catch { setErr("Couldn't start the chat."); } }
  const emps = s.users.filter(u => live(u) && u.active !== false && !isAdminRow(u) && (!aq.trim() || (String(u.name || "") + " " + String(u.phone || "")).toLowerCase().includes(aq.trim().toLowerCase()))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const roleOf = (u: Row) => roleIds(u).map(id => s.roles.find(r => r.id === id)?.name).filter(Boolean)[0] || u.jobTitle || "";
  const sub = g && !direct(g) ? [...(g.branchIds || []).map((id: string) => s.branches.find(b => b.id === id)?.name).filter(Boolean).map((n: string) => "Store: " + n), ...(g.roleIds || []).map((id: string) => s.roles.find(r => r.id === id)?.name).filter(Boolean).map((n: string) => "Role: " + n), ...(g.memberIds || []).map((id: string) => byId[id]?.name || "—")].join(", ") || "No members" : "";
  return (
    <>
      <Err t={err} />
      <Card className="mt-2 grid h-[calc(100dvh-16rem)] min-h-[480px] grid-cols-1 overflow-hidden p-0 md:grid-cols-[320px_1fr]">
        <aside className={cx("flex min-h-0 flex-col border-gray-200 md:border-r dark:border-gray-800", g && "hidden md:flex")}>
          {adding ? <>
            <div className="flex items-center gap-2 border-b border-gray-200 p-3 dark:border-gray-800"><Button variant="ghost" className="p-1.5" aria-label="Back" onClick={() => setAdding(false)}><RiArrowLeftSLine className="size-5" aria-hidden="true" /></Button><b className="text-sm font-semibold text-gray-900 dark:text-gray-50">New conversation</b></div>
            <div className="p-3"><Searchbar type="search" autoFocus placeholder="Search name or number" value={aq} onChange={e => setAq(e.target.value)} /></div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {[["group", "New group"], ["channel", "New channel"]].map(([k, t]) => <RowBtn key={k} onClick={() => { setAdding(false); setDlg({ kind: k }); }}><span className="flex size-9 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800"><RiAddLine className="size-4" aria-hidden="true" /></span><span className="text-sm font-medium text-gray-900 dark:text-gray-50">{t}</span></RowBtn>)}
              <p className="px-4 pb-1 pt-3 text-xs font-medium text-gray-500">Employees</p>
              {!emps.length ? <p className="px-4 py-6 text-center text-sm text-gray-500">{aq ? "Nothing matches." : "No employees yet."}</p> : emps.map(u => <RowBtn key={u.id} onClick={() => { void dm(u); }}><Av n={u.name} /><span><b className="block text-sm font-medium text-gray-900 dark:text-gray-50">{u.name}</b><span className="text-xs text-gray-500">{roleOf(u)}</span></span></RowBtn>)}
            </div></>
          : <>
            <div className="space-y-3 border-b border-gray-200 p-3 dark:border-gray-800">
              <div className="flex gap-2"><Searchbar type="search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} className="flex-1" /><Button className="gap-1.5" onClick={() => { setAdding(true); setAq(""); }}><RiAddLine className="-ml-0.5 size-4" aria-hidden="true" />New</Button></div>
              <Tabs value={kind} onValueChange={setKind}><TabsList variant="solid" className="w-full">{[["all", "All"], ["group", "Groups"], ["channel", "Channels"], ["direct", "Private"]].map(([k, t]) => <TabsTrigger key={k} value={k} className="flex-1">{t}</TabsTrigger>)}</TabsList></Tabs>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{!gs.length ? <p className="px-4 py-10 text-center text-sm text-gray-500">{qq ? "Nothing matches." : kind === "direct" ? "No private chats yet." : "No conversations yet."}</p> : gs.map(x => { const l = last(x); return (
              <RowBtn key={x.id} on={x.id === sel} onClick={() => setSel(x.id)}><Av n={name(x)} />
                <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50"><span className="truncate">{name(x)}</span>{direct(x) ? <Badge variant="neutral">Private</Badge> : x.kind === "channel" ? <Badge variant="neutral">Channel</Badge> : null}</span>
                  <span className="block truncate text-xs text-gray-500">{l ? (l.fromOffice ? "You: " : (l.senderName || "") + ": ") + l.body : members(x).length + " members"}</span></span>
                {l && <span className="shrink-0 text-xs text-gray-500">{tm(l.createdAt, tz)}</span>}</RowBtn>); })}</div></>}
        </aside>
        <section className={cx("flex min-h-0 flex-col", !g && "hidden md:flex")}>
          {!g ? <div className="m-auto max-w-sm px-6 text-center"><h3 className="font-semibold text-gray-900 dark:text-gray-50">Start chatting</h3><p className="mt-1 text-sm text-gray-500">Message the team in groups and channels. Employees answer in the team app.</p><Button className="mt-4" onClick={() => { setAdding(true); setAq(""); }}>New conversation</Button></div> : <>
            <header className="flex items-center gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800"><Button variant="ghost" className="p-1.5 md:hidden" aria-label="Back" onClick={() => setSel("")}><RiArrowLeftSLine className="size-5" aria-hidden="true" /></Button><Av n={name(g)} />
              <div className="min-w-0 flex-1"><b className="block truncate text-sm font-medium text-gray-900 dark:text-gray-50">{name(g)}</b><span className="block truncate text-xs text-gray-500">{direct(g) ? "Private chat between two employees · read only" : `${sub} · ${members(g).length} members`}</span></div>
              {!direct(g) && <Button variant="secondary" className="py-1" onClick={() => setDlg({ g, kind: g.kind })}>{g.kind === "channel" ? "Edit channel" : "Edit group"}</Button>}</header>
            <div ref={box} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-gray-50 p-4 dark:bg-gray-900">{!msgs.length ? <p className="m-auto text-sm text-gray-500">{direct(g) ? "No messages yet." : "No messages yet. Say hello!"}</p> : msgs.map(m => { const me = direct(g) ? m.senderId === (g.memberIds || [])[0] : m.fromOffice;
              return <div key={m.id} className={cx("flex max-w-[75%] flex-col", me ? "items-end self-end" : "items-start self-start")}><span className={cx("whitespace-pre-wrap rounded-lg px-3.5 py-2 text-sm", me ? "rounded-br-sm bg-blue-600 text-white" : "rounded-bl-sm bg-white text-gray-800 shadow-xs dark:bg-gray-800 dark:text-gray-50")}>
                {(!me || direct(g)) && <b className="block text-xs font-semibold opacity-80">{m.senderName || "—"}</b>}{m.body}</span><small className="mt-0.5 text-xs text-gray-500">{me && !direct(g) && m.senderName ? m.senderName + " · " : ""}{tm(m.createdAt, tz)}</small></div>; })}</div>
            {!direct(g) && <form onSubmit={e => { void send(e); }} className="flex gap-2 border-t border-gray-200 p-3 dark:border-gray-800"><Input placeholder="Write a message…" autoComplete="off" maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)} className="flex-1" /><Button type="submit">Send</Button></form>}</>}
        </section>
      </Card>
      {dlg && <GroupDialog s={s} g={dlg.g} kind={dlg.kind} by={by} onClose={() => setDlg(null)} onSaved={id => setSel(id)} onDeleted={() => setSel("")} />}
    </>
  );
}

function Pick({ items, on, set }: { items: [string, string, string?][]; on: string[]; set: (x: string[]) => void }) {
  const [q, setQ] = useState(""), shown = items.filter(i => !q.trim() || (i[1] + " " + (i[2] || "")).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="rounded-md border border-gray-300 dark:border-gray-800">
      {items.length > 8 && <div className="border-b border-gray-200 p-1.5 dark:border-gray-800"><Input type="search" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></div>}
      <div className="max-h-40 space-y-1 overflow-y-auto p-2">{!items.length ? <p className="text-sm text-gray-500">None yet</p> : !shown.length ? <p className="text-sm text-gray-500">No matches</p> : shown.map(([id, t, n]) =>
        <Label key={id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 hover:bg-gray-50 dark:hover:bg-gray-900"><Checkbox checked={on.includes(id)} onCheckedChange={c => set(c === true ? [...on, id] : on.filter(x => x !== id))} />{t}{n && <span className="text-xs text-gray-500">{n}</span>}</Label>)}</div>
    </div>);
}
function GroupDialog({ s, g, kind, by, onClose, onSaved, onDeleted }: { s: S; g?: Row; kind: string; by: string; onClose: () => void; onSaved: (id: string) => void; onDeleted: () => void }) {
  const chan = g ? g.kind === "channel" : kind === "channel", T = chan ? "channel" : "group";
  const emps = s.users.filter(u => live(u) && u.active !== false && !isAdminRow(u)).sort((a, b) => String(a.name).localeCompare(String(b.name))), roles = s.roles.filter(live).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const stores = s.branches.filter(b => live(b) && b.active !== false);
  const [nm, setNm] = useState(g?.name || ""), [mem, setMem] = useState<string[]>(g?.memberIds || []), [rs, setRs] = useState<string[]>(g?.roleIds || []), [bs, setBs] = useState<string[]>(g?.branchIds || []), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
  async function save() { if (!nm.trim()) return setErr(`Enter a ${T} name.`); if (!mem.length && !rs.length && !bs.length) return setErr("Choose at least one store, role or employee.");
    setBusy(true); try { const id = g?.id || newId("cg"); await put("chat_groups", id, g ? { name: nm.trim(), memberIds: mem, roleIds: rs, branchIds: bs } : { name: nm.trim(), kind: chan ? "channel" : "group", memberIds: mem, roleIds: rs, branchIds: bs, createdBy: by, deleted: false });
      onSaved(id); onClose(); } catch { setErr(`Couldn't save the ${T}.`); } finally { setBusy(false); } }
  async function del() { if (!sure) return setSure(true);
    setBusy(true); try { await put("chat_groups", g!.id, { deleted: true }); onDeleted(); onClose(); } catch { setErr(`Couldn't delete the ${T}.`); } finally { setBusy(false); } }
  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
          <DialogHeader><DialogTitle>{g ? "Edit " + T : "New " + T}</DialogTitle>{chan && <DialogDescription className="mt-1 text-sm">Only the back office and the channel's creator can post. Members read the announcements in the app.</DialogDescription>}</DialogHeader>
          <div className="mt-4 space-y-4">
            <Fld l="Name"><Input placeholder="e.g. Mar Mikhael kitchen" value={nm} onChange={e => setNm(e.target.value)} autoFocus /></Fld>
            <Fld l="Stores (everyone working there)"><Pick items={stores.map(b => [b.id, String(b.name)])} on={bs} set={setBs} /></Fld>
            <Fld l="Roles (everyone with the role, now and later)"><Pick items={roles.map(r => [r.id, String(r.name)])} on={rs} set={setRs} /></Fld>
            <Fld l="Employees"><div className="mb-2 flex gap-2"><Button type="button" variant="secondary" className="py-1" onClick={() => setMem(emps.map(u => u.id))}>All</Button><Button type="button" variant="secondary" className="py-1" onClick={() => setMem([])}>None</Button></div>
              <Pick items={emps.map(u => [u.id, String(u.name), [u.jobTitle, u.username ? "" : "no app login"].filter(Boolean).join(" · ")])} on={mem} set={setMem} /></Fld>
          </div>
          <Err t={err} />
          <DialogFooter className="mt-6 sm:justify-between">
            <div>{g && <Button type="button" variant="destructive" disabled={busy} onClick={() => { void del(); }}>{sure ? "Delete for sure? Messages go for everyone" : "Delete"}</Button>}</div>
            <div className="flex gap-2"><DialogClose asChild><Button variant="secondary">Cancel</Button></DialogClose><Button type="submit" isLoading={busy}>Save</Button></div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>);
}

/* ---------------- Applications ---------------- */
const APPS: [string, string, string, string, string][] = [
  ["pos", "Point of sale app", "The cashier app on the store tablets: orders, payments, tables, tills, end of day. Staff sign in with their PIN.", "Android tablet", "/skwydhub-pos.apk"],
  ["team", "Employee app", "For every employee: clock in and out, schedule, chats, guides and time-off requests. Sign in with the phone number and a WhatsApp code.", "Android phone", "/skwyd-team.apk"],
  ["driver", "Driver app", "For delivery drivers: the orders they're given, the customer's map and phone, picked up and delivered. Sign in with the phone number and a WhatsApp code.", "Android phone", "/skwyd-driver.apk"],
  ["insights", "Insights app", "For the owner: sales, today's orders, who's clocked in, the schedule, requests, chats, tasks and guides, live. Sign in with the account number, phone number and a WhatsApp code.", "Android phone", "/skwyd-insights.apk"],
  ["manager", "Manager app", "For store and area managers: sales, orders, staff and approvals on the phone.", "Android phone", ""]];
export function Applications() {
  const [msg, setMsg] = useState("");
  const copy = async (u: string) => { try { await navigator.clipboard.writeText(u); setMsg("Link copied."); } catch { setMsg("Couldn't copy the link."); } };
  return (
    <>
      <h2 className="mb-6 flex items-center gap-1.5 font-semibold text-gray-900 dark:text-gray-50">Applications<Info text="Install an app over the old one after an update: the sign-in and data stay." /></h2>
      {msg && <p role="status" className="mt-2 text-sm text-gray-600 dark:text-gray-400">{msg}</p>}
      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">{APPS.map(([k, n, d, on, path]) => { const url = path ? location.origin + path : "";
        return <Card key={k} className="flex flex-col"><b className="font-semibold text-gray-900 dark:text-gray-50">{n}</b><span className="text-xs text-gray-500">{on}</span><p className="mt-3 flex-1 text-sm text-gray-600 dark:text-gray-400">{d}</p>
          <div className="mt-4 flex flex-wrap gap-2">{!url ? <Badge variant="neutral">Coming soon</Badge> : <><Button asChild className="gap-2"><a href={url} download><RiDownload2Line className="-ml-1 size-4" aria-hidden="true" />Download APK</a></Button><Button variant="secondary" onClick={() => { void copy(url); }}>Copy link</Button></>}</div></Card>; })}</div>
    </>);
}
