// Account (My profile, Business details, daily summary email, password) and Subscription (the Skwyd Hub plan, modules, plan lines
// and invoices): same fields, rules and data as the previous back office (skwyd/pages/Account.tsx), on the Dashboard frame.
import { Info } from "../ui/Info";
import { useEffect, useState } from "react";
import { RiLockLine } from "@remixicon/react";
import { useAuth } from "@/lib/auth-context";
import { put, type Row } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { DIALS, WORLD } from "@/lib/world";
import { setBoLang } from "@/lib/i18n";
import { useNow } from "@/lib/now";
import { live, useS } from "@/skwyd/crud/crud-lib";
import { pinHash } from "@/skwyd/crud/configs";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Card as TremorCard } from "@/portal/dashboard/src/components/Card";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from "@/portal/dashboard/src/components/Table";
import { Tabs, TabsList, TabsTrigger } from "@/portal/insights/src/components/Tabs";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { say as toast } from "../cc-lib";
import { None } from "../ui/Sections";
import { Toasts } from "../ui/Toasts";

const F = ({ l, req, help, children }: { l: string; req?: boolean; help?: string; children: React.ReactNode }) =>
  <div className="space-y-2"><span className="flex items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-50">{l}{req && <span className="text-red-600 dark:text-red-500"> *</span>}<Info text={help} /></span>{children}</div>;
const Sel = ({ label, value, onChange, opts, disabled }: { label: string; value: string; onChange: (v: string) => void; opts: [string, string][]; disabled?: boolean }) =>
  <Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger aria-label={label}><SelectValue placeholder="Choose…" /></SelectTrigger>
    <SelectContent>{opts.map(([k, t]) => <SelectItem key={k} value={k}>{t}</SelectItem>)}</SelectContent></Select>;

