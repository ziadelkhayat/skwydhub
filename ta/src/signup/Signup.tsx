// The free-trial sign-up, the same as the old signup.html: the owner's details and the business, a confirmation email, then the account number.
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { SkwydLogo } from "@/components/shared/skwyd-logo";
import { Button } from "@/components/tremor/Button";
import { Card } from "@/components/tremor/Card";
import { Checkbox } from "@/components/tremor/Checkbox";
import { Input } from "@/components/tremor/Input";
import { Label } from "@/components/tremor/Label";
import { SelectNative } from "@/components/tremor/SelectNative";
import { Toaster } from "@/components/tremor/Toaster";
import { toast as tToast } from "@/components/tremor/lib/useToast";
import { DialPick, FlagPick } from "@/lib/flags";
import { isoOf } from "@/lib/flags-lib";
import { sb } from "@/lib/supabase";
import { WORLD } from "@/lib/world";

const toast = (t: string, ok = false) => tToast({ title: t, variant: ok ? "success" : "error", duration: ok ? 2200 : 3600 });
// countries: name, dialing code, usual currency (Lebanon and Syria price in US dollars by default); Lebanon first
const COUNTRIES = (() => { const L = WORLD.map(([n, d, c]) => [n, d, n === "Lebanon" || n === "Syria" ? "USD" : c] as const).sort((x, y) => x[0].localeCompare(y[0]));
  const lb = L.findIndex(x => x[0] === "Lebanon"); if (lb > 0) L.unshift(...L.splice(lb, 1)); return L; })();
