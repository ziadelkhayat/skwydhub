// Who may open what, and the Skwyd Hub subscription, as in the current portal:
// - a user with roles only opens the sections their roles allow (the owner and admins open everything; no role = summary, orders, call center, customers)
// - a section of a paid module the plan doesn't include shows "isn't in your plan"
// - the subscription banner (free trial, payment overdue, invoice ready), the lock screen once it ends, and the Skwyd Hub admin "viewing as" bar
import { Callout } from "@/components/tremor/Callout";
import { Card } from "@/components/tremor/Card";
import { Button } from "@/components/tremor/Button";
import { useAuth } from "@/lib/auth-context";
import { sb } from "@/lib/supabase";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useAccess, useSub } from "./access-lib";

/* ---------- subscription (rpc skwyd_my_subscription), loaded once and every 10 minutes ---------- */
const subMoney = (n: any, c = "USD") => c + " " + (+n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/* ---------- which permission and which paid module each address belongs to ---------- */
// the order reports open at /<hub>?r=… and other report pages: a report hub key is its own route
const MOD_NAME: Record<string, string> = { inventory: "Inventory", marketing: "Marketing", online_ordering: "Online Ordering", marketplace: "Marketplace", call_center: "Call Center" };


/* ---------- the bar above every page ---------- */
export function SubBar() {
  const { staff } = useAuth(), { sub, canOpen } = useAccess(), [stopping, setStopping] = useState(false);
  const va = staff?.viewAs;
  if (va) return <Callout className="mb-4" variant="warning" title="Skwyd Hub admin view"><div className="flex flex-wrap items-center gap-3">
    <span>You're viewing <b>{va.name}</b> (account {va.accountNo || ""}) as Skwyd Hub admin. Changes you make here are saved to this business.</span>
    <Button type="button" variant="secondary" className="gap-1.5 px-2.5 py-1.5 ms-auto" disabled={stopping} onClick={async () => { setStopping(true); await sb.rpc("skwyd_stop_view"); location.reload(); }}>Exit</Button></div></Callout>;
  if (!sub || sub.complimentary || sub.state === "locked" || location.hash.startsWith("#/subscription")) return null;
  const cur = sub.billing?.currency || sub.quote?.currency || "USD", go = canOpen("/subscription");
  let warn = false, text: React.ReactNode = null, btn = "View Plan", title = "";
  if (sub.state === "trial") { title = "Free trial"; text = <><b>{days(+sub.daysLeft || 0)} left</b>. Your plan starts after the trial ends.</>; }
  else if (sub.state === "grace") { warn = true; btn = "Pay Now"; title = "Payment overdue"; text = <>{+sub.owed ? subMoney(sub.owed, cur) + " is due. " : ""}Access locks in <b>{days(+sub.daysLeft || 0)}</b>.</>; }
  else if (sub.state === "active" && +sub.openInvoices && +sub.daysLeft <= 7) { title = "Invoice ready"; text = <>Your invoice of <b>{subMoney(sub.owed, cur)}</b> is ready. The plan renews in {days(+sub.daysLeft || 0)}.</>; }
  if (!text) return null;
  return <Callout className="mb-4" variant={warn ? "error" : "default"} title={title}><div className="flex flex-wrap items-center gap-3">
    <span>{text}</span>{go && <Button asChild variant="secondary" className="gap-1.5 px-2.5 py-1.5 ms-auto"><Link to="/subscription">{btn}</Link></Button>}</div></Callout>;
}

/* ---------- a page the user may not open, or a module that isn't in the plan ---------- */
export function Blocked({ path }: { path: string }) {
  const { allowed, modOf, canOpen } = useAccess(), m = modOf(path);
  const plan = allowed(path);
  return <Card className="px-6 py-16 text-center">
    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-50">{plan ? `${MOD_NAME[m || ""] || "This module"} isn't in your plan` : "You don't have access to this page"}</h3>
    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{plan ? "Add it to your Skwyd Hub subscription to use it." : "Ask the owner to give your role this permission (Employee Management → Roles)."}</p>
    {plan && canOpen("/subscription") && <Button asChild className="gap-2 mt-5"><Link to="/subscription">View Plan</Link></Button>}</Card>;
}

/* ---------- the lock screen once the subscription has ended (a Skwyd Hub admin viewing the business still gets in) ---------- */
export function Locked() {
  const sub = useSub(), { signOut } = useAuth(), b = sub?.billing || {}, cur = b.currency || "USD";
  useEffect(() => { document.title = "Subscription ended · Skwyd Hub"; }, []);
  const open = (sub?.invoices || []).filter((i: any) => i.status === "open");
  return <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6 dark:bg-gray-900"><Card className="w-full max-w-lg p-8 text-center">
    <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-50">Your Skwyd Hub subscription has ended</h1>
    <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">The back office, POS registers and online ordering are paused until the open invoice is paid. Your data is kept safe.</p>
    <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">To renew, contact {[b.supportPhone, b.supportEmail].filter(Boolean).join(" · ") || "Skwyd Hub support"}{sub?.company?.accountNo ? <> with your account number <b>{sub.company.accountNo}</b></> : null}.</p>
    {+sub?.owed > 0 && <div className="mt-5 flex items-center justify-between rounded-md bg-gray-50 px-4 py-3 dark:bg-gray-900"><span className="text-sm font-medium text-gray-700 dark:text-gray-300">Amount Due</span><b className="text-lg text-gray-900 dark:text-gray-50">{subMoney(sub.owed, cur)}</b></div>}
    {open.length > 0 && <ul className="mt-4 space-y-1 text-start text-sm text-gray-600 dark:text-gray-400">{open.map((i: any) => <li key={i.id}>{i.number} · {subMoney(i.total, i.currency)}</li>)}</ul>}
    <div className="mt-6 flex justify-center gap-3"><Button type="button" variant="secondary" onClick={() => location.reload()}>Check Again</Button><Button type="button" variant="secondary" onClick={signOut}>Sign Out</Button></div>
  </Card></div>;
}