const ROLE_LBL: Record<string, string> = { owner: "Account Owner", admin: "Admin", agent: "Staff", cashier: "Cashier" };
const isAdminRow = (r: Row) => r.role === "owner" || r.role === "admin";
const ls = { get: (k: string) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const dialSorted = DIALS.map(d => d[0]).filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => b.length - a.length);
const ccSplit = (v: string, def = "+961") => { const t = String(v || "").trim(); if (t.startsWith("+")) { const d = t.replace(/[^\d+]/g, ""), m = dialSorted.find(c => d.startsWith(c)); if (m) return { cc: m, num: d.slice(m.length) }; } return { cc: def, num: t }; };
const fullPhone = (v: string, cc: string) => { let d = String(v || "").replace(/[^\d+]/g, ""); if (!d) return ""; if (d.startsWith("00")) d = "+" + d.slice(2); if (d.startsWith("+")) return d.replace(/(?!^)\+/g, ""); const n = d.replace(/\+/g, "").replace(/^0+/, ""); return n.length < 6 ? "" : cc + n; };
const Card = ({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) => title == null ? <TremorCard className={className}>{children}</TremorCard>
  : <section className={cx("mb-10", className)}><h3 className="mb-4 font-semibold text-gray-900 dark:text-gray-50">{title}</h3><TremorCard>{children}</TremorCard></section>;
const PhoneIn = ({ cc, num, setCc, setNum, dis }: { cc: string; num: string; setCc: (v: string) => void; setNum: (v: string) => void; dis?: boolean }) => (
  <div className="flex gap-2"><div className="w-48 shrink-0"><Sel label="Country code" disabled={dis} value={cc} onChange={setCc} opts={[...new Map(DIALS.map(([d, n]) => [d, `${d} ${n}`] as [string, string])).entries()]} /></div>
    <Input type="tel" inputMode="tel" disabled={dis} value={num} onChange={e => setNum(e.target.value)} placeholder="71123456" className="flex-1" /></div>);

export function Account() {
  const s = useS(["users", "settings", "brands"]), { staff, reload } = useAuth(), [tab, setTab] = useState("profile"), [pw, setPw] = useState(false);
  if (!s) return <p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  const owner = staff?.role === "owner";
  return <>
    <Toasts />
    <div className="flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-2"><h1 className="text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">{staff?.name || "Account"}</h1><Badge variant="default">{owner ? "Account owner" : ROLE_LBL[staff?.role || ""] || staff?.role || "User"}</Badge></div>
      <Button type="button" variant="secondary" className="gap-2" onClick={() => setPw(true)}><RiLockLine className="-ml-1 size-4 shrink-0" aria-hidden="true" />Change password</Button></div>
    <Tabs value={tab} onValueChange={setTab} className="mb-8 mt-6"><TabsList>{[["profile", "My profile"], ["business", "Business details"]].map(([k, t]) => <TabsTrigger key={k} value={k}>{t}</TabsTrigger>)}</TabsList></Tabs>
    {tab === "profile" ? <Profile s={s} reload={reload} /> : <Business s={s} />}
    {pw && <MyPw owner={owner} email={staff?.email || ""} onClose={() => setPw(false)} />}
  </>;
}

function Profile({ s, reload }: { s: Record<string, Row[]>; reload: () => Promise<void> }) {
  const { staff } = useAuth(), uid = staff?.userId || "", adm = ["owner", "admin"].includes(staff?.role || "");
  const me = s.users.find(u => live(u) && uid && u.userId === uid), adminRow = s.users.find(u => live(u) && isAdminRow(u) && uid && u.userId === uid);
  const ph = ccSplit(me?.phone || "");
  const [name, setName] = useState(staff?.name || ""), [cc, setCc] = useState(ph.cc), [num, setNum] = useState(ph.num), [lang, setLang] = useState(me?.language || ls.get("skwydLang") || "en");
  const savedPin = ls.get("skwyd_mypin_" + uid), [pin, setPin] = useState(adminRow?.hasPin ? (savedPin || "•••••") : ""), [locN, setLocN] = useState(me ? !!me.displayLocalized : ls.get("skwydLocN") === "1");
  const [err, setErr] = useState(""), [pinErr, setPinErr] = useState(""), [busy, setBusy] = useState(false);
  async function savePin(p: string) {
    if (!/^\d{5}$/.test(p)) { setPinErr("The PIN must be exactly 5 digits."); return false; }
    const id = adminRow?.id || "usr_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    for (const u of s.users.filter(u => live(u) && u.id !== id && u.pinHash)) if (await pinHash(u.id, p) === u.pinHash || await pinHash(u.id, p.slice(0, 4)) === u.pinHash) { setPinErr("This PIN clashes with another user's PIN. Pick a different one (Generate)."); return false; }
    try { await put("users", id, { name: name.trim() || staff?.name || "Admin", email: String(staff?.email || "").toLowerCase() || null, role: staff?.role, roleIds: [], branchIds: [], userId: uid, active: true, pinHash: await pinHash(id, p) }); ls.set("skwyd_mypin_" + uid, p); setPinErr(""); return true; }
    catch (e: any) { setPinErr("Couldn't save the PIN" + (e?.message ? ": " + e.message : ".")); return false; }
  }
  async function save() {
    setErr(""); if (!name.trim()) return setErr("Enter your name."); if (!num.trim()) return setErr("Enter your phone number."); if (adm && !pin.trim()) return setErr("Enter your login PIN, or tap Generate.");
    setBusy(true);
    try {
      setBoLang(lang); if (me && me.language !== lang) await put("users", me.id, { language: lang }).catch(() => {});
      const p = fullPhone(num.trim(), cc); if (me && (me.phone || "") !== p) await put("users", me.id, { phone: p || null }).catch(() => {});
      if (adm && pin && pin !== "•••••" && pin !== savedPin && !(await savePin(pin.trim()))) return;
      if (locN !== (me ? !!me.displayLocalized : ls.get("skwydLocN") === "1")) { ls.set("skwydLocN", locN ? "1" : "0"); if (me) await put("users", me.id, { displayLocalized: locN }).catch(() => {}); }
      const { error } = await sb.from("staff").update({ name: name.trim() }).eq("user_id", uid); if (error) throw error;
      await sb.from("staff_users").update({ name: name.trim() }).eq("user_id", uid); await reload(); toast("Account saved");
    } catch { setErr("Couldn't save your name. Only the owner can change account names; ask them under Employee Management → Employees."); } finally { setBusy(false); }
  }
  return <Card title="Profile">
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <F l="Name" req><Input value={name} onChange={e => setName(e.target.value)} /></F>
      <F l="Phone Number" req><PhoneIn cc={cc} num={num} setCc={setCc} setNum={setNum} /></F>
      <F l="Email"><Input value={staff?.email || ""} disabled /></F>
      {adm ? <F l="Login Pin" req><div className="flex gap-2"><Input inputMode="numeric" maxLength={5} autoComplete="off" placeholder="5 digits" value={pin} onFocus={() => pin === "•••••" && setPin("")} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} className="flex-1" />
        <Button type="button" variant="secondary" className="h-9" onClick={() => setPin(String(Math.floor(10000 + Math.random() * 90000)))}>Generate</Button></div>{pinErr && <p className="mt-1.5 text-sm text-red-600 dark:text-red-500">{pinErr}</p>}</F> : <span />}
      <F l="Language" req><Sel label="Language" value={lang} onChange={setLang} opts={[["en", "English"], ["ar", "Arabic"]]} /></F>
    </div>
    <Label className="mt-5 flex cursor-pointer items-center gap-3 text-sm text-gray-700 dark:text-gray-300"><Checkbox checked={locN} onCheckedChange={(chk) => setLocN(chk === true)} />Display Localized Names</Label>
    {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}
    <div className="mt-6 flex justify-end"><Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></div>
  </Card>;
}

