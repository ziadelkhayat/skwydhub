// Signing in (a code on WhatsApp), completing the account, My account (profile, addresses, loyalty), the account menu, favorites and past orders.
import { RiAddLine, RiArrowRightSLine, RiBuilding2Line, RiDeleteBinLine, RiFileList3Line, RiGift2Line, RiHeart3Fill, RiHeart3Line, RiHistoryLine, RiHome4Line, RiLogoutBoxRLine, RiMapPin2Line, RiPencilLine, RiStarLine, RiTimeLine, RiUser3Line, RiCalendarEventLine } from "@remixicon/react";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { Badge } from "@/components/tremor/Badge";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/tremor/Dialog";
import { Input } from "@/components/tremor/Input";
import { SelectNative } from "@/components/tremor/SelectNative";
import { sb } from "@/lib/supabase";
import { lsGet } from "../lib/data";
import { addrLine, dmy, lineNm, OST, splitName, timeLbl } from "../lib/logic";
import { useFocusBack } from "@/lib/focus-back";
import { useOrder } from "../lib/store";
import type { Addr, PastOrder, Product } from "../lib/types";
import { Err, Field, Note, PhoneField } from "./Fields";
import { Row, Sheet } from "./Sheet";
import { useBookInfo } from "../lib/book";
import { setRef } from "@/lib/util";
import { lbl, nm, t as tr } from "../lib/i18n";

const phE164 = (v: string) => "+" + String(v || "").replace(/\D/g, "");
const otpErr = (m: string) => (/rate|seconds/i.test(m) ? tr("Please wait a minute, then try again.") : /provider|unsupported|disabled/i.test(m) ? tr("Sign in by phone isn't available right now. Please try again later.") : /expired|invalid/i.test(m) ? tr("That code is wrong or expired. Send a new one.") : m);
const okEmail = (e: string) => !e || /^\S+@\S+\.\S+$/.test(e);
// a line between the rows (divide-y can't reach Tremor Buttons, whose own border class wins over it)
const rowList = "[&>*:not(:last-child)]:border-b [&>*:not(:last-child)]:border-gray-100 dark:[&>*:not(:last-child)]:border-gray-900";
const Info = ({ children }: { children: React.ReactNode }) => <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">{children}</p>;
const Ok = ({ children }: { children?: string }) => <Note variant="success">{children}</Note>;

// birthday: Day · Month · Year pickers; kept as YYYY-MM-DD
const BD_M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function Birthday({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [y0, m0, d0] = String(value || "").slice(0, 10).split("-"), [d, setD] = useState(d0 || ""), [m, setM] = useState(m0 || ""), [y, setY] = useState(y0 || ""), [Y] = useState(() => new Date().getFullYear());
  const set = (dd: string, mm: string, yy: string) => { setD(dd); setM(mm); setY(yy); onChange(dd && mm && yy ? `${yy}-${mm}-${dd}` : ""); };
  return <div className="grid grid-cols-3 gap-2">
    <SelectNative aria-label={tr("Day")} value={d} onChange={e => set(e.target.value, m, y)}><option value="">{tr("Day")}</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{i + 1}</option>)}</SelectNative>
    <SelectNative aria-label={tr("Month")} value={m} onChange={e => set(d, e.target.value, y)}><option value="">{tr("Month")}</option>{BD_M.map((t, i) => <option key={t} value={String(i + 1).padStart(2, "0")}>{tr(t)}</option>)}</SelectNative>
    <SelectNative aria-label={tr("Year")} value={y} onChange={e => set(d, m, e.target.value)}><option value="">{tr("Year")}</option>{Array.from({ length: 100 }, (_, i) => <option key={i} value={String(Y - i)}>{Y - i}</option>)}</SelectNative>
  </div>;
}

