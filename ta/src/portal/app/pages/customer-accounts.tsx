// A customer's house account (charges from the POS, payments taken in the portal) and loyalty (points or punches, rewards,
// manual adjustments), shown in the customer drawer. The server keeps the rules: house_account_txns, skwyd_loyalty_info and
// skwyd_loyalty_adjust (owner, admin or manager only).
import { useEffect, useState } from "react";
import { sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/portal/dashboard/src/components/Button";
import { Input } from "@/portal/dashboard/src/components/Input";
import { Label } from "@/portal/dashboard/src/components/Label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/portal/dashboard/src/components/Select";
import { cx } from "@/portal/dashboard/src/lib/utils";
import { money } from "../lib";

const when = (t?: string) => t ? new Date(t).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const Box = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <section className="mt-6 rounded-md border border-gray-200 p-4 dark:border-gray-800"><h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">{title}</h3>{children}</section>;
const Row = ({ l, r, sub, red }: { l: string; r: string; sub?: string; red?: boolean }) =>
  <li className="flex items-start justify-between gap-3 py-2 text-sm"><span className="min-w-0"><span className="block text-gray-900 dark:text-gray-50">{l}</span>{sub && <span className="block text-gray-500">{sub}</span>}</span>
    <span className={cx("shrink-0 tabular-nums", red ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50")}>{r}</span></li>;

/** the house account: balance (negative = the customer owes), limit, every charge and payment, and taking a payment */
export function HouseAccount({ id, limit }: { id: string; limit: number | null }) {
  const { staff } = useAuth();
  const [tx, setTx] = useState<any[] | null>(null), [err, setErr] = useState(""), [amt, setAmt] = useState(""), [method, setMethod] = useState("Cash"), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [tick, setTick] = useState(0);
  useEffect(() => { let off = false;
    void (async () => { const out: any[] = [];
      for (let f = 0; ; f += 1000) { const { data, error } = await sb.from("house_account_txns").select("id,kind,amount,method,order_ref,note,created_by,created_at").eq("customer_id", id).order("created_at", { ascending: false }).range(f, f + 999);
        if (error) { if (!off) setErr("Couldn't load the house account."); return; } out.push(...(data || [])); if ((data || []).length < 1000) break; }
      if (!off) setTx(out); })();
    return () => { off = true; }; }, [id, tick]);
  const bal = (tx || []).reduce((a, t) => a + (t.kind === "payment" ? +t.amount : -t.amount), 0);
  async function pay() {
    const a = +amt; if (!(a > 0)) return setErr("Type the amount paid.");
    if (!confirm(`Record a ${method.toLowerCase()} payment of ${money(a)} on this house account?`)) return;
    setBusy(true); setErr("");
    const { error } = await sb.from("house_account_txns").insert({ customer_id: id, kind: "payment", amount: a, method, note: note.trim() || null, created_by: staff?.name || null });
    setBusy(false); if (error) return setErr("The payment wasn't saved: " + error.message);
    setAmt(""); setNote(""); setTick(t => t + 1);
  }
  return (
    <Box title="House account">
      <dl className="mt-3 grid grid-cols-2 gap-4">
        <div><dt className="text-sm text-gray-500">Balance</dt><dd className={cx("mt-1 text-sm font-semibold tabular-nums", bal < 0 ? "text-red-600 dark:text-red-500" : "text-gray-900 dark:text-gray-50")}>{tx ? money(bal) : "…"}</dd></div>
        <div><dt className="text-sm text-gray-500">Credit limit</dt><dd className="mt-1 text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-50">{limit == null ? "No limit" : money(limit)}</dd></div>
      </dl>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="col-span-2 flex flex-col space-y-2 sm:col-span-1"><Label htmlFor="ha-amt" className="font-medium">Payment received</Label><Input id="ha-amt" type="number" inputMode="decimal" min={0} value={amt} onChange={e => setAmt(e.target.value)} placeholder="0.00" /></div>
        <div className="col-span-2 flex flex-col space-y-2 sm:col-span-1"><Label htmlFor="ha-m" className="font-medium">Method</Label>
          <Select value={method} onValueChange={setMethod}><SelectTrigger id="ha-m"><SelectValue /></SelectTrigger><SelectContent>{["Cash", "Card", "Bank transfer", "Cheque"].map(x => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></div>
        <div className="col-span-2 flex flex-col space-y-2"><Label htmlFor="ha-note" className="font-medium">Note</Label><Input id="ha-note" value={note} onChange={e => setNote(e.target.value)} /></div>
        <Button variant="secondary" className="col-span-2" isLoading={busy} disabled={!(+amt > 0)} onClick={() => { void pay(); }}>Record payment</Button>
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
      {tx && (tx.length ? <ul className="mt-4 max-h-72 divide-y divide-gray-200 overflow-y-auto dark:divide-gray-800">
        {tx.map(t => <Row key={t.id} l={t.kind === "payment" ? `Payment · ${t.method || ""}` : `Charge${t.order_ref ? " · order #" + t.order_ref : ""}`} sub={[when(t.created_at), t.created_by, t.note].filter(Boolean).join(" · ")}
          r={(t.kind === "payment" ? "+" : "−") + money(+t.amount)} red={t.kind !== "payment"} />)}
      </ul> : <p className="mt-4 text-sm text-gray-500">No charges or payments yet. Charges come from House Account payments on the POS.</p>)}
    </Box>);
}

/** loyalty: points (or punches) ready and pending, rewards ready to use, the history, and adding or taking off points */
export function Loyalty({ id }: { id: string }) {
  const { staff } = useAuth(), can = ["owner", "admin", "manager"].includes(String(staff?.role || ""));
  const [info, setInfo] = useState<any>(null), [led, setLed] = useState<any[] | null>(null), [pts, setPts] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [tick, setTick] = useState(0);
  useEffect(() => { let off = false;
    void sb.rpc("skwyd_loyalty_info", { p_customer: id }).then(({ data }: any) => { if (!off) setInfo(data || { found: false }); });
    void sb.from("loyalty_ledger").select("id,kind,points,note,by_name,created_at,available_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(200)
      .then(({ data }: any) => { const now = Date.now(); if (!off) setLed((data || []).map((t: any) => ({ ...t, pend: +new Date(t.available_at) > now }))); });
    return () => { off = true; }; }, [id, tick]);
  const unit = info?.method === "punches" ? "punches" : "points";
  async function adjust(sign: 1 | -1) {
    const n = Math.abs(+pts); if (!(n > 0)) return setErr(`Type how many ${unit}.`);
    if (!confirm(`${sign > 0 ? "Add" : "Take off"} ${n} ${unit} ${sign > 0 ? "to" : "from"} this customer?`)) return;
    setBusy(true); setErr("");
    const { error } = await sb.rpc("skwyd_loyalty_adjust", { p_customer: id, p_points: sign * n, p_note: note.trim() });
    setBusy(false); if (error) return setErr(/not allowed/i.test(error.message) ? "Only the owner, an admin or a manager can change points." : error.message);
    setPts(""); setNote(""); setTick(t => t + 1);
  }
  const KIND: Record<string, string> = { earn: "Earned on an order", convert: "Turned into a reward", adjust: "Changed by hand", reverse: "Taken back (void or return)" };
  const reward = (r: any) => (r.type === "pct" ? `${+r.value}% off` : money(+r.value) + " off") + (r.max ? ` (up to ${money(+r.max)})` : "") + (r.expires ? " · until " + when(r.expires).slice(0, 11) : "");
  return (
    <Box title="Loyalty">
      {!info ? <p className="mt-3 text-sm text-gray-500">Loading…</p> : <>
        <dl className="mt-3 grid grid-cols-2 gap-4">
          <div><dt className="text-sm text-gray-500">Status</dt><dd className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-50">{info.on ? "Active" : "Off"}</dd></div>
          <div><dt className="text-sm text-gray-500">{unit === "punches" ? "Punches" : "Points"}</dt><dd className="mt-1 text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-50">{+info.points || 0}{+info.required ? ` of ${+info.required}` : ""}{+info.pending > 0 ? ` (+${+info.pending} pending)` : ""}</dd></div>
        </dl>
        {!info.on && <p className="mt-2 text-sm text-gray-500">The loyalty program is off (Marketing → Loyalty) or turned off for this customer.</p>}
        {(info.rewards || []).length > 0 && <><p className="mt-4 text-sm font-medium text-gray-900 dark:text-gray-50">Rewards ready to use</p>
          <ul className="divide-y divide-gray-200 dark:divide-gray-800">{info.rewards.map((r: any) => <Row key={r.id} l={reward(r)} r="" />)}</ul></>}
        {can && <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="flex flex-col space-y-2"><Label htmlFor="ly-p" className="font-medium">{unit === "punches" ? "Punches" : "Points"}</Label><Input id="ly-p" type="number" inputMode="numeric" min={0} value={pts} onChange={e => setPts(e.target.value)} /></div>
          <div className="flex flex-col space-y-2"><Label htmlFor="ly-n" className="font-medium">Reason</Label><Input id="ly-n" value={note} onChange={e => setNote(e.target.value)} /></div>
          <Button variant="secondary" isLoading={busy} disabled={!(+pts > 0)} onClick={() => { void adjust(1); }}>Add</Button>
          <Button variant="secondary" disabled={busy || !(+pts > 0)} onClick={() => { void adjust(-1); }}>Take off</Button>
        </div>}
        {err && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-500">{err}</p>}
        {led && (led.length ? <ul className="mt-4 max-h-72 divide-y divide-gray-200 overflow-y-auto dark:divide-gray-800">
          {led.map(t => <Row key={t.id} l={KIND[t.kind] || t.kind} sub={[when(t.created_at), t.by_name, t.note, t.pend ? "pending" : ""].filter(Boolean).join(" · ")}
            r={(+t.points > 0 ? "+" : "") + +t.points} red={+t.points < 0} />)}
        </ul> : <p className="mt-4 text-sm text-gray-500">No {unit} yet.</p>)}
      </>}
    </Box>);
}
