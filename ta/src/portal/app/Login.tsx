// Sign in, laid out as the Tremor Insights login page: account number, then a phone number and a code on WhatsApp;
// email and password stays as a fallback for the owner (same steps and checks as before).
import { useState, type FormEvent } from "react";
import { RiMailLine, RiSmartphoneLine } from "@remixicon/react";
import { sb } from "@/lib/supabase";
import { ls } from "@/lib/util";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Divider } from "@/portal/dashboard/src/components/Divider";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { SkwydMark } from "@/components/shared/skwyd-logo";

const CCS = ["+961", "+971", "+966", "+974", "+965", "+973", "+968", "+962", "+20", "+90", "+33", "+44", "+1"];

export default function Login({ message }: { message: string }) {
  const [acct, setAcct] = useState(ls.get("skwyd_acct", ""));
  const [cc, setCc] = useState(ls.get("skwyd_ph_cc", "+961"));
  const [num, setNum] = useState(ls.get("skwyd_ph_n", ""));
  const [code, setCode] = useState(""), [sentTo, setSentTo] = useState(""), [pw, setPw] = useState(false);
  const [email, setEmail] = useState(""), [pass, setPass] = useState("");
  const [err, setErr] = useState(message), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const phone = cc + num.replace(/\D/g, "").replace(/^0+/, "");

  async function checkAccount() {   // the business's account number (given by Skwyd) must match the login's business
    const a = acct.replace(/\s+/g, "");
    try {
      const { data: co } = await sb.from("settings").select("data").eq("id", "company").maybeSingle();
      const want = String((co as any)?.data?.accountNo || "").replace(/\s+/g, "");
      if (want && want !== a && !(await sb.rpc("skwyd_is_platform_admin")).data) { await sb.auth.signOut(); setErr("Wrong account number."); return; }
    } catch { /* the database rules check it too */ }
    ls.set("skwyd_acct", a);
  }
  async function submit(e?: FormEvent) {
    e?.preventDefault(); setErr(""); setNote("");
    if (!acct.trim()) return setErr("Enter your account number.");
    setBusy(true);
    try {
      if (pw) {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (error) return setErr(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
        await checkAccount(); return;
      }
      if (phone.replace(/\D/g, "").length < 8) return setErr("Enter your phone number.");
      if (sentTo !== phone) {
        const { error } = await sb.auth.signInWithOtp({ phone, options: { channel: "whatsapp", shouldCreateUser: false } });
        if (error) return setErr(/not found|signups not allowed|user/i.test(error.message) ? "This number has no login. Ask the owner to add your phone number on your employee page."
          : /provider|unsupported|disabled/i.test(error.message) ? "Sign in by phone isn't set up yet. Use email and password." : /rate|seconds/i.test(error.message) ? "Wait a moment, then try again." : error.message);
        setSentTo(phone); ls.set("skwyd_ph_cc", cc); ls.set("skwyd_ph_n", num); setNote("We sent a code on WhatsApp."); return;
      }
      if (code.replace(/\D/g, "").length < 6) return setErr("Enter the 6-digit code.");
      const { error } = await sb.auth.verifyOtp({ phone, token: code.replace(/\D/g, ""), type: "sms" });
      if (error) return setErr(/expired|invalid/i.test(error.message) ? "Wrong or expired code." : error.message);
      await checkAccount();
    } finally { setBusy(false); }
  }

  return (
    <div className="font-inter flex min-h-dvh items-center justify-center bg-white p-4 antialiased sm:p-6 dark:bg-gray-950">
      <div className="flex w-full flex-col items-start sm:max-w-sm">
        <div className="relative flex items-center justify-center rounded-lg bg-white p-3 shadow-lg ring-1 ring-black/5 dark:bg-gray-900 dark:ring-white/10">
          <SkwydMark markClass="size-8" />
        </div>
        <div className="mt-6 flex flex-col">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Log in to Skwyd Hub</h1>
          <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">Use the account number Skwyd gave your business.</p>
        </div>
        <form onSubmit={e => void submit(e)} noValidate className="mt-10 flex w-full flex-col gap-y-6">
          <div className="flex flex-col gap-y-4">
            <div className="flex flex-col space-y-2">
              <Label htmlFor="acct" className="font-medium">Account number</Label>
              <Input id="acct" inputMode="numeric" autoComplete="organization" placeholder="e.g. 100245" value={acct} onChange={e => setAcct(e.target.value)} />
            </div>
            {pw ? <>
              <div className="flex flex-col space-y-2">
                <Label htmlFor="email" className="font-medium">Email</Label>
                <Input id="email" type="email" autoComplete="email" placeholder="owner@business.com" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div className="flex flex-col space-y-2">
                <Label htmlFor="pass" className="font-medium">Password</Label>
                <Input id="pass" type="password" autoComplete="current-password" placeholder="Password" value={pass} onChange={e => setPass(e.target.value)} />
              </div>
            </> : <>
              <div className="flex flex-col space-y-2">
                <Label htmlFor="phone" className="font-medium">Phone number</Label>
                <div className="flex gap-2">
                  <Select value={cc} onValueChange={v => { setCc(v); setSentTo(""); }}>
                    <SelectTrigger className="w-28 shrink-0" aria-label="Country code"><SelectValue /></SelectTrigger>
                    <SelectContent>{CCS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input id="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="70 123 456" value={num} onChange={e => { setNum(e.target.value); setSentTo(""); }} />
                </div>
              </div>
              {sentTo === phone && <div className="flex flex-col space-y-2">
                <Label htmlFor="code" className="font-medium">Code from WhatsApp</Label>
                <Input id="code" inputMode="numeric" autoComplete="one-time-code" placeholder="6 digits" maxLength={8} value={code} onChange={e => setCode(e.target.value)} autoFocus />
              </div>}
            </>}
          </div>
          {err && <p role="alert" className="text-sm text-red-600 dark:text-red-500">{err}</p>}
          {note && !err && <p className="text-sm text-gray-700 dark:text-gray-300">{note}</p>}
          <Button type="submit" isLoading={busy}>{busy ? "" : pw || sentTo === phone ? "Continue" : "Send code"}</Button>
        </form>
        <Divider />
        <Button type="button" variant="secondary" className="w-full gap-2" onClick={() => { setPw(!pw); setErr(""); setNote(""); }}>
          {pw ? <RiSmartphoneLine className="size-4 shrink-0" aria-hidden="true" /> : <RiMailLine className="size-4 shrink-0" aria-hidden="true" />}
          {pw ? "Log in with phone number" : "Log in with email and password"}
        </Button>
      </div>
    </div>
  );
}