const CURRENCIES = (() => { let codes = [...new Set(WORLD.map(c => c[2]).filter(Boolean))];
  try { codes = [...new Set([...codes, ...(Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("currency")])]; } catch { /* old browser */ }
  let dn: Intl.DisplayNames | null = null; try { dn = new Intl.DisplayNames(["en"], { type: "currency" }); } catch { /* old browser */ }
  return codes.map(k => [k, `${dn?.of(k) || k} (${k})`] as const).sort((x, y) => x[1].localeCompare(y[1])); })();
const CATEGORIES: [string, string[]][] = [["F&B", ["Food QSR", "Casual Dining", "Fine Dining", "Cafe", "Bakery & Pastry", "Cloud Kitchen", "Bar & Lounge", "Catering", "Food Truck"]], ["Retail", ["Grocery", "Butcher", "Supermarket", "Other retail"]], ["Services", ["Salon & Spa", "Laundry", "Other services"]]];   // same list as the back office (Account → Business)
const fullPhone = (dial: string, num: string) => { const n = String(num || "").replace(/\D/g, "").replace(/^0+/, ""); return n ? dial + n : ""; };   // +96170123456, as the back office saves it
const redirect = () => location.origin + "/signup";

interface Sub { company?: { name?: string; accountNo?: string }; daysLeft?: number; status?: string }

function Shell({ title, lead, children }: { title: ReactNode; lead: ReactNode; children: ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center px-4 py-10">
    <Card className="w-full max-w-lg p-6 sm:p-8">
      <div className="mb-5 flex justify-center"><SkwydLogo /></div>
      <h1 className="text-center text-xl font-semibold text-gray-900 dark:text-gray-50">{title}</h1>
      <p className="mt-1 mb-6 text-center text-sm text-gray-500 dark:text-gray-400">{lead}</p>
      {children}
    </Card>
    <Toaster />
  </div>;
}
const Req = () => <span className="text-red-600 dark:text-red-500">*</span>;
const F = ({ id, l, full, children }: { id: string; l: string; full?: boolean; children: ReactNode }) => (
  <div className={full ? "sm:col-span-2" : ""}><Label htmlFor={id} className="mb-1.5 block">{l} <Req /></Label>{children}</div>
);

function Form({ first, onDone, onSent }: { first: string; onDone: () => void; onSent: (email: string) => void }) {
  const [v, setV] = useState({ fn: "", ln: "", ph: "", em: "", pw: "", co: "", cg: "", sc: "", ct: "Lebanon", cu: "USD" });
  const [dial, setDial] = useState("+961"), [tc, setTc] = useState(false), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v, x: string) => setV(o => ({ ...o, [k]: x }));
  useEffect(() => { if (first) { const t = setTimeout(() => toast(first), 300); return () => clearTimeout(t); } }, [first]);
  const subs = CATEGORIES.find(x => x[0] === v.cg)?.[1] || [];
  const country = (n: string) => { set("ct", n); const c = COUNTRIES.find(x => x[0] === n); if (c) { setDial(c[1]); set("cu", c[2]); } };   // picking a country fills in its dialing code and currency

  async function submit(e: FormEvent) {
    e.preventDefault();
    const need: [keyof typeof v, string][] = [["fn", "First Name"], ["ln", "Last Name"], ["ph", "Phone Number"], ["em", "Email"], ["pw", "Password"], ["co", "Business Name"], ["cg", "Business Category"], ["sc", "Business Subcategory"], ["ct", "Business Location"], ["cu", "Currency"]];
    const bad = need.find(([k]) => !(k === "sc" && !v.cg) && !String(v[k]).trim());
    if (bad) { toast(bad[1] + " is required."); document.getElementById(bad[0])?.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.em.trim())) { toast("Enter a valid email."); document.getElementById("em")?.focus(); return; }
    if (!tc) return toast("Accept the terms and conditions to continue.");
    if (v.pw.length < 8 || !/[a-z]/i.test(v.pw) || !/\d/.test(v.pw)) { toast("The password needs at least 8 characters, with letters and numbers."); document.getElementById("pw")?.focus(); return; }   // the same rule as the Supabase password setting
    setBusy(true);
    const email = v.em.trim(), fn = v.fn.trim(), ln = v.ln.trim();
    const { data, error } = await sb.auth.signUp({ email, password: v.pw, options: { emailRedirectTo: redirect(),
      data: { signup: "company", company: v.co.trim(), name: (fn + " " + ln).trim(), first_name: fn, last_name: ln, phone: fullPhone(dial, v.ph), category: v.cg, subcategory: v.sc, country: v.ct, currency: v.cu } } });
    setBusy(false);
    if (error) return toast(/registered|exists/i.test(error.message) ? "This email already has a Skwyd Hub account. Sign in instead." : error.message);
    if (data.user && !(data.user.identities || []).length) return toast("This email already has a Skwyd Hub account. Sign in instead.");
    if (data.session) return onDone();
    onSent(email);
  }

  return <Shell title="Start Your Free Trial" lead="Run your restaurant on Skwyd Hub: POS, back office, inventory and online ordering.">
    <div className="-mt-3 mb-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400"><span>✓ No card needed</span><span>✓ Every module included in the trial</span></div>
    <form onSubmit={submit} noValidate autoComplete="on">
      <div className="grid gap-4 sm:grid-cols-2">
        <F id="fn" l="First Name"><Input id="fn" autoFocus autoComplete="given-name" value={v.fn} onChange={e => set("fn", e.target.value)} /></F>
        <F id="ln" l="Last Name"><Input id="ln" autoComplete="family-name" value={v.ln} onChange={e => set("ln", e.target.value)} /></F>
        <F id="ph" l="Phone Number" full><div className="flex gap-2"><div className="w-40 shrink-0 sm:w-48"><DialPick value={dial} onChange={setDial} className="max-sm:h-[2.625rem] max-sm:text-base" /></div>
          <Input id="ph" className="min-w-0 flex-1" type="tel" inputMode="tel" autoComplete="tel-national" value={v.ph} onChange={e => set("ph", e.target.value)} /></div></F>
        <F id="em" l="Email" full><Input id="em" type="email" autoComplete="email" value={v.em} onChange={e => set("em", e.target.value)} /></F>
        <F id="pw" l="Password" full><Input id="pw" type="password" autoComplete="new-password" placeholder="At least 8 characters, letters and numbers" value={v.pw} onChange={e => set("pw", e.target.value)} /></F>
        <F id="co" l="Business Name" full><Input id="co" autoComplete="organization" value={v.co} onChange={e => set("co", e.target.value)} /></F>
        <F id="cg" l="Business Category"><SelectNative id="cg" value={v.cg} onChange={e => { set("cg", e.target.value); set("sc", ""); }}>
          <option value="">Choose…</option>{CATEGORIES.map(([c]) => <option key={c}>{c}</option>)}</SelectNative></F>
        <F id="sc" l="Business Subcategory"><SelectNative id="sc" value={v.sc} disabled={!v.cg} onChange={e => set("sc", e.target.value)}>
          <option value="">Choose…</option>{subs.map(s => <option key={s}>{s}</option>)}</SelectNative></F>
        <F id="ct" l="Business Location"><FlagPick iso={isoOf(v.ct)}><SelectNative id="ct" className="w-full" value={v.ct} onChange={e => country(e.target.value)}>
          <option value="">Choose…</option>{COUNTRIES.map(([n]) => <option key={n}>{n}</option>)}</SelectNative></FlagPick></F>
        <F id="cu" l="Currency"><SelectNative id="cu" value={v.cu} onChange={e => set("cu", e.target.value)}>
          <option value="">Choose…</option>{CURRENCIES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</SelectNative></F>
        <div className="flex items-center gap-2.5 sm:col-span-2"><Checkbox id="tc" checked={tc} onCheckedChange={c => setTc(c === true)} /><Label htmlFor="tc" className="cursor-pointer">Accept Terms and Conditions</Label></div>
      </div>
      <Button type="submit" className="mt-6 h-10 w-full" isLoading={busy} loadingText="Creating…">Start Your Free Trial</Button>
    </form>
    <p className="mt-5 text-center text-sm text-gray-500 dark:text-gray-400">Already using Skwyd Hub? <a href="/" className="font-medium text-blue-600 hover:underline dark:text-blue-500">Sign In</a></p>
  </Shell>;
}

function Sent({ email }: { email: string }) {
  const again = async () => { const r = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirect() } }); if (r.error) toast(r.error.message); else toast("Sent again.", true); };
  return <Shell title="Check Your Email" lead="One last step">
    <p className="text-center text-sm/6 text-gray-600 dark:text-gray-400">We sent a link to <b className="font-semibold text-gray-900 dark:text-gray-50">{email}</b>. Open it to confirm your email, and you'll get your account number right here.</p>
    <p className="mt-5 text-center text-sm text-gray-500 dark:text-gray-400">Didn't get it? Check spam, or <Button type="button" variant="ghost" onClick={again} className="inline rounded-none border-0 p-0 align-baseline font-medium text-blue-600 shadow-none hover:bg-transparent hover:underline dark:text-blue-500 dark:hover:bg-transparent">send it again</Button>.</p>
  </Shell>;
}