const BIZ_CATS: Record<string, string[]> = { "F&B": ["Food QSR", "Casual Dining", "Fine Dining", "Cafe", "Bakery & Pastry", "Cloud Kitchen", "Bar & Lounge", "Catering", "Food Truck"], "Retail": ["Grocery", "Butcher", "Supermarket", "Other retail"], "Services": ["Salon & Spa", "Laundry", "Other services"] };
const CUR_FIX: Record<string, string> = { Lebanon: "USD" };
const curOf = (country: string) => CUR_FIX[country] || WORLD.find(r => r[0] === country)?.[2] || "USD";
const tzOff = (z: string) => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "longOffset" }).formatToParts(new Date()).find(x => x.type === "timeZoneName")?.value || ""; const m = /GMT([+-]\d{2}):?(\d{2})?/.exec(p); return m ? m[1] + ":" + (m[2] || "00") : "+00:00"; } catch { return "+00:00"; } };
let TZ: [string, string][] | null = null;
const tzList = () => { if (TZ) return TZ; let all: string[] = []; try { all = (Intl as any).supportedValuesOf("timeZone"); } catch { /* old browser */ } if (!all.length) all = ["Asia/Beirut", "Asia/Dubai", "Asia/Riyadh", "Europe/London", "UTC"]; if (!all.includes("UTC")) all.push("UTC");
  const mins = (o: string) => { const m = /([+-])(\d{2}):(\d{2})/.exec(o); return m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; };
  return TZ = all.map(z => [z, tzOff(z)] as [string, string]).sort((a, b) => mins(a[1]) - mins(b[1]) || a[0].localeCompare(b[0])); };
const curName = (c: string) => { try { return new Intl.DisplayNames(["en"], { type: "currency" }).of(c) + ` (${c})`; } catch { return c; } };

