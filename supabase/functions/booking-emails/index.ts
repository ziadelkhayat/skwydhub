// Skwyd Hub · Booking emails (Reservations → Online Booking → Emails), sent with Resend.
// For bookings made on the ordering page: the customer's confirmation, a change or cancellation, and a reminder before;
// the store's note of a new online booking or one the customer cancelled.
//   POST {"run":"outbox"}  the database (2026-12-14-booking-emails.sql) when a booking is made or changes, and its cron job every
//                          10 minutes: sends what is due in the outbox. Each email is taken by one run (skwyd_book_mail_claim),
//                          so calling it again sends nothing twice. Anyone may call it: it only sends what is already due.
//   POST {"test":true}     the portal's "Send a test", with the signed-in owner's or admin's token: a sample confirmation
//                          and store note to the saved store addresses.
// Secrets (Supabase → Edge Functions → Secrets), never in code, the same as the daily summary:
//   RESEND_API_KEY   the Resend API key
//   SUMMARY_FROM     the sender, on a domain verified in Resend, e.g. "Skwyd Hub <reports@skwydhub.com>"; customers see the brand's name with its address
//   ORDER_URL        optional, the ordering page's address (default https://dev.order.skwydhub.com/)
//   PORTAL_URL       optional, the back office address (default https://dev.portal.skwydhub.com)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Kind = "confirm" | "changed" | "cancelled" | "reminder" | "store_new" | "store_cancelled";
type Data = { id: string; status: string; at: string; party: number; name: string; phone?: string | null; notes?: string | null; day: string; dayShort: string; time: string; date: string; today: boolean;
  brand: string; brandId?: string | null; slug?: string | null; store: string; storeId?: string; address?: string; storePhone?: string | null; timeZone: string; email?: string | null; storeEmails?: string[] };
type Meta = { by?: "customer" | "store"; oldAt?: string; oldParty?: number };
type Mail = { to: string[]; from: string; replyTo?: string; subject: string; html: string; text: string };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const guests = (n: number) => `${n} ${+n === 1 ? "guest" : "guests"}`;
const fromAs = (from: string, name: string) => { const addr = (/<([^>]+)>/.exec(from)?.[1] || from).trim(), n = name.replace(/["<>\r\n]/g, "").trim().slice(0, 60);
  return n ? `"${n}" <${addr}>` : from; };

// the ordering page with "Your bookings" open, and the back office's Reservations page
const orderLink = (D: Data, base: string) => (base.replace(/\/?$/, "/")) + (D.slug ? encodeURIComponent(D.slug) + "?bookings=1" : "?brand=" + encodeURIComponent(D.brandId || "") + "&bookings=1");
const portalLink = (portal: string) => portal.replace(/\/$/, "") + "/#/reservations";
// Add to Google Calendar: the booked time for as long as the table is kept (90 minutes shown; it's a reminder, not the booking)
function calLink(D: Data) {
  const s = new Date(D.at), e = new Date(s.getTime() + 90 * 60000), f = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const q = new URLSearchParams({ action: "TEMPLATE", text: `Table at ${D.brand}${D.store && D.store !== D.brand ? " · " + D.store : ""}`, dates: `${f(s)}/${f(e)}`,
    details: `${guests(D.party)}, booked for ${D.name}.`, location: [D.store, D.address].filter(Boolean).join(", ") });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}

const page = (inner: string, foot: string, test: boolean) => `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:24px 16px">
    ${test ? `<div style="margin:0 0 16px;padding:10px 14px;background:#eff6ff;border-radius:6px;font-size:13px;color:#1d4ed8">This is a test sent from Reservations → Online Booking. The real email looks the same, with the customer's booking.</div>` : ""}
    <div style="padding:24px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px">${inner}</div>
    <div style="margin-top:12px;font-size:12px;color:#9ca3af;line-height:1.5">${foot}</div>
  </div></body></html>`;
const cellL = "padding:7px 0;font-size:14px;color:#6b7280;border-top:1px solid #f3f4f6;width:96px;vertical-align:top", cellR = "padding:7px 0;font-size:14px;color:#111827;border-top:1px solid #f3f4f6";
const rows = (r: [string, string | null | undefined][]) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px;border-collapse:collapse">${r.filter(x => x[1]).map(([l, v]) => `<tr><td style="${cellL}">${esc(l)}</td><td style="${cellR}">${esc(v)}</td></tr>`).join("")}</table>`;
const btn = (href: string, t: string, alt = false) => `<a href="${esc(href)}" style="display:inline-block;margin:16px 8px 0 0;padding:10px 16px;border-radius:6px;font-size:14px;font-weight:600;text-decoration:none;${alt ? "background:#ffffff;color:#111827;border:1px solid #d1d5db" : "background:#111827;color:#ffffff"}">${esc(t)}</a>`;
const big = (D: Data) => `<div style="margin-top:6px;font-size:24px;font-weight:700;color:#111827">${esc(D.today ? "Today" : D.day)}, ${esc(D.time)}</div>`;
const small = (t: string) => `<div style="font-size:13px;color:#6b7280">${esc(t)}</div>`;
const p = (t: string) => `<p style="margin:14px 0 0;font-size:14px;line-height:1.55;color:#374151">${esc(t)}</p>`;

// the email for one outbox row (null: nothing to send, e.g. the customer has no email address)
// dates and times as the rest of the product shows them: dd-mm-yyyy and 12-hour AM/PM, in the business's time zone
const when = (at: string, tz: string) => { const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(at))) p[x.type] = x.value;
  const date = `${p.day}-${p.month}-${p.year}`;
  return { day: `${p.weekday} ${date}`, dayShort: `${p.weekday.slice(0, 3)} ${date}`, time: `${p.hour}:${p.minute} ${p.dayPeriod}` }; };