/** customers sign in and sign up with their phone number and a code on WhatsApp: no password; email is optional */
export function AuthSheet() {
  const o = useOrder(), s = o.sheet?.k === "auth" ? o.sheet : null;
  const [phone, setPhone] = useState(""), [code, setCode] = useState(""), [err, setErr] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(""), [u, setU] = useState<User | null>(null);
  const [name, setName] = useState(""), [dob, setDob] = useState(""), [email, setEmail] = useState("");
  const view = s?.view || "in", go = (v: "in" | "code" | "up") => { setErr(""); setNote(""); o.setSheet({ k: "auth", view: v, msg: s?.msg }); };
  const send = async () => (await sb.auth.signInWithOtp({ phone: phE164(phone), options: { data: { phone } } })).error;
  async function submit(e?: FormEvent) {
    e?.preventDefault(); setErr("");
    if (view === "in") { if (phone.replace(/\D/g, "").length < 8) return setErr(tr("Enter a valid phone number."));
      setBusy(tr("Sending…")); const x = await send(); setBusy(""); if (x) return setErr(otpErr(x.message)); setCode(""); return go("code"); }
    if (view === "code") { const k = code.replace(/\D/g, ""); if (k.length < 6) return setErr(tr("Enter the 6-digit code."));
      setBusy(tr("Checking…")); const { data, error } = await sb.auth.verifyOtp({ phone: phE164(phone), token: k, type: "sms" }); if (error || !data.user) { setBusy(""); return setErr(otpErr(error?.message || "")); }
      o.setUser(data.user); const p = await o.loadProf(data.user); setBusy("");
      if (!p?.first_name) { setU(data.user); setName(o.fullName()); setDob(p?.dob || ""); setEmail(p?.email || ""); return go("up"); }
      return o.afterAuth(data.user); }
    const m = { ...splitName(name), dob: dob || null }, em = email.trim().toLowerCase();
    if (!m.first_name) return setErr(tr("Enter your name.")); if (!okEmail(em)) return setErr(tr("Enter a valid email, or leave it empty."));
    const uid = u || o.user; if (!uid) return;
    setBusy(tr("Saving…")); const r = await sb.from("web_customers").update({ ...m, email: em || null, updated_at: new Date().toISOString() }).eq("id", uid.id).select().single(); setBusy("");
    if (r.error) return setErr(tr("We couldn't save your details. Please try again."));
    return o.afterAuth(uid);
  }
  const close = () => { setRef(o.authThen, null); o.setSheet(null); };
  const title = view === "code" ? tr("Enter the code") : view === "up" ? tr("Complete your account") : tr("Sign in or sign up");
  return <Sheet open={!!s} onClose={close} title={title} back={view === "code" ? () => go("in") : undefined}>
    <form noValidate onSubmit={submit}>
      {view === "in" && <>{s?.msg && <Info>{s.msg}</Info>}
        <PhoneField id="aPhone" label={tr("Phone number")} value={phone} pub={o.m.pub} onChange={setPhone} />
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">We'll send you a code on WhatsApp. New here? Your account is made with the same code.</p></>}
      {view === "code" && <><Info>{tr("We sent a code on WhatsApp to")} <b className="font-semibold text-gray-900 dark:text-gray-50">{phone}</b>.</Info>
        <Field id="aCode" label={tr("Code")}><Input id="aCode" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder={tr("6 digits")} autoFocus className="[&>input]:text-center [&>input]:text-xl [&>input]:tracking-[0.3em]" value={code}
          onChange={e => { setCode(e.target.value); if (e.target.value.replace(/\D/g, "").length === 6) setTimeout(() => (e.target.form as HTMLFormElement | null)?.requestSubmit(), 0); }} /></Field></>}
      {view === "up" && <><Info>{tr("Welcome! Tell us your name so the restaurant knows who's ordering.")}</Info>
        <div className="space-y-3"><Field id="aName" label={tr("Name *")}><Input id="aName" autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>
          <Field label={tr("Date of birth")}><Birthday value={dob} onChange={setDob} /></Field>
          <Field id="aEmail" label={tr("Email (optional)")}><Input id="aEmail" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></Field></div></>}
      <Err>{err}</Err><Ok>{note}</Ok>
      <Button type="submit" className="mt-4 h-11 w-full" disabled={!!busy}>{busy || (view === "in" ? tr("Send code on WhatsApp") : view === "code" ? tr("Continue") : tr("Save"))}</Button>
      {view === "code" && <p className="mt-3 text-center text-sm text-gray-500 dark:text-gray-400">{tr("Didn't get it?")} <Button variant="ghost" type="button" className="h-auto border-0 p-0 align-baseline font-semibold text-blue-600 hover:bg-transparent dark:text-blue-400 dark:hover:bg-transparent"
        onClick={async () => { const x = await send(); setErr(x ? otpErr(x.message) : ""); setNote(x ? "" : tr("We sent a new code.")); }}>{tr("Send again")}</Button></p>}
    </form>
  </Sheet>;
}

function Profile() {
  const o = useOrder(), p = o.prof || { id: "" }, u = o.user!, s = o.sheet?.k === "acct" ? o.sheet : null;
  const [name, setName] = useState([p.first_name, p.last_name].filter(Boolean).join(" ")), [dob, setDob] = useState(p.dob || ""), [email, setEmail] = useState(p.email || u.email || ""), [phone, setPhone] = useState(p.phone || "");
  const [err, setErr] = useState(""), [ok, setOk] = useState(""), [busy, setBusy] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault(); setErr(""); setOk("");
    const m = { ...splitName(name), dob: dob || null, phone: u.phone ? p.phone || "+" + u.phone : phone }, em = email.trim().toLowerCase();
    if (!m.first_name) return setErr(tr("Enter your name.")); if (String(m.phone || "").replace(/\D/g, "").length < 8) return setErr(tr("Enter a valid phone number.")); if (!okEmail(em)) return setErr(tr("Enter a valid email, or leave it empty."));
    setBusy(true); const r = await sb.from("web_customers").update({ ...m, email: em || null, updated_at: new Date().toISOString() }).eq("id", u.id).select().single(); setBusy(false);
    if (r.error) return setErr(tr("We couldn't save your profile. Please try again."));
    o.setProf({ ...p, ...(r.data as object), addresses: o.addrs }); setOk(tr("Saved."));
    const t = o.acctThen.current; if (t) { setRef(o.acctThen, null); setTimeout(t, 400); }
  }
  return <form noValidate onSubmit={save}>
    {s?.msg && <Info>{s.msg}</Info>}
    <div className="space-y-3">
      <Field id="pName" label={tr("Name *")}><Input id="pName" autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></Field>
      <Field label={tr("Date of birth")}><Birthday value={dob} onChange={setDob} /></Field>
      <Field id="pEmail" label={tr("Email (optional)")}><Input id="pEmail" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
      {u.phone ? <Field id="pPh" label={tr("Phone number")}><Input id="pPh" value={p.phone || "+" + u.phone} disabled /><small className="text-xs text-gray-500 dark:text-gray-400">{tr("You sign in with this number.")}</small></Field>
        : <PhoneField id="pPhone" label={tr("Phone number *")} value={phone} pub={o.m.pub} onChange={setPhone} />}
    </div>
    <Ok>{ok}</Ok><Err>{err}</Err>
    <Button type="submit" className="mt-4 h-11 w-full" isLoading={busy} loadingText={tr("Saving…")}>{tr("Save changes")}</Button>
  </form>;
}

