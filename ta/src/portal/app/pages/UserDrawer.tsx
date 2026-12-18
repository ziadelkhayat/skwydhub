// Add or edit a user (Settings → Users) in the Tremor drawer: their account (name, phone they sign in with, email for the
// portal, the 5-digit POS PIN), their job, their roles and the stores they work in. Saved the way the old Employees page
// saved it: unique phone, email and PIN (stored only as a hash), then the sign-in is brought up to date (team-account).
// Roles and stores: only the owner or an admin (the database refuses anyone else). The owner's and admins' own rows are read-only here.
import { Info } from "../ui/Info";
import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { newId, put, softDelete, type Row } from "@/lib/db";
import { isAdminRow, roleIdsOf } from "../users-lib";
import { useAuth } from "@/lib/auth-context";
import { splitDial } from "@/lib/flags-lib";
import { phoneCheck } from "@/lib/phone";
import { sb, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase";
import { Badge } from "@/portal/dashboard/src/components/Badge";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Checkbox } from "@/portal/dashboard/src/components/Checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/portal/dashboard/src/components/Dialog";
import { Divider } from "@/portal/dashboard/src/components/Divider";
import { Drawer, DrawerBody, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/portal/dashboard/src/components/Drawer";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { Switch } from "@/portal/dashboard/src/components/Switch";

const CCS = ["+961", "+971", "+966", "+974", "+965", "+973", "+968", "+962", "+20", "+90", "+33", "+44", "+1"];
const live = (r: Row) => !r.deleted;
/** the POS PIN's hash, as the POS checks it (same as the old back office) */
async function pinHash(id: string, pin: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("slick:" + id + ":" + pin));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}
const digits = (v?: string | number | null) => String(v || "").replace(/\D/g, "");

type V = { name: string; cc: string; num: string; email: string; language: string; pin: string; jobTitle: string; employeeNo: string; roles: string[]; allStores: boolean; stores: string[] };