// null when the time or the time zone can't be read: the database's own text is used instead
const whenOk = (at: string | undefined, tz: string) => { try { return at && !isNaN(+new Date(at)) ? when(at, tz) : null; } catch { return null; } };
export function build(kind: Kind, D0: Data, M: Meta, env: { from: string; order: string; portal: string }, test = false): Mail | null {
  const w0 = whenOk(D0.at, D0.timeZone), D: Data = w0 ? { ...D0, ...w0 } : D0;
  const where = [D.store, D.address].filter(Boolean).join(" · "), call = D.storePhone ? ` or call us on ${D.storePhone}` : "";
  const facts = rows([["Guests", guests(D.party)], ["Name", D.name], ["Where", where], ["Phone", D.storePhone], ["Your note", D.notes]]);
  const mine = orderLink(D, env.order), t = test ? "[Test] " : "";
  const custFoot = `You get this email because you booked a table at ${esc(D.brand)} online. Times are ${esc(D.timeZone.replace(/_/g, " "))} time.`;
  const cust = (subject: string, inner: string, text: string[]): Mail | null => !D.email ? null : ({ to: [D.email], from: fromAs(env.from, D.brand), replyTo: D.storeEmails?.[0],
    subject: t + subject, html: page(inner, custFoot, test), text: [...text, "", `Where: ${where}`, ...(D.storePhone ? [`Phone: ${D.storePhone}`] : []), `Your bookings: ${mine}`].join("\n") });
  const storeTo = (D.storeEmails || []).filter(Boolean);
  const store = (subject: string, inner: string, text: string[]): Mail | null => !storeTo.length ? null : ({ to: storeTo, from: env.from, replyTo: D.email || undefined,
    subject: t + subject, html: page(inner, `Online bookings for ${esc(D.brand)}. To change who gets these, go to Reservations → Online Booking in the back office.`, test),
    text: [...text, "", `Reservations: ${portalLink(env.portal)}`].join("\n") });

  switch (kind) {
    case "confirm": return cust(`Your table at ${D.store} is booked: ${D.dayShort}, ${D.time}`,
      small(`${D.brand} · Booking confirmed`) + big(D) + facts + p(`We look forward to seeing you. Need to change or cancel? Open Your bookings${call}.`)
        + `<div>${btn(mine, "Your bookings")}${btn(calLink(D), "Add to calendar", true)}</div>`,
      [`Your table at ${D.store} is booked.`, `${D.day}, ${D.time} · ${guests(D.party)} · ${D.name}`]);
    case "changed": {
      const w = whenOk(M.oldAt, D.timeZone), was = w ? `${w.dayShort}, ${w.time}` : "";
      const before = [was, M.oldParty && +M.oldParty !== +D.party ? guests(M.oldParty) : ""].filter(Boolean).join(", ");
      return cust(`Your booking at ${D.store} has changed: ${D.dayShort}, ${D.time}`,
        small(`${D.brand} · Booking changed`) + big(D) + facts + p(`${D.store} updated your booking${before ? ` (it was ${before})` : ""}. If this doesn't suit you, cancel it in Your bookings${call}.`)
          + `<div>${btn(mine, "Your bookings")}${btn(calLink(D), "Add to calendar", true)}</div>`,
        [`Your booking at ${D.store} has changed.`, `Now: ${D.day}, ${D.time} · ${guests(D.party)}`, ...(before ? [`It was: ${before}`] : [])]);
    }
    case "cancelled": return M.by === "store"
      ? cust(`Your booking at ${D.store} was cancelled`, small(`${D.brand} · Booking cancelled`) + big(D) + facts
          + p(`Sorry, ${D.store} had to cancel this booking. Please book another time${call}.`) + `<div>${btn(mine, "Book another time")}</div>`,
        [`Sorry, ${D.store} had to cancel your booking for ${D.day}, ${D.time}.`])
      : cust(`Your booking at ${D.store} is cancelled`, small(`${D.brand} · Booking cancelled`) + big(D) + facts
          + p("Your booking is cancelled, as you asked. We hope to see you another time.") + `<div>${btn(mine, "Book another time")}</div>`,
        [`Your booking at ${D.store} for ${D.day}, ${D.time} is cancelled, as you asked.`]);
    case "reminder": return cust(`${D.today ? "See you today" : "Reminder"}: ${D.store} at ${D.time}`,
      small(`${D.brand} · Booking reminder`) + big(D) + facts + p(`See you soon! Can't make it? Please cancel in Your bookings${call}, so we can give the table to someone else.`)
        + `<div>${btn(mine, "Your bookings")}</div>`,
      [`A reminder of your table at ${D.store}: ${D.today ? "today" : D.day}, ${D.time} · ${guests(D.party)}.`]);
    case "store_new": return store(`New online booking: ${D.dayShort} ${D.time}, ${guests(D.party)}, ${D.name}`,
      small(`${D.store} · New online booking`) + big(D) + rows([["Guests", guests(D.party)], ["Name", D.name], ["Phone", D.phone], ["Email", D.email], ["Note", D.notes], ["Store", D.store]])
        + `<div>${btn(portalLink(env.portal), "Open Reservations")}</div>`,
      [`New online booking at ${D.store}.`, `${D.day}, ${D.time} · ${guests(D.party)} · ${D.name}${D.phone ? " · " + D.phone : ""}`, ...(D.notes ? [`Note: ${D.notes}`] : [])]);
    case "store_cancelled": return store(`Online booking cancelled: ${D.dayShort} ${D.time}, ${guests(D.party)}, ${D.name}`,
      small(`${D.store} · Cancelled by the customer`) + big(D) + rows([["Guests", guests(D.party)], ["Name", D.name], ["Phone", D.phone], ["Store", D.store]])
        + p("The table is free again for this time.") + `<div>${btn(portalLink(env.portal), "Open Reservations")}</div>`,
      [`${D.name} cancelled their online booking at ${D.store}: ${D.day}, ${D.time} · ${guests(D.party)}.`]);
  }
  return null;
}