function Business({ s }: { s: Record<string, Row[]> }) {
  const { staff } = useAuth(), admin = !staff?.role || ["owner", "admin"].includes(staff.role), c: any = s.settings.find(x => x.id === "company") || {}, lk = !!c.country;
  const [v, setV] = useState<Record<string, any>>({ name: c.name || "", country: c.country || "Lebanon", currency: c.currency || curOf(c.country || "Lebanon"), bizCategory: c.bizCategory || "F&B", bizSubcategory: c.bizSubcategory || "", taxName: c.taxName || "", taxNumber: c.taxNumber || "",
    timeZone: c.timeZone || "Asia/Beirut", gmapsKey: c.gmapsKey || "", chargesBeforeDisc: c.chargesBeforeDisc !== false, localization: c.localization !== false });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), set = (k: string, x: any) => setV(o => ({ ...o, [k]: x }));
  const ph = ccSplit(c.ownerPhone || ""), subs = BIZ_CATS[v.bizCategory] || [], countries = (() => { const l = WORLD.map(r => r[0]); if (!l.includes(v.country)) l.unshift(v.country); return l; })();
  const curs = [...new Set([v.currency, ...WORLD.map(r => r[2]), "USD", "LBP"])].filter(Boolean).sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));
  async function save() {
    setErr(""); const name = c.name || v.name.trim(); if (!name) return setErr("Business name is required.");
    const data: any = { name, taxNumber: v.taxNumber.trim(), taxName: v.taxName.trim(), bizCategory: c.name ? c.bizCategory || v.bizCategory : v.bizCategory, bizSubcategory: c.name ? c.bizSubcategory || v.bizSubcategory : (v.bizSubcategory || subs[0] || ""), ownerEmail: null,
      email: c.email || "", ownerPhone: c.ownerPhone || "", logoUrl: null, localization: v.localization, chargesBeforeDisc: v.chargesBeforeDisc, timeZone: v.timeZone || "Asia/Beirut", gmapsKey: v.gmapsKey.trim(),
      country: c.country || v.country || "Lebanon", currency: lk ? c.currency || "USD" : v.currency || "USD", ...(c.accountNo ? { accountNo: c.accountNo } : {}), ...(c.ownerFirstName ? { ownerFirstName: c.ownerFirstName } : {}), ...(c.ownerLastName ? { ownerLastName: c.ownerLastName } : {}) };
    setBusy(true);
    try { await put("settings", "company", data);
      // the ordering pages read the Maps key from each brand's web ordering settings
      for (const b of s.brands.filter(live)) { const id = "online_" + b.id; if (s.settings.some(x => x.id === id)) await put("settings", id, { gmapsKey: data.gmapsKey }).catch(() => {}); }
      toast("Business saved"); } catch { setErr("Couldn't save. Only the owner or an admin can change this."); } finally { setBusy(false); }
  }
  const dis = !admin, sv = admin && <div className="mt-6 flex justify-end"><Button type="button" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></div>;
  return <>
    {!admin && <p className="mb-6 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-400">View only: only the owner or an admin can change business details.</p>}
    <Card title="General"><div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <F l="Business Name" req={!c.name} help="The legal or trading name of the business that owns every brand and store."><Input value={c.name || v.name} disabled={!!c.name || dis} onChange={e => set("name", e.target.value)} /></F>
      <F l="Account Number"><Input value={c.accountNo || "—"} disabled /></F>
      <F l="Country"><Sel label="Country" disabled={dis || lk} value={v.country} onChange={x => { set("country", x); if (!lk) set("currency", curOf(x)); }} opts={countries.map(n => [n, n])} /></F>
      <F l="Currency"><Sel label="Currency" disabled={dis || lk} value={v.currency} onChange={x => set("currency", x)} opts={curs.map(k => [String(k), curName(String(k))])} /></F>
      <F l="Business Category"><Sel label="Business category" disabled={!!c.name || dis} value={v.bizCategory} onChange={x => { set("bizCategory", x); set("bizSubcategory", ""); }} opts={Object.keys(BIZ_CATS).map(k => [k, k])} /></F>
      <F l="Business Subcategory"><Sel label="Business subcategory" disabled={!!c.name || dis} value={v.bizSubcategory || subs[0] || ""} onChange={x => set("bizSubcategory", x)} opts={(subs.includes(v.bizSubcategory) || !v.bizSubcategory ? subs : [v.bizSubcategory, ...subs]).map(k => [k, k])} /></F>
      <F l="Tax Registration Name" help="The name registered with the tax authority, printed on invoices."><Input disabled={dis} value={v.taxName} onChange={e => set("taxName", e.target.value)} /></F>
      <F l="Tax Number" help="The VAT / tax registration number printed on invoices."><Input disabled={dis} value={v.taxNumber} onChange={e => set("taxNumber", e.target.value)} /></F>
    </div><p className="mt-4 text-xs text-gray-500 dark:text-gray-400">{lk ? "Business name, account number, category, country and currency are set by skwyd hub and can't be changed here." : "Pick the country and currency carefully: once you save, they can't be changed."}</p>{sv}</Card>
    <Card title="Contact"><div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <F l="First Name"><Input value={c.ownerFirstName || ""} disabled /></F><F l="Last Name"><Input value={c.ownerLastName || ""} disabled /></F>
      <F l="Email"><Input value={c.email || ""} disabled /></F><F l="Owner Phone Number"><PhoneIn cc={ph.cc} num={ph.num} setCc={() => {}} setNum={() => {}} dis /></F>
    </div></Card>
    <Card title="Settings"><div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <F l="Time Zone" help="Used for business days, reports and order times."><Sel label="Time zone" disabled={dis} value={v.timeZone} onChange={x => set("timeZone", x)} opts={tzList().map(([z, o]) => [z, `(UTC${o}) ${z.replace(/_/g, " ")}`])} /></F>
      <F l="Google Maps API Key" help="Optional. With a key, location search uses Google Places; without one it uses OpenStreetMap. Restrict the key to your website in Google Cloud."><Input disabled={dis} autoComplete="off" spellCheck={false} placeholder="Optional · AIza…" value={v.gmapsKey} onChange={e => set("gmapsKey", e.target.value)} /></F>
    </div>
    <div className="mt-5 space-y-3">{([["chargesBeforeDisc", "Apply charges on the order's subtotal without tax exclusive discounts", "On: percentage charges are worked out on the order before any discount. Off: on the order after discounts."], ["localization", "Enable Localization", "Shows the Name Localized fields everywhere, so menus, receipts and apps can show a second language."]] as const).map(([k, l, n]) =>
      <Label key={k} className="flex cursor-pointer items-start gap-3 text-sm text-gray-700 dark:text-gray-300"><Checkbox className="mt-0.5" disabled={dis} checked={!!v[k]} onCheckedChange={(chk) => set(k, chk)} /><span>{l}<span className="block text-xs text-gray-500 dark:text-gray-400">{n}</span></span></Label>)}</div>
    {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}{sv}</Card>
    <DailySummary s={s} admin={admin} />
  </>;
}

