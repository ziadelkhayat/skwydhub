// Team chat (team.html viewChats / newChat / newGroup / openChat): group chats made by the manager, private chats, groups and channels.
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { bizToday, bizYmd, dmy, hm, LS, rpc } from "../lib/sb";
import { useTeam } from "../lib/team";
import { C, R } from "../lib/theme";
import { Avatar, Btn, Card, Checkbox, Dot, IconBtn, Input, Label, T } from "./kit";

type G = { id: string; name: string; members?: number; direct?: boolean; channel?: boolean; canPost?: boolean; last?: { at: string; body: string; by?: string; mine?: boolean } };
const chT = (t: string) => bizYmd(t) === bizToday() ? hm(t) : dmy(t);
const AVC = ["#B45309", "#d6334a", "#0F766E", "#7c3aed", "#C2410C", "#155DFC", "#047857"];   // a coworker's own colour (picked from the name), not a UI colour; -700 shades so the white initials are readable (4.5:1)
const avc = (n: string) => AVC[[...String(n || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length];
const inits = (n: string) => String(n || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0] || "").join("").toUpperCase() || "?";
const isUnread = (g: G, seen: Record<string, string>) => !!g.last && !g.last.mine && (!seen[g.id] || g.last.at > seen[g.id]);
const Av = ({ name, bg = C.brand50, fg = C.brand, icon }: { name: string; bg?: string; fg?: string; icon?: string }) => <Avatar size={42} text={name} bg={bg} fg={fg} icon={icon} />;

export function Chat({ onDot }: { onDot: (n: boolean) => void }) {
  const { me } = useTeam(), [view, setView] = useState<"list" | "new" | "group" | "channel">("list"), [chat, setChat] = useState<G | null>(null);
  if (chat) return <Room g={chat} onBack={() => { setChat(null); setView("list"); }} />;
  if (view === "new") return <NewChat onBack={() => setView("list")} onOpen={setChat} onGroup={c => setView(c ? "channel" : "group")} />;
  if (view === "group" || view === "channel") return <NewGroup chan={view === "channel"} onBack={() => setView("new")} onOpen={setChat} />;
  return <List onOpen={setChat} onNew={me?.canChat || me?.canGroup || me?.canChannel ? () => setView("new") : undefined} onDot={onDot} />;
}
function List({ onOpen, onNew, onDot }: { onOpen: (g: G) => void; onNew?: () => void; onDot: (n: boolean) => void }) {
  const { me } = useTeam(), [l, setL] = useState<G[] | null>(null), [seen, setSeen] = useState<Record<string, string>>({});
  useEffect(() => { (async () => { const s = await LS.get<Record<string, string>>("skwyd_team_seen", {}); setSeen(s); try { const v = await rpc<G[]>("skwyd_team_chats"); setL(v); onDot(v.some(g => isUnread(g, s))); } catch { setL([]); } })(); }, []);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}><T w="s" size={20} style={{ flex: 1 }}>Chat</T>{onNew ? <Btn kind="primary" height={38} label="+ New" onPress={onNew} /> : null}</View>
      <Card style={{ padding: 4 }}>{l === null ? <T color={C.mut} style={{ padding: 16 }}>Loading…</T> : l.length ? l.map(g => (
        <Pressable key={g.id} accessibilityRole="button" onPress={() => onOpen(g)} style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "center" }}>
          <Av name={(g.name || "?").trim()[0]?.toUpperCase() || "?"} />
          <View style={{ flex: 1 }}><T w="s" numberOfLines={1}>{g.name}</T><T size={13} color={C.mut} numberOfLines={1}>{g.last ? (g.last.mine ? "You: " : (g.last.by || "") + ": ") + g.last.body : g.direct ? "Private chat" : (g.channel ? "Channel · " : "") + (g.members || 0) + " members"}</T></View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>{g.last ? <T size={12} color={C.mut}>{chT(g.last.at)}</T> : null}{isUnread(g, seen) ? <Dot style={{ width: 10, height: 10, borderRadius: 5 }} /> : null}</View>
        </Pressable>)) : <T color={C.mut} style={{ padding: 16, textAlign: "center" }}>No chats yet.{me?.canChat ? " Press New to message a coworker." : " Your manager adds you to group chats."}</T>}</Card>
    </ScrollView>
  );
}
function NewChat({ onBack, onOpen, onGroup }: { onBack: () => void; onOpen: (g: G) => void; onGroup: (chan: boolean) => void }) {
  const { me, setNote } = useTeam(), [l, setL] = useState<any[] | null>(null), [q, setQ] = useState(""), [busy, setBusy] = useState("");
  useEffect(() => { if (me?.canChat) rpc<any[]>("skwyd_team_people").then(setL).catch(() => setL([])); }, []);
  const dm = async (p: any) => { setBusy(p.id); try { const r: any = await rpc("skwyd_team_dm", { p_with: p.id }); if (r?.error) { setNote(r.error); setBusy(""); return; } onOpen({ id: r.id, name: r.name, members: 2, direct: true }); } catch { setNote("Couldn't open the chat."); setBusy(""); } };
  const s = q.trim().toLowerCase(), f = (l || []).filter(p => !s || String(p.name).toLowerCase().includes(s) || String(p.jobTitle || "").toLowerCase().includes(s));
  let last = "";
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><IconBtn icon="back" label="Back" size={38} iconSize={18} hitSlop={5} onPress={onBack} /><T w="s" size={20}>Add New</T></View>
      {me?.canChat ? <Input icon="search" value={q} onChangeText={setQ} placeholder="Search name or job" accessibilityLabel="Search" /> : null}
      {me?.canGroup || me?.canChannel ? <Card style={{ padding: 4 }}>
        {me?.canGroup ? <Pressable accessibilityRole="button" onPress={() => onGroup(false)} style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "center" }}><Av name="" bg={C.tip} fg={C.onBrand} icon="grp" /><T w="s">New Group</T></Pressable> : null}
        {me?.canChannel ? <Pressable accessibilityRole="button" onPress={() => onGroup(true)} style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "center" }}><Av name="" bg={C.tip} fg={C.onBrand} icon="mega" /><T w="s">New Channel</T></Pressable> : null}
      </Card> : null}
      {me?.canChat ? <><T w="s" size={16}>Contacts</T><Card style={{ padding: 4 }}>{l === null ? <T color={C.mut} style={{ padding: 16 }}>Loading…</T> : f.length ? f.map(p => { const L = (String(p.name).trim()[0] || "#").toUpperCase(), h = L !== last; last = L;
        return <View key={p.id}>{h ? <T size={12} w="s" color={C.mut} style={{ paddingHorizontal: 12, paddingTop: 8 }}>{L}</T> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy }} onPress={() => dm(p)} disabled={!!busy} style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "center", opacity: busy === p.id ? 0.5 : 1 }}>
            <Av name={inits(p.name)} bg={avc(p.name)} fg={C.onBrand} /><View style={{ flex: 1 }}><T w="s">{p.name}</T><T size={12} color={C.mut}>{String(p.jobTitle || "Employee").toUpperCase()}</T></View></Pressable></View>; })
        : <T color={C.mut} style={{ padding: 16, textAlign: "center" }}>{l.length ? "Nobody matches." : "None of your coworkers can chat in the app yet."}</T>}</Card></> : null}
    </ScrollView>
  );
}
function NewGroup({ chan, onBack, onOpen }: { chan: boolean; onBack: () => void; onOpen: (g: G) => void }) {
  const { setNote } = useTeam(), W = chan ? "Channel" : "Group", [l, setL] = useState<any[] | null>(null), [on, setOn] = useState<string[]>([]), [name, setName] = useState(""), [q, setQ] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { rpc<any[]>("skwyd_team_people", { p_for: "group" }).then(setL).catch(() => setL([])); }, []);
  const make = async () => { if (!name.trim()) return setNote(`Enter a ${W.toLowerCase()} name.`); if (!on.length) return setNote("Choose at least one coworker."); setBusy(true);
    try { const r: any = await rpc("skwyd_team_group", { p_name: name.trim(), p_members: on, p_kind: chan ? "channel" : "group" }); if (r?.error) { setNote(r.error); setBusy(false); return; } onOpen({ id: r.id, name: r.name, members: r.members, channel: chan, canPost: true }); }
    catch { setNote(`Couldn't create the ${W.toLowerCase()}.`); setBusy(false); } };
  const s = q.trim().toLowerCase(), f = (l || []).filter(p => !s || String(p.name).toLowerCase().includes(s));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><IconBtn icon="back" label="Back" size={38} iconSize={18} hitSlop={5} onPress={onBack} /><T w="s" size={20}>New {W}</T></View>
      {chan ? <T color={C.ink2}>Only you can post in a channel. Members read your announcements.</T> : null}
      <Label>{W} Name *</Label>
      <Input value={name} onChangeText={setName} maxLength={80} placeholder={chan ? "e.g. Announcements" : "e.g. Morning shift"} accessibilityLabel={`${W} name`} />
      <Input icon="search" value={q} onChangeText={setQ} placeholder="Search coworkers" accessibilityLabel="Search" />
      <Card style={{ padding: 4 }}>{l === null ? <T color={C.mut} style={{ padding: 16 }}>Loading…</T> : f.length ? f.map(p => { const sel = on.includes(p.id);
        return <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: sel }} onPress={() => setOn(o => sel ? o.filter(x => x !== p.id) : [...o, p.id])} style={{ flexDirection: "row", gap: 12, padding: 12, alignItems: "center" }}>
          <Av name={(p.name || "?").trim()[0]?.toUpperCase() || "?"} /><View style={{ flex: 1 }}><T w="s">{p.name}</T><T size={13} color={C.mut}>{[p.jobTitle, p.branch].filter(Boolean).join(" · ")}</T></View>
          <Checkbox on={sel} />
        </Pressable>; }) : <T color={C.mut} style={{ padding: 16, textAlign: "center" }}>{l.length ? "Nobody matches." : "No coworkers use the app yet."}</T>}</Card>
      <Btn kind="primary" height={52} label={on.length ? `Create ${W} (${on.length + 1})` : `Create ${W}`} disabled={busy} onPress={make} />
    </ScrollView>
  );
}
function Room({ g, onBack }: { g: G; onBack: () => void }) {
  const { setNote } = useTeam(), [msgs, setMsgs] = useState<any[] | null>(null), [txt, setTxt] = useState(""), after = useRef<string | null>(null), sv = useRef<any>(null), busy = useRef(false), again = useRef(false);
  // one check at a time (a call made meanwhile runs once it's done); a message already shown is never added twice
  const pull = async (): Promise<void> => { if (busy.current) { again.current = true; return; } busy.current = true;
    try { const n = (await rpc<any[] | null>("skwyd_team_messages", { p_group: g.id, p_after: after.current })) || [], first = !after.current;
      if (n.length || first) { if (n.length) after.current = n[n.length - 1].at;
        setMsgs(m => { if (first || !m) return n; const have = new Set(m.map(x => x.id)); return [...m, ...n.filter(x => x.id == null || !have.has(x.id))]; });
        const s = await LS.get<Record<string, string>>("skwyd_team_seen", {}); s[g.id] = after.current || new Date().toISOString(); LS.set("skwyd_team_seen", s); } } catch {}
    finally { busy.current = false; if (again.current) { again.current = false; pull(); } } };
  useEffect(() => { pull(); const t = setInterval(pull, 4000); return () => clearInterval(t); }, [g.id]);
  const send = async () => { const body = txt.trim(); if (!body) return; setTxt("");
    try { const r: any = await rpc("skwyd_team_send", { p_group: g.id, p_body: body }); if (r?.error) { setNote(r.error); setTxt(body); return; } pull(); } catch { setNote("Couldn't send the message."); setTxt(body); } };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.surface }}>
        <IconBtn icon="back" label="Back" size={38} iconSize={18} hitSlop={5} onPress={onBack} /><View style={{ flex: 1 }}><T w="s" numberOfLines={1}>{g.name}</T><T size={12} color={C.mut}>{g.direct ? "Private chat" : (g.channel ? "Channel · " : "") + (g.members || 0) + " members"}</T></View>
      </View>
      <ScrollView ref={sv} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }} onContentSizeChange={() => sv.current?.scrollToEnd({ animated: false })}>
        {msgs === null ? <T color={C.mut} style={{ textAlign: "center", padding: 16 }}>Loading…</T> : !msgs.length ? <T color={C.mut} style={{ textAlign: "center", padding: 16 }}>No messages yet. Say hello!</T> : msgs.map((m, i) => (
          <View key={m.id || i} style={{ alignSelf: m.mine ? "flex-end" : "flex-start", maxWidth: "82%", alignItems: m.mine ? "flex-end" : "flex-start" }}>
            <View style={{ padding: 10, borderRadius: R.md, backgroundColor: m.mine ? C.brandFill : C.surface, borderWidth: m.mine ? 0 : 1, borderColor: C.line }}>
              {m.mine ? null : <T size={12} w="s" color={C.brand}>{m.office ? (m.by || "Manager") + " · Manager" : m.by}</T>}
              <T color={m.mine ? C.onBrand : C.ink}>{m.body}</T></View>
            <T size={11} color={C.mut} style={{ marginTop: 2 }}>{chT(m.at)}</T>
          </View>))}
      </ScrollView>
      {g.channel && !g.canPost ? <T color={C.mut} style={{ textAlign: "center", padding: 12 }}>Only the channel's admins can post here.</T> :
        <View style={{ flexDirection: "row", gap: 8, padding: 10, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.surface }}>
          <Input value={txt} onChangeText={setTxt} placeholder="Message" maxLength={2000} accessibilityLabel="Message" style={{ flex: 1 }} onSubmitEditing={send} returnKeyType="send" />
          <IconBtn kind="primary" icon="send" label="Send" onPress={send} />
        </View>}
    </KeyboardAvoidingView>
  );
}