// one email per recipient, so the store's addresses don't see each other, sent in one batch: all of them go or none do,
// so a retry never sends the same email again to an address that already had it. The error, if any
async function send(key: string, m: Mail): Promise<string> {
  try {
    const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(m.to.map(t => ({ from: m.from, to: [t], subject: m.subject, html: m.html, text: m.text, ...(m.replyTo ? { reply_to: m.replyTo } : {}) }))), signal: AbortSignal.timeout(15000) });
    if (!r.ok) { const e = `Resend ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`; console.error(e); return e; }
  } catch (e) { console.error("resend failed", String(e)); return "Resend: " + String(e).slice(0, 200); }
  return "";
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("RESEND_API_KEY") || "";
  const env = { from: Deno.env.get("SUMMARY_FROM") || "Skwyd Hub <onboarding@resend.dev>", order: Deno.env.get("ORDER_URL") || "https://dev.order.skwydhub.com/", portal: Deno.env.get("PORTAL_URL") || "https://dev.portal.skwydhub.com" };
  const body = await req.json().catch(() => ({}));

  if (body?.test) {
    const auth = req.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return json({ error: "Sign in again." }, 401);
    const sb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data, error } = await sb.rpc("skwyd_book_mail_test");
    if (error) return /too many/i.test(error.message) ? json({ error: "You can send 5 tests an hour. Try again later." }, 429)
      : json({ error: /not allowed/i.test(error.message) ? "Only the owner or an admin can send a test." : "Couldn't load the store." }, 403);
    const to: string[] = data?.storeEmails || [];
    if (!to.length) return json({ error: "Add a store address and save first." }, 400);
    if (!key) return json({ error: "Email sending isn't set up yet: add the RESEND_API_KEY secret in Supabase." }, 500);
    const D: Data = { ...data.data, storeEmails: to };
    // the customer's confirmation goes to the store's addresses, so they see what customers get
    const mails = [build("confirm", { ...D, email: to[0] }, {}, env, true), build("store_new", D, {}, env, true)].filter(Boolean) as Mail[];
    const errs = []; for (const m of mails) { const e = await send(key, { ...m, to }); if (e) errs.push(e); }
    return errs.length ? json({ error: "Resend didn't send it. Check the sender domain and the key in Supabase." }, 502) : json({ sent: mails.length, to });
  }

  if (body?.run !== "outbox") return json({ error: "Nothing to do" }, 400);
  if (!key) return json({ sent: 0, note: "RESEND_API_KEY is not set" });
  const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: due, error } = await sb.rpc("skwyd_book_mail_claim", { p_limit: 40 });
  if (error) { console.error("claim", error.message); return json({ error: "claim failed" }, 500); }
  let sent = 0;
  for (const r of (due || []) as { id: number; kind: Kind; meta: Meta; data: Data | null }[]) {
    const m = r.data ? build(r.kind, r.data, r.meta || {}, env) : null;
    if (!m) { await sb.rpc("skwyd_book_mail_done", { p_id: r.id, p_ok: true, p_error: "no address" }); continue; }
    const e = await send(key, m);
    await sb.rpc("skwyd_book_mail_done", { p_id: r.id, p_ok: !e, p_error: e || null });
    if (!e) sent++;
  }
  return json({ sent });
});