function Loyalty() {
  const o = useOrder(), [pts, setPts] = useState<number | null | undefined>(undefined);
  useEffect(() => { void (async () => { let r = await sb.rpc("skwyd_my_points", { p_brand: o.m.brand.id }); if (r.error) r = await sb.rpc("skwyd_my_points");   // this business's points (the brand argument needs the 2026-12-10 database update)
    setPts(r.error ? null : Math.max(0, Math.floor(+(r.data as number) || 0))); })(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const how: [string, string][] = [[tr("Order online"), tr("Sign in and place your order from this page.")], [tr("Earn points"), tr("You earn 1 point for every {c} 1 you spend on completed orders.", { c: o.m.pub.currency || "USD" })], [tr("Enjoy rewards"), tr("Your points add up with every order.")]];
  return <>
    <Card className="flex items-center justify-between p-5">
      <dl><dt className="text-sm font-medium text-gray-500 dark:text-gray-400">{tr("Your points")}</dt><dd className="mt-1 text-3xl font-semibold text-gray-900 tabular-nums dark:text-gray-50">{pts === undefined ? "…" : pts === null ? "—" : pts.toLocaleString("en-US")}</dd></dl>
      <span className="flex shrink-0 text-gray-500 dark:text-gray-400"><RiStarLine className="size-6" aria-hidden="true" /></span></Card>
    <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{tr("Points are added to your account when your order is completed.")}</p>
    <ol className="mt-5 space-y-4">{how.map(([t, d], i) => <li key={t} className="flex gap-3"><Badge className="size-7 shrink-0 justify-center rounded-full p-0 text-sm font-semibold">{i + 1}</Badge>
      <span><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{t}</b><small className="text-sm text-gray-500 dark:text-gray-400">{d}</small></span></li>)}</ol>
  </>;
}

function Addrs() {
  const o = useOrder(), ic = (a: Addr) => (a.label === "Home" ? <RiHome4Line /> : a.label === "Work" ? <RiBuilding2Line /> : <RiMapPin2Line />);
  const [ask, setAsk] = useState<Addr | null>(null);   // the address waiting for tr("Delete") in the confirm dialog
  const fb = useFocusBack();
  const del = (a: Addr) => { setAsk(null); const list = o.addrs.filter(x => x.id !== a.id); void o.saveAddrs(list); if (o.addr?.id === a.id) o.setAddr(null, list); };
  const ib = "size-9 border-0 p-0 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-900 [&>svg]:size-5";
  return <>
    <div className="space-y-1.5">{o.addrs.length ? o.addrs.map(a => <div key={a.id} className="flex items-center rounded-lg border border-gray-200 pe-1 dark:border-gray-800">
      <Row className="flex-1" icon={ic(a)} title={lbl(a.label) || tr("Address")} sub={addrLine(a)} />
      <Button variant="ghost" type="button" className={ib} onClick={() => o.setSheet({ k: "loc", view: "form", draft: { ...a, edit: true }, ret: "acct" })} aria-label={tr("Edit ") + (a.label || "address")}><RiPencilLine /></Button>
      <Button variant="ghost" type="button" className={ib + " text-red-600 dark:text-red-500"} onClick={() => setAsk(a)} aria-label={tr("Delete ") + (a.label || "address")}><RiDeleteBinLine /></Button></div>)
      : <p className="text-sm text-gray-500 dark:text-gray-400">{tr("No saved addresses yet.")}</p>}</div>
    <Button className="gap-1.5 mt-4 h-11 w-full" onClick={() => o.setSheet({ k: "loc", view: "map", draft: { forNew: true }, ret: "acct" })}><RiAddLine className="size-5" />{tr("Add new address")}</Button>
    <Dialog open={!!ask} onOpenChange={v => !v && setAsk(null)}>
      <DialogContent className="max-w-sm" onOpenAutoFocus={fb.remember} onCloseAutoFocus={fb.restore}>
        <DialogHeader><DialogTitle>{tr("Delete this address?")}</DialogTitle>
          <DialogDescription className="mt-1">“{lbl(ask?.label) || tr("Address")}”{ask ? " · " + addrLine(ask) : ""} will be removed from your saved addresses.</DialogDescription></DialogHeader>
        <DialogFooter className="mt-6 gap-2 sm:gap-0">
          <DialogClose asChild><Button variant="secondary" className="w-full sm:w-fit">{tr("Cancel")}</Button></DialogClose>
          <Button variant="destructive" className="w-full sm:w-fit" onClick={() => ask && del(ask)}>{tr("Delete")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

export function AcctSheet() {
  const o = useOrder(), s = o.sheet?.k === "acct" ? o.sheet : null, p = o.prof, u = o.user;
  const titles = { home: tr("My account"), profile: tr("Profile"), addrs: tr("Addresses"), loyal: tr("Loyalty") };
  const close = () => { setRef(o.acctThen, null); o.setSheet(null); };
  return <Sheet open={!!s && !!u} onClose={close} title={s ? titles[s.view] : ""} back={s && s.view !== "home" ? () => o.setSheet({ k: "acct", view: "home" }) : undefined}>
    {s?.view === "home" && u && <>
      <div className="mb-4 flex items-center gap-3"><span className="flex size-12 items-center justify-center rounded-full bg-blue-500 text-base font-semibold text-white">{o.inits()}</span>
        <div><b className="block text-base font-semibold text-gray-900 dark:text-gray-50">{p?.nickname || o.fullName() || tr("Welcome")}</b><small className="text-sm text-gray-500 dark:text-gray-400">{p?.phone || (u.phone ? "+" + u.phone : "") || u.email || ""}</small></div></div>
      <div className={rowList}>
        <Row icon={<RiUser3Line />} title={tr("Profile")} sub={tr("Name, birthday, email and phone")} onClick={() => o.setSheet({ k: "acct", view: "profile" })} right={<RiArrowRightSLine className="rtl:-scale-x-100 size-5 text-gray-500 dark:text-gray-400" />} />
        <Row icon={<RiMapPin2Line />} title={tr("Addresses")} sub={o.addrs.length ? o.addrs.length + " saved" : tr("Add a delivery address")} onClick={() => o.setSheet({ k: "acct", view: "addrs" })} right={<RiArrowRightSLine className="rtl:-scale-x-100 size-5 text-gray-500 dark:text-gray-400" />} />
        <Row icon={<RiLogoutBoxRLine />} title={tr("Sign out")} onClick={o.signOut} right={<RiArrowRightSLine className="rtl:-scale-x-100 size-5 text-gray-500 dark:text-gray-400" />} />
      </div></>}
    {s?.view === "profile" && u && <Profile key={p?.id || ""} />}
    {s?.view === "loyal" && <Loyalty />}
    {s?.view === "addrs" && <Addrs />}
  </Sheet>;
}

/** the account button's menu: Your orders, Favorites, Loyalty, Account */
export function UMenu() {
  const o = useOrder(), open = o.sheet?.k === "umenu";
  const book = useBookInfo();
  const rows: [string, React.ReactNode, () => void][] = [[tr("Your orders"), <RiHistoryLine key="o" />, () => o.setSheet({ k: "orders" })], ...(book?.online ? [[tr("Your bookings"), <RiCalendarEventLine key="b" />, () => o.setSheet({ k: "bookings" })]] as [string, React.ReactNode, () => void][] : []), [tr("Favorites"), <RiHeart3Line key="f" />, () => o.setSheet({ k: "favs" })],
    [tr("Loyalty"), <RiGift2Line key="l" />, () => o.openAcct("loyal")], [tr("Account"), <RiUser3Line key="a" />, () => o.openAcct("home")]];
  return <Sheet open={open} onClose={() => o.setSheet(null)} title={o.prof?.first_name ? "Hi " + o.prof.first_name : tr("Your account")}>
    <div className={rowList}>{rows.map(([t, ic, f]) => <Row key={t} icon={ic} title={t} onClick={f} right={<RiArrowRightSLine className="rtl:-scale-x-100 size-5 text-gray-500 dark:text-gray-400" />} />)}</div>
  </Sheet>;
}

export function FavsSheet({ Card }: { Card: (p: { p: Product }) => React.ReactNode }) {
  const o = useOrder(), open = o.sheet?.k === "favs", vis = new Set(o.visibleIds());
  const list = o.favs().map(id => o.m.products.find(p => p.id === id)).filter((p): p is Product => !!p && vis.has(p.id));
  return <Sheet open={open} onClose={() => o.setSheet(null)} title={tr("Favorites")}>
    {list.length ? <div className="space-y-3">{list.map(p => <div key={p.id} className="relative"><Card p={p} />
      <Button variant="ghost" type="button" className="absolute top-2 start-2 size-8 rounded-full border-0 bg-white p-0 text-red-600 shadow ring-1 ring-gray-200 hover:bg-white dark:bg-gray-950 dark:text-red-500 dark:ring-gray-800 dark:hover:bg-gray-950" onClick={() => { o.togFav(p.id); o.toast(tr("Removed from favorites")); }} aria-label={tr("Remove {x} from favorites", { x: nm(p) })}><RiHeart3Fill className="size-4" /></Button></div>)}</div>
      : <div className="py-10 text-center"><RiHeart3Line className="mx-auto size-10 text-gray-300 dark:text-gray-700" /><b className="mt-3 block text-base font-semibold text-gray-900 dark:text-gray-50">{tr("No favorites yet")}</b><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{tr("Tap the heart on any item to save it here.")}</p>
        <Button className="mt-5" onClick={() => o.setSheet(null)}>{tr("Browse the menu")}</Button></div>}
  </Sheet>;
}

const OSV: Record<string, "warning" | "default" | "success" | "error"> = { w: "warning", a: "default", c: "success", bad: "error" };
export function OrdersSheet() {
  const o = useOrder(), open = o.sheet?.k === "orders", [list, setList] = useState<PastOrder[] | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) { setWasOpen(open); if (open) setList(null); }   // opening the sheet loads the list afresh
  // eslint-disable-next-line react-hooks/exhaustive-deps -- loads when the sheet opens, not on every change
  useEffect(() => { if (!open) return; void o.myOrders().then(l => setList(l || lsGet<PastOrder[]>(o.OHK, []).filter(x => !o.user || !x.uid || x.uid === o.user.id))); }, [open]);
  return <Sheet open={open} onClose={() => o.setSheet(null)} title={tr("Your orders")}>
    {!list ? <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{tr("Loading your orders…")}</p>
      : list.length ? <div className="space-y-3">{list.map((x, i) => { const st = OST[x.status || ""] || [x.status ? x.status[0].toUpperCase() + x.status.slice(1) : tr("Placed"), "w"], d = new Date(x.created_at), its = x.items || [];
        return <Card key={x.id || i} className="p-4">
          <div className="flex items-start justify-between gap-2"><div><b className="block text-sm font-semibold text-gray-900 dark:text-gray-50">{nm(o.m.branches.find(b => b.id === x.branch_id)) || nm(o.m.brand)}</b>
            <small className="text-xs text-gray-500 dark:text-gray-400">{isNaN(+d) ? "" : dmy(d) + " · " + timeLbl(d)}{x.no ? " · #" + x.no : ""}</small></div><Badge variant={OSV[st[1]]}>{tr(st[0])}</Badge></div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-gray-600 dark:text-gray-400">{its.slice(0, 4).map((it, k) => <span key={k}>{+it.qty || 1}× {lineNm(o.m, it)}</span>)}{its.length > 4 && <span>{tr("+{n} more", { n: its.length - 4 })}</span>}</div>
          <div className="mt-3 flex items-center gap-2"><b className="flex-1 text-sm font-semibold tabular-nums">{o.usd(+(x.total || 0) || 0)}</b>
            {x.id && <Button variant="secondary" className="gap-1.5 h-8" onClick={() => o.trkOpen(x.id!)}><RiTimeLine className="size-4" />{["review", "pending", "active"].includes(x.status || "") ? tr("Track") : tr("Details")}</Button>}
            <Button variant="secondary" className="gap-1.5 h-8" onClick={() => o.reorder(x)}><RiAddLine className="size-4" />{tr("Reorder")}</Button></div></Card>; })}</div>
      : <div className="py-10 text-center"><RiFileList3Line className="mx-auto size-10 text-gray-300 dark:text-gray-700" /><b className="mt-3 block text-base font-semibold text-gray-900 dark:text-gray-50">{tr("No orders yet")}</b><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{tr("Your orders will show here after you place one.")}</p>
        <Button className="mt-5" onClick={() => o.setSheet(null)}>{tr("Browse the menu")}</Button></div>}
  </Sheet>;
}