/* ---------- Daily Summary Email: each morning, yesterday's business day of every store to the owners (settings "daily_summary";
   the edge function daily-summary sends it with Resend, an hourly job in the database calls it: 2026-12-14-daily-summary.sql) ---------- */
const HOURS = Array.from({ length: 24 }, (_, h) => [h, (h % 12 || 12) + ":00 " + (h < 12 ? "AM" : "PM")] as [number, string]);
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
function DailySummary({ s, admin }: { s: Record<string, Row[]>; admin: boolean }) {
  const c: any = s.settings.find(x => x.id === "company") || {}, d: any = s.settings.find(x => x.id === "daily_summary") || {};
  const [on, setOn] = useState<boolean>(!!d.on), [emails, setEmails] = useState<string>(((d.emails as string[]) || (c.email ? [c.email] : [])).join(", ")), [hour, setHour] = useState<number>(d.hour ?? 8);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(""), list = [...new Set(emails.split(/[\s,;]+/).map(e => e.trim().toLowerCase()).filter(Boolean))];
  const saved = !!d.on === on && JSON.stringify(d.emails || []) === JSON.stringify(list) && (d.hour ?? 8) === hour && d.on !== undefined;
  async function save() {
    setErr(""); const bad = list.filter(e => !emailOk(e)); if (bad.length) return setErr("Check " + bad.join(", ") + ": it isn't an email address.");
    if (on && !list.length) return setErr("Add at least one email address."); if (list.length > 10) return setErr("Up to 10 email addresses.");
    setBusy("save"); try { await put("settings", "daily_summary", { on, emails: list, hour }); toast(on ? "Daily summary saved" : "Daily summary switched off"); }
    catch { setErr("Couldn't save. Only the owner or an admin can change this."); } finally { setBusy(""); }
  }
  async function test() {
    setErr(""); setBusy("test");
    try { const { data, error } = await sb.functions.invoke("daily-summary", { body: { test: true } });
      if (error) { const m = await (error as any).context?.json?.().catch(() => null); return setErr(m?.error || "Couldn't send the test."); }
      toast("Test sent to " + (data?.to || list).join(", ")); }
    catch { setErr("Couldn't send the test. Check your connection."); } finally { setBusy(""); }
  }
  const tz = String(c.timeZone || "Asia/Beirut").replace(/_/g, " ");
  return <Card title="Daily Summary Email">
    <Label className="flex cursor-pointer items-start gap-3 text-sm text-gray-700 dark:text-gray-300"><Checkbox className="mt-0.5" disabled={!admin} checked={on} onCheckedChange={chk => setOn(!!chk)} />
      <span>Email a summary of yesterday every morning<span className="block text-xs text-gray-500 dark:text-gray-400">Net sales against the same day last week, orders, average ticket, discounts, returns, voids, tax, payments and the top items, for every store.</span></span></Label>
    <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
      <F l="Send To" help="Email addresses, separated by commas (up to 10). Each one gets its own email."><Input disabled={!admin} type="text" inputMode="email" autoComplete="off" placeholder="owner@example.com" value={emails} onChange={e => setEmails(e.target.value)} /></F>
      <F l="Send At" help={`In the business's time zone (${tz}). It covers the business day that ended before it.`}><Sel label="Send at" disabled={!admin} value={String(hour)} onChange={x => setHour(+x)} opts={HOURS.map(([h, l]) => [String(h), l])} /></F>
    </div>
    {err && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{err}</p>}
    {admin && <div className="mt-6 flex flex-wrap justify-end gap-3">
      <Button type="button" variant="secondary" disabled={!!busy || !saved || !list.length} isLoading={busy === "test"} onClick={() => void test()} title={saved ? "" : "Save first"}>Send a Test</Button>
      <Button type="button" disabled={!!busy || saved} onClick={() => void save()}>{busy === "save" ? "Saving…" : "Save"}</Button></div>}
  </Card>;
}