function Welcome({ d }: { d: Sub }) {
  return <Shell title={`Welcome, ${d.company?.name || ""}`} lead={`Your free trial is on${d.daysLeft ? ` for ${d.daysLeft} days` : ""}.`}>
    <div className="rounded-lg border border-dashed border-blue-300 bg-blue-50 p-4 text-center dark:border-blue-500/40 dark:bg-blue-500/10">
      <span className="block text-xs text-gray-600 dark:text-gray-400">Your Account Number</span>
      <b className="mt-1 block text-3xl font-semibold tracking-[0.12em] text-blue-900 tabular-nums dark:text-blue-300">{d.company?.accountNo || "—"}</b>
    </div>
    <p className="mt-4 text-center text-sm/6 text-gray-600 dark:text-gray-400">Keep it: you and your staff sign in with it, together with your email and password.</p>
    <Button className="mt-6 h-10 w-full" onClick={() => { location.href = "/dashboard"; }}>Open My Back Office</Button>
  </Shell>;
}

type View = { k: "wait" } | { k: "form"; msg: string } | { k: "sent"; email: string } | { k: "welcome"; d: Sub };

export default function Signup() {
  const [view, setView] = useState<View>({ k: "wait" });
  // signed in (right after sign-up, or back from the confirmation email): show the account number
  const welcome = async () => {
    let d: Sub | null = null;
    for (let i = 0; i < 5 && !d?.company; i++) { const r = await sb.rpc("skwyd_my_subscription"); d = r.data as Sub | null; if (!d?.company) await new Promise(res => setTimeout(res, 800)); }
    if (!d?.company) { await sb.auth.signOut({ scope: "local" }); return setView({ k: "form", msg: "This login isn't linked to a business. Sign in instead, or contact Skwyd Hub." }); }
    try { localStorage.setItem("skwyd_acct", d.company.accountNo || ""); } catch { /* private mode */ }
    setView({ k: "welcome", d });
  };
  useEffect(() => {
    void (async () => {   // back from the confirmation email (or still signed in during the trial): straight to the account number
      const { data: { session } } = await sb.auth.getSession();
      if (session) { const r = await sb.rpc("skwyd_my_subscription"); const d = r.data as Sub | null; if (d?.company && d.status === "trial") return welcome(); }
      setView({ k: "form", msg: "" });
    })();
  }, []);

  if (view.k === "wait") return null;
  if (view.k === "sent") return <Sent email={view.email} />;
  if (view.k === "welcome") return <Welcome d={view.d} />;
  return <Form key={view.msg} first={view.msg} onDone={welcome} onSent={email => setView({ k: "sent", email })} />;
}
