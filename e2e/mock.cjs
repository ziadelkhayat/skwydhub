// Shared by the POS browser tests: serves a built web app from a folder and stands in for the Supabase REST API with an
// in-memory database (a store, a register with an open shift, a 2-item menu, a staff member with PIN 12345, gift cards).
// Nothing reaches the real project: every request to it is answered here.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const SUPABASE = "https://akrezmxgtorkuwxxctyk.supabase.co";
const TYPES = { ".js": "application/javascript", ".mjs": "application/javascript", ".html": "text/html", ".css": "text/css", ".json": "application/json", ".ttf": "font/ttf", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

/** serve a folder (an unknown path gets index), on a free port; resolves to the base URL */
function serve(dir, index = "index.html") {
  const srv = http.createServer((q, s) => {
    let f = path.join(dir, decodeURIComponent(q.url.split("?")[0]));
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, index);
    s.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(s);
  });
  return new Promise(r => srv.listen(0, "127.0.0.1", () => r({ url: "http://127.0.0.1:" + srv.address().port, close: () => srv.close() })));
}

/** a fresh database; db.ledger is the gift card ledger, db.log every call */
function database() {
  const now = new Date().toISOString();
  const T = {
    devices: [{ id: "dev1", name: "Register 1", type: "cashier", branch_id: "br1", activated_at: now, company_id: "co", settings: {} }],
    branches: [{ id: "br1", name: "Hamra", brand_id: "b1", company_id: "co", settings: {} }],
    brands: [{ id: "b1", name: "Test Kitchen" }],
    categories: [{ id: "cat1", name: "Food", channel: "pos", product_ids: ["p1", "p2"] }],
    products: [{ id: "p1", name: "Burger", price: 20, active: true }, { id: "p2", name: "Fries", price: 10, active: true }],
    orders: [], shifts: [{ id: "sh1", device_id: "dev1", branch_id: "br1", cashier: "Sam", opening_cash: 0, opened_at: now }],
    modifiers: [], modifier_options: [], taxes: [], tax_groups: [],
    payment_methods: [{ id: "cash", name: "Cash", type: "cash" }, { id: "card", name: "Card", type: "card" }],
    roles: [], staff_users: [{ id: "u1", name: "Sam Admin", role: "admin", active: true, has_pin: true }], day_closes: [], charges: [], order_sources: [],
    settings: [{ id: "company", data: { currency: "USD" } }, { id: "sales_channels", data: { list: [{ id: "ch1", kind: "pos", branchId: "br1", types: ["dinein", "pickup"] }] } },
      { id: "gift_cards", data: { list: [{ id: "g50", name: "Gift Card 50", pricing: "fixed", price: 50 }, { id: "gopen", name: "Gift Card (any amount)", pricing: "open" }] } }],
  };
  return { T, cards: {}, ledger: [], log: [], balance(c) { return this.ledger.filter(l => l.code === c).reduce((a, l) => a + l.amount, 0); } };
}

/** answer the page's Supabase REST calls from db */
async function mockSupabase(page, db) {
  await page.route(SUPABASE + "/rest/v1/**", route => {
    const req = route.request(), u = new URL(req.url()), m = req.method(), p = u.pathname.replace("/rest/v1/", "");
    const body = req.postData() ? JSON.parse(req.postData()) : null;
    const ok = (d, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(d) });
    if (p.startsWith("rpc/")) {
      const fn = p.slice(4), c = body?.p_code; db.log.push(fn + " " + JSON.stringify(body));
      if (fn === "skwyd_pins") return ok([{ id: "u1", pin_hash: crypto.createHash("sha256").update("slick:u1:12345").digest("hex") }]);
      if (fn === "skwyd_device_ok") return ok(true);
      if (fn === "skwyd_gift_info") return ok(db.cards[c] ? { found: true, code: c, name: db.cards[c], balance: db.balance(c) } : { found: false });
      if (fn === "skwyd_gift_issue") { if (!db.cards[c]) { db.cards[c] = body.p_name; db.ledger.push({ code: c, kind: "issue", amount: body.p_amount, order: body.p_order }); } return ok({ ok: true }); }
      if (fn === "skwyd_gift_redeem") {
        if (db.ledger.some(l => l.code === c && l.kind === "redeem" && l.order === body.p_order)) return ok({ ok: true });   // sent twice: once only
        if (db.balance(c) < body.p_amount) return ok({ message: "Not enough on the card" }, 400);
        db.ledger.push({ code: c, kind: "redeem", amount: -body.p_amount, order: body.p_order }); return ok({ ok: true });
      }
      return ok(null);
    }
    const t = db.T[p]; if (!t) return ok([]);
    const f = u.searchParams.get("id"), id = f && f.startsWith("eq.") ? f.slice(3) : null;
    if (m === "GET") { const rows = id ? t.filter(r => r.id === id) : t; return (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? ok(rows[0] || null) : ok(rows); }
    if (m === "POST") { for (const r of [].concat(body)) { const i = t.findIndex(x => x.id === r.id); if (i >= 0) t[i] = { ...t[i], ...r }; else t.unshift(r); db.log.push("upsert " + p + " " + r.id); } return ok([], 201); }
    if (m === "PATCH") { const i = t.findIndex(x => x.id === id); if (i >= 0) t[i] = { ...t[i], ...body }; db.log.push("update " + p + " " + id); return ok([], 204); }
    return ok([], 204);
  });
}

/** the register's device key, as after activation (both POS apps keep it in local storage on the web) */
async function activate(page, url) {
  await page.goto(url);
  await page.evaluate(() => { localStorage.setItem("skwyd_devkey", "k"); localStorage.setItem("skwyd_devtopic", "t"); localStorage.setItem("wokDevice", "dev1"); });
  await page.reload();
}

/** numbered screenshots in out, a tap by exact text, the PIN pad, and a check that throws */
function helpers(page, out) {
  let n = 0; fs.mkdirSync(out, { recursive: true });
  const shot = async name => { await page.waitForTimeout(600); await page.screenshot({ path: path.join(out, String(++n).padStart(2, "0") + "-" + name + ".png") }); };
  const tap = async (text, o = {}) => { const l = page.getByText(text, { exact: true }).nth(o.first ? 0 : -1); await l.waitFor({ timeout: 8000 }); await l.click(); };
  const maybe = (text) => page.getByText(text, { exact: true }).last().click({ timeout: 1500 }).catch(() => {});
  const pin = async (digits = "12345") => { for (const d of digits) { await page.getByText(d, { exact: true }).last().click(); await page.waitForTimeout(120); } };
  const check = (label, cond, got) => { if (!cond) throw new Error(label + (got === undefined ? "" : ": got " + JSON.stringify(got))); console.log("ok  " + label); };
  return { shot, tap, maybe, pin, check };
}

/** console errors that matter (the realtime socket can't connect here) */
function watchErrors(page) {
  const errs = [];
  page.on("pageerror", e => errs.push(String(e)));
  page.on("console", c => { if (c.type() === "error" && !/websocket|realtime|ERR_|Failed to load/i.test(c.text())) errs.push(c.text()); });
  return errs;
}

module.exports = { serve, database, mockSupabase, activate, helpers, watchErrors };