// the account owner changes the password without the current one; everyone else confirms it first
function MyPw({ owner, email, onClose }: { owner: boolean; email: string; onClose: () => void }) {
  const [c0, setC0] = useState(""), [a, setA] = useState(""), [b, setB] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function save() {
    setErr(""); if (!owner && !c0) return setErr("Enter your current password."); if (a.length < 8 || !/[a-z]/i.test(a) || !/\d/.test(a)) return setErr("Use at least 8 characters, with letters and numbers."); if (a !== b) return setErr("The two new passwords don't match.");
    setBusy(true);
    try { if (!owner) { const { error } = await sb.auth.signInWithPassword({ email, password: c0 }); if (error) return setErr("The current password is wrong."); }
      const { error } = await sb.auth.updateUser({ password: a }); if (error) return setErr(error.message); toast("Password changed"); onClose(); }
    finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={x => !x && onClose()}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Change Password</DialogTitle></DialogHeader>
    <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); void save(); }}>
      {!owner && <F l="Current Password" req><Input type="password" autoComplete="current-password" value={c0} onChange={e => setC0(e.target.value)} autoFocus /></F>}
      <F l="New Password" req><Input type="password" autoComplete="new-password" value={a} onChange={e => setA(e.target.value)} autoFocus={owner} /></F>
      <F l="Confirm New Password" req><Input type="password" autoComplete="new-password" value={b} onChange={e => setB(e.target.value)} /></F>
      {err && <p className="text-sm text-red-600 dark:text-red-500">{err}</p>}
      <div className="flex justify-end gap-3"><Button variant="secondary" type="button" onClick={onClose}>Close</Button><Button type="submit" disabled={busy}>Save</Button></div></form></DialogContent></Dialog>;
}

/* ---------- Subscription: the Skwyd Hub plan (rpc skwyd_my_subscription), modules, plan lines and invoices ---------- */
const sDate = (v?: string) => { if (!v) return "—"; const d = new Date(v); return isNaN(+d) ? "—" : String(d.getDate()).padStart(2, "0") + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + d.getFullYear(); };
const sDays = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
let invP: Promise<any> | null = null;
const loadInv = () => (window as any).skwydInvoice ? Promise.resolve((window as any).skwydInvoice) : invP ||= new Promise((res, rej) => { const el = document.createElement("script"); el.src = new URL("../invoice-doc.js", location.href.split("#")[0]).href; el.onload = () => res((window as any).skwydInvoice); el.onerror = () => { invP = null; rej(new Error()); }; document.head.appendChild(el); });

