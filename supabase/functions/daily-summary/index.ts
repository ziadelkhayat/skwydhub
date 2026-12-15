// Skwyd Hub · Daily summary email (Account → Business → Daily Summary Email)
// Each morning the owners get yesterday's business day for every store, sent with Resend.
//   POST {"run":"due"}   the hourly pg_cron job (2026-12-14-daily-summary.sql): sends every summary that is due now. It sends
//                        each business's day once (skwyd_summary_claim), so calling it again does nothing.
//   POST {"test":true}   the portal's "Send a test", with the signed-in owner's or admin's token: yesterday to the saved recipients.
// Secrets (Supabase → Edge Functions → Secrets), never in code:
//   RESEND_API_KEY   the Resend API key (resend.com → API Keys), "Sending access" is enough
//   SUMMARY_FROM     the sender, on a domain verified in Resend, e.g. "Skwyd Hub <reports@skwydhub.com>"
//   PORTAL_URL       optional, the back office address for the report links (default https://dev.portal.skwydhub.com)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are given to every edge function by Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Pay = { name: string; amount: number };
type Top = { name: string; qty: number; amount: number };
type Fig = { orders: number; sales: number; net: number; prev: number; tax: number; discounts: number; returns: number; voids: number };
type Store = Fig & { id: string; name: string; payments: Pay[]; top: Top[] };
type Data = { company: string; day: string; timeZone: string; currency: string; decimals: number; stores: Store[]; total: Fig };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dowOf = (d: string) => DOW[new Date(d + "T12:00:00Z").getUTCDay()];
const dmy = (d: string) => d.slice(8, 10) + "-" + d.slice(5, 7) + "-" + d.slice(0, 4);