export function UserDrawer({ row, users, roles, stores, onClose }: { row: Row | "new" | null; users: Row[]; roles: Row[]; stores: Row[]; onClose: () => void }) {
  const { staff } = useAuth();
  const isNew = row === "new", u = row && row !== "new" ? row : null, locked = !!u && isAdminRow(u);
  const admin = !staff?.role || ["owner", "admin"].includes(String(staff.role));
  const init = (): V => {
    const sp = splitDial(u?.phone), br: string[] = (u?.branchIds || []).filter((b: string) => b && b !== "-");
    return { name: u?.name || "", cc: sp.cc || "+961", num: sp.num || "", email: u?.email || "", language: u?.language || "en", pin: "", jobTitle: u?.jobTitle || "", employeeNo: u?.employeeNo || "",
      roles: u ? roleIdsOf(u) : [], allStores: u ? !(u.branchIds || []).length : false, stores: br };
  };
  const [v, setV] = useState<V>(init), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [pw, setPw] = useState(false);
  const key = u?.id || (isNew ? "new" : ""), [seen, setSeen] = useState(key);
  if (key !== seen) { setSeen(key); setV(init()); setErr(""); }
  const set = <K extends keyof V>(k: K, x: V[K]) => setV(o => ({ ...o, [k]: x }));
  const tick = (k: "roles" | "stores", id: string, on: boolean) => setV(o => ({ ...o, [k]: on ? [...o[k], id] : o[k].filter(x => x !== id) }));

  async function save() {
    setErr("");
    if (!v.name.trim()) return setErr("Name is required.");
    const phone = v.cc + digits(v.num).replace(/^0+/, "");
    if (phoneCheck(phone)) return setErr(phoneCheck(phone) + ".");
    const id = u?.id || newId("usr"), others = users.filter(x => live(x) && x.id !== id);
    if (others.some(x => digits(x.phone) === digits(phone))) return setErr("Another user has this phone number. Each user signs in with their own number.");
    const email = v.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr("Check the email.");
    if (email && others.some(x => String(x.email || "").toLowerCase() === email)) return setErr("Another user already has this email.");
    const data: Record<string, any> = { name: v.name.trim(), phone, email: email || null, language: v.language, jobTitle: v.jobTitle.trim() || null, employeeNo: v.employeeNo.trim() || null };
    if (v.pin) {
      if (!/^\d{5}$/.test(v.pin)) return setErr("The POS PIN must be exactly 5 digits.");
      setBusy(true);
      for (const x of others.filter(x => x.pinHash)) if (await pinHash(x.id, v.pin) === x.pinHash || await pinHash(x.id, v.pin.slice(0, 4)) === x.pinHash) { setBusy(false); return setErr("This PIN clashes with another user's PIN. Pick a different one (Generate)."); }
      data.pinHash = await pinHash(id, v.pin);
    }
    if (admin) { data.roleIds = v.roles; data.roleId = v.roles[0] || null; }
    data.branchIds = v.allStores ? [] : v.stores.length ? v.stores : ["-"];
    if (isNew) Object.assign(data, { active: true, deleted: false, ...(admin ? {} : { roleIds: [], roleId: null }) });
    setBusy(true);
    try {
      await put("users", id, data);
      // the sign-in follows the user: a new user, or a changed phone number
      if (isNew || u?.phone !== phone) {
        const { data: d, error } = await sb.functions.invoke("team-account", { body: isNew ? { employeeId: "", all: true } : { employeeId: id } });
        if (error || (d as any)?.error) { setErr("Saved, but the sign-in couldn't be updated: " + ((d as any)?.error || error?.message || "try again.")); setBusy(false); return; }
      }
      onClose();
    } catch (e: any) { setErr(e?.message || "Couldn't save."); }
    setBusy(false);
  }

  // removed users can't sign in to the portal or the POS; their past orders, shifts and reports keep their name, and they can be restored
  async function remove() {
    if (!u || !confirm(`Remove ${u.name}? They can't sign in any more. Their past orders and shifts are kept, and you can restore them from Deleted.`)) return;
    setBusy(true); setErr("");
    try { await softDelete("users", u.id); onClose(); } catch { setErr("Couldn't remove them. Only the owner or an admin can remove users."); }
    setBusy(false);
  }

  const field = (id: string, label: string, el: React.ReactNode, help?: string, req?: boolean) => (
    <div className="flex flex-col space-y-2">
      <span className="flex items-center gap-1.5"><Label htmlFor={id} className="font-medium">{label}{req && <span className="text-red-600 dark:text-red-500"> *</span>}</Label><Info text={help} /></span>
      {el}
    </div>);
  const gen = () => { const rnd = () => String(Math.floor(10000 + Math.random() * 90000)); let p = rnd(); while (/^(\d)\1+$/.test(p)) p = rnd(); set("pin", p); };
  const liveRoles = roles.filter(r => live(r) || v.roles.includes(r.id)), liveStores = stores.filter(s => live(s) && s.active !== false);

  return (
    <>
      <Drawer open={!!row} onOpenChange={o => !o && !busy && onClose()}>
        {row ? (
          <DrawerContent className="sm:max-w-lg">
            <DrawerHeader>
              <DrawerTitle className="flex items-center gap-2">{isNew ? "New user" : String(u?.name || "User")}{locked && <Badge variant="neutral">{u?.role === "owner" ? "Owner" : "Admin"}</Badge>}</DrawerTitle>
              <DrawerDescription className="mt-1 text-sm">{locked ? "The owner and admins have every role in every store. Their details are changed from their own account." : isNew ? "They sign in to the POS apps with their phone number." : "Edit the details, then save."}</DrawerDescription>
            </DrawerHeader>
            <DrawerBody>
              <form id="user-form" noValidate onSubmit={e => { e.preventDefault(); void save(); }}>
                <fieldset disabled={locked || busy} className="flex flex-col gap-y-5">
                  {field("u-name", "Name", <Input id="u-name" value={v.name} onChange={e => set("name", e.target.value)} placeholder="Full name" />, undefined, true)}
                  {field("u-phone", "Phone number", <div className="flex gap-2">
                    <Select value={v.cc} onValueChange={x => set("cc", x)} disabled={locked}><SelectTrigger className="w-28 shrink-0" aria-label="Country code"><SelectValue /></SelectTrigger>
                      <SelectContent>{[...new Set([v.cc, ...CCS])].map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select>
                    <Input id="u-phone" type="tel" inputMode="tel" value={v.num} onChange={e => set("num", e.target.value)} placeholder="70 123 456" />
                  </div>, "They sign in to the POS and Skwyd apps with this number.", true)}
                  {field("u-email", "Email", <Input id="u-email" type="email" value={v.email} onChange={e => set("email", e.target.value)} placeholder="Only needed to sign in to the portal" />)}
                  {field("u-pin", "POS PIN", <div className="flex gap-2">
                    <Input id="u-pin" inputMode="numeric" maxLength={5} value={v.pin} onChange={e => set("pin", e.target.value.replace(/\D/g, ""))} placeholder={u?.pinHash || u?.hasPin ? "Set · type a new one to change it" : "5 digits"} />
                    <Button type="button" variant="secondary" onClick={gen}>Generate</Button>
                  </div>, "A unique 5-digit PIN they type to sign in on the cashier app. It's saved hidden, so note it down.")}
                  {field("u-lang", "Language", <Select value={v.language} onValueChange={x => set("language", x)} disabled={locked}><SelectTrigger id="u-lang"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="ar">Arabic</SelectItem></SelectContent></Select>)}
                  <div className="grid grid-cols-2 gap-4">
                    {field("u-job", "Job title", <Input id="u-job" value={v.jobTitle} onChange={e => set("jobTitle", e.target.value)} placeholder="e.g. Cashier" />)}
                    {field("u-no", "Employee number", <Input id="u-no" value={v.employeeNo} onChange={e => set("employeeNo", e.target.value)} placeholder="e.g. 1024" />)}
                  </div>
                  {!locked && <>
                    <Divider className="my-1" />
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-gray-50">Roles</p>
                      <p className="mt-1 text-xs text-gray-500">{admin ? "What they can see and do." : "Only the owner or an admin can change roles."}</p>
                      {!liveRoles.length ? <p className="mt-3 text-sm text-gray-500">No roles yet.</p> : <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{liveRoles.map(r => (
                        <Label key={r.id} className="flex items-center gap-2"><Checkbox checked={v.roles.includes(r.id)} disabled={!admin} onCheckedChange={c => tick("roles", r.id, c === true)} />{String(r.name)}</Label>))}</div>}
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-4"><Label htmlFor="u-all" className="font-medium">All stores, now and new ones</Label><Switch id="u-all" checked={v.allStores} onCheckedChange={x => set("allStores", x)} /></div>
                      {!v.allStores && <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{liveStores.map(s => (
                        <Label key={s.id} className="flex items-center gap-2"><Checkbox checked={v.stores.includes(s.id)} onCheckedChange={c => tick("stores", s.id, c === true)} />{String(s.name)}</Label>))}
                        {!v.stores.length && <p className="text-xs text-amber-600 sm:col-span-2 dark:text-amber-500">No stores picked: they can't work in any store.</p>}</div>}
                    </div>
                    {u && admin && <>
                      <Divider className="my-1" />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div><p className="text-sm font-medium text-gray-900 dark:text-gray-50">Portal password</p>
                          <p className="mt-1 text-xs text-gray-500">{u.userId ? "They can sign in to the portal." : u.email ? "Not created yet." : "Add their email first."}</p></div>
                        <Button type="button" variant="secondary" disabled={!u.userId && !u.email} onClick={() => setPw(true)}>{u.userId ? "Change password" : "Create password"}</Button>
                      </div>
                    </>}
                  </>}
                  {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
                </fieldset>
              </form>
            </DrawerBody>
            <DrawerFooter className="-mx-6 -mb-2 gap-2 px-6 sm:justify-between">
              <div className="flex gap-2"><DrawerClose asChild><Button variant="secondary" disabled={busy}>{locked ? "Close" : "Cancel"}</Button></DrawerClose>
                {u && !locked && admin && <Button variant="destructive" disabled={busy} onClick={() => { void remove(); }}>Remove user</Button>}</div>
              {!locked && <Button type="submit" form="user-form" isLoading={busy}>{isNew ? "Create" : "Save changes"}</Button>}
            </DrawerFooter>
          </DrawerContent>
        ) : null}
      </Drawer>
      {pw && u && <PasswordDialog u={u} onClose={() => setPw(false)} />}
    </>
  );
}

// Create Password makes the portal login for the user's email (they confirm it once if the project asks); Change Password sets a
// new one (your own through your session, someone else's through skwyd_set_user_password, owner or admin only)
function PasswordDialog({ u, onClose }: { u: Row; onClose: () => void }) {
  const has = !!u.userId, [p1, setP1] = useState(""), [p2, setP2] = useState(""), [err, setErr] = useState(""), [ok, setOk] = useState(""), [busy, setBusy] = useState(false);
  async function save() {
    setErr("");
    if (!has && !u.email) return setErr("Add the user's email first.");
    if (p1.length < 8 || !/[a-z]/i.test(p1) || !/\d/.test(p1)) return setErr("The password needs at least 8 characters, with letters and numbers.");
    if (p1 !== p2) return setErr("The passwords don't match.");
    setBusy(true);
    try {
      if (!has) {
        const tmp = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "skwyd-staff-signup" } });
        const { data, error } = await tmp.auth.signUp({ email: String(u.email).toLowerCase(), password: p1, options: { emailRedirectTo: location.origin + "/" } });
        if (error || (data?.user && !(data.user.identities || []).length)) return setErr(!error || /registered|exists/i.test(error.message) ? "This email already has a login. They sign in with it (or use Forgot password)." : "Couldn't create the login: " + error.message);
        if (data?.user?.id) await put("users", u.id, { userId: data.user.id });
        return setOk(data?.session ? "Password created." : "Password created. They confirm their email once, then sign in.");
      }
      const me = (await sb.auth.getUser())?.data?.user?.id;
      if (me && me === u.userId) { const { error } = await sb.auth.updateUser({ password: p1 }); if (error) return setErr("Couldn't change it: " + error.message); return setOk("Password changed."); }
      const { data, error } = await sb.rpc("skwyd_set_user_password", { p_user: u.userId, p_password: p1 });
      if (error) return setErr("Couldn't change it: " + error.message);
      const code = (data as any)?.error;
      if (code) return setErr(({ forbidden: "Only the owner or an admin can change other users' passwords.", short: "The password needs at least 8 characters.", nouser: "This user's login wasn't found." } as Record<string, string>)[code] || "Couldn't change it.");
      setOk("Password changed.");
    } catch { setErr("Couldn't save. Check the connection and try again."); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={e => { e.preventDefault(); if (!ok) void save(); }}>
          <DialogHeader>
            <DialogTitle>{has ? "Change password" : "Create password"}</DialogTitle>
            <DialogDescription className="mt-1 text-sm">{has ? `A new portal password for ${u.name}.` : `${u.email} signs in to the portal with this password.`}</DialogDescription>
          </DialogHeader>
          {ok ? <p className="mt-6 text-sm text-emerald-700 dark:text-emerald-500">{ok}</p> : <div className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col space-y-2"><Label htmlFor="pw1" className="font-medium">{has ? "New password" : "Password"}</Label><Input id="pw1" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={p1} onChange={e => setP1(e.target.value)} /></div>
            <div className="flex flex-col space-y-2"><Label htmlFor="pw2" className="font-medium">Confirm it</Label><Input id="pw2" type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} /></div>
            {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
          </div>}
          <DialogFooter className="mt-6">
            <DialogClose asChild><Button variant="secondary" disabled={busy}>{ok ? "Close" : "Cancel"}</Button></DialogClose>
            {!ok && <Button type="submit" isLoading={busy}>Save</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