export function Subscription() {
  const nowT = useNow();
  const [sub, setSub] = useState<any>(undefined);
  useEffect(() => { sb.rpc("skwyd_my_subscription").then(({ data, error }) => setSub(error ? null : data || null)); }, []);
  if (sub === undefined) return <><p className="p-6 text-sm text-gray-500 dark:text-gray-400">Loading your plan…</p></>;
  if (!sub) return <><None t="Couldn't load your plan. Check your connection and reload." /></>;
  const s = sub, cur = s.billing?.currency || s.quote?.currency || "USD", m = (n: any, c?: string) => (c || cur) + " " + (+n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const stName = s.complimentary ? "Free" : ({ trial: "Free Trial", active: "Active", grace: "Payment Overdue", locked: "Locked" } as any)[s.state] || "—";
  const stNote = s.complimentary ? "Included at no cost" : s.state === "trial" ? `${sDays(+s.daysLeft || 0)} left · ends ${sDate(s.trialEndsAt)}` : s.state === "active" ? `Renews ${sDate(s.paidUntil)}` : s.state === "grace" ? `Locks ${sDate(s.lockAt)}` : "";
  const co = s.company || {}, pkg = s.complimentary ? "Complimentary" : s.state === "trial" || s.status === "trial" ? "Free Trial" : s.cycle === "yearly" ? "Yearly" : "Monthly";
  const mods = (s.products || []).filter((p: any) => !p.required && p.unit !== "device" && p.unit !== "warehouse"), q = s.quote, b = s.billing || {};
  const unit = (l: any) => l.unit === "device" ? " per device" : l.unit === "warehouse" ? " per warehouse" : l.unit === "branch" ? " per store" : "";
  const contact = [b.supportPhone && <a key="p" className="text-blue-600 dark:text-blue-500" href={"tel:" + String(b.supportPhone).replace(/\s+/g, "")}>{b.supportPhone}</a>, b.supportEmail && <a key="e" className="text-blue-600 dark:text-blue-500" href={"mailto:" + b.supportEmail}>{b.supportEmail}</a>].filter(Boolean);
  const showInv = async (i: any) => { try { (await loadInv())(i, b, co); } catch { toast("Couldn't open the invoice.", "error"); } };
  const cards: [string, string, string][] = [["Plan", stName, stNote], ["POS Devices", `${+s.posUsed || 0} / ${s.complimentary ? "∞" : s.posDevices ?? "—"}`, "Activated registers"], ["Warehouses", `${+s.warehousesUsed || 0} / ${s.complimentary ? "∞" : s.warehouses ?? "—"}`, "Warehouses in use"],
    ["Amount Due", m(s.owed), +s.openInvoices ? `${s.openInvoices} open invoice${+s.openInvoices === 1 ? "" : "s"}` : "Nothing to pay"], ["Account Number", co.accountNo || "—", "Staff sign in with it"]];
  return <>
    <Toasts />
    <h1 className="mb-6 text-lg font-semibold text-gray-900 sm:text-xl dark:text-gray-50">Subscription</h1>
    {!s.complimentary && s.state === "grace" && <p className="mb-6 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-400"><b className="font-semibold">Payment overdue.</b> {+s.owed ? m(s.owed) + " is due. " : ""}Access locks in <b>{sDays(+s.daysLeft || 0)}</b>.</p>}
    {!s.complimentary && s.state === "trial" && <p className="mb-6 rounded-md bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:bg-blue-500/10 dark:text-blue-400"><b className="font-semibold">Free trial: {sDays(+s.daysLeft || 0)} left.</b> Your plan starts after the trial ends.</p>}
    <dl className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">{cards.map(([l, v, n]) => <TremorCard key={l}><dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{l}</dt><dd className="mt-2 text-xl font-semibold text-gray-900 dark:text-gray-50">{v}</dd><p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{n}</p></TremorCard>)}</dl>
    <Card title="General Information"><div className="grid grid-cols-1 gap-5 sm:grid-cols-3">{[["Account Package Type", pkg], ["Account Creation Date", co.createdAt ? sDate(co.createdAt) + " " + new Date(co.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "—"], ["Account Email", co.email || "—"]].map(([l, x]) =>
      <div key={l}><span className="block text-sm text-gray-500 dark:text-gray-400">{l}</span><b className="text-sm font-medium break-words text-gray-900 dark:text-gray-50">{x}</b></div>)}</div></Card>
    {mods.length > 0 && <Card title="Modules"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{mods.map((p: any) => { const on = s.complimentary || (s.modules || []).includes(p.id);
      return <div key={p.id} className={cx("flex items-center justify-between rounded-lg border border-gray-200 px-4 py-3 text-sm dark:border-gray-800", !on && "opacity-60")}><span className="text-gray-900 dark:text-gray-50">{p.name}</span><Badge variant={on ? "success" : "neutral"}>{on ? "Included" : "Not Included"}</Badge></div>; })}</div></Card>}
    {!s.complimentary && q && <Card title={`Your Plan · Billed ${q.cycle === "yearly" ? "Yearly" : "Monthly"}`}><div className="overflow-x-auto"><Table><TableHead><TableRow><TableHeaderCell>Item</TableHeaderCell><TableHeaderCell className="text-end">Quantity</TableHeaderCell><TableHeaderCell className="text-end">Price</TableHeaderCell><TableHeaderCell className="text-end">Amount</TableHeaderCell></TableRow></TableHead><TableBody>
      {(q.lines || []).map((l: any, i: number) => <TableRow key={i} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell>{l.name}</TableCell><TableCell className="text-end">{(+l.qty || 0).toLocaleString("en-US")}</TableCell><TableCell className="text-end">{m(l.price, q.currency)}<span className="text-xs text-gray-500 dark:text-gray-400">{unit(l)}</span></TableCell><TableCell className="text-end">{m(l.amount, q.currency)}</TableCell></TableRow>)}
      {+q.discount > 0 && <><TableRow><TableCell colSpan={3} className="text-end">Subtotal</TableCell><TableCell className="text-end">{m(q.subtotal, q.currency)}</TableCell></TableRow><TableRow><TableCell colSpan={3} className="text-end">Discount</TableCell><TableCell className="text-end">−{m(q.discount, q.currency)}</TableCell></TableRow></>}
      <TableRow><TableCell colSpan={3} className="text-end font-semibold text-gray-900 dark:text-gray-50">Total per {q.cycle === "yearly" ? "year" : "month"}</TableCell><TableCell className="text-end font-semibold text-gray-900 dark:text-gray-50">{m(q.total, q.currency)}</TableCell></TableRow></TableBody></Table></div></Card>}
    <h3 className="mb-3 text-base font-medium text-gray-900 dark:text-gray-50">Invoices</h3>
    <div className="space-y-3">{!(s.invoices || []).length ? <None t="No invoices yet." /> : <div className="overflow-x-auto"><Table><TableHead><TableRow>{["Invoice", "Period", "Due", "Total", "Status", "Paid", ""].map(h => <TableHeaderCell key={h} className={(h === "Total" ? " text-end" : "")}>{h}</TableHeaderCell>)}</TableRow></TableHead><TableBody>
      {s.invoices.map((i: any) => <TableRow key={i.id} className="group cursor-pointer select-none hover:bg-gray-50 hover:dark:bg-gray-900"><TableCell className="font-medium text-gray-900 dark:text-gray-50">{i.number}</TableCell><TableCell>{sDate(i.periodStart)} – {sDate(i.periodEnd)}</TableCell><TableCell>{sDate(i.dueAt)}</TableCell><TableCell className="text-end">{m(i.total, i.currency)}</TableCell>
        <TableCell>{i.status === "paid" ? <Badge variant="success">Paid</Badge> : new Date(i.dueAt) < new Date(nowT) ? <Badge variant="error">Overdue</Badge> : <Badge variant="warning">Open</Badge>}</TableCell>
        <TableCell>{i.paidAt ? sDate(i.paidAt) + (i.method ? " · " + i.method[0].toUpperCase() + i.method.slice(1) : "") : "—"}</TableCell><TableCell className="text-end"><Button type="button" variant="secondary" onClick={() => showInv(i)} className="gap-1.5 px-2 py-1 text-xs">View</Button></TableCell></TableRow>)}</TableBody></Table></div>}</div>
    <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">To pay an invoice, add POS devices or modules, or change your billing, contact {contact.length ? contact.reduce((a: any[], x, i) => i ? [...a, " · ", x] : [x], []) : "Skwyd Hub support"}. Card payments here are coming soon.</p>
  </>;
}