// the email: the business's figures for the day, all stores first when there are several, then each store
export function build(D: Data, portal: string, test = false) {
  const dec = D.decimals, sym = D.currency;
  const money = (n: unknown) => { const v = (+(n as number) || 0).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }); return /[\p{L}.]$/u.test(sym) ? sym + " " + v : sym + v; };
  const day = dowOf(D.day), when = `${day} ${dmy(D.day)}`;
  const vs = (f: Fig) => { if (!(+f.prev)) return +f.net ? `No sales last ${day}` : ""; const p = Math.round((+f.net - +f.prev) / Math.abs(+f.prev) * 100);
    return `${p > 0 ? "▲ " + p : p < 0 ? "▼ " + -p : "Same as"}${p ? "% vs" : ""} last ${day} (${money(f.prev)})`; };
  const vsColor = (f: Fig) => +f.net > +f.prev ? "#047857" : +f.net < +f.prev ? "#b91c1c" : "#6b7280";
  const avg = (f: Fig) => +f.orders ? +f.sales / +f.orders : 0;
  const cell = "padding:6px 0;font-size:14px;color:#374151;border-top:1px solid #f3f4f6", num = cell + ";text-align:right;color:#111827;font-variant-numeric:tabular-nums";
  const row = (l: string, v: string) => `<tr><td style="${cell}">${esc(l)}</td><td style="${num}">${esc(v)}</td></tr>`;
  const head = (t: string) => `<div style="margin:18px 0 4px;font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#6b7280">${esc(t)}</div>`;
  const kpis = (f: Fig) => `<div style="font-size:13px;color:#6b7280">Net sales</div>
    <div style="font-size:28px;font-weight:700;color:#111827;font-variant-numeric:tabular-nums">${esc(money(f.net))}</div>
    ${vs(f) ? `<div style="font-size:13px;color:${vsColor(f)}">${esc(vs(f))}</div>` : ""}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;border-collapse:collapse">
      ${row("Orders", String(+f.orders || 0))}${row("Average ticket", money(avg(f)))}${row("Sales with tax", money(f.sales))}
      ${row("Discounts", money(f.discounts))}${row("Returns", money(f.returns))}${row("Voids", money(f.voids))}${row("Tax", money(f.tax))}
    </table>`;
  const card = (inner: string) => `<div style="margin:0 0 16px;padding:20px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px">${inner}</div>`;
  const link = (s?: Store) => `${portal.replace(/\/$/, "")}/#/business-reports?r=zreport&from=${D.day}&to=${D.day}${s ? "&store=" + encodeURIComponent(s.id) : ""}`;
  const quiet = (s: Store) => !+s.orders && !+s.returns && !+s.voids;
  const many = D.stores.length > 1;
  const stores = D.stores.map(s => quiet(s)
    ? card(`<div style="font-size:16px;font-weight:600;color:#111827">${esc(s.name)}</div><div style="margin-top:4px;font-size:14px;color:#6b7280">No sales</div>`)
    : card(`<div style="font-size:16px;font-weight:600;color:#111827;margin-bottom:10px">${esc(s.name)}</div>${kpis(s)}
      ${s.payments.length ? head("Payments") + `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${s.payments.map(p => row(p.name, money(p.amount))).join("")}</table>` : ""}
      ${s.top.length ? head("Top items") + `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${s.top.map(t => `<tr><td style="${cell}">${esc(t.name)}</td><td style="${num};width:56px">${esc(+t.qty)}×</td><td style="${num};width:110px">${esc(money(t.amount))}</td></tr>`).join("")}</table>` : ""}
      <div style="margin-top:16px"><a href="${esc(link(s))}" style="font-size:14px;color:#2563eb;text-decoration:none">Open the End of Day report →</a></div>`)).join("");
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px 16px">
    ${test ? `<div style="margin:0 0 16px;padding:10px 14px;background:#eff6ff;border-radius:6px;font-size:13px;color:#1d4ed8">This is a test sent from Account → Business. The daily email looks the same.</div>` : ""}
    <div style="font-size:13px;color:#6b7280">${esc(D.company)} · Daily summary</div>
    <div style="margin:2px 0 18px;font-size:20px;font-weight:700;color:#111827">${esc(when)}</div>
    ${many ? card(`<div style="font-size:16px;font-weight:600;color:#111827;margin-bottom:10px">All stores</div>${kpis(D.total)}<div style="margin-top:16px"><a href="${esc(link())}" style="font-size:14px;color:#2563eb;text-decoration:none">Open the End of Day report →</a></div>`) : ""}
    ${stores || card(`<div style="font-size:14px;color:#6b7280">No stores yet.</div>`)}
    <div style="margin-top:8px;font-size:12px;color:#9ca3af;line-height:1.5">The business day as in Reports (${esc(D.timeZone.replace(/_/g, " "))} time, your day end counted). Net sales are without tax, with returns taken off.
      To change who gets this email or when, go to Account → Business → Daily Summary Email.</div>
  </div></body></html>`;
  const txt = (f: Fig) => [`Net sales: ${money(f.net)}${vs(f) ? " (" + vs(f) + ")" : ""}`, `Orders: ${+f.orders || 0} · Average ticket: ${money(avg(f))}`, `Discounts: ${money(f.discounts)} · Returns: ${money(f.returns)} · Voids: ${money(f.voids)} · Tax: ${money(f.tax)}`].join("\n");
  const text = [`${D.company} · Daily summary · ${when}`, "", ...(many ? ["ALL STORES", txt(D.total), ""] : []),
    ...D.stores.flatMap(s => [s.name.toUpperCase(), quiet(s) ? "No sales" : txt(s) + (s.top.length ? "\nTop items: " + s.top.map(t => `${t.name} ×${+t.qty}`).join(", ") : ""), ""]),
    `Reports: ${link()}`].join("\n");
  const subject = `${test ? "[Test] " : ""}${D.company}: ${money(D.total.net)} net sales on ${day.slice(0, 3)} ${dmy(D.day)}`;
  return { subject, html, text };
}

// one email per recipient, so the owners don't see each other's addresses, sent in one batch (one request, all or none);
// the count that went out
async function send(key: string, from: string, to: string[], m: { subject: string; html: string; text: string }) {
  try { const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(to.map(t => ({ from, to: [t], subject: m.subject, html: m.html, text: m.text }))), signal: AbortSignal.timeout(15000) });
    if (r.ok) return to.length; console.error("resend", r.status, await r.text().catch(() => "")); }
  catch (e) { console.error("resend failed", String(e)); }
  return 0;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("RESEND_API_KEY") || "", from = Deno.env.get("SUMMARY_FROM") || "Skwyd Hub <onboarding@resend.dev>";
  const portal = Deno.env.get("PORTAL_URL") || "https://dev.portal.skwydhub.com";
  const body = await req.json().catch(() => ({}));

  if (body?.test) {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Sign in again." }, 401);
    const sb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data, error } = await sb.rpc("skwyd_summary_test");
    if (error) return /too many/i.test(error.message) ? json({ error: "You can send 5 tests an hour. Try again later." }, 429)
      : json({ error: /not allowed/i.test(error.message) ? "Only the owner or an admin can send a test." : "Couldn't load the figures." }, 403);
    const to: string[] = data?.emails || [];
    if (!to.length) return json({ error: "Add a recipient and save first." }, 400);
    if (!key) return json({ error: "Email sending isn't set up yet: add the RESEND_API_KEY secret in Supabase." }, 500);
    const n = await send(key, from, to, build(data.data, portal, true));
    return n ? json({ sent: n, to }) : json({ error: "Resend didn't send it. Check the sender domain and the key in Supabase." }, 502);
  }

  if (body?.run !== "due") return json({ error: "Nothing to do" }, 400);
  if (!key) return json({ sent: 0, note: "RESEND_API_KEY is not set" });
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: due, error } = await sb.rpc("skwyd_summary_due");
  if (error) { console.error("due", error.message); return json({ error: "due failed" }, 500); }
  let sent = 0;
  // at most 25 businesses a run, well inside the function's time limit (a day claimed and then cut off is sent by a later run,
  // once its 10-minute claim runs out). The rest are still due and go out with the next run
  for (const d of ((due || []) as { company_id: string; business_date: string; emails: string[] }[]).slice(0, 25)) {
    const { data: mine } = await sb.rpc("skwyd_summary_claim", { p_cid: d.company_id, p_day: d.business_date });
    if (!mine) continue;   // another run has it
    const { data, error: e2 } = await sb.rpc("skwyd_summary_data", { p_cid: d.company_id, p_day: d.business_date });
    const n = e2 || !data ? 0 : await send(key, from, d.emails, build(data, portal));
    if (!n) { console.error("summary not sent", d.company_id, d.business_date, e2?.message || ""); await sb.rpc("skwyd_summary_release", { p_cid: d.company_id, p_day: d.business_date }); }   // tried again next hour
    else await sb.rpc("skwyd_summary_done", { p_cid: d.company_id, p_day: d.business_date });   // a claim not marked sent runs out after 10 minutes
    sent += n;
  }
  return json({ sent });
});
